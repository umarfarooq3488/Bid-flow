'use client'

import { useRef, useState } from 'react'
import { UploadCloud, FileText, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

export function FileDropZone({
  accept,
  acceptLabel,
  file,
  onFile,
}: {
  accept: string
  acceptLabel: string
  file: File | null
  onFile: (file: File | null) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    setDragging(false)
    const dropped = e.dataTransfer.files?.[0]
    if (dropped) onFile(dropped)
  }

  if (file) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-[#2a3a60] bg-[#1e2f52]/60 p-4">
        <div className="flex size-10 items-center justify-center rounded-lg bg-[#3b7bf6]/10">
          <FileText className="size-5 text-[#3b7bf6]" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-[#f0f4ff]">
            {file.name}
          </p>
          <p className="text-xs text-muted-foreground">
            {(file.size / 1024 / 1024).toFixed(2)} MB
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onFile(null)}
          aria-label="Remove file"
        >
          <X />
        </Button>
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={cn(
        'flex w-full flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-8 text-center transition-colors',
        dragging
          ? 'border-[#3b7bf6] bg-[#3b7bf6]/10'
          : 'border-[#2a3a60] bg-[#1e2f52]/30 hover:border-[#3b7bf6]/60',
      )}
    >
      <div className="flex size-12 items-center justify-center rounded-full bg-[#3b7bf6]/10">
        <UploadCloud className="size-6 text-[#3b7bf6]" />
      </div>
      <div>
        <p className="text-sm font-medium text-[#f0f4ff]">
          Drag &amp; drop, or click to browse
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">{acceptLabel}</p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => onFile(e.target.files?.[0] ?? null)}
      />
    </button>
  )
}
