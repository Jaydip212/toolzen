/** Deterministic casing styles for the Text Case Style Previewer. */

export interface CaseStyle {
  id: string
  label: string
  apply: (text: string) => string
}

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean)

export function titleCase(text: string): string {
  return words(text)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ')
}

export function sentenceCase(text: string): string {
  const value = text.trim().toLowerCase()
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export function camelCase(text: string): string {
  const parts = words(text).map((word) => word.toLowerCase())
  return parts.map((word, index) => (index === 0 ? word : word.charAt(0).toUpperCase() + word.slice(1))).join('')
}

export function snakeCase(text: string): string {
  return words(text).map((word) => word.toLowerCase()).join('_')
}

export function kebabCase(text: string): string {
  return words(text).map((word) => word.toLowerCase()).join('-')
}

export function alternatingCase(text: string): string {
  return [...text].map((char, index) => (index % 2 === 0 ? char.toUpperCase() : char.toLowerCase())).join('')
}

export const CASE_STYLES: CaseStyle[] = [
  { id: 'upper', label: 'UPPERCASE', apply: (text) => text.toUpperCase() },
  { id: 'lower', label: 'lowercase', apply: (text) => text.toLowerCase() },
  { id: 'title', label: 'Title Case', apply: titleCase },
  { id: 'sentence', label: 'Sentence case', apply: sentenceCase },
  { id: 'capital', label: 'Capitalized Words', apply: (text) => words(text).map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ') },
  { id: 'camel', label: 'camelCase', apply: camelCase },
  { id: 'snake', label: 'snake_case', apply: snakeCase },
  { id: 'kebab', label: 'kebab-case', apply: kebabCase },
  { id: 'alternating', label: 'AlTeRnAtInG', apply: alternatingCase },
]
