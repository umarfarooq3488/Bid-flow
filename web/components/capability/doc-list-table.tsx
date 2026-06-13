'use client'

import { ChevronDown, ChevronUp, CloudUpload } from 'lucide-react'
import type { ReactNode } from 'react'
import type { CapabilityDoc } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { DocTableRow } from '@/components/capability/doc-table-row'

export type CapabilitySortColumn =
  | 'uploaded_at'
  | 'id'
  | 'domain'
  | 'year_completed'
  | 'contract_value'

interface DocListTableProps {
  docs: CapabilityDoc[]
  loading: boolean
  filtersActive: boolean
  sortColumn: CapabilitySortColumn
  sortDir: 'asc' | 'desc'
  onSort: (column: CapabilitySortColumn) => void
  onDeleted: (id: string) => void
  onUploadClick: () => void
  onClearFilters: () => void
}

interface SortableHeadProps {
  column: CapabilitySortColumn
  activeColumn: CapabilitySortColumn
  sortDir: 'asc' | 'desc'
  className?: string
  children: ReactNode
  onSort: (column: CapabilitySortColumn) => void
}

function SortableHead({
  column,
  activeColumn,
  sortDir,
  className,
  children,
  onSort,
}: SortableHeadProps) {
  const active = column === activeColumn
  const Icon = sortDir === 'asc' ? ChevronUp : ChevronDown

  return (
    <TableHead className={className}>
      <button
        type="button"
        onClick={() => onSort(column)}
        className="inline-flex items-center gap-1 text-left transition-colors hover:text-[#f0f4ff]"
      >
        {children}
        {active && <Icon className="size-3.5" />}
      </button>
    </TableHead>
  )
}

function SkeletonRows() {
  return (
    <>
      {Array.from({ length: 6 }).map((_, index) => (
        <TableRow
          key={index}
          className={index % 2 === 0 ? 'bg-[#1A2744]' : 'bg-[#1E2F52]'}
        >
          {Array.from({ length: 9 }).map((__, cellIndex) => (
            <TableCell key={cellIndex} className="px-4 py-3">
              <Skeleton className="h-5 bg-[#2A3A60]" />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  )
}

export function DocListTable({
  docs,
  loading,
  filtersActive,
  sortColumn,
  sortDir,
  onSort,
  onDeleted,
  onUploadClick,
  onClearFilters,
}: DocListTableProps) {
  const emptyTitle = 'No documents found'
  const emptyDescription = filtersActive
    ? 'No documents match your current filters.'
    : 'Upload your first capability document to get started.'

  return (
    <div className="overflow-hidden rounded-xl border border-[#2A3A60] bg-[#1E2F52]">
      <Table className="min-w-[1180px]">
        <TableHeader className="sticky top-0 z-10 bg-[#0F1629]">
          <TableRow className="border-[#2A3A60] hover:bg-[#0F1629]">
            <SortableHead
              column="id"
              activeColumn={sortColumn}
              sortDir={sortDir}
              onSort={onSort}
              className="w-[90px] px-4 py-3 text-xs uppercase tracking-wide text-[#94a3b8]"
            >
              Cap ID
            </SortableHead>
            <SortableHead
              column="domain"
              activeColumn={sortColumn}
              sortDir={sortDir}
              onSort={onSort}
              className="w-[160px] px-4 py-3 text-xs uppercase tracking-wide text-[#94a3b8]"
            >
              Domain
            </SortableHead>
            <TableHead className="px-4 py-3 text-xs uppercase tracking-wide text-[#94a3b8]">
              Project Summary
            </TableHead>
            <TableHead className="w-[120px] px-4 py-3 text-xs uppercase tracking-wide text-[#94a3b8]">
              Cert
            </TableHead>
            <SortableHead
              column="year_completed"
              activeColumn={sortColumn}
              sortDir={sortDir}
              onSort={onSort}
              className="w-[70px] px-4 py-3 text-xs uppercase tracking-wide text-[#94a3b8]"
            >
              Year
            </SortableHead>
            <SortableHead
              column="contract_value"
              activeColumn={sortColumn}
              sortDir={sortDir}
              onSort={onSort}
              className="w-[110px] px-4 py-3 text-right text-xs uppercase tracking-wide text-[#94a3b8]"
            >
              Value
            </SortableHead>
            <TableHead className="w-[130px] px-4 py-3 text-xs uppercase tracking-wide text-[#94a3b8]">
              Client Type
            </TableHead>
            <TableHead className="w-[100px] px-4 py-3 text-xs uppercase tracking-wide text-[#94a3b8]">
              Status
            </TableHead>
            <TableHead className="w-[80px] px-4 py-3 text-right text-xs uppercase tracking-wide text-[#94a3b8]">
              Actions
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <SkeletonRows />
          ) : docs.length > 0 ? (
            docs.map((doc, index) => (
              <DocTableRow
                key={doc.id}
                doc={doc}
                index={index}
                onDeleted={onDeleted}
              />
            ))
          ) : (
            <TableRow className="border-[#2A3A60] hover:bg-transparent">
              <TableCell colSpan={9} className="py-16 text-center">
                <div className="mx-auto flex max-w-sm flex-col items-center">
                  <CloudUpload className="size-12 text-[#4A5568]" />
                  <h3 className="mt-4 text-lg font-semibold text-[#f0f4ff]">
                    {emptyTitle}
                  </h3>
                  <p className="mt-2 text-sm text-[#94a3b8]">
                    {emptyDescription}
                  </p>
                  <Button
                    type="button"
                    onClick={filtersActive ? onClearFilters : onUploadClick}
                    className="mt-5 bg-[#3B7BF6] text-white hover:bg-[#3B7BF6]/90"
                  >
                    {filtersActive ? 'Clear Filters' : 'Upload Document'}
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  )
}
