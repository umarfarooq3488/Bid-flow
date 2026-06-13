'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle2, FileDown, Loader2, RefreshCw } from 'lucide-react'
import type { ProposalResult, ProposalSection } from '@/lib/types'
import { formatDateTime } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

type SaveState = 'idle' | 'saving' | 'saved'

function countWords(value: string): number {
  return value.trim().split(/\s+/).filter(Boolean).length
}

function SectionEditor({
  section,
  onSave,
  onRegenerate,
}: {
  section: ProposalSection
  onSave: (id: string, draft: string) => Promise<ProposalSection>
  onRegenerate: (id: string) => Promise<ProposalSection>
}) {
  const [draft, setDraft] = useState(section.draft)
  const [questionOpen, setQuestionOpen] = useState(false)
  const [reviewed, setReviewed] = useState(false)
  const [edited, setEdited] = useState(section.is_edited)
  const [lastEdited, setLastEdited] = useState(section.last_edited_at)
  const [save, setSave] = useState<SaveState>('idle')
  const [regenerating, setRegenerating] = useState(false)
  const textRef = useRef<HTMLTextAreaElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const wordCount = useMemo(() => countWords(draft), [draft])

  function autoGrow() {
    const el = textRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }

  useEffect(() => {
    setDraft(section.draft)
    setEdited(section.is_edited)
    setLastEdited(section.last_edited_at)
  }, [section])

  useEffect(() => {
    autoGrow()
  }, [draft])

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])

  function handleChange(value: string) {
    setDraft(value)
    setEdited(true)
    setSave('saving')
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(async () => {
      const saved = await onSave(section.section_id, value)
      setEdited(saved.is_edited)
      setLastEdited(saved.last_edited_at)
      setSave('saved')
      setTimeout(() => setSave('idle'), 2000)
    }, 1500)
  }

  async function handleRegenerate() {
    setRegenerating(true)
    try {
      const regenerated = await onRegenerate(section.section_id)
      setDraft(regenerated.draft)
      setEdited(regenerated.is_edited)
      setLastEdited(regenerated.last_edited_at)
      setSave('idle')
    } finally {
      setRegenerating(false)
    }
  }

  return (
    <Card
      id={`section-${section.section_id}`}
      className={cn(
        'scroll-mt-24 border-[#2a3a60] bg-[#1a2744] transition-colors',
        reviewed && 'border-l-4 border-l-[#16a34a]',
      )}
    >
      <CardContent className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <button
            type="button"
            onClick={() => setQuestionOpen((value) => !value)}
            className="flex min-w-0 flex-1 items-start gap-3 text-left"
          >
            <Badge
              variant="outline"
              className="mt-0.5 border-[#2a3a60] font-mono text-xs text-[#7fa9f9]"
            >
              {section.section_id}
            </Badge>
            <span
              className={cn(
                'text-sm font-medium text-[#f0f4ff]',
                !questionOpen && 'line-clamp-2',
              )}
            >
              {section.question}
            </span>
          </button>
          <div className="flex items-center gap-2">
            {edited && (
              <Badge className="border-[#d4a017]/40 bg-[#d4a017]/15 text-[#e6c054]">
                Edited
              </Badge>
            )}
            {save === 'saving' && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Loader2 className="size-3 animate-spin" /> Saving...
              </span>
            )}
            {save === 'saved' && (
              <span className="flex items-center gap-1 text-xs text-[#5fd089]">
                <CheckCircle2 className="size-3" /> Saved
              </span>
            )}
          </div>
        </div>

        <textarea
          ref={textRef}
          value={draft}
          onChange={(event) => handleChange(event.target.value)}
          className="w-full resize-none rounded-md border border-[#d8def0] bg-[#f7f9ff] p-4 text-sm leading-relaxed text-[#1a2744] outline-none focus:ring-2 focus:ring-[#3b7bf6]"
          rows={6}
        />

        <TooltipProvider>
          <div className="flex flex-wrap gap-2">
            {section.evidence_used.map((source) => (
              <Tooltip key={source}>
                <TooltipTrigger
                  render={
                    <Badge
                      variant="outline"
                      className="border-[#2a3a60] bg-[#10182e] text-xs text-[#cdd6ea]"
                    />
                  }
                >
                  {source}
                </TooltipTrigger>
                <TooltipContent>{source}</TooltipContent>
              </Tooltip>
            ))}
          </div>
        </TooltipProvider>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#2a3a60] pt-3">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRegenerate}
              disabled={regenerating}
            >
              {regenerating ? (
                <Loader2 data-icon="inline-start" className="animate-spin" />
              ) : (
                <RefreshCw data-icon="inline-start" />
              )}
              Regenerate
            </Button>
            <Button
              type="button"
              variant={reviewed ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setReviewed((value) => !value)}
            >
              <CheckCircle2 data-icon="inline-start" />
              Mark as Reviewed
            </Button>
          </div>
          <span className="font-mono text-xs text-muted-foreground">
            {wordCount} words
            {lastEdited && ` | edited ${formatDateTime(lastEdited)}`}
          </span>
        </div>
      </CardContent>
    </Card>
  )
}

export function ProposalTab({
  proposal,
  onGenerate,
  onSaveSection,
  onRegenerateSection,
  onExport,
}: {
  proposal: ProposalResult | null
  onGenerate: (force?: boolean) => Promise<void>
  onSaveSection: (id: string, draft: string) => Promise<ProposalSection>
  onRegenerateSection: (id: string) => Promise<ProposalSection>
  onExport?: (format: 'docx' | 'pdf') => Promise<void>
}) {
  const [generating, setGenerating] = useState(false)
  const [activeId, setActiveId] = useState<string | null>(null)

  async function handleGenerate(force = false) {
    setGenerating(true)
    try {
      await onGenerate(force)
    } finally {
      setGenerating(false)
    }
  }

  async function handleRegenerateAll() {
    if (!window.confirm('Regenerate all proposal sections? Manual edits may be replaced.')) {
      return
    }
    await handleGenerate(true)
  }

  function scrollTo(id: string) {
    setActiveId(id)
    document
      .getElementById(`section-${id}`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  if (generating) {
    const total = proposal?.total_sections || proposal?.sections.length || 0
    return (
      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardContent className="flex flex-col items-center gap-4 p-12 text-center">
          <Loader2 className="size-8 animate-spin text-[#3b7bf6]" />
          <div className="h-2 w-full max-w-md overflow-hidden rounded-full bg-[#10182e]">
            <div className="h-full w-2/3 animate-pulse rounded-full bg-[#3b7bf6]" />
          </div>
          <p className="font-medium text-[#f0f4ff]">
            Generating section {total ? 1 : 0} of {total || '...'}
          </p>
          <p className="text-sm text-muted-foreground">
            Drafting responses from tender context and capability evidence.
          </p>
        </CardContent>
      </Card>
    )
  }

  if (!proposal) {
    return (
      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardContent className="flex flex-col items-center gap-4 p-12 text-center">
          <p className="font-medium text-[#f0f4ff]">No proposal draft yet</p>
          <p className="max-w-md text-sm text-muted-foreground">
            Generate a first draft from the extracted Q&A sections and capability library.
          </p>
          <Button onClick={() => handleGenerate(false)}>Generate Proposal</Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Badge variant="outline" className="border-[#2a3a60] text-[#cdd6ea]">
            {proposal.total_sections} sections
          </Badge>
          <Badge variant="outline" className="border-[#2a3a60] text-[#cdd6ea]">
            {proposal.edited_count} edited
          </Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          {onExport && (
            <>
              <Button variant="outline" onClick={() => onExport('docx')}>
                <FileDown data-icon="inline-start" />
                Export DOCX
              </Button>
              <Button variant="outline" onClick={() => onExport('pdf')}>
                <FileDown data-icon="inline-start" />
                Export PDF
              </Button>
            </>
          )}
          <Button variant="ghost" onClick={handleRegenerateAll}>
            <RefreshCw data-icon="inline-start" />
            Regenerate All
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr]">
        <aside className="lg:sticky lg:top-20 lg:h-fit">
          <Card className="border-[#2a3a60] bg-[#1a2744]">
            <CardContent className="flex flex-col gap-1 p-3">
              <p className="px-2 py-1 text-xs uppercase tracking-wide text-muted-foreground">
                Contents
              </p>
              {proposal.sections.map((section) => (
                <button
                  key={section.section_id}
                  type="button"
                  onClick={() => scrollTo(section.section_id)}
                  className={cn(
                    'flex flex-col items-start gap-0.5 rounded-md px-2 py-2 text-left transition-colors',
                    activeId === section.section_id
                      ? 'bg-[#3b7bf6]/15 text-[#f0f4ff]'
                      : 'text-muted-foreground hover:bg-[#1e2f52] hover:text-[#f0f4ff]',
                  )}
                >
                  <span className="font-mono text-[10px] text-[#7fa9f9]">
                    {section.section_id}
                  </span>
                  <span className="line-clamp-1 text-xs">{section.question}</span>
                </button>
              ))}
            </CardContent>
          </Card>
        </aside>

        <div className="flex flex-col gap-4">
          {proposal.sections.map((section) => (
            <SectionEditor
              key={section.section_id}
              section={section}
              onSave={onSaveSection}
              onRegenerate={onRegenerateSection}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
