'use client'

import { use, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, FileText, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  generateProposal,
  getTenderWorkspace,
  regenerateSection,
  updateProposalSection,
} from '@/lib/api'
import type { ExtractionResult, ProposalResult, ProposalSection } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { ProposalTab } from '@/components/tenders/tabs/proposal-tab'
import { jsPDF } from 'jspdf'

export default function TenderProposalPage({
  params,
}: {
  params: Promise<{ tenderId: string }>
}) {
  const { tenderId } = use(params)
  const [tender, setTender] = useState<ExtractionResult | null>(null)
  const [proposal, setProposal] = useState<ProposalResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [tenderError, setTenderError] = useState<string | null>(null)
  const workspaceProposalRef = useRef<ProposalResult | null>(null)

  async function getTender(id: string): Promise<ExtractionResult> {
    const data = await getTenderWorkspace(id)
    workspaceProposalRef.current = data.proposal
    setProposal(data.proposal)
    return data.tender
  }

  async function getProposal(_id?: string): Promise<ProposalResult> {
    if (workspaceProposalRef.current) return workspaceProposalRef.current
    throw new Error('Proposal is loaded with the workspace payload')
  }

  useEffect(() => {
    async function load() {
      try {
        const extraction = await getTender(tenderId)
        setTender(extraction)
        try {
          setProposal(await getProposal(tenderId))
        } catch {
          // Not yet generated — this is expected, show the generate button
          setProposal(null)
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Tender not found'
        setTenderError(msg)
        toast.error('Failed to load tender', { description: msg })
      } finally {
        setLoading(false)
      }
    }
    void load()
  }, [tenderId])

  function replaceSection(updated: ProposalSection) {
    setProposal((current) => {
      if (!current) return current
      const sections = current.sections.map((section) =>
        section.section_id === updated.section_id ? updated : section,
      )
      return {
        ...current,
        sections,
        edited_count: sections.filter((section) => section.is_edited).length,
      }
    })
  }

  async function handleGenerate(force = false) {
    try {
      const result = await generateProposal(tenderId, force)
      setProposal(result)
      toast.success(force ? 'Proposal regenerated' : 'Proposal generated')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Proposal generation failed'
      toast.error('Failed to generate proposal', { description: msg })
    }
  }

  async function handleSaveSection(
    sectionId: string,
    draft: string,
  ): Promise<ProposalSection> {
    try {
      const updated = await updateProposalSection(tenderId, sectionId, draft)
      replaceSection(updated)
      return updated
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save failed'
      toast.error('Failed to save section', { description: msg })
      throw err
    }
  }

  async function handleRegenerateSection(sectionId: string): Promise<ProposalSection> {
    try {
      const updated = await regenerateSection(tenderId, sectionId)
      replaceSection(updated)
      toast.success(`Section regenerated`)
      return updated
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Regeneration failed'
      toast.error('Failed to regenerate section', { description: msg })
      throw err
    }
  }

  async function handleExport(format: 'docx' | 'pdf') {
    if (format !== 'pdf') {
      toast.error('DOCX export is not supported yet.')
      return
    }
    if (!proposal || !tender) return

    try {
      const doc = new jsPDF()
      const title = tender.title ?? 'Proposal'
      let y = 20

      // Title
      doc.setFontSize(16)
      doc.setFont('helvetica', 'bold')
      const splitTitle = doc.splitTextToSize(title, 170)
      doc.text(splitTitle, 20, y)
      y += splitTitle.length * 7 + 10

      // Sections
      doc.setFontSize(12)
      proposal.sections.forEach((section) => {
        // Section Title
        doc.setFont('helvetica', 'bold')
        const splitQuestion = doc.splitTextToSize(section.question, 170)
        
        if (y + splitQuestion.length * 6 > 280) {
          doc.addPage()
          y = 20
        }
        doc.text(splitQuestion, 20, y)
        y += splitQuestion.length * 6 + 5

        // Section Content
        doc.setFont('helvetica', 'normal')
        const splitDraft = doc.splitTextToSize(section.draft, 170)
        
        for (let i = 0; i < splitDraft.length; i++) {
          if (y > 280) {
            doc.addPage()
            y = 20
          }
          doc.text(splitDraft[i], 20, y)
          y += 6
        }
        y += 10
      })

      doc.save(`Proposal_${tenderId}.pdf`)
      toast.success('Proposal exported to PDF successfully')
    } catch (err) {
      toast.error('Failed to export proposal')
      console.error(err)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="size-8 animate-spin text-[#3b7bf6]" />
      </div>
    )
  }

  if (tenderError || !tender) {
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
        <div className="rounded-xl border border-red-800/40 bg-red-900/10 p-6">
          <p className="font-semibold text-red-400">Tender not found</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {tenderError ?? 'This tender does not exist or you do not have access to it.'}
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            Please open a tender from the{' '}
            <Link href="/tenders" className="text-[#3b7bf6] underline">
              Tenders list
            </Link>
            .
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 pb-12">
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
            <h2 className="flex items-center gap-2 font-heading text-2xl font-bold tracking-tight text-[#f0f4ff]">
              <FileText className="size-6 text-[#7fa9f9]" />
              Proposal Draft — {tender.title ?? 'Tender'}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {proposal
                ? `${proposal.total_sections} sections | ${proposal.edited_count} edited`
                : 'Generate an editable proposal draft grounded in your capability library.'}
            </p>
          </div>
        </div>
      </div>

      <ProposalTab
        proposal={proposal}
        onGenerate={handleGenerate}
        onSaveSection={handleSaveSection}
        onRegenerateSection={handleRegenerateSection}
        onExport={handleExport}
      />
    </div>
  )
}
