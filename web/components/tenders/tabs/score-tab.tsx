'use client'

import { useState } from 'react'
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react'
import type { WinScore } from '@/lib/types'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

function scoreColor(score: number): string {
  if (score >= 70) return '#16a34a'
  if (score >= 50) return '#d4a017'
  return '#dc2626'
}

function ScoreGauge({ score }: { score: number }) {
  const color = scoreColor(score)
  const r = 90
  // Semicircle gauge: 180deg arc.
  const circ = Math.PI * r
  const offset = circ - (score / 100) * circ
  return (
    <div className="relative flex flex-col items-center">
      <svg width="220" height="130" viewBox="0 0 220 130">
        <path
          d="M 20 120 A 90 90 0 0 1 200 120"
          fill="none"
          stroke="#1e2f52"
          strokeWidth="16"
          strokeLinecap="round"
        />
        <path
          d="M 20 120 A 90 90 0 0 1 200 120"
          fill="none"
          stroke={color}
          strokeWidth="16"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute bottom-0 flex flex-col items-center">
        <span
          className="font-mono text-5xl font-bold"
          style={{ color }}
        >
          {score}
        </span>
        <span className="text-xs uppercase tracking-wide text-muted-foreground">
          Overall Score
        </span>
      </div>
    </div>
  )
}

const FACTOR_LABELS: Record<keyof WinScore['factors'], string> = {
  mandatory_requirements_met: 'Mandatory Requirements Met',
  budget_alignment: 'Budget Alignment',
  domain_win_rate: 'Domain Win Rate',
  deadline_feasibility: 'Deadline Feasibility',
  capability_coverage: 'Capability Coverage',
}

export function ScoreTab({
  score,
  onRun,
}: {
  score: WinScore | null
  onRun: () => Promise<void>
}) {
  const [running, setRunning] = useState(false)

  async function handleRun() {
    setRunning(true)
    try {
      await onRun()
    } finally {
      setRunning(false)
    }
  }

  if (running) {
    return (
      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardContent className="flex flex-col items-center gap-4 p-12 text-center">
          <Loader2 className="size-8 animate-spin text-[#3b7bf6]" />
          <p className="font-medium text-[#f0f4ff]">Scoring this bid…</p>
          <p className="text-sm text-muted-foreground">
            Analyzing fit across five weighted factors.
          </p>
        </CardContent>
      </Card>
    )
  }

  if (!score) {
    return (
      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardContent className="flex flex-col items-center gap-4 p-12 text-center">
          <p className="font-medium text-[#f0f4ff]">Not scored yet</p>
          <p className="max-w-md text-sm text-muted-foreground">
            Generate a win-probability score to get a GO / NO-GO
            recommendation for this tender.
          </p>
          <Button onClick={handleRun}>Score This Bid</Button>
        </CardContent>
      </Card>
    )
  }

  const isGo = score.decision === 'GO'

  return (
    <div className="flex flex-col gap-6">
      {/* GO / NO-GO banner */}
      <div
        className={cn(
          'relative overflow-hidden rounded-xl border p-6',
          isGo
            ? 'border-[#16a34a]/50 bg-[#16a34a]/10'
            : 'border-[#dc2626]/50 bg-[#dc2626]/10',
        )}
      >
        <div
          className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full blur-3xl"
          style={{
            background: isGo
              ? 'radial-gradient(circle, rgba(22,163,74,0.35), transparent 70%)'
              : 'radial-gradient(circle, rgba(220,38,38,0.35), transparent 70%)',
          }}
        />
        <div className="relative flex items-center gap-4">
          {isGo ? (
            <CheckCircle2 className="size-10 text-[#16a34a]" />
          ) : (
            <XCircle className="size-10 text-[#dc2626]" />
          )}
          <div>
            <p
              className={cn(
                'text-xl font-bold',
                isGo ? 'text-[#5fd089]' : 'text-[#f08a8a]',
              )}
            >
              Recommended: {score.decision}
            </p>
            <p className="text-sm text-muted-foreground">
              Overall win score of{' '}
              <span className="font-mono font-semibold text-[#f0f4ff]">
                {score.overall_score}
              </span>{' '}
              / 100
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Gauge */}
        <Card className="border-[#2a3a60] bg-[#1a2744]">
          <CardHeader>
            <CardTitle className="text-base">Win Probability</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-center pb-8 pt-4">
            <ScoreGauge score={score.overall_score} />
          </CardContent>
        </Card>

        {/* Factors */}
        <Card className="border-[#2a3a60] bg-[#1a2744] lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Factor Scores</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {(
              Object.entries(score.factors) as [
                keyof WinScore['factors'],
                number,
              ][]
            ).map(([key, val]) => (
              <div
                key={key}
                className="flex flex-col gap-2 rounded-lg border border-[#2a3a60] bg-[#1e2f52]/40 p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm text-[#cdd6ea]">
                    {FACTOR_LABELS[key]}
                  </span>
                  <span className="font-mono text-sm font-semibold text-[#f0f4ff]">
                    {val}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#10182e]">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${val}%`,
                      backgroundColor: scoreColor(val),
                    }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Reasoning */}
      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardHeader>
          <CardTitle className="text-base">AI Reasoning</CardTitle>
        </CardHeader>
        <CardContent>
          <blockquote className="border-l-4 border-[#3b7bf6] bg-[#1e2f52]/40 p-4 text-sm leading-relaxed text-[#cdd6ea]">
            {score.reasoning}
          </blockquote>
        </CardContent>
      </Card>
    </div>
  )
}
