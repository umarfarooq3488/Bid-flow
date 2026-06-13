'use client'

import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, BadgeCheck, Clock, FileText, Grid3x3, Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import { listCapabilityDocs } from '@/lib/api'
import type { CapabilityDoc } from '@/lib/types'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { CapabilityStatsCard } from '@/components/capability/capability-stats-card'
import {
  DocListTable,
  type CapabilitySortColumn,
} from '@/components/capability/doc-list-table'
import { DocUploadModal } from '@/components/capability/doc-upload-modal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

function SelectControl({
  value,
  label,
  options,
  onChange,
}: {
  value: string
  label: string
  options: string[]
  onChange: (value: string) => void
}) {
  return (
    <select
      value={value}
      aria-label={label}
      onChange={(event) => onChange(event.target.value)}
      className="h-9 min-w-[160px] rounded-lg border border-[#2A3A60] bg-[#1A2744] px-3 text-sm text-[#f0f4ff] outline-none transition-colors focus:border-[#3B7BF6] focus:ring-2 focus:ring-[#3B7BF6]/30"
    >
      {options.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  )
}

function sortValue(doc: CapabilityDoc, column: CapabilitySortColumn) {
  if (column === 'contract_value') {
    return Number(doc.contract_value?.replace(/[^\d.]/g, '') || 0)
  }

  return doc[column] ?? ''
}

export default function CapabilityLibraryPage() {
  const [docs, setDocs] = useState<CapabilityDoc[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [uploadModalOpen, setUploadModalOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [domainFilter, setDomainFilter] = useState('all')
  const [certFilter, setCertFilter] = useState('all')
  const [clientTypeFilter, setClientTypeFilter] = useState('all')
  const [sortColumn, setSortColumn] =
    useState<CapabilitySortColumn>('uploaded_at')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')

  async function fetchDocs() {
    try {
      setLoading(true)
      setError(null)
      const response = await listCapabilityDocs()
      if (!response.success) {
        throw new Error(response.error || 'Failed to load documents')
      }
      setDocs(response.data)
    } catch (fetchError) {
      setError(
        fetchError instanceof Error
          ? fetchError.message
          : 'Failed to load documents',
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void fetchDocs()
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300)
    return () => clearTimeout(timer)
  }, [search])

  const domainOptions = useMemo(
    () =>
      [...new Set(docs.map((doc) => doc.domain).filter(Boolean) as string[])]
        .sort(),
    [docs],
  )

  const certOptions = useMemo(
    () =>
      [
        ...new Set(
          docs
            .map((doc) => doc.certification)
            .filter((value) => value && value !== 'N/A') as string[],
        ),
      ].sort(),
    [docs],
  )

  const clientTypeOptions = useMemo(
    () =>
      [
        ...new Set(
          docs.map((doc) => doc.client_type).filter(Boolean) as string[],
        ),
      ].sort(),
    [docs],
  )

  const filteredDocs = useMemo(() => {
    const searchLower = debouncedSearch.toLowerCase()

    return docs
      .filter((doc) => {
        const matchesSearch =
          !searchLower ||
          doc.filename.toLowerCase().includes(searchLower) ||
          doc.domain?.toLowerCase().includes(searchLower) ||
          doc.project_summary?.toLowerCase().includes(searchLower) ||
          doc.id.toLowerCase().includes(searchLower)
        const matchesDomain =
          domainFilter === 'all' || doc.domain === domainFilter
        const matchesCert =
          certFilter === 'all' || doc.certification === certFilter
        const matchesClient =
          clientTypeFilter === 'all' || doc.client_type === clientTypeFilter

        return matchesSearch && matchesDomain && matchesCert && matchesClient
      })
      .sort((a, b) => {
        const aValue = sortValue(a, sortColumn)
        const bValue = sortValue(b, sortColumn)
        const compare =
          typeof aValue === 'number' && typeof bValue === 'number'
            ? aValue - bValue
            : String(aValue).localeCompare(String(bValue), undefined, {
              numeric: true,
            })

        return sortDir === 'asc' ? compare : -compare
      })
  }, [
    docs,
    debouncedSearch,
    domainFilter,
    certFilter,
    clientTypeFilter,
    sortColumn,
    sortDir,
  ])

  const filtersActive =
    search.length > 0 ||
    domainFilter !== 'all' ||
    certFilter !== 'all' ||
    clientTypeFilter !== 'all'

  const lastUpdated = useMemo(() => {
    if (docs.length === 0) return '-'
    const latest = docs.reduce((current, doc) =>
      new Date(doc.uploaded_at).getTime() > new Date(current.uploaded_at).getTime()
        ? doc
        : current,
    )
    return formatDate(latest.uploaded_at)
  }, [docs])

  function handleSort(column: CapabilitySortColumn) {
    if (column === sortColumn) {
      setSortDir((current) => (current === 'asc' ? 'desc' : 'asc'))
      return
    }

    setSortColumn(column)
    setSortDir('asc')
  }

  function clearFilters() {
    setSearch('')
    setDebouncedSearch('')
    setDomainFilter('all')
    setCertFilter('all')
    setClientTypeFilter('all')
  }

  function handleUploaded(data: CapabilityDoc | CapabilityDoc[]) {
    const docsToAdd = Array.isArray(data) ? data : [data]
    setDocs((current) => [...docsToAdd, ...current])
    toast.success(`${docsToAdd.length} record(s) added to capability library`)
  }

  if (error) {
    return (
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#f0f4ff]">
            Capability Library
          </h1>
          <p className="mt-1 text-sm text-[#94a3b8]">
            Your company knowledge base
          </p>
        </div>
        <div className="rounded-xl border border-[#2A3A60] bg-[#1E2F52] p-8">
          <div className="flex items-start gap-4">
            <AlertCircle className="mt-1 size-5 text-[#ef4444]" />
            <div>
              <h2 className="font-semibold text-[#f0f4ff]">
                Failed to load capability documents
              </h2>
              <p className="mt-1 text-sm text-[#94a3b8]">{error}</p>
              <Button
                type="button"
                onClick={() => void fetchDocs()}
                className="mt-4 bg-[#3B7BF6] text-white hover:bg-[#3B7BF6]/90"
              >
                Try Again
              </Button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#f0f4ff]">
            Capability Library
          </h1>
          <p className="mt-1 text-sm text-[#94a3b8]">
            Your company knowledge base · {docs.length} documents ·{' '}
            {domainOptions.length} domains
          </p>
        </div>
        <Button
          type="button"
          onClick={() => setUploadModalOpen(true)}
          className="bg-[#3B7BF6] text-white shadow-[0_0_24px_rgba(59,123,246,0.25)] hover:bg-[#3B7BF6]/90"
        >
          <Plus className="size-4" />
          Upload Document
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <CapabilityStatsCard
          label="Total Documents"
          value={docs.length}
          icon={FileText}
        />
        <CapabilityStatsCard
          label="Domains Covered"
          value={domainOptions.length}
          icon={Grid3x3}
        />
        <CapabilityStatsCard
          label="Certifications"
          value={certOptions.length}
          icon={BadgeCheck}
        />
        <CapabilityStatsCard
          label="Last Updated"
          value={lastUpdated}
          icon={Clock}
        />
      </div>

      <div className="rounded-xl border border-[#2A3A60] bg-[#1E2F52] p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#94a3b8]" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search capability library"
              className="h-9 border-[#2A3A60] bg-[#1A2744] pl-9 text-[#f0f4ff] placeholder:text-[#94a3b8]"
            />
          </div>
          <SelectControl
            label="Domain"
            value={domainFilter}
            options={['all', ...domainOptions]}
            onChange={setDomainFilter}
          />
          <SelectControl
            label="Certification"
            value={certFilter}
            options={['all', ...certOptions]}
            onChange={setCertFilter}
          />
          <SelectControl
            label="Client Type"
            value={clientTypeFilter}
            options={['all', ...clientTypeOptions]}
            onChange={setClientTypeFilter}
          />
          {filtersActive && (
            <Button
              type="button"
              variant="ghost"
              onClick={clearFilters}
              className={cn(
                'text-[#3B7BF6] hover:bg-[#3B7BF6]/10 hover:text-[#3B7BF6]',
              )}
            >
              Clear Filters
            </Button>
          )}
        </div>
      </div>

      <DocListTable
        docs={filteredDocs}
        loading={loading}
        filtersActive={filtersActive}
        sortColumn={sortColumn}
        sortDir={sortDir}
        onSort={handleSort}
        onDeleted={(id) => setDocs((current) => current.filter((doc) => doc.id !== id))}
        onUploadClick={() => setUploadModalOpen(true)}
        onClearFilters={clearFilters}
      />

      <DocUploadModal
        open={uploadModalOpen}
        onOpenChange={setUploadModalOpen}
        onUploaded={handleUploaded}
      />
    </div>
  )
}
