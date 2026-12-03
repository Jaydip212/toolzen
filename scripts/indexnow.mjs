#!/usr/bin/env node
/**
 * Submits every URL in the live sitemap to IndexNow.
 *
 * IndexNow is the shared instant-indexing protocol used by Bing, Yandex, Seznam
 * and Naver. Google does not participate; it discovers pages through the
 * sitemap and normal crawling.
 *
 * Ownership is proven by the key file at the site root, so this script only
 * works after the deploy that includes `public/<key>.txt`.
 *
 * Usage:
 *   node scripts/indexnow.mjs
 *   node scripts/indexnow.mjs --dry-run
 */

const KEY = '7f3a9c2e5b8d4160'
const SITE = process.env.INDEXNOW_SITE || 'https://www.etoolzen.com'
const ENDPOINT = 'https://api.indexnow.org/indexnow'
const dryRun = process.argv.includes('--dry-run')

async function fetchSitemapUrls() {
  const response = await fetch(`${SITE}/sitemap.xml`, {
    headers: { 'cache-control': 'no-cache' },
  })
  if (!response.ok) {
    throw new Error(`sitemap request failed: ${response.status} ${response.statusText}`)
  }
  const xml = await response.text()
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].trim())
  if (urls.length === 0) throw new Error('sitemap contained no <loc> entries')
  return urls
}

async function verifyKey() {
  const response = await fetch(`${SITE}/${KEY}.txt`, { headers: { 'cache-control': 'no-cache' } })
  if (!response.ok) {
    throw new Error(
      `key file not reachable at ${SITE}/${KEY}.txt (${response.status}). Deploy first.`,
    )
  }
  const body = (await response.text()).trim()
  if (body !== KEY) throw new Error(`key file content mismatch: expected ${KEY}`)
}

async function main() {
  console.log(`Fetching sitemap: ${SITE}/sitemap.xml`)
  const urls = await fetchSitemapUrls()
  console.log(`Found ${urls.length} URLs`)

  if (dryRun) {
    console.log('Dry run — nothing submitted.')
    return
  }

  await verifyKey()
  console.log('Key file verified')

  const payload = {
    host: new URL(SITE).host,
    key: KEY,
    keyLocation: `${SITE}/${KEY}.txt`,
    urlList: urls,
  }

  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
  })

  // IndexNow returns 200 (accepted) or 202 (accepted, pending key validation).
  console.log(`IndexNow responded ${response.status} ${response.statusText}`)
  if (response.status !== 200 && response.status !== 202) {
    console.error(await response.text())
    process.exitCode = 1
  }
}

main().catch((error) => {
  console.error(`IndexNow submission failed: ${error.message}`)
  process.exitCode = 1
})
