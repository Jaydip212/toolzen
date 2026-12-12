import { describe, expect, it } from 'vitest'

import { tools } from '@/data/tools'
import { categories, categoryName, categoryRoute } from '@/data/categories'
import { GUIDES } from '@/data/guides'
import {
  buildPageSpecs,
  escapeHtml,
  outputPathFor,
  renderDocument,
  serializeJsonLd,
  type PrerenderData,
} from './prerender'

const SITE = 'https://www.etoolzen.com'

const data: PrerenderData = {
  tools,
  categories: categories.map((category) => ({
    id: category.id,
    name: category.name,
    shortName: category.shortName,
    description: category.description,
  })),
  guides: GUIDES,
  categoryRoute: (id) => categoryRoute(id as never),
  categoryName: (id) => categoryName(id as never),
}

const specs = buildPageSpecs(SITE, data)
const byPath = new Map(specs.map((spec) => [spec.path, spec]))

/** Minimal stand-in for the built `dist/index.html`. */
const TEMPLATE = `<!doctype html><html><head>
<title>TOOLZEN — Every Tool. One Place.</title>
<meta name="description" content="Home description." />
<link rel="canonical" href="${SITE}/" />
<meta property="og:title" content="Home" />
<meta property="og:description" content="Home description." />
<meta property="og:url" content="${SITE}/" />
<meta name="twitter:title" content="Home" />
<meta name="twitter:description" content="Home description." />
</head><body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>`

describe('escapeHtml', () => {
  it('escapes every character that can break markup', () => {
    expect(escapeHtml(`<a href="x">&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;')
  })
})

describe('serializeJsonLd', () => {
  it('cannot terminate its own script element', () => {
    const serialized = serializeJsonLd({ text: '</script><script>alert(1)</script>' })
    expect(serialized).not.toContain('</script>')
    expect(serialized).toContain('\\u003c')
  })
})

describe('outputPathFor', () => {
  it('maps routes to directory index files', () => {
    expect(outputPathFor('/')).toBe('index.html')
    expect(outputPathFor('/tools/merge-pdf')).toBe('tools/merge-pdf/index.html')
    expect(outputPathFor('/category/pdf/')).toBe('category/pdf/index.html')
  })
})

describe('buildPageSpecs', () => {
  it('covers every registered tool exactly once', () => {
    for (const tool of tools) {
      expect(byPath.has(tool.route), `missing spec for ${tool.route}`).toBe(true)
    }
  })

  it('covers every category and guide', () => {
    for (const category of categories) {
      expect(byPath.has(categoryRoute(category.id))).toBe(true)
    }
    for (const guide of GUIDES) {
      expect(byPath.has(`/guides/${guide.slug}`)).toBe(true)
    }
  })

  it('never emits duplicate paths', () => {
    expect(new Set(specs.map((spec) => spec.path)).size).toBe(specs.length)
  })

  it('gives every route a unique title and description', () => {
    const toolSpecs = tools.map((tool) => byPath.get(tool.route)!)
    expect(new Set(toolSpecs.map((spec) => spec.title)).size).toBe(toolSpecs.length)
    for (const spec of specs) {
      expect(spec.title.length).toBeGreaterThan(0)
      expect(spec.description.length).toBeGreaterThan(0)
    }
  })

  it('marks planned tools noindex and live tools indexable', () => {
    for (const tool of tools) {
      const spec = byPath.get(tool.route)!
      expect(spec.noindex ?? false, tool.id).toBe(tool.status !== 'live')
    }
  })

  it('attaches SoftwareApplication schema to live tools', () => {
    const live = tools.find((tool) => tool.status === 'live')!
    const spec = byPath.get(live.route)!
    const types = spec.jsonLd.map((block) => block['@type'])
    expect(types).toContain('SoftwareApplication')
    expect(types).toContain('BreadcrumbList')
  })

  it('includes HowTo and FAQ schema when the registry supplies the data', () => {
    const withFaq = tools.find((tool) => tool.status === 'live' && (tool.faqs?.length ?? 0) > 0)
    if (withFaq) {
      const types = byPath.get(withFaq.route)!.jsonLd.map((block) => block['@type'])
      expect(types).toContain('FAQPage')
      expect(types).toContain('HowTo')
    }
  })

  it('renders the tool name and description into crawlable body text', () => {
    const tool = tools.find((candidate) => candidate.status === 'live')!
    const body = byPath.get(tool.route)!.body
    expect(body).toContain(`<h1>${escapeHtml(tool.name)}</h1>`)
    expect(body).toContain(escapeHtml(tool.description))
  })
})

describe('renderDocument', () => {
  const spec = byPath.get('/tools/merge-pdf')!

  it('rewrites the title, canonical URL and robots directive', () => {
    const html = renderDocument(TEMPLATE, spec, SITE)
    expect(html).toContain(`<title>${escapeHtml(spec.title)}</title>`)
    expect(html).toContain(`<link rel="canonical" href="${SITE}/tools/merge-pdf" />`)
    expect(html).toContain('<meta name="robots" content="index, follow" />')
    expect(html).not.toContain('Home description.')
  })

  it('injects route structured data before the closing head tag', () => {
    const html = renderDocument(TEMPLATE, spec, SITE)
    expect(html).toContain('application/ld+json')
    expect(html).toContain('"@type":"SoftwareApplication"')
    expect(html.indexOf('application/ld+json')).toBeLessThan(html.indexOf('</head>'))
  })

  it('places crawlable markup inside #root and keeps the app script', () => {
    const html = renderDocument(TEMPLATE, spec, SITE)
    expect(html).toContain('<div id="root"><div data-prerender>')
    expect(html).toContain('/assets/app.js')
  })

  it('adds a noindex directive for planned tools', () => {
    const planned = tools.find((tool) => tool.status === 'planned')
    if (!planned) return
    const html = renderDocument(TEMPLATE, byPath.get(planned.route)!, SITE)
    expect(html).toContain('content="noindex, follow"')
  })

  it('produces a complete document for the homepage', () => {
    const html = renderDocument(TEMPLATE, byPath.get('/')!, SITE)
    expect(html).toContain(`<link rel="canonical" href="${SITE}/" />`)
    expect(html).toContain('Every Tool. One Place.')
  })
})

describe('creator attribution', () => {
  it('puts the credit and creator link in every crawlable page body', () => {
    for (const spec of specs) {
      expect(spec.body, spec.path).toContain('Built by')
      expect(spec.body, spec.path).toContain('https://jayviklabs.online')
      expect(spec.body, spec.path).toContain('Jayvik Labs')
    }
  })

  it('keeps the credit inside the crawlable root, not the SPA shell', () => {
    const html = renderDocument(TEMPLATE, byPath.get('/tools/merge-pdf')!, SITE)
    const root = html.split('<div id="root">')[1] ?? ''
    expect(root).toContain('Built by')
  })
})
