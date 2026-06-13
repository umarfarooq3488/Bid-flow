'use client'

import { use, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  getTenderWorkspace,
  runComplianceCheck,
  runScoring,
  waitForTenderExtraction,
} from '@/lib/api'
import type {
  ExtractionResult,
  ComplianceReport,
  WinScore,
} from '@/lib/types'
import { formatDate } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ExtractionTab } from '@/components/tenders/tabs/extraction-tab'
import { ComplianceTab } from '@/components/tenders/tabs/compliance-tab'
import { ScoreTab } from '@/components/tenders/tabs/score-tab'

export default function TenderWorkspacePage({
  params,
}: {
  params: Promise<{ tenderId: string }>
}) {
  const { tenderId } = use(params)

  const [extraction, setExtraction] = useState<ExtractionResult | null>(null)
  const [compliance, setCompliance] = useState<ComplianceReport | null>(null)
  const [score, setScore] = useState<WinScore | null>(null)
  const [loading, setLoading] = useState(true)
  const [extracting, setExtracting] = useState(false)
  const [tab, setTab] = useState('extraction')

  async function getTender(id: string): Promise<ExtractionResult> {
    const data = await getTenderWorkspace(id)
    setCompliance(data.compliance)
    setScore(data.score)
    return data.tender
  }

  async function getComplianceReport(_id?: string): Promise<ComplianceReport> {
    throw new Error('Compliance is loaded with the workspace payload')
  }

  async function getWinScore(_id?: string): Promise<WinScore> {
    throw new Error('Score is loaded with the workspace payload')
  }

  // Load tender extraction on mount
  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        const data = await getTender(tenderId)
        if (cancelled) return
        setExtraction(data)

        if (data.status === 'processing') {
          setExtracting(true)
          try {
            const ready = await waitForTenderExtraction(tenderId)
            if (cancelled) return
            setExtraction(ready)
            toast.success('Requirements extracted')
          } catch (err) {
            if (!cancelled) {
              toast.error('Extraction failed', {
                description: err instanceof Error ? err.message : undefined,
              })
            }
          } finally {
            if (!cancelled) setExtracting(false)
          }
        }

        // Try loading cached compliance & score non-blocking
        try {
          const comp = await getComplianceReport(tenderId)
          if (!cancelled) setCompliance(comp)
        } catch {
          // not yet run — ignore
        }
        try {
          const sc = await getWinScore(tenderId)
          if (!cancelled) setScore(sc)
        } catch {
          // not yet run — ignore
        }
      } catch (err) {
        if (!cancelled) {
          toast.error('Failed to load tender', {
            description: err instanceof Error ? err.message : undefined,
          })
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [tenderId])

  async function runCompliance(force = false) {
    try {
      const result = await runComplianceCheck(tenderId, force)
      setCompliance(result)
      toast.success('Compliance check complete')
    } catch (err) {
      toast.error('Compliance check failed', {
        description: err instanceof Error ? err.message : undefined,
      })
    }
  }

  async function handleRunScore() {
    try {
      const result = await runScoring(tenderId)
      setScore(result)
      toast.success('Bid scored')
    } catch (err) {
      toast.error('Scoring failed', {
        description: err instanceof Error ? err.message : undefined,
      })
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
        <Loader2 className="size-8 animate-spin text-[#3b7bf6]" />
        <p className="text-sm text-muted-foreground">
          {extracting ? 'Extracting requirements…' : 'Loading tender…'}
        </p>
      </div>
    )
  }

  if (!extraction) {
    return (
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <Button
          render={<Link href="/tenders" />}
          variant="ghost"
          size="sm"
          className="w-fit text-muted-foreground"
        >
          <ArrowLeft data-icon="inline-start" />
          Back to Tenders
        </Button>
        <p className="text-sm text-muted-foreground">Tender not found.</p>
      </div>
    )
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <Button
          render={<Link href="/tenders" />}
          variant="ghost"
          size="sm"
          className="w-fit text-muted-foreground"
        >
          <ArrowLeft data-icon="inline-start" />
          Back to Tenders
        </Button>

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-heading text-2xl font-bold tracking-tight text-[#f0f4ff]">
              {extraction.title}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {extraction.issuing_org && (
              <Badge variant="outline" className="border-[#2a3a60]">
                {extraction.issuing_org}
              </Badge>
            )}
            {extraction.submission_deadline && (
              <Badge variant="outline" className="border-[#2a3a60]">
                Due {formatDate(extraction.submission_deadline)}
              </Badge>
            )}
            {extraction.domain && (
              <Badge variant="outline" className="border-[#2a3a60]">
                {extraction.domain}
              </Badge>
            )}
            {extracting && (
              <Badge variant="outline" className="border-[#2a3a60] text-[#94a3b8]">
                <Loader2 className="mr-1 size-3 animate-spin" />
                Extracting…
              </Badge>
            )}
          </div>
        </div>

        {/* Action buttons — sticky action bar per spec */}
        <div className="sticky bottom-4 z-10 flex flex-wrap gap-2 rounded-xl border border-[#2a3a60] bg-[#1a2744]/90 p-3 shadow-lg backdrop-blur">
          <Button
            variant="outline"
            className="border-[#2a3a60]"
            render={<Link href={`/tenders/${tenderId}/compliance`} />}
          >
            Run Compliance Check
          </Button>
          <Button
            variant="outline"
            className="border-[#2a3a60]"
            render={<Link href={`/tenders/${tenderId}/score`} />}
          >
            Check Win Score
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="extraction">Extraction</TabsTrigger>
          <TabsTrigger value="compliance">Compliance</TabsTrigger>
          <TabsTrigger value="score">Win Score</TabsTrigger>
        </TabsList>

        <TabsContent value="extraction" className="mt-6">
          <ExtractionTab extraction={extraction} />
        </TabsContent>

        <TabsContent value="compliance" className="mt-6">
          <ComplianceTab report={compliance} onRun={runCompliance} />
        </TabsContent>

        <TabsContent value="score" className="mt-6">
          <ScoreTab score={score} onRun={handleRunScore} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
