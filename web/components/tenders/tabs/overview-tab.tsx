'use client'

import { CheckCircle2, Circle } from 'lucide-react'
import type { Tender, TenderExtraction } from '@/lib/types'
import { formatDate } from '@/lib/format'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

const STEPS = [
  'Uploaded',
  'Extracted',
  'Compliance Checked',
  'Scored',
  'Proposal Ready',
] as const

function statusToStep(status: Tender['status']): number {
  switch (status) {
    case 'processing':
      return 1
    case 'extracted':
      return 2
    case 'scored':
      return 4
    case 'proposal_ready':
      return 5
    default:
      return 1
  }
}

export function OverviewTab({
  tender,
  extraction,
  hasCompliance,
}: {
  tender: Tender
  extraction: TenderExtraction | null
  hasCompliance: boolean
}) {
  if (!extraction) {
    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Card key={i} className="border-[#2a3a60] bg-[#1a2744]">
            <CardHeader>
              <Skeleton className="h-5 w-40" />
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
            </CardContent>
          </Card>
        ))}
      </div>
    )
  }

  let completed = statusToStep(tender.status)
  if (hasCompliance && completed < 3) completed = 3

  const details: [string, string][] = [
    ['Issuing Org', extraction.issuing_org],
    ['Deadline', formatDate(extraction.submission_deadline)],
    ...(extraction.budget_min != null || extraction.budget_max != null
      ? [
          [
            'Budget Range',
            [
              extraction.currency,
              extraction.budget_min?.toLocaleString() ?? '?',
              '–',
              extraction.budget_max?.toLocaleString() ?? '?',
            ]
              .filter(Boolean)
              .join(' '),
          ] as [string, string],
        ]
      : []),
    ['Domain', extraction.domain],
    ...(extraction.currency ? [['Currency', extraction.currency] as [string, string]] : []),
  ]

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {/* Left: details */}
      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardHeader>
          <CardTitle className="text-base">Tender Details</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Title
            </p>
            <p className="mt-1 font-medium text-[#f0f4ff]">
              {extraction.title}
            </p>
          </div>
          {details.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-4">
              <span className="text-sm text-muted-foreground">{label}</span>
              <span className="text-right text-sm font-medium text-[#f0f4ff]">
                {value}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Middle: pipeline */}
      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardHeader>
          <CardTitle className="text-base">Status Pipeline</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="flex flex-col">
            {STEPS.map((step, i) => {
              const done = i < completed
              const isLast = i === STEPS.length - 1
              return (
                <li key={step} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    {done ? (
                      <CheckCircle2 className="size-5 text-[#16a34a]" />
                    ) : (
                      <Circle className="size-5 text-[#3a4a70]" />
                    )}
                    {!isLast && (
                      <span
                        className={cn(
                          'my-1 w-px flex-1',
                          done ? 'bg-[#16a34a]' : 'bg-[#2a3a60]',
                        )}
                      />
                    )}
                  </div>
                  <span
                    className={cn(
                      'pb-6 text-sm',
                      done
                        ? 'font-medium text-[#f0f4ff]'
                        : 'text-muted-foreground',
                    )}
                  >
                    {step}
                  </span>
                </li>
              )
            })}
          </ol>
        </CardContent>
      </Card>

      {/* Right: SLA + KPIs */}
      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardHeader>
          <CardTitle className="text-base">SLA &amp; KPIs</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div>
            <p className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">
              SLA Requirements
            </p>
            <ul className="flex flex-col gap-2">
              {extraction.sla_requirements.map((sla) => (
                <li
                  key={sla}
                  className="flex gap-2 text-sm text-[#cdd6ea]"
                >
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[#3b7bf6]" />
                  {sla}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">
              KPIs
            </p>
            <ul className="flex flex-col gap-2">
              {extraction.kpis.map((kpi) => (
                <li key={kpi} className="flex gap-2 text-sm text-[#cdd6ea]">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[#6c4ff6]" />
                  {kpi}
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
