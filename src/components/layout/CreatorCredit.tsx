import { CREATOR_CREDIT, CREATOR_NAME, CREATOR_URL, isSafeCreatorUrl } from '@/data/creator'

export interface CreatorCreditProps {
  /** Extra classes on the wrapping span. */
  className?: string
  /** Use the shorter "A Jayvik Labs project" wording. */
  short?: boolean
}

/**
 * Consistent attribution to the team that builds TOOLZEN.
 * The external link is always noopener/noreferrer and never inherits the
 * app router.
 */
export function CreatorCredit({ className = '', short = false }: CreatorCreditProps) {
  const safe = isSafeCreatorUrl()
  const label = short ? `A ${CREATOR_NAME} project` : CREATOR_CREDIT
  const [before, after = ''] = label.split(CREATOR_NAME)

  return (
    <span className={className}>
      {safe ? (
        <>
          {before}
          <a
            href={CREATOR_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-brand hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            {CREATOR_NAME}
          </a>
          {after}
        </>
      ) : (
        label
      )}
    </span>
  )
}

export default CreatorCredit
