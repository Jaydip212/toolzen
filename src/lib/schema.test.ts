import { describe, expect, it } from 'vitest'

import { webSiteSchema } from './schema'
import { CREATOR_NAME, CREATOR_URL } from '@/data/creator'

describe('webSiteSchema creator attribution', () => {
  it('names Jayvik Labs as the creator of the platform', () => {
    const schema = webSiteSchema()
    expect(schema.creator).toEqual({
      '@type': 'Organization',
      name: CREATOR_NAME,
      url: CREATOR_URL,
    })
  })

  it('keeps TOOLZEN as the publisher', () => {
    expect(webSiteSchema().publisher).toEqual({ '@id': 'https://www.etoolzen.com/#organization' })
  })
})
