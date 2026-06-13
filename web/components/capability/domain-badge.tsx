import { DEFAULT_DOMAIN_COLOR, DOMAIN_COLORS } from '@/lib/domain-colors'
import { cn } from '@/lib/utils'

interface DomainBadgeProps {
  domain?: string
}

export function DomainBadge({ domain }: DomainBadgeProps) {
  const label = domain || 'Unknown'

  return (
    <span
      className={cn(
        'inline-flex max-w-[150px] items-center rounded-full border px-2.5 py-1 text-xs font-medium',
        DOMAIN_COLORS[label] || DEFAULT_DOMAIN_COLOR,
      )}
    >
      <span className="truncate">{label}</span>
    </span>
  )
}
