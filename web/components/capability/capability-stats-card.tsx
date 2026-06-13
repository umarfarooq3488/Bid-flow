import type { LucideIcon } from 'lucide-react'

interface CapabilityStatsCardProps {
  label: string
  value: string | number
  icon: LucideIcon
}

export function CapabilityStatsCard({
  label,
  value,
  icon: Icon,
}: CapabilityStatsCardProps) {
  return (
    <div className="rounded-xl border border-[#2A3A60] bg-[#1E2F52] p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-[#94a3b8]">{label}</p>
        <div className="flex size-9 items-center justify-center rounded-lg bg-[#3B7BF6]/10 text-[#3B7BF6]">
          <Icon className="size-4" />
        </div>
      </div>
      <p className="mt-3 truncate text-2xl font-semibold text-[#f0f4ff]">
        {value}
      </p>
    </div>
  )
}
