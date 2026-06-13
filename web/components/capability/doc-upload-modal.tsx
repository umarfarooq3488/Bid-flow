'use client'

import { useRef, useState } from 'react'
import type { ChangeEvent, DragEvent } from 'react'
import { CheckCircle2, CloudUpload, FileText, Loader2, X } from 'lucide-react'
import { uploadCapabilityDoc } from '@/lib/api'
import type { CapabilityDoc } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024
const ACCEPTED_EXTENSIONS = ['.pdf', '.docx', '.txt', '.csv', '.xlsx'] as const

interface DocUploadModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onUploaded: (doc: CapabilityDoc | CapabilityDoc[]) => void
}

function formatFileSize(size: number) {
  return `${(size / 1024 / 1024).toFixed(2)} MB`
}

function validateFile(file: File) {
  const extension = `.${file.name.split('.').pop()?.toLowerCase() || ''}`

  if (!ACCEPTED_EXTENSIONS.includes(extension as (typeof ACCEPTED_EXTENSIONS)[number])) {
    return 'Only PDF, DOCX, TXT, CSV, and XLSX files are supported.'
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return 'File size exceeds the 50MB limit. Please compress or split the document.'
  }

  return null
}

export function DocUploadModal({
  open,
  onOpenChange,
  onUploaded,
}: DocUploadModalProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  function resetState() {
    setFile(null)
    setDragging(false)
    setUploading(false)
    setProgress(0)
    setError(null)
    setSuccess(false)
  }

  function handleOpenChange(nextOpen: boolean) {
    if (uploading) return
    onOpenChange(nextOpen)
    if (!nextOpen) resetState()
  }

  function handleFile(nextFile: File | null) {
    setSuccess(false)
    setError(null)

    if (!nextFile) {
      setFile(null)
      return
    }

    const validationError = validateFile(nextFile)
    if (validationError) {
      setFile(null)
      setError(validationError)
      return
    }

    setFile(nextFile)
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    handleFile(event.target.files?.[0] ?? null)
    event.target.value = ''
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    handleFile(event.dataTransfer.files?.[0] ?? null)
  }

  async function handleUpload() {
    if (!file) {
      setError('Please select a file to upload.')
      return
    }

    setUploading(true)
    setError(null)
    setSuccess(false)
    setProgress(8)

    const timer = setInterval(() => {
      setProgress((current) => Math.min(current + 9, 90))
    }, 200)

    try {
      const result = await uploadCapabilityDoc(file)
      setProgress(100)
      setSuccess(true)
      onUploaded(result.data)
      setTimeout(() => {
        onOpenChange(false)
        resetState()
      }, 800)
    } catch (uploadError) {
      setProgress(0)
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : 'Upload failed. Please try again.',
      )
    } finally {
      clearInterval(timer)
      setUploading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg border-[#2A3A60] bg-[#1E2F52] text-[#f0f4ff]">
        <DialogHeader>
          <DialogTitle>Upload Capability Document</DialogTitle>
          <DialogDescription>
            Add to your company knowledge base
          </DialogDescription>
        </DialogHeader>

        <div
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={cn(
            'rounded-xl border-2 border-dashed p-8 text-center transition-all',
            dragging
              ? 'scale-[1.01] border-[#3B7BF6] bg-[#1E2F52] shadow-[0_0_24px_rgba(59,123,246,0.25)]'
              : 'border-[#2A3A60] bg-[#1A2744]/50',
          )}
        >
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#3B7BF6]/10 text-[#3B7BF6]">
            <CloudUpload className="size-6" />
          </div>
          <p className="mt-4 text-sm font-medium">
            Drag &amp; drop your document here
          </p>
          <div className="mt-2 flex items-center justify-center gap-2 text-sm text-[#94a3b8]">
            <span>or</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => inputRef.current?.click()}
              className="text-[#3B7BF6] hover:bg-[#3B7BF6]/10 hover:text-[#3B7BF6]"
              disabled={uploading}
            >
              Browse files
            </Button>
          </div>
          <p className="mt-3 text-xs text-[#94a3b8]">
            PDF, DOCX, TXT, CSV, XLSX · Max 50MB
          </p>
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.docx,.txt,.csv,.xlsx"
            className="hidden"
            onChange={handleInputChange}
          />
        </div>

        {file && (
          <div className="flex items-center gap-3 rounded-xl border border-[#2A3A60] bg-[#1A2744] p-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-[#3B7BF6]/10 text-[#3B7BF6]">
              <FileText className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{file.name}</p>
              <p className="text-xs text-[#94a3b8]">
                {formatFileSize(file.size)}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => handleFile(null)}
              disabled={uploading}
              aria-label="Remove selected file"
            >
              <X className="size-4" />
            </Button>
          </div>
        )}

        {uploading && (
          <div className="space-y-2">
            <div className="flex justify-between text-xs text-[#94a3b8]">
              <span>Uploading...</span>
              <span>{progress}%</span>
            </div>
            <Progress value={progress} />
          </div>
        )}

        {success && (
          <div className="flex items-center gap-2 text-sm font-medium text-[#22c55e]">
            <CheckCircle2 className="size-4" />
            Document uploaded successfully
          </div>
        )}

        {error && <p className="text-sm text-[#ef4444]">{error}</p>}

        <DialogFooter className="border-[#2A3A60] bg-[#1A2744]">
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={uploading}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleUpload}
            disabled={!file || uploading}
            className="bg-[#3B7BF6] text-white hover:bg-[#3B7BF6]/90"
          >
            {uploading && <Loader2 className="animate-spin" />}
            {uploading ? 'Uploading...' : 'Upload Document'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
