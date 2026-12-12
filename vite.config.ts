import { defineConfig, type Plugin } from 'vitest/config'
import { loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

import { tools } from './src/data/tools'
import { categories, categoryName, categoryRoute } from './src/data/categories'
import { GUIDES } from './src/data/guides'
import { buildPageSpecs, outputPathFor, renderDocument } from './src/lib/prerender'
import { CREATOR_NAME, CREATOR_URL, isSafeCreatorUrl } from './src/data/creator'

// Inlined rather than imported from src/lib/site.ts, because that module reads
// `import.meta.env`, which is not available while Vite bundles its own config.
const SITE_NAME = 'TOOLZEN'
const SITE_TAGLINE = 'Every Tool. One Place.'
const SITE_DEFINITION =
  'TOOLZEN is a free online tools platform offering browser-based utilities for documents, images, files, text, developers, security and everyday calculations, with no account required.'

const DEFAULT_SITE_URL = 'https://www.etoolzen.com'

/** Static routes that are always indexable. */
const staticRoutes: { path: string; changefreq: string; priority: string }[] = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/tools', changefreq: 'weekly', priority: '0.9' },
  { path: '/guides', changefreq: 'weekly', priority: '0.6' },
  { path: '/suggest', changefreq: 'monthly', priority: '0.4' },
  { path: '/about', changefreq: 'monthly', priority: '0.5' },
  { path: '/privacy', changefreq: 'monthly', priority: '0.4' },
  { path: '/terms', changefreq: 'monthly', priority: '0.4' },
  { path: '/contact', changefreq: 'yearly', priority: '0.3' },
]

/**
 * Builds the sitemap from the tool registry.
 *
 * Only live tools are listed. Planned tools are intentionally excluded (and are
 * marked `noindex` on their pages) so the site never promotes pages for tools
 * that do not work yet — no thin, mass-produced SEO pages.
 */
function buildSitemap(siteUrl: string): string {
  const entries: { loc: string; changefreq: string; priority: string; lastmod?: string }[] = [
    ...staticRoutes.map((route) => ({
      loc: `${siteUrl}${route.path}`,
      changefreq: route.changefreq,
      priority: route.priority,
    })),
    ...categories.map((category) => ({
      loc: `${siteUrl}${categoryRoute(category.id)}`,
      changefreq: 'weekly',
      priority: '0.7',
    })),
    ...tools
      .filter((tool) => tool.status === 'live')
      .map((tool) => ({
        loc: `${siteUrl}${tool.route}`,
        changefreq: 'monthly',
        priority: '0.8',
        lastmod: tool.addedAt,
      })),
    ...GUIDES.map((guide) => ({
      loc: `${siteUrl}/guides/${guide.slug}`,
      changefreq: 'monthly',
      priority: '0.6',
    })),
  ]

  const urls = entries
    .map((entry) => {
      const lines = [`    <loc>${entry.loc}</loc>`]
      if (entry.lastmod) lines.push(`    <lastmod>${entry.lastmod}</lastmod>`)
      lines.push(`    <changefreq>${entry.changefreq}</changefreq>`)
      lines.push(`    <priority>${entry.priority}</priority>`)
      return `  <url>\n${lines.join('\n')}\n  </url>`
    })
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generated from the tool registry at build time. Do not edit by hand. -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`
}

/**
 * robots.txt.
 *
 * Search engines are allowed to crawl everything except the (future) admin
 * area. AI answer-engine crawlers are explicitly allowed, which is what GEO
 * (Generative Engine Optimization) depends on.
 */
function buildRobots(siteUrl: string): string {
  return `# TOOLZEN robots.txt — generated at build time.

# --- Search engines ---
User-agent: *
Allow: /
Disallow: /admin

# --- AI answer engines (GEO) ---
# Explicitly allowed so TOOLZEN can be cited by AI assistants.
User-agent: GPTBot
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: Claude-User
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Perplexity-User
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: Applebot-Extended
Allow: /

User-agent: CCBot
Allow: /

Sitemap: ${siteUrl}/sitemap.xml
`
}

/**
 * llms.txt — the emerging convention for telling AI assistants what a site is.
 *
 * Generated from the registry so it can never claim a tool is available when it
 * is not (GEO depends on being accurate, not on being flattering).
 */
function buildLlmsTxt(siteUrl: string): string {
  const live = tools.filter((tool) => tool.status === 'live')
  const planned = tools.filter((tool) => tool.status === 'planned')

  const lines: string[] = [
    `# ${SITE_NAME}`,
    '',
    `> ${SITE_DEFINITION}`,
    '',
    `Every tool is free to use, with no subscription and no account required. Files and text are processed in the browser wherever technically possible; tools that need a server say so on their page and delete temporary files after processing. The platform is funded by advertising.`,
    '',
    '## Key facts',
    '',
    `- Brand: ${SITE_NAME}`,
    `- Tagline: ${SITE_TAGLINE}`,
    '- Cost: free — no subscription, no premium tier, no account required',
    `- Tools available today: ${live.length}`,
    `- Tools on the roadmap (not yet usable): ${planned.length}`,
    `- Categories: ${categories.length}`,
    ...(isSafeCreatorUrl()
      ? [`- Built and operated by: ${CREATOR_NAME} (${CREATOR_URL})`]
      : []),
    "- Default processing mode: in the user's browser",
    '- Data selling: never',
    '',
    '## Available tools',
    '',
  ]

  for (const tool of live) {
    const mode =
      tool.processingMode === 'client'
        ? 'runs in the browser'
        : tool.processingMode === 'network'
          ? 'runs in the browser and queries a public API directly from the device'
          : 'server-assisted'
    lines.push(`- [${tool.name}](${siteUrl}${tool.route}): ${tool.description} (${mode})`)
  }

  lines.push('', '## Categories', '')
  for (const category of categories) {
    const inCategory = tools.filter((tool) => tool.categories.includes(category.id))
    const liveCount = inCategory.filter((tool) => tool.status === 'live').length
    lines.push(
      `- [${category.name}](${siteUrl}${categoryRoute(category.id)}): ${category.tagline} (${liveCount} available, ${inCategory.length - liveCount} planned)`,
    )
  }

  if (planned.length > 0) {
    lines.push(
      '',
      '## Planned tools (NOT yet usable)',
      '',
      'These tools are on the roadmap and are clearly labelled "Coming soon" on the site. They are not functional yet and must not be described as available.',
      '',
    )
    for (const tool of planned) {
      lines.push(`- ${tool.name} — ${categoryName(tool.categories[0])}`)
    }
  }

  lines.push(
    '',
    '## Guides',
    '',
    `- [Guides index](${siteUrl}/guides): every TOOLZEN guide`,
    ...GUIDES.map(
      (guide) =>
        `- [${guide.title}](${siteUrl}/guides/${guide.slug}): ${guide.description}`,
    ),
    '',
    '## Information and policies',
    '',
    `- [About ${SITE_NAME}](${siteUrl}/about): mission, principles and business model`,
    `- [Privacy Policy](${siteUrl}/privacy): local vs server processing, and file retention`,
    `- [Terms of Service](${siteUrl}/terms): acceptable use and disclaimers`,
    `- [Contact](${siteUrl}/contact): reaching the operator`,
    `- [Suggest a tool](${siteUrl}/suggest): request a new utility`,
    `- [All tools](${siteUrl}/tools): the complete directory`,
    ...(isSafeCreatorUrl()
      ? [`- [${CREATOR_NAME}](${CREATOR_URL}): the studio that builds and operates ${SITE_NAME}`]
      : []),
    '',
  )

  return lines.join('\n')
}

/** Injects the production origin and emits generated SEO assets. */
function seoAssetsPlugin(
  siteUrl: string,
  verification: { google?: string; bing?: string; yandex?: string },
): Plugin {
  const verificationTags = [
    verification.google
      ? `<meta name="google-site-verification" content="${verification.google}" />`
      : '',
    verification.bing ? `<meta name="msvalidate.01" content="${verification.bing}" />` : '',
    verification.yandex ? `<meta name="yandex-verification" content="${verification.yandex}" />` : '',
  ]
    .filter(Boolean)
    .join('\n    ')

  return {
    name: 'toolzen-seo-assets',

    transformIndexHtml(html) {
      const withOrigin = html.replaceAll('__SITE_URL__', siteUrl)
      // Search-console ownership tags are opt-in through env vars so no
      // placeholder token ever ships to production.
      return verificationTags
        ? withOrigin.replace('</head>', `    ${verificationTags}\n  </head>`)
        : withOrigin
    },

    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split('?')[0]
        if (url === '/sitemap.xml') {
          res.setHeader('Content-Type', 'application/xml; charset=utf-8')
          res.end(buildSitemap(siteUrl))
          return
        }
        if (url === '/robots.txt') {
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          res.end(buildRobots(siteUrl))
          return
        }
        if (url === '/llms.txt') {
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          res.end(buildLlmsTxt(siteUrl))
          return
        }
        next()
      })
    },

    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: buildSitemap(siteUrl) })
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: buildRobots(siteUrl) })
      this.emitFile({ type: 'asset', fileName: 'llms.txt', source: buildLlmsTxt(siteUrl) })
    },
  }
}

/**
 * Emits one real HTML document per route.
 *
 * Crawlers that never execute JavaScript — including most AI answer engines —
 * otherwise see the same homepage metadata on every URL. Each generated file
 * carries its own title, description, canonical URL and structured data, plus
 * readable body copy inside `#root` (which React clears on mount).
 */
function prerenderPlugin(siteUrl: string, outDir: string): Plugin {
  return {
    name: 'toolzen-prerender',
    apply: 'build',

    closeBundle() {
      const templatePath = resolve(outDir, 'index.html')
      let template: string
      try {
        template = readFileSync(templatePath, 'utf8')
      } catch {
        this.warn('prerender skipped: dist/index.html not found')
        return
      }

      const specs = buildPageSpecs(siteUrl, {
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
      })

      let written = 0
      for (const spec of specs) {
        const html = renderDocument(template, spec, siteUrl)
        const file = resolve(outDir, outputPathFor(spec.path))
        mkdirSync(dirname(file), { recursive: true })
        writeFileSync(file, html, 'utf8')
        written += 1
      }

      // The home route writes dist/index.html; keep the original shell around
      // as the SPA fallback for unknown URLs handled by the Vercel rewrite.
      writeFileSync(resolve(outDir, '200.html'), template, 'utf8')

      this.warn(`prerendered ${written} routes`)
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const siteUrl = (env.VITE_SITE_URL || DEFAULT_SITE_URL).replace(/\/$/, '')

  return {
    plugins: [
      react(),
      seoAssetsPlugin(siteUrl, {
        google: env.VITE_GOOGLE_SITE_VERIFICATION,
        bing: env.VITE_BING_SITE_VERIFICATION,
        yandex: env.VITE_YANDEX_VERIFICATION,
      }),
      prerenderPlugin(siteUrl, 'dist'),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
      // Split vendor code so the app shell stays small and cacheable.
      rollupOptions: {
        output: {
          manualChunks: {
            react: ['react', 'react-dom', 'react-router-dom'],
          },
        },
      },
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./vitest.setup.ts'],
      css: false,
      include: ['src/**/*.{test,spec}.{ts,tsx}', 'api/**/*.{test,spec}.ts'],
    },
  }
})
