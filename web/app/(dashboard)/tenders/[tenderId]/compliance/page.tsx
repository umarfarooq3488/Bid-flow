'use client'

import { use, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Download, Loader2, Play, Wand2 } from 'lucide-react'
import { toast } from 'sonner'
import { getTenderWorkspace, runComplianceCheck } from '@/lib/api'
import type { ComplianceItem, ComplianceResult, ExtractionResult, Requirement } from '@/lib/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'

type StatusFilter = 'ALL' | ComplianceItem['status']

const STATUS_BADGE: Record<ComplianceItem['status'], string> = {
  PASS: 'border-[#16a34a]/40 bg-[#16a34a]/15 text-[#76d99a]',
  PARTIAL: 'border-[#d4a017]/40 bg-[#d4a017]/15 text-[#e6c054]',
  FAIL: 'border-[#dc2626]/40 bg-[#dc2626]/15 text-[#f08a8a]',
}

const CATEGORY_BADGE: Record<Requirement['category'], string> = {
  technical: 'border-[#3b82f6]/40 bg-[#3b82f6]/15 text-[#93c5fd]',
  financial: 'border-[#16a34a]/40 bg-[#16a34a]/15 text-[#86efac]',
  legal: 'border-[#d97706]/40 bg-[#d97706]/15 text-[#fbbf24]',
  experience: 'border-[#8b5cf6]/40 bg-[#8b5cf6]/15 text-[#c4b5fd]',
  other: 'border-[#64748b]/40 bg-[#64748b]/15 text-[#cbd5e1]',
}

function EvidenceCell({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false)
  const isLong = text.length > 120
  return (
    <span className="text-[#cdd6ea]">
      {expanded || !isLong ? text : `${text.slice(0, 120)}...`}
      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="ml-1 text-xs font-medium text-[#7fa9f9] hover:underline"
        >
          {expanded ? 'Show less' : 'Show more'}
        </button>
      )}
    </span>
  )
}

function ConfidenceRing({ value }: { value: number }) {
  const percent = Math.round(value * 100)
  return (
    <div
      className="grid size-12 place-items-center rounded-full"
      style={{
        background: `conic-gradient(#3b7bf6 ${percent * 3.6}deg, #1e2f52 0deg)`,
      }}
      aria-label={`${percent}% confidence`}
    >
      <div className="grid size-9 place-items-center rounded-full bg-[#1a2744]">
        <span className="font-mono text-[11px] font-semibold text-[#f0f4ff]">
          {percent}%
        </span>
      </div>
    </div>
  )
}

function LoadingSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <Skeleton key={item} className="h-24 bg-[#1a2744]" />
        ))}
      </div>
      <Skeleton className="h-96 bg-[#1a2744]" />
    </div>
  )
}

function csvEscape(value: string): string {
  return `"${value.replaceAll('"', '""')}"`
}

export default function TenderCompliancePage({
  params,
}: {
  params: Promise<{ tenderId: string }>
}) {
  const { tenderId } = use(params)
  const [tender, setTender] = useState<ExtractionResult | null>(null)
  const [result, setResult] = useState<ComplianceResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)
  const [filter, setFilter] = useState<StatusFilter>('ALL')

  useEffect(() => {
    async function load() {
      try {
        const data = await getTenderWorkspace(tenderId)
        setTender(data.tender)
        setResult(data.compliance)
      } catch (err) {
        toast.error('Failed to load compliance page', {
          description: err instanceof Error ? err.message : undefined,
        })
      } finally {
        setLoading(false)
      }
    }
    void load()
  }, [tenderId])

  const categoryById = useMemo(() => {
    const map = new Map<string, Requirement['category']>()
    tender?.mandatory_requirements.forEach((requirement) => {
      map.set(requirement.id, requirement.category)
    })
    return map
  }, [tender])

  const visibleItems = useMemo(() => {
    if (!result) return []
    return filter === 'ALL'
      ? result.items
      : result.items.filter((item) => item.status === filter)
  }, [filter, result])

  const total = result?.items.length ?? tender?.mandatory_requirements.length ?? 0
  const pass = result?.pass_count ?? 0
  const partial = result?.partial_count ?? 0
  const fail = result?.fail_count ?? 0
  const compliancePercent =
    total > 0 ? Math.round(((pass + partial * 0.5) / total) * 100) : 0

  async function runCheck(force = false) {
    setRunning(true)
    try {
      setResult(await runComplianceCheck(tenderId, force))
      toast.success('Compliance check complete')
    } catch (err) {
      toast.error('Compliance check failed', {
        description: err instanceof Error ? err.message : undefined,
      })
    } finally {
      setRunning(false)
    }
  }

  function exportCsv() {
    const headers = ['Req ID', 'Category', 'Requirement', 'Status', 'Evidence', 'Confidence']
    const rows = visibleItems.map((item) => {
      const category = categoryById.get(item.requirement_id) ?? 'other'
      return [
        item.requirement_id,
        category,
        item.requirement_text,
        item.status,
        item.evidence,
        `${Math.round(item.confidence * 100)}%`,
      ]
    })
    const csv = [headers, ...rows]
      .map((row) => row.map((value) => csvEscape(String(value))).join(','))
      .join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `compliance-${tenderId}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  if (loading) {
    return <LoadingSkeleton />
  }

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="space-y-3">
          <Button
            render={<Link href={`/tenders/${tenderId}`} />}
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
          >
            <ArrowLeft data-icon="inline-start" />
            Back to Tender
          </Button>
          <div>
            <h2 className="font-heading text-2xl font-bold tracking-tight text-[#f0f4ff]">
              Compliance Check - {tender?.title ?? 'Tender'}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {result ? `Checked ${total} mandatory requirements.` : 'Run the check to evaluate all mandatory requirements.'}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          {result && (
            <>
              <Button variant="outline" onClick={exportCsv}>
                <Download data-icon="inline-start" />
                Export CSV
              </Button>
              <Button
                render={<Link href={`/tenders/${tenderId}/proposal`} />}
                className="bg-[#3b7bf6] text-white hover:bg-[#2f67d8]"
              >
                <Wand2 data-icon="inline-start" />
                Generate Proposal
              </Button>
            </>
          )}
          <Button onClick={() => runCheck(Boolean(result))} disabled={running}>
            {running ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Play data-icon="inline-start" />}
            {result ? 'Re-run' : 'Run Compliance Check'}
          </Button>
        </div>
      </div>

      {running ? (
        <LoadingSkeleton />
      ) : !result ? (
        <Card className="border-[#2a3a60] bg-[#1a2744]">
          <CardContent className="flex min-h-80 flex-col items-center justify-center gap-4 p-10 text-center">
            <div className="grid size-16 place-items-center rounded-full bg-[#1e2f52]">
              <Play className="size-7 text-[#7fa9f9]" />
            </div>
            <div>
              <p className="font-medium text-[#f0f4ff]">Compliance has not been run yet</p>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                Start a RAG check against the capability library and cache the result for this tender.
              </p>
            </div>
            <Button onClick={() => runCheck(false)}>
              <Play data-icon="inline-start" />
              Run Compliance Check
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-4">
            {[
              ['PASS', pass, 'bg-[#16a34a]/15 text-[#86efac]'],
              ['PARTIAL', partial, 'bg-[#d4a017]/15 text-[#fbbf24]'],
              ['FAIL', fail, 'bg-[#dc2626]/15 text-[#fca5a5]'],
            ].map(([label, value, className]) => (
              <Card key={label} className="border-[#2a3a60] bg-[#1a2744]">
                <CardContent className={cn('p-5', className as string)}>
                  <p className="text-sm font-medium">{label}</p>
                  <p className="mt-1 font-mono text-3xl font-bold">{value}</p>
                </CardContent>
              </Card>
            ))}
            <Card className="border-[#2a3a60] bg-[#1a2744]">
              <CardContent className="flex h-full items-center justify-between gap-3 p-5">
                <div>
                  <p className="text-sm text-muted-foreground">Compliance</p>
                  <p className="mt-1 font-mono text-3xl font-bold text-[#f0f4ff]">
                    {compliancePercent}%
                  </p>
                </div>
                <Badge className="bg-[#3b7bf6] text-white">{total} total</Badge>
              </CardContent>
            </Card>
          </div>

          <Card className="border-[#2a3a60] bg-[#1a2744]">
            <CardHeader className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <CardTitle className="text-base">Requirement Checklist</CardTitle>
              <Tabs value={filter} onValueChange={(value) => setFilter(value as StatusFilter)}>
                <TabsList>
                  {(['ALL', 'PASS', 'PARTIAL', 'FAIL'] as StatusFilter[]).map((status) => (
                    <TabsTrigger key={status} value={status}>
                      {status === 'ALL' ? 'All' : status}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="border-[#2a3a60] hover:bg-transparent">
                    <TableHead className="px-4">Req ID</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Requirement</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Evidence</TableHead>
                    <TableHead>Confidence</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleItems.map((item) => {
                    const category = categoryById.get(item.requirement_id) ?? 'other'
                    return (
                      <TableRow key={item.requirement_id} className="border-[#2a3a60]">
                        <TableCell className="px-4 font-mono text-xs text-[#7fa9f9]">
                          {item.requirement_id}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={CATEGORY_BADGE[category]}>
                            {category}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[320px] whitespace-normal text-[#cdd6ea]">
                          {item.requirement_text}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={STATUS_BADGE[item.status]}>
                            {item.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[360px] whitespace-normal">
                          <EvidenceCell text={item.evidence} />
                        </TableCell>
                        <TableCell>
                          <ConfidenceRing value={item.confidence} />
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
