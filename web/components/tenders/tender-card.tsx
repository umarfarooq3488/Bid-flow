import Link from 'next/link'
import { CalendarClock, Building2, FileText, Trash2 } from 'lucide-react'
import type { Tender } from '@/lib/types'
import { formatDate } from '@/lib/format'
import { preloadTenderWorkspace } from '@/lib/api'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  TenderStatusBadge,
  WinScorePill,
} from '@/components/tenders/tender-status-badge'

export function TenderCard({
  tender,
  onDelete,
}: {
  tender: Tender
  onDelete?: (id: string) => void
}) {
  return (
    <Card className="flex flex-col border-[#2a3a60] bg-[#1a2744] transition-colors hover:border-[#3b7bf6]/50">
      <CardContent className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex size-11 items-center justify-center rounded-lg bg-[#3b7bf6]/10">
            <FileText className="size-5 text-[#3b7bf6]" />
          </div>
          <div className="flex items-center gap-2">
            {typeof tender.win_score === 'number' && (
              <WinScorePill score={tender.win_score} />
            )}
            <TenderStatusBadge status={tender.status} />
          </div>
        </div>
        <div>
          <h3 className="line-clamp-2 font-semibold text-[#f0f4ff] text-pretty">
            {tender.title || tender.filename}
          </h3>
        </div>
        <div className="mt-auto flex flex-col gap-2 text-sm text-muted-foreground">
          {tender.issuing_org && (
            <span className="inline-flex items-center gap-2">
              <Building2 className="size-4 shrink-0" />
              <span className="truncate">{tender.issuing_org}</span>
            </span>
          )}
          {tender.submission_deadline && (
            <span className="inline-flex items-center gap-2">
              <CalendarClock className="size-4 shrink-0" />
              Due {formatDate(tender.submission_deadline)}
            </span>
          )}
        </div>
      </CardContent>
      <CardFooter className="flex gap-2 p-5 pt-0">
        <Button
          render={<Link href={`/tenders/${tender.tender_id}`} />}
          className="flex-1 bg-[#3b7bf6] text-white hover:bg-[#3b7bf6]/90"
          onMouseEnter={() => preloadTenderWorkspace(tender.tender_id)}
        >
          Open Workspace
        </Button>
        {onDelete && (
          <Button
            variant="outline"
            size="icon"
            className="border-[#2a3a60] text-muted-foreground hover:border-red-500/50 hover:text-red-400"
            onClick={() => onDelete(tender.tender_id)}
            aria-label="Delete tender"
          >
            <Trash2 className="size-4" />
          </Button>
        )}
      </CardFooter>
    </Card>
  )
}
