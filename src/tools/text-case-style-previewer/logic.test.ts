import { describe, expect, it } from 'vitest'

import { alternatingCase, camelCase, CASE_STYLES, kebabCase, sentenceCase, snakeCase, titleCase } from './logic'

describe('text case styles', () => {
  it('applies each case rule', () => {
    expect(titleCase('hello WORLD again')).toBe('Hello World Again')
    expect(sentenceCase('HELLO WORLD')).toBe('Hello world')
    expect(camelCase('hello world again')).toBe('helloWorldAgain')
    expect(snakeCase('Hello World')).toBe('hello_world')
    expect(kebabCase('Hello World')).toBe('hello-world')
    expect(alternatingCase('ab')).toBe('Ab')
  })

  it('offers nine deterministic styles', () => {
    expect(CASE_STYLES).toHaveLength(9)
    for (const style of CASE_STYLES) expect(typeof style.apply('test text')).toBe('string')
  })
})
