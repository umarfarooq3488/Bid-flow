import { cn } from '@/lib/utils'
import type { Tender } from '@/lib/types'

const STATUS_CONFIG: Record<
  Tender['status'],
  { label: string; dot: string; text: string; bg: string }
> = {
  processing: {
    label: 'Processing',
    dot: 'bg-[#94a3b8]',
    text: 'text-[#94a3b8]',
    bg: 'bg-[#94a3b8]/10',
  },
  extracted: {
    label: 'Extracted',
    dot: 'bg-[#3b7bf6]',
    text: 'text-[#3b7bf6]',
    bg: 'bg-[#3b7bf6]/10',
  },
  scored: {
    label: 'Scored',
    dot: 'bg-[#f59e0b]',
    text: 'text-[#f59e0b]',
    bg: 'bg-[#f59e0b]/10',
  },
  proposal_ready: {
    label: 'Proposal Ready',
    dot: 'bg-[#22c55e]',
    text: 'text-[#22c55e]',
    bg: 'bg-[#22c55e]/10',
  },
}

export function TenderStatusBadge({
  status,
  className,
}: {
  status: Tender['status']
  className?: string
}) {
  const cfg = STATUS_CONFIG[status]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
        cfg.bg,
        cfg.text,
        className,
      )}
    >
      <span className={cn('size-1.5 rounded-full', cfg.dot)} />
      {cfg.label}
    </span>
  )
}

export function WinScorePill({
  score,
  className,
}: {
  score: number | undefined
  className?: string
}) {
  if (score === undefined) {
    return <span className="font-mono text-sm text-muted-foreground">—</span>
  }
  const color =
    score > 70
      ? 'text-[#22c55e] bg-[#22c55e]/10'
      : score >= 50
        ? 'text-[#f59e0b] bg-[#f59e0b]/10'
        : 'text-[#ef4444] bg-[#ef4444]/10'
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-1 font-mono text-sm font-semibold',
        color,
        className,
      )}
    >
      {score}
    </span>
  )
}
