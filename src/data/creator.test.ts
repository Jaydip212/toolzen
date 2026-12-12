import { describe, expect, it } from 'vitest'

import {
  CREATOR_CREDIT,
  CREATOR_NAME,
  CREATOR_URL,
  isSafeCreatorUrl,
} from './creator'

describe('creator attribution', () => {
  it('uses the real operator name and official website', () => {
    expect(CREATOR_NAME).toBe('Jayvik Labs')
    expect(CREATOR_URL).toBe('https://jayviklabs.online')
    expect(CREATOR_CREDIT).toBe(`Built by ${CREATOR_NAME}`)
  })

  it('only allows an https URL in markup', () => {
    expect(isSafeCreatorUrl()).toBe(true)
    expect(isSafeCreatorUrl('http://jayviklabs.online')).toBe(false)
    expect(isSafeCreatorUrl('javascript:alert(1)')).toBe(false)
    expect(isSafeCreatorUrl('https://evil.test" onmouseover="alert(1)')).toBe(false)
  })
})
