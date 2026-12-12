import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { CreatorCredit } from './CreatorCredit'
import { CREATOR_NAME, CREATOR_URL } from '@/data/creator'

describe('CreatorCredit', () => {
  it('links to the official website with safe external-link attributes', () => {
    render(<CreatorCredit />)
    const link = screen.getByRole('link', { name: CREATOR_NAME })
    expect(link).toHaveAttribute('href', CREATOR_URL)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('supports the shorter footer wording', () => {
    render(<CreatorCredit short />)
    expect(screen.getByText(/A/)).toBeDefined()
    expect(screen.getByRole('link', { name: CREATOR_NAME })).toBeDefined()
  })
})
