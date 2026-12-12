/**
 * Build-time prerendering for TOOLZEN.
 *
 * The app is a client-rendered SPA, so every URL used to return the same
 * `index.html`. Google can execute JavaScript eventually, but most crawlers —
 * including the AI answer engines TOOLZEN wants citations from (GPTBot,
 * ClaudeBot, PerplexityBot, CCBot) — never run it. They saw the homepage title
 * and description on all ~180 URLs.
 *
 * This module produces one real HTML document per route with:
 *  - a unique title, description and canonical URL,
 *  - route-level structured data (SoftwareApplication, FAQPage, HowTo,
 *    BreadcrumbList, Article),
 *  - a readable text body inside `#root`.
 *
 * The React app mounts with `createRoot`, which clears `#root` on first paint,
 * so the prerendered body is never shown twice and never becomes stale.
 *
 * Everything here is pure so it can be unit-tested without a build.
 */
import type { Tool, ToolCategoryId } from '../types/tool'
import { CREATOR_NAME, CREATOR_URL, isSafeCreatorUrl } from '../data/creator'

export interface PrerenderCategory {
  id: ToolCategoryId
  name: string
  shortName: string
  description: string
}

export interface PrerenderGuide {
  slug: string
  title: string
  description: string
  intro: string
  steps: { title: string; body: string }[]
  toolIds: string[]
  faqs: { question: string; answer: string }[]
}

export interface PrerenderData {
  tools: Tool[]
  categories: PrerenderCategory[]
  guides: PrerenderGuide[]
  categoryRoute: (id: string) => string
  categoryName: (id: string) => string
}

export interface PageSpec {
  /** In-app path, always starting with `/`. */
  path: string
  title: string
  description: string
  noindex?: boolean
  jsonLd: Record<string, unknown>[]
  /** Crawlable markup placed inside `#root`. */
  body: string
}

const SITE_NAME = 'TOOLZEN'

/* ------------------------------------------------------------------ *
 * Escaping
 * ------------------------------------------------------------------ */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** JSON-LD must not be able to close its own script element. */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/* ------------------------------------------------------------------ *
 * Structured data
 * ------------------------------------------------------------------ */

function absolute(siteUrl: string, path: string): string {
  return `${siteUrl}${path.startsWith('/') ? path : `/${path}`}`
}

export function breadcrumbLd(
  siteUrl: string,
  trail: { name: string; path: string }[],
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: absolute(siteUrl, item.path),
    })),
  }
}

export function softwareApplicationLd(
  siteUrl: string,
  tool: Tool,
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: tool.name,
    description: tool.description,
    url: absolute(siteUrl, tool.route),
    applicationCategory: 'UtilitiesApplication',
    applicationSubCategory: 'Online tool',
    operatingSystem: 'Any (web browser)',
    browserRequirements: 'Requires JavaScript',
    isAccessibleForFree: true,
    publisher: { '@id': `${siteUrl}/#organization` },
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
      availability: 'https://schema.org/InStock',
    },
    featureList:
      tool.processingMode === 'client'
        ? ['Runs entirely in the browser', 'No upload', 'No account required']
        : ['Server-assisted processing', 'Temporary files deleted after processing', 'No account required'],
  }
}

export function faqLd(
  faqs: { question: string; answer: string }[],
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: { '@type': 'Answer', text: faq.answer },
    })),
  }
}

export function howToLd(
  siteUrl: string,
  tool: Tool,
): Record<string, unknown> | null {
  const steps = tool.instructions ?? []
  if (steps.length === 0) return null
  return {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: `How to use ${tool.name}`,
    description: tool.description,
    totalTime: 'PT1M',
    tool: [{ '@type': 'HowToTool', name: SITE_NAME }],
    step: steps.map((step, index) => ({
      '@type': 'HowToStep',
      position: index + 1,
      name: `Step ${index + 1}`,
      text: step,
      url: `${absolute(siteUrl, tool.route)}#how-to-use`,
    })),
  }
}

/* ------------------------------------------------------------------ *
 * Crawlable body
 * ------------------------------------------------------------------ */

const STYLE = `<style>
[data-prerender]{max-width:72rem;margin:0 auto;padding:2rem 1.25rem;font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;line-height:1.65;color:#0f172a}
[data-prerender] h1{font-size:1.875rem;line-height:1.25;margin:0 0 .75rem;font-weight:700}
[data-prerender] h2{font-size:1.125rem;margin:2rem 0 .5rem;font-weight:600}
[data-prerender] p{margin:0 0 .75rem;max-width:70ch}
[data-prerender] ul,[data-prerender] ol{margin:0 0 1rem;padding-left:1.25rem}
[data-prerender] li{margin:.25rem 0}
[data-prerender] a{color:#4f46e5;text-decoration:underline}
[data-prerender] dl{display:grid;grid-template-columns:max-content 1fr;gap:.35rem 1rem;margin:1rem 0}
[data-prerender] dt{font-size:.75rem;text-transform:uppercase;letter-spacing:.04em;color:#64748b}
[data-prerender] dd{margin:0}
[data-prerender] .pz-note{font-size:.875rem;color:#475569}
html.dark [data-prerender]{color:#e2e8f0}
html.dark [data-prerender] dt,html.dark [data-prerender] .pz-note{color:#94a3b8}
html.dark [data-prerender] a{color:#a5b4fc}
@media (prefers-color-scheme:dark){html:not(.light) [data-prerender]{color:#e2e8f0}html:not(.light) [data-prerender] dt,html:not(.light) [data-prerender] .pz-note{color:#94a3b8}html:not(.light) [data-prerender] a{color:#a5b4fc}}
</style>`

function processingSentence(tool: Tool): string {
  if (tool.processingMode === 'client') {
    return 'This tool runs entirely in your browser. The file you choose is never uploaded to a server.'
  }
  if (tool.processingMode === 'network') {
    return 'This tool runs in your browser and queries a public API directly from your device. The request never passes through a TOOLZEN server.'
  }
  return 'This tool uses server-assisted processing. Temporary files are deleted after the conversion finishes.'
}

function relatedFor(tool: Tool, tools: Tool[], limit = 6): Tool[] {
  const primary = tool.categories[0]
  return tools
    .filter((candidate) => candidate.id !== tool.id)
    .map((candidate) => {
      let score = 0
      if (candidate.categories.includes(primary)) score += 10
      if (candidate.categories.some((id) => tool.categories.includes(id))) score += 6
      if (candidate.status === 'live') score += 3
      if (candidate.featured) score += 1
      return { candidate, score }
    })
    .sort((a, b) => b.score - a.score || a.candidate.name.localeCompare(b.candidate.name))
    .slice(0, limit)
    .map((entry) => entry.candidate)
}

function toolBody(tool: Tool, data: PrerenderData): string {
  const category = data.categoryName(tool.categories[0])
  const related = relatedFor(tool, data.tools)
  const parts: string[] = []

  parts.push(
    `<nav aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li><li><a href="${escapeHtml(
      data.categoryRoute(tool.categories[0]),
    )}">${escapeHtml(category)}</a></li><li aria-current="page">${escapeHtml(tool.name)}</li></ol></nav>`,
  )
  parts.push(`<h1>${escapeHtml(tool.name)}</h1>`)
  parts.push(`<p>${escapeHtml(tool.description)}</p>`)
  parts.push(`<p class="pz-note">${escapeHtml(processingSentence(tool))} Free, with no account required.</p>`)

  if (tool.status === 'planned') {
    parts.push(
      '<p><strong>Coming soon.</strong> This tool is on the roadmap and is not usable yet. It is listed here so you can see what is planned.</p>',
    )
  }

  parts.push('<dl>')
  parts.push(`<dt>Input</dt><dd>${escapeHtml(tool.inputFormat)}</dd>`)
  parts.push(`<dt>Output</dt><dd>${escapeHtml(tool.outputFormat)}</dd>`)
  if (tool.maxFileSize) parts.push(`<dt>Limit</dt><dd>${escapeHtml(tool.maxFileSize)}</dd>`)
  parts.push(`<dt>Category</dt><dd>${escapeHtml(category)}</dd>`)
  parts.push(
    `<dt>Status</dt><dd>${tool.status === 'live' ? 'Available now' : 'Coming soon'}</dd>`,
  )
  parts.push(
    `<dt>Price</dt><dd>Free — no subscription, no account</dd>`,
  )
  parts.push('</dl>')

  const steps = tool.instructions ?? []
  if (steps.length > 0) {
    parts.push(`<h2 id="how-to-use">How to use ${escapeHtml(tool.name)}</h2><ol>`)
    for (const step of steps) parts.push(`<li>${escapeHtml(step)}</li>`)
    parts.push('</ol>')
  }

  const faqs = tool.faqs ?? []
  if (faqs.length > 0) {
    parts.push('<h2>Frequently asked questions</h2>')
    for (const faq of faqs) {
      parts.push(
        `<h3>${escapeHtml(faq.question)}</h3><p>${escapeHtml(faq.answer)}</p>`,
      )
    }
  }

  if (related.length > 0) {
    parts.push('<h2>Related tools</h2><ul>')
    for (const item of related) {
      parts.push(
        `<li><a href="${escapeHtml(item.route)}">${escapeHtml(item.name)}</a> — ${escapeHtml(item.description)}</li>`,
      )
    }
    parts.push('</ul>')
  }

  return `<div data-prerender>${parts.join('')}</div>`
}

function categoryBody(category: PrerenderCategory, data: PrerenderData): string {
  const inCategory = data.tools.filter((tool) => tool.categories.includes(category.id))
  const live = inCategory.filter((tool) => tool.status === 'live')
  const parts: string[] = [
    `<nav aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li><li><a href="/tools">All tools</a></li><li aria-current="page">${escapeHtml(category.name)}</li></ol></nav>`,
    `<h1>${escapeHtml(category.name)}</h1>`,
    `<p>${escapeHtml(category.description)}</p>`,
    `<p class="pz-note">${live.length} free ${
      live.length === 1 ? 'tool' : 'tools'
    } available now. Every tool runs in your browser, requires no account and costs nothing.</p>`,
    '<h2>Tools in this category</h2><ul>',
  ]
  for (const tool of live) {
    parts.push(
      `<li><a href="${escapeHtml(tool.route)}">${escapeHtml(tool.name)}</a> — ${escapeHtml(tool.description)}</li>`,
    )
  }
  parts.push('</ul>')
  return `<div data-prerender>${parts.join('')}</div>`
}

function guideBody(guide: PrerenderGuide, data: PrerenderData): string {
  const parts: string[] = [
    `<nav aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li><li><a href="/guides">Guides</a></li><li aria-current="page">${escapeHtml(guide.title)}</li></ol></nav>`,
    `<h1>${escapeHtml(guide.title)}</h1>`,
    `<p>${escapeHtml(guide.intro)}</p>`,
  ]
  if (guide.steps.length > 0) {
    parts.push('<h2>Steps</h2><ol>')
    for (const step of guide.steps) {
      parts.push(`<li><strong>${escapeHtml(step.title)}</strong> ${escapeHtml(step.body)}</li>`)
    }
    parts.push('</ol>')
  }
  const linked = guide.toolIds
    .map((id) => data.tools.find((tool) => tool.id === id))
    .filter((tool): tool is Tool => Boolean(tool))
  if (linked.length > 0) {
    parts.push('<h2>Tools used in this guide</h2><ul>')
    for (const tool of linked) {
      parts.push(`<li><a href="${escapeHtml(tool.route)}">${escapeHtml(tool.name)}</a></li>`)
    }
    parts.push('</ul>')
  }
  if (guide.faqs.length > 0) {
    parts.push('<h2>Frequently asked questions</h2>')
    for (const faq of guide.faqs) {
      parts.push(`<h3>${escapeHtml(faq.question)}</h3><p>${escapeHtml(faq.answer)}</p>`)
    }
  }
  return `<div data-prerender>${parts.join('')}</div>`
}

function homeBody(data: PrerenderData): string {
  const live = data.tools.filter((tool) => tool.status === 'live')
  const parts: string[] = [
    `<h1>${SITE_NAME} — Every Tool. One Place.</h1>`,
    `<p>${SITE_NAME} is a free online tools platform offering browser-based utilities for documents, images, files, text, developers, security and everyday calculations, with no account required.</p>`,
    `<p class="pz-note">${live.length} tools available now across ${data.categories.length} categories. No subscription, no sign-up, no uploads unless a tool says otherwise.</p>`,
    '<h2>Browse by category</h2><ul>',
  ]
  for (const category of data.categories) {
    const count = live.filter((tool) => tool.categories.includes(category.id)).length
    parts.push(
      `<li><a href="${escapeHtml(data.categoryRoute(category.id))}">${escapeHtml(category.name)}</a> — ${escapeHtml(category.description)} (${count} tools)</li>`,
    )
  }
  parts.push('</ul>')
  return `<div data-prerender>${parts.join('')}</div>`
}

function simpleBody(title: string, description: string, extra = ''): string {
  return `<div data-prerender><h1>${escapeHtml(title)}</h1><p>${escapeHtml(
    description,
  )}</p>${extra}</div>`
}

/* ------------------------------------------------------------------ *
 * Page specs
 * ------------------------------------------------------------------ */

export function buildPageSpecs(siteUrl: string, data: PrerenderData): PageSpec[] {
  const specs: PageSpec[] = []

  specs.push({
    path: '/',
    title: `${SITE_NAME} — Every Tool. One Place.`,
    description:
      'Free online tools to simplify your documents, images, files and everyday digital tasks. No sign-up required.',
    jsonLd: [],
    body: homeBody(data),
  })

  const liveTools = data.tools.filter((tool) => tool.status === 'live')
  specs.push({
    path: '/tools',
    title: `All Tools | ${SITE_NAME}`,
    description:
      'Browse every TOOLZEN tool in one place. Filter by category, search instantly and see which tools are available now.',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: `All ${SITE_NAME} tools`,
        url: absolute(siteUrl, '/tools'),
        description: `The complete directory of ${liveTools.length} free online tools.`,
        isPartOf: { '@id': `${siteUrl}/#website` },
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: liveTools.length,
          itemListElement: liveTools.map((tool, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: tool.name,
            url: absolute(siteUrl, tool.route),
          })),
        },
      },
    ],
    body: `<div data-prerender><h1>All ${SITE_NAME} tools</h1><p>${liveTools.length} free tools, grouped by category. Every one runs in your browser where technically possible.</p><ul>${liveTools
      .map(
        (tool) =>
          `<li><a href="${escapeHtml(tool.route)}">${escapeHtml(tool.name)}</a> — ${escapeHtml(tool.description)}</li>`,
      )
      .join('')}</ul></div>`,
  })

  for (const category of data.categories) {
    specs.push({
      path: data.categoryRoute(category.id),
      title: `${category.name} — Free Online Tools | ${SITE_NAME}`,
      description: category.description,
      jsonLd: [
        breadcrumbLd(siteUrl, [
          { name: 'Home', path: '/' },
          { name: 'All tools', path: '/tools' },
          { name: category.name, path: data.categoryRoute(category.id) },
        ]),
      ],
      body: categoryBody(category, data),
    })
  }

  for (const tool of data.tools) {
    const trail = [
      { name: 'Home', path: '/' },
      { name: data.categoryName(tool.categories[0]), path: data.categoryRoute(tool.categories[0]) },
      { name: tool.name, path: tool.route },
    ]
    specs.push({
      path: tool.route,
      title: `${tool.name} — Free Online Tool | ${SITE_NAME}`,
      description: tool.description,
      // Planned tools stay out of the index: no thin pages for unbuilt features.
      noindex: tool.status !== 'live',
      jsonLd: [
        softwareApplicationLd(siteUrl, tool),
        breadcrumbLd(siteUrl, trail),
        howToLd(siteUrl, tool),
        tool.faqs && tool.faqs.length > 0 ? faqLd(tool.faqs) : null,
      ].filter(Boolean) as Record<string, unknown>[],
      body: toolBody(tool, data),
    })
  }

  specs.push({
    path: '/guides',
    title: `Guides | ${SITE_NAME}`,
    description:
      "Plain-language, step-by-step guides for the everyday tasks TOOLZEN's tools solve: merging PDFs, choosing image formats, converting CSV to JSON and more.",
    jsonLd: [],
    body: `<div data-prerender><h1>${SITE_NAME} guides</h1><p>Step-by-step guides for the tasks these tools solve.</p><ul>${data.guides
      .map(
        (guide) =>
          `<li><a href="/guides/${escapeHtml(guide.slug)}">${escapeHtml(guide.title)}</a> — ${escapeHtml(guide.description)}</li>`,
      )
      .join('')}</ul></div>`,
  })

  for (const guide of data.guides) {
    specs.push({
      path: `/guides/${guide.slug}`,
      title: `${guide.title} — ${SITE_NAME}`,
      description: guide.description,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: guide.title,
          description: guide.description,
          url: absolute(siteUrl, `/guides/${guide.slug}`),
          inLanguage: 'en',
          publisher: { '@id': `${siteUrl}/#organization` },
        },
        breadcrumbLd(siteUrl, [
          { name: 'Home', path: '/' },
          { name: 'Guides', path: '/guides' },
          { name: guide.title, path: `/guides/${guide.slug}` },
        ]),
        guide.faqs.length > 0 ? faqLd(guide.faqs) : null,
      ].filter(Boolean) as Record<string, unknown>[],
      body: guideBody(guide, data),
    })
  }

  const staticPages: { path: string; title: string; description: string }[] = [
    {
      path: '/about',
      title: `About | ${SITE_NAME}`,
      description:
        'TOOLZEN is a free online tools platform for documents, images, files, text and everyday digital tasks. Learn about our mission, principles and business model.',
    },
    {
      path: '/privacy',
      title: `Privacy Policy | ${SITE_NAME}`,
      description:
        'How TOOLZEN handles your data: what is processed in your browser, what is processed on a server, and how long files are kept.',
    },
    {
      path: '/terms',
      title: `Terms of Service | ${SITE_NAME}`,
      description: "The terms that govern your use of TOOLZEN's free online tools.",
    },
    {
      path: '/contact',
      title: `Contact ${SITE_NAME}`,
      description:
        'How to reach the TOOLZEN team about broken tools, privacy questions, advertising and sponsorship.',
    },
    {
      path: '/suggest',
      title: `Suggest a tool | ${SITE_NAME}`,
      description:
        'Suggest a utility you want TOOLZEN to build. Free, anonymous if you prefer, and read by a human.',
    },
  ]

  for (const page of staticPages) {
    specs.push({
      path: page.path,
      title: page.title,
      description: page.description,
      jsonLd: [
        breadcrumbLd(siteUrl, [
          { name: 'Home', path: '/' },
          { name: page.title.split(' | ')[0]!, path: page.path },
        ]),
      ],
      body: simpleBody(page.title.split(' | ')[0]!, page.description),
    })
  }

  // Operator attribution belongs on every crawlable page, including the ones
  // that never execute JavaScript. The visible React footer provides the same
  // credit for human visitors after hydration.
  const credit = isSafeCreatorUrl()
    ? `<p class="pz-note">Built by <a href="${escapeHtml(CREATOR_URL)}" rel="noopener noreferrer">${escapeHtml(
        CREATOR_NAME,
      )}</a> — ${SITE_NAME} is a separate, free tools platform.</p>`
    : ''

  return specs.map((spec) => ({ ...spec, body: `${spec.body}${credit}` }))
}

/* ------------------------------------------------------------------ *
 * Document rendering
 * ------------------------------------------------------------------ */

function setMeta(html: string, attribute: 'name' | 'property', key: string, content: string) {
  const pattern = new RegExp(
    `(<meta\\s+${attribute}="${escapeRegExp(key)}"(?:(?!>)[\\s\\S])*?content=")[^"]*(")`,
    'i',
  )
  const safe = escapeHtml(content)
  if (pattern.test(html)) return html.replace(pattern, `$1${safe}$2`)
  return html.replace(
    '</head>',
    `    <meta ${attribute}="${key}" content="${safe}" />\n  </head>`,
  )
}

/** Replace the document head and root content for one route. */
export function renderDocument(template: string, spec: PageSpec, siteUrl: string): string {
  const canonical = absolute(siteUrl, spec.path)
  let html = template

  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(spec.title)}</title>`)
  html = setMeta(html, 'name', 'description', spec.description)
  html = setMeta(html, 'name', 'robots', spec.noindex ? 'noindex, follow' : 'index, follow')
  html = setMeta(html, 'property', 'og:title', spec.title)
  html = setMeta(html, 'property', 'og:description', spec.description)
  html = setMeta(html, 'property', 'og:url', canonical)
  html = setMeta(html, 'name', 'twitter:title', spec.title)
  html = setMeta(html, 'name', 'twitter:description', spec.description)

  const canonicalPattern = /(<link\s+rel="canonical"\s+href=")[^"]*(")/i
  if (canonicalPattern.test(html)) {
    html = html.replace(canonicalPattern, `$1${canonical}$2`)
  } else {
    html = html.replace('</head>', `    <link rel="canonical" href="${canonical}" />\n  </head>`)
  }

  const blocks = spec.jsonLd
    .map(
      (block) =>
        `    <script type="application/ld+json">${serializeJsonLd(block)}</script>`,
    )
    .join('\n')

  html = html.replace(
    '</head>',
    `${blocks ? `${blocks}\n` : ''}${STYLE}\n  </head>`,
  )

  if (html.includes('<div id="root"></div>')) {
    html = html.replace('<div id="root"></div>', `<div id="root">${spec.body}</div>`)
  } else {
    html = html.replace(/<div id="root">[\s\S]*?<\/div>\s*<script/, `<div id="root">${spec.body}</div>\n    <script`)
  }

  return html
}

/** Output file path for a route, e.g. `/tools/merge-pdf` → `tools/merge-pdf/index.html`. */
export function outputPathFor(route: string): string {
  const trimmed = route.replace(/^\/+|\/+$/g, '')
  return trimmed === '' ? 'index.html' : `${trimmed}/index.html`
}
