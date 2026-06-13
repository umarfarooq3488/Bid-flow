'use client'

import { useState } from 'react'
import {
  Calendar,
  Building2,
  Banknote,
  Globe,
  Clock,
  FileText,
} from 'lucide-react'
import type { Requirement, TenderExtraction } from '@/lib/types'
import { formatDate } from '@/lib/format'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const CATEGORY_STYLES: Record<Requirement['category'], string> = {
  technical: 'border-[#3b7bf6]/40 bg-[#3b7bf6]/10 text-[#7fa9f9]',
  financial: 'border-[#16a34a]/40 bg-[#16a34a]/10 text-[#5fd089]',
  legal: 'border-[#d4a017]/40 bg-[#d4a017]/10 text-[#e6c054]',
  experience: 'border-[#6c4ff6]/40 bg-[#6c4ff6]/10 text-[#a48cf9]',
  other: 'border-[#2a3a60] bg-[#1e2f52] text-muted-foreground',
}

function CategoryBadge({ category }: { category: Requirement['category'] }) {
  return (
    <span
      className={cn(
        'inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize',
        CATEGORY_STYLES[category],
      )}
    >
      {category}
    </span>
  )
}

export function ExtractionTab({
  extraction,
}: {
  extraction: TenderExtraction
}) {
  const categories = Array.from(
    new Set(extraction.mandatory_requirements.map((r) => r.category)),
  )
  const [active, setActive] = useState<string>('all')

  const filtered =
    active === 'all'
      ? extraction.mandatory_requirements
      : extraction.mandatory_requirements.filter((r) => r.category === active)

  const maxWeight = extraction.evaluation_criteria.length
    ? Math.max(
        ...extraction.evaluation_criteria.map((c) => c.weight ?? 0),
      )
    : 100

  return (
    <div className="flex flex-col gap-6">
      {/* Tender Executive Report (TER) */}
      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardHeader>
          <CardTitle className="text-base text-[#f0f4ff]">Tender Executive Report (TER)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex items-start gap-3 rounded-lg border border-[#2a3a60] bg-[#1e2f52]/40 p-4">
              <div className="mt-0.5 rounded-md bg-[#3b7bf6]/10 p-2 text-[#3b7bf6]">
                <FileText className="size-4" />
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">RFP Reference</span>
                <span className="font-semibold text-[#f0f4ff]">{extraction.rfp_reference_number || 'Not specified'}</span>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-lg border border-[#2a3a60] bg-[#1e2f52]/40 p-4">
              <div className="mt-0.5 rounded-md bg-[#16a34a]/10 p-2 text-[#16a34a]">
                <Banknote className="size-4" />
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Estimated Budget</span>
                <span className="font-semibold text-[#f0f4ff]">
                  {extraction.budget_max 
                    ? `${extraction.currency || ''} ${extraction.budget_max.toLocaleString()}`
                    : 'Not specified'}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-lg border border-[#2a3a60] bg-[#1e2f52]/40 p-4">
              <div className="mt-0.5 rounded-md bg-[#ef4444]/10 p-2 text-[#ef4444]">
                <Calendar className="size-4" />
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Submission Deadline</span>
                <span className="font-semibold text-[#f0f4ff]">
                  {extraction.submission_deadline ? formatDate(extraction.submission_deadline) : 'Not specified'}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-lg border border-[#2a3a60] bg-[#1e2f52]/40 p-4">
              <div className="mt-0.5 rounded-md bg-[#d97706]/10 p-2 text-[#d97706]">
                <Building2 className="size-4" />
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Issuing Org</span>
                <span className="font-semibold text-[#f0f4ff]">{extraction.issuing_org || 'Unknown'}</span>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-lg border border-[#2a3a60] bg-[#1e2f52]/40 p-4">
              <div className="mt-0.5 rounded-md bg-[#8b5cf6]/10 p-2 text-[#8b5cf6]">
                <Globe className="size-4" />
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Domain</span>
                <span className="font-semibold text-[#f0f4ff]">{extraction.domain || 'Not specified'}</span>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-lg border border-[#2a3a60] bg-[#1e2f52]/40 p-4">
              <div className="mt-0.5 rounded-md bg-[#06b6d4]/10 p-2 text-[#06b6d4]">
                <Clock className="size-4" />
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Proposal Validity</span>
                <span className="font-semibold text-[#f0f4ff]">
                  {extraction.proposal_validity_days ? `${extraction.proposal_validity_days} days` : 'Not specified'}
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Mandatory requirements */}
      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardHeader>
          <CardTitle className="text-base">Mandatory Requirements</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            {['all', ...categories].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActive(cat)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors',
                  active === cat
                    ? 'border-[#3b7bf6] bg-[#3b7bf6] text-white'
                    : 'border-[#2a3a60] bg-[#1e2f52] text-muted-foreground hover:text-[#f0f4ff]',
                )}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-[#2a3a60] text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-3 font-medium">ID</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Requirement</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r, i) => (
                  <tr
                    key={r.id}
                    className={i % 2 === 0 ? 'bg-[#1a2744]' : 'bg-[#1e2f52]/40'}
                  >
                    <td className="px-4 py-3 font-mono text-xs text-[#7fa9f9]">
                      {r.id}
                    </td>
                    <td className="px-4 py-3">
                      <CategoryBadge category={r.category} />
                    </td>
                    <td className="px-4 py-3 text-[#cdd6ea]">{r.text}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Evaluation criteria */}
      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardHeader>
          <CardTitle className="text-base">Evaluation Criteria</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {extraction.evaluation_criteria.map((c) => (
            <div key={c.criterion} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#cdd6ea]">{c.criterion}</span>
                <span className="font-mono font-medium text-[#f0f4ff]">
                  {c.weight != null ? `${c.weight}%` : '—'}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#1e2f52]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#3b7bf6] to-[#6c4ff6]"
                  style={{
                    width: `${(((c.weight ?? 0) / maxWeight) * 100).toFixed(1)}%`,
                  }}
                />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Q&A sections */}
      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardHeader>
          <CardTitle className="text-base">Q&amp;A Sections</CardTitle>
        </CardHeader>
        <CardContent>
          <Accordion className="w-full">
            {extraction.qa_sections.map((qa) => (
              <AccordionItem
                key={qa.section_id}
                value={qa.section_id}
                className="border-[#2a3a60]"
              >
                <AccordionTrigger className="text-left hover:no-underline">
                  <span className="flex items-center gap-3">
                    <Badge
                      variant="outline"
                      className="border-[#2a3a60] font-mono text-xs text-[#7fa9f9]"
                    >
                      {qa.section_id}
                    </Badge>
                    <span className="text-sm text-[#f0f4ff]">
                      {qa.question}
                    </span>
                  </span>
                </AccordionTrigger>
                <AccordionContent className="text-sm text-muted-foreground">
                  This question must be addressed in the proposal response for
                  section {qa.section_id}.
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </CardContent>
      </Card>
    </div>
  )
}
