'use client'

import { useEffect, useState } from 'react'
import { FileText, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { listTenders, deleteTender } from '@/lib/api'
import type { TenderSummary } from '@/lib/types'
import { TenderCard } from '@/components/tenders/tender-card'
import { TenderUploadModal } from '@/components/tenders/tender-upload-modal'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'

export default function TendersPage() {
  const [tenders, setTenders] = useState<TenderSummary[]>([])
  const [loading, setLoading] = useState(true)

  async function fetchTenders() {
    try {
      const data = await listTenders()
      setTenders(data)
    } catch (err) {
      toast.error('Failed to load tenders', {
        description: err instanceof Error ? err.message : undefined,
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void fetchTenders()
  }, [])

  async function handleDelete(tenderId: string) {
    try {
      await deleteTender(tenderId)
      setTenders((prev) => prev.filter((t) => t.tender_id !== tenderId))
      // Invalidate list cache so next navigation reflects deletion
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem('bidflow:tenders:list')
      }
      toast.success('Tender deleted')
    } catch (err) {
      toast.error('Failed to delete tender', {
        description: err instanceof Error ? err.message : undefined,
      })
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-heading text-2xl font-bold tracking-tight">
            Tenders
          </h2>
          <p className="text-sm text-muted-foreground">
            Manage your RFP and tender documents.
          </p>
        </div>
        <TenderUploadModal onUploaded={fetchTenders} />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="size-8 animate-spin text-[#3b7bf6]" />
        </div>
      ) : tenders.length === 0 ? (
        <Empty className="py-20">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FileText />
            </EmptyMedia>
            <EmptyTitle>No tenders yet</EmptyTitle>
            <EmptyDescription>
              Upload your first RFP to get started with automated extraction and
              scoring.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <TenderUploadModal onUploaded={fetchTenders} />
          </EmptyContent>
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tenders.map((t) => (
            <TenderCard
              key={t.tender_id}
              tender={{
                tender_id: t.tender_id,
                filename: t.title,
                uploaded_at: t.uploaded_at ?? '',
                status: 'extracted',
                title: t.title,
                issuing_org: t.issuing_org,
                submission_deadline: t.submission_deadline ?? undefined,
                domain: t.domain,
              }}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}
    </div>
  )
}
