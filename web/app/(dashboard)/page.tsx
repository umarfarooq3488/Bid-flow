'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Database,
  FileText,
  Gauge,
  Layers,
  Loader2,
  TrendingUp,
} from 'lucide-react'
import { listTenders } from '@/lib/api'
import type { TenderSummary } from '@/lib/types'
import { formatDate } from '@/lib/format'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'

export default function DashboardPage() {
  const [tenders, setTenders] = useState<TenderSummary[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    listTenders()
      .then(setTenders)
      .catch(() => setTenders([]))
      .finally(() => setLoading(false))
  }, [])

  const total = tenders.length
  
  const scoredTenders = tenders.filter(t => t.win_score != null && typeof t.win_score === 'number')
  const avgWin = scoredTenders.length > 0
    ? Math.round(scoredTenders.reduce((acc, t) => acc + (t.win_score as number), 0) / scoredTenders.length)
    : 0

  const ready = tenders.filter(t => t.has_proposal).length
  const active = total

  const statCards = [
    { label: 'Total Tenders', value: total, icon: FileText },
    { label: 'Active Bids', value: active, icon: Layers },
    { label: 'Avg Win Score', value: avgWin ? `${avgWin}%` : '—', icon: Gauge },
    { label: 'Proposals Ready', value: ready || '—', icon: TrendingUp },
  ]

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <div>
        <h2 className="font-heading text-2xl font-bold tracking-tight">
          Welcome back
        </h2>
        <p className="text-sm text-muted-foreground">
          Here&apos;s an overview of your active bids and proposals.
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((s) => (
          <Card key={s.label} className="border-[#2a3a60] bg-[#1a2744]">
            <CardContent className="flex items-center justify-between gap-4 p-5">
              <div>
                <p className="text-sm text-muted-foreground">{s.label}</p>
                <p className="mt-1 font-mono text-3xl font-bold text-[#f0f4ff]">
                  {loading ? <Loader2 className="size-6 animate-spin" /> : s.value}
                </p>
              </div>
              <div className="flex size-11 items-center justify-center rounded-lg bg-[#3b7bf6]/10">
                <s.icon className="size-5 text-[#3b7bf6]" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Recent tenders */}
      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Recent Tenders</CardTitle>
          <Button render={<Link href="/tenders" />} variant="ghost" size="sm">
            View all
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="size-6 animate-spin text-[#3b7bf6]" />
            </div>
          ) : tenders.length === 0 ? (
            <p className="px-5 py-8 text-sm text-muted-foreground">
              No tenders yet.{' '}
              <Link href="/tenders" className="text-[#3b7bf6] underline">
                Upload your first tender
              </Link>{' '}
              to get started.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead className="sticky top-0">
                  <tr className="border-y border-[#2a3a60] text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="px-5 py-3 font-medium">Title</th>
                    <th className="px-5 py-3 font-medium">Issuing Org</th>
                    <th className="px-5 py-3 font-medium">Deadline</th>
                    <th className="px-5 py-3 font-medium">Domain</th>
                    <th className="px-5 py-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {tenders.map((t, i) => (
                    <tr
                      key={t.tender_id}
                      className={
                        i % 2 === 0 ? 'bg-[#1a2744]' : 'bg-[#1e2f52]/40'
                      }
                    >
                      <td className="max-w-[240px] px-5 py-3">
                        <span className="line-clamp-1 font-medium text-[#f0f4ff]">
                          {t.title || '—'}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">
                        {t.issuing_org || '—'}
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">
                        {formatDate(t.submission_deadline)}
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">
                        {t.domain || '—'}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          <Button
                            render={<Link href={`/tenders/${t.tender_id}`} />}
                            size="sm"
                            variant="outline"
                          >
                            Open
                          </Button>
                          <Button
                            render={<Link href={`/tenders/${t.tender_id}/proposal`} />}
                            size="sm"
                            variant="ghost"
                          >
                            Proposal
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Capability library status */}
      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardContent className="flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <div className="flex size-11 items-center justify-center rounded-lg bg-[#6c4ff6]/10">
              <Database className="size-5 text-[#6c4ff6]" />
            </div>
            <div>
              <p className="font-semibold text-[#f0f4ff]">
                Capability Library
              </p>
              <p className="text-sm text-muted-foreground">
                Upload past project portfolios to power compliance and proposals.
              </p>
            </div>
          </div>
          <Button render={<Link href="/capability-library" />} variant="outline">
            Manage Library
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
