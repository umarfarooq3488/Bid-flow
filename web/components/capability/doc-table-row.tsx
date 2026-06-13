'use client'

import { useState } from 'react'
import { CheckCircle2, Loader2, Trash2, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { deleteCapabilityDoc } from '@/lib/api'
import type { CapabilityDoc } from '@/lib/types'
import { cn } from '@/lib/utils'
import { DomainBadge } from '@/components/capability/domain-badge'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { TableCell, TableRow } from '@/components/ui/table'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'

interface DocTableRowProps {
  doc: CapabilityDoc
  index: number
  onDeleted: (id: string) => void
}

const CLIENT_TYPE_CLASSES: Record<NonNullable<CapabilityDoc['client_type']>, string> = {
  'Federal Govt': 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  'Provincial Govt': 'bg-violet-500/20 text-violet-300 border-violet-500/30',
  'Private Sector': 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  International: 'bg-teal-500/20 text-teal-300 border-teal-500/30',
}

function StatusCell({ status }: { status: CapabilityDoc['status'] }) {
  if (status === 'ready') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#22c55e]">
        <span className="size-2 rounded-full bg-[#22c55e]" />
        Ready
      </span>
    )
  }

  if (status === 'error') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#ef4444]">
        <XCircle className="size-4" />
        Error
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#94a3b8]">
      <Loader2 className="size-4 animate-spin" />
      Processing
    </span>
  )
}

function CertificationCell({ certification }: { certification?: string }) {
  if (!certification || certification === 'N/A') {
    return <span className="text-sm text-[#94a3b8]">N/A</span>
  }

  return (
    <span className="inline-flex rounded-full border border-green-500/30 bg-green-500/20 px-2.5 py-1 text-xs font-medium text-green-300">
      {certification}
    </span>
  )
}

export function DocTableRow({ doc, index, onDeleted }: DocTableRowProps) {
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const summary = doc.project_summary || 'No summary available'

  async function handleDelete() {
    setDeleting(true)
    try {
      await deleteCapabilityDoc(doc.id)
      onDeleted(doc.id)
      toast.success('Document removed')
      setDialogOpen(false)
    } catch {
      toast.error('Failed to delete document. Please try again.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <TableRow
      className={cn(
        'border-[#2A3A60] transition-colors hover:bg-[#243355]',
        index % 2 === 0 ? 'bg-[#1A2744]' : 'bg-[#1E2F52]',
      )}
    >
      <TableCell className="w-[90px] px-4 py-3">
        <span className="inline-flex rounded-full bg-[#1A2744] px-2.5 py-1 font-mono text-xs font-semibold text-[#f0f4ff] ring-1 ring-[#2A3A60]">
          {doc.id}
        </span>
      </TableCell>
      <TableCell className="w-[160px] px-4 py-3">
        <DomainBadge domain={doc.domain} />
      </TableCell>
      <TableCell className="min-w-[280px] whitespace-normal px-4 py-3 text-[#f0f4ff]">
        <Tooltip>
          <TooltipTrigger className="block max-w-[420px] truncate text-left">
            {summary}
          </TooltipTrigger>
          <TooltipContent className="max-w-md whitespace-normal bg-[#0F1629] text-[#f0f4ff]">
            {summary}
          </TooltipContent>
        </Tooltip>
      </TableCell>
      <TableCell className="w-[120px] px-4 py-3">
        <CertificationCell certification={doc.certification} />
      </TableCell>
      <TableCell className="w-[70px] px-4 py-3 text-[#f0f4ff]">
        {doc.year_completed || '-'}
      </TableCell>
      <TableCell className="w-[110px] px-4 py-3 text-right font-mono text-[#f0f4ff]">
        {doc.contract_value || '-'}
      </TableCell>
      <TableCell className="w-[130px] px-4 py-3">
        {doc.client_type ? (
          <span
            className={cn(
              'inline-flex rounded-full border px-2.5 py-1 text-xs font-medium',
              CLIENT_TYPE_CLASSES[doc.client_type],
            )}
          >
            {doc.client_type}
          </span>
        ) : (
          <span className="text-sm text-[#94a3b8]">-</span>
        )}
      </TableCell>
      <TableCell className="w-[100px] px-4 py-3">
        <StatusCell status={doc.status} />
      </TableCell>
      <TableCell className="w-[80px] px-4 py-3 text-right">
        <AlertDialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <AlertDialogTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Delete ${doc.filename}`}
                className="text-[#94a3b8] hover:bg-[#1A2744] hover:text-[#ef4444]"
              />
            }
          >
            <Trash2 className="size-4" />
          </AlertDialogTrigger>
          <AlertDialogContent className="border-[#2A3A60] bg-[#1E2F52]">
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Document?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently remove &quot;{doc.filename}&quot; from
                your capability library.
                <br />
                <br />
                Any compliance checks or proposals that relied on this document
                may be affected.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="border-[#2A3A60] bg-[#1A2744]">
              <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                disabled={deleting}
                onClick={handleDelete}
                className="bg-[#ef4444] text-white hover:bg-[#ef4444]/90"
              >
                {deleting && <Loader2 className="animate-spin" />}
                Delete Document
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </TableCell>
    </TableRow>
  )
}
