'use client'

import { use, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Loader2, RefreshCw, Wand2 } from 'lucide-react'
import { toast } from 'sonner'
import { getTenderWorkspace, runScoring } from '@/lib/api'
import type { ExtractionResult, WinScore } from '@/lib/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'

const FACTOR_LABELS: Record<keyof WinScore['factors'], string> = {
  mandatory_requirements_met: 'Mandatory Requirements Met',
  budget_alignment: 'Budget Alignment',
  domain_win_rate: 'Domain Win Rate',
  deadline_feasibility: 'Deadline Feasibility',
  capability_coverage: 'Capability Coverage',
}

function scoreColor(score: number): string {
  if (score >= 70) return '#16a34a'
  if (score >= 40) return '#d97706'
  return '#dc2626'
}

function ScoreGauge({ score, spinning = false }: { score: number; spinning?: boolean }) {
  const radius = 72
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (Math.max(0, Math.min(100, score)) / 100) * circumference
  const color = scoreColor(score)

  return (
    <div className="relative grid size-56 place-items-center">
      <svg
        className={cn('size-56 -rotate-90', spinning && 'animate-spin')}
        viewBox="0 0 180 180"
        aria-label={`Overall score ${Math.round(score)} out of 100`}
      >
        <circle
          cx="90"
          cy="90"
          r={radius}
          fill="none"
          stroke="#1e2f52"
          strokeWidth="14"
        />
        <circle
          cx="90"
          cy="90"
          r={radius}
          fill="none"
          stroke={spinning ? '#3b7bf6' : color}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={spinning ? circumference * 0.68 : offset}
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        {spinning ? (
          <Loader2 className="size-8 animate-spin text-[#7fa9f9]" />
        ) : (
          <>
            <span className="font-mono text-5xl font-bold text-[#f0f4ff]">
              {Math.round(score)}
            </span>
            <span className="text-xs uppercase text-muted-foreground">out of 100</span>
          </>
        )}
      </div>
    </div>
  )
}

function FactorRows({ score }: { score: WinScore }) {
  const [mounted, setMounted] = useState(false)
  const factors = Object.entries(score.factors) as [keyof WinScore['factors'], number][]

  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <div className="space-y-4">
      {factors.map(([key, value]) => (
        <div key={key} className="grid gap-2 md:grid-cols-[220px_1fr_60px] md:items-center">
          <p className="text-sm font-medium text-[#cdd6ea]">{FACTOR_LABELS[key]}</p>
          <div className="h-3 overflow-hidden rounded-full bg-[#10182e]">
            <div
              className="h-full rounded-full transition-[width] duration-700 ease-out"
              style={{
                width: mounted ? `${Math.max(0, Math.min(100, value))}%` : '0%',
                backgroundColor: scoreColor(value),
              }}
            />
          </div>
          <p className="font-mono text-sm font-semibold text-[#f0f4ff]">
            {Math.round(value)}
          </p>
        </div>
      ))}
    </div>
  )
}

export default function TenderScorePage({
  params,
}: {
  params: Promise<{ tenderId: string }>
}) {
  const { tenderId } = use(params)
  const [tender, setTender] = useState<ExtractionResult | null>(null)
  const [score, setScore] = useState<WinScore | null>(null)
  const [loading, setLoading] = useState(true)
  const [scoring, setScoring] = useState(false)

  useEffect(() => {
    async function load() {
      try {
        const data = await getTenderWorkspace(tenderId)
        setTender(data.tender)
        if (data.score) {
          setScore(data.score)
        } else {
          setScoring(true)
          setScore(await runScoring(tenderId))
          toast.success('Win score calculated')
        }
      } catch (err) {
        toast.error('Failed to load win score', {
          description: err instanceof Error ? err.message : undefined,
        })
      } finally {
        setLoading(false)
        setScoring(false)
      }
    }
    void load()
  }, [tenderId])

  const scoredAt = useMemo(() => {
    if (!score?.scored_at) return ''
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(score.scored_at))
  }, [score?.scored_at])

  async function rescore() {
    setScoring(true)
    try {
      setScore(await runScoring(tenderId, true))
      toast.success('Bid re-scored')
    } catch (err) {
      toast.error('Re-score failed', {
        description: err instanceof Error ? err.message : undefined,
      })
    } finally {
      setScoring(false)
      setLoading(false)
    }
  }

  if (loading || scoring || !score) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-4xl flex-col items-center justify-center gap-5 text-center">
        <ScoreGauge score={72} spinning />
        <div>
          <p className="text-lg font-semibold text-[#f0f4ff]">
            Calculating win probability...
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Evaluating compliance, budget fit, domain history, deadline, and capability coverage.
          </p>
        </div>
      </div>
    )
  }

  const isGo = score.decision === 'GO'

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 pb-20">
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
              Win Probability - {tender?.title ?? 'Tender'}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              GO / NO-GO score based on F3 extraction, F4 compliance, and bid history.
            </p>
          </div>
        </div>
      </div>

      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardContent className="flex flex-col items-center gap-5 p-8 text-center">
          <ScoreGauge score={score.overall_score} />
          <div className="space-y-2">
            <Badge
              className={cn(
                'h-8 px-4 text-sm font-bold text-white',
                isGo ? 'bg-[#16a34a]' : 'bg-[#dc2626]',
              )}
            >
              {score.decision}
            </Badge>
            <p className="text-sm text-muted-foreground">Scored {scoredAt}</p>
          </div>
        </CardContent>
      </Card>

      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardHeader>
          <CardTitle className="text-base">Factors Breakdown</CardTitle>
        </CardHeader>
        <CardContent>
          <FactorRows score={score} />
        </CardContent>
      </Card>

      <Card className="border-l-4 border-l-[#3b7bf6] border-y-[#2a3a60] border-r-[#2a3a60] bg-[#1a2744]">
        <CardHeader>
          <CardTitle className="text-base">Strategic Assessment</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm leading-7 text-[#cdd6ea]">{score.reasoning}</p>
        </CardContent>
      </Card>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[#2a3a60] bg-[#10182e]/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-end gap-2">
          <Button
            render={<Link href={`/tenders/${tenderId}/proposal`} />}
            className="bg-[#3b7bf6] text-white hover:bg-[#2f67d8]"
          >
            <Wand2 data-icon="inline-start" />
            Generate Proposal
          </Button>
          <Button variant="ghost" onClick={rescore} disabled={scoring}>
            <RefreshCw data-icon="inline-start" className={cn(scoring && 'animate-spin')} />
            Re-score
          </Button>
        </div>
      </div>
    </div>
  )
}
