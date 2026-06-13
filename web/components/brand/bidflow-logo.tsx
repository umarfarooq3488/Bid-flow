import { Layers } from 'lucide-react'
import { cn } from '@/lib/utils'

export function BidFlowLogo({
  className,
  showWordmark = true,
}: {
  className?: string
  showWordmark?: boolean
}) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <div className="flex size-9 items-center justify-center rounded-lg bg-[linear-gradient(135deg,#3b7bf6_0%,#6c4ff6_100%)] shadow-[0_0_24px_rgba(59,123,246,0.3)]">
        <Layers className="size-5 text-white" />
      </div>
      {showWordmark && (
        <span className="font-heading text-xl font-extrabold tracking-tight text-[#f0f4ff]">
          BidFlow
        </span>
      )}
    </div>
  )
}
