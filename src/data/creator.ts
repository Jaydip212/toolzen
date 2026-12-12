/**
 * Operator / creator identity.
 *
 * Kept free of `import.meta.env` so it can be used by the pure prerenderer,
 * the Vite build config and the React app without drift.
 *
 * This is attribution only. TOOLZEN remains a separate brand and product;
 * the canonical origin is controlled by VITE_SITE_URL.
 */
export const CREATOR_NAME = 'Jayvik Labs'

/** Official website of the team that builds and operates TOOLZEN. */
export const CREATOR_URL = 'https://jayviklabs.online'

/** Short, human-readable credit used in footers and crawlable page bodies. */
export const CREATOR_CREDIT = `Built by ${CREATOR_NAME}`

/** Validate before putting the URL into markup or structured data. */
export function isSafeCreatorUrl(url: string = CREATOR_URL): boolean {
  return /^https:\/\/[^\s"'<]+$/i.test(url)
}
