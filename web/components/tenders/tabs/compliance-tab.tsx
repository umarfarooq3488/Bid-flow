'use client'

import { useState } from 'react'
import { Loader2, ArrowUpDown } from 'lucide-react'
import type { ComplianceItem, ComplianceReport } from '@/lib/types'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'

const STATUS_STYLES: Record<ComplianceItem['status'], string> = {
  PASS: 'border-[#16a34a]/40 bg-[#16a34a]/15 text-[#5fd089]',
  FAIL: 'border-[#dc2626]/40 bg-[#dc2626]/15 text-[#f08a8a]',
  PARTIAL: 'border-[#d4a017]/40 bg-[#d4a017]/15 text-[#e6c054]',
}

function StatusPill({ status }: { status: ComplianceItem['status'] }) {
  return (
    <span
      className={cn(
        'inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        STATUS_STYLES[status],
      )}
    >
      {status}
    </span>
  )
}

function PassRateCircle({ rate }: { rate: number }) {
  const color =
    rate > 80 ? '#16a34a' : rate >= 60 ? '#d4a017' : '#dc2626'
  const r = 42
  const circ = 2 * Math.PI * r
  const offset = circ - (rate / 100) * circ
  return (
    <div className="relative flex size-28 items-center justify-center">
      <svg className="size-28 -rotate-90" viewBox="0 0 100 100">
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="#1e2f52"
          strokeWidth="8"
        />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="absolute font-mono text-2xl font-bold text-[#f0f4ff]">
        {rate}%
      </span>
    </div>
  )
}

function EvidenceCell({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  const long = text.length > 100
  return (
    <span className="text-[#cdd6ea]">
      {open || !long ? text : `${text.slice(0, 100)}…`}
      {long && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="ml-1 text-xs font-medium text-[#3b7bf6] hover:underline"
        >
          {open ? 'Show less' : 'Show more'}
        </button>
      )}
    </span>
  )
}

const STATUS_ORDER = { FAIL: 0, PARTIAL: 1, PASS: 2 }

export function ComplianceTab({
  report,
  onRun,
}: {
  report: ComplianceReport | null
  onRun: (force?: boolean) => Promise<void>
}) {
  const [running, setRunning] = useState(false)
  const [filter, setFilter] = useState<string>('all')
  const [sortBy, setSortBy] = useState<'status' | 'confidence'>('status')

  async function handleRun(force = false) {
    setRunning(true)
    try {
      await onRun(force)
    } finally {
      setRunning(false)
    }
  }

  if (running) {
    return (
      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardContent className="flex flex-col items-center gap-4 p-12 text-center">
          <Loader2 className="size-8 animate-spin text-[#3b7bf6]" />
          <p className="font-medium text-[#f0f4ff]">
            Running compliance check…
          </p>
          <p className="text-sm text-muted-foreground">
            Matching requirements against your capability library. This can
            take up to 30 seconds.
          </p>
          <Progress value={66} className="mt-2 w-64" />
        </CardContent>
      </Card>
    )
  }

  if (!report) {
    return (
      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardContent className="flex flex-col items-center gap-4 p-12 text-center">
          <p className="font-medium text-[#f0f4ff]">
            No compliance report yet
          </p>
          <p className="max-w-md text-sm text-muted-foreground">
            Run a compliance check to evaluate each mandatory requirement
            against your capability documents.
          </p>
          <Button onClick={() => handleRun(false)}>Run Compliance Check</Button>
        </CardContent>
      </Card>
    )
  }

  const total = report.items.length
  const passed = report.pass_count
  const partial = report.partial_count
  const failed = report.fail_count
  const passRate = total > 0 ? Math.round(((passed + partial * 0.5) / total) * 100) : 0
  const stats = [
    { label: 'Total Requirements', value: total, tint: 'bg-[#1e2f52]' },
    { label: 'Passed', value: passed, tint: 'bg-[#16a34a]/15' },
    { label: 'Partial', value: partial, tint: 'bg-[#d4a017]/15' },
    { label: 'Failed', value: failed, tint: 'bg-[#dc2626]/15' },
  ]

  let items = [...report.items]
  if (filter !== 'all') items = items.filter((i) => i.status === filter)
  items.sort((a, b) =>
    sortBy === 'status'
      ? STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
      : b.confidence - a.confidence,
  )

  return (
    <div className="flex flex-col gap-6">
      {/* Summary row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        {stats.map((s) => (
          <Card key={s.label} className="border-[#2a3a60] bg-[#1a2744]">
            <CardContent className={cn('rounded-lg p-5', s.tint)}>
              <p className="text-sm text-muted-foreground">{s.label}</p>
              <p className="mt-1 font-mono text-3xl font-bold text-[#f0f4ff]">
                {s.value}
              </p>
            </CardContent>
          </Card>
        ))}
        <Card className="border-[#2a3a60] bg-[#1a2744]">
          <CardContent className="flex flex-col items-center justify-center gap-1 p-3">
            <PassRateCircle rate={passRate} />
            <p className="text-xs text-muted-foreground">Pass Rate</p>
          </CardContent>
        </Card>
      </div>

      {/* Table card */}
      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-base">Requirement Compliance</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            {['all', 'PASS', 'PARTIAL', 'FAIL'].map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  filter === f
                    ? 'border-[#3b7bf6] bg-[#3b7bf6] text-white'
                    : 'border-[#2a3a60] bg-[#1e2f52] text-muted-foreground hover:text-[#f0f4ff]',
                )}
              >
                {f === 'all' ? 'All' : f}
              </button>
            ))}
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setSortBy((s) => (s === 'status' ? 'confidence' : 'status'))
              }
            >
              <ArrowUpDown data-icon="inline-start" />
              Sort: {sortBy === 'status' ? 'Status' : 'Confidence'}
            </Button>
            <Button variant="outline" size="sm" onClick={() => handleRun(true)}>
              Re-run
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-y border-[#2a3a60] text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Req ID</th>
                  <th className="px-4 py-3 font-medium">Requirement</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Confidence</th>
                  <th className="px-4 py-3 font-medium">Evidence</th>
                  <th className="px-4 py-3 font-medium">Source</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, i) => (
                  <tr
                    key={item.requirement_id}
                    className={i % 2 === 0 ? 'bg-[#1a2744]' : 'bg-[#1e2f52]/40'}
                  >
                    <td className="px-4 py-3 font-mono text-xs text-[#7fa9f9]">
                      {item.requirement_id}
                    </td>
                    <td className="max-w-[220px] px-4 py-3 text-[#cdd6ea]">
                      {item.requirement_text}
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill status={item.status} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[#1e2f52]">
                          <div
                            className="h-full rounded-full bg-[#3b7bf6]"
                            style={{ width: `${Math.round(item.confidence * 100)}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs text-muted-foreground">
                          {Math.round(item.confidence * 100)}%
                        </span>
                      </div>
                    </td>
                    <td className="max-w-[280px] px-4 py-3">
                      <EvidenceCell text={item.evidence} />
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {item.source_doc || 'Not cited'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
