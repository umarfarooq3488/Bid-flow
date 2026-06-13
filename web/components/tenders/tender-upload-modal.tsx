'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Circle, Loader2, Plus, FileText } from 'lucide-react'
import { toast } from 'sonner'
import { uploadTender } from '@/lib/api'
import { FileDropZone } from '@/components/shared/file-drop-zone'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'

type StepStatus = 'pending' | 'active' | 'done'

interface Step {
  label: string
  detail: string
  durationMs: number // estimated time for this step
}

const STEPS: Step[] = [
  { label: 'Uploading document',         detail: 'Sending file to server…',              durationMs: 4_000 },
  { label: 'Extracting requirements',    detail: 'AI reading tender sections…',          durationMs: 30_000 },
  { label: 'Finalising',                 detail: 'Saving extraction results…',           durationMs: 4_000 },
]

function StepRow({ step, status }: { step: Step; status: StepStatus }) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 shrink-0">
        {status === 'done' ? (
          <CheckCircle2 className="size-5 text-emerald-400" />
        ) : status === 'active' ? (
          <Loader2 className="size-5 animate-spin text-[#3b7bf6]" />
        ) : (
          <Circle className="size-5 text-[#2a3a60]" />
        )}
      </div>
      <div className="flex flex-col">
        <span
          className={
            status === 'done'
              ? 'text-sm font-medium text-emerald-400'
              : status === 'active'
                ? 'text-sm font-medium text-[#f0f4ff]'
                : 'text-sm text-[#4a5a80]'
          }
        >
          {step.label}
        </span>
        {status === 'active' && (
          <span className="text-xs text-muted-foreground">{step.detail}</span>
        )}
      </div>
    </div>
  )
}

export function TenderUploadModal({
  onUploaded,
}: {
  onUploaded?: () => void
} = {}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [activeStep, setActiveStep] = useState(-1)
  const [progress, setProgress] = useState(0)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Advance through steps on a time-based estimate
  function startStepTimer(fromStep: number) {
    if (fromStep >= STEPS.length - 1) return
    const duration = STEPS[fromStep].durationMs
    timerRef.current = setTimeout(() => {
      setActiveStep((s) => {
        const next = s + 1
        startStepTimer(next)
        return next
      })
    }, duration)
  }

  function clearTimer() {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  // Drive the progress bar based on active step + elapsed time
  useEffect(() => {
    if (!uploading) return
    const totalMs = STEPS.reduce((s, st) => s + st.durationMs, 0)
    const elapsed = STEPS.slice(0, activeStep).reduce((s, st) => s + st.durationMs, 0)
    const stepFraction = activeStep < STEPS.length ? (STEPS[activeStep]?.durationMs ?? 0) : 0
    const baseProgress = Math.min((elapsed / totalMs) * 95, 90)
    setProgress(baseProgress)

    // Smoothly advance within current step
    const interval = setInterval(() => {
      setProgress((p) => {
        const cap = Math.min(((elapsed + stepFraction) / totalMs) * 95, 90)
        return Math.min(p + 0.5, cap)
      })
    }, 200)
    return () => clearInterval(interval)
  }, [activeStep, uploading])

  async function handleUpload() {
    if (!file) return
    setUploading(true)
    setActiveStep(0)
    startStepTimer(0)
    try {
      const result = await uploadTender(file)
      clearTimer()
      setActiveStep(STEPS.length) // all done
      setProgress(100)
      toast.success('Tender uploaded & processed', {
        description: `${file.name} has been extracted successfully.`,
      })
      onUploaded?.()
      setOpen(false)
      setFile(null)
      router.push(`/tenders/${result.tender_id}`)
    } catch (err) {
      clearTimer()
      toast.error('Upload failed', {
        description: err instanceof Error ? err.message : undefined,
      })
    } finally {
      setUploading(false)
      setActiveStep(-1)
      setProgress(0)
    }
  }

  function getStepStatus(idx: number): StepStatus {
    if (activeStep === STEPS.length || idx < activeStep) return 'done'
    if (idx === activeStep) return 'active'
    return 'pending'
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!uploading) setOpen(v) }}>
      <DialogTrigger
        render={
          <Button className="bg-[linear-gradient(135deg,#3b7bf6_0%,#6c4ff6_100%)] font-semibold text-white shadow-[0_0_24px_rgba(59,123,246,0.3)] hover:opacity-90" />
        }
      >
        <Plus data-icon="inline-start" />
        Upload Tender
      </DialogTrigger>
      <DialogContent className="border-[#2a3a60] bg-[#1e2f52]">
        <DialogHeader>
          <DialogTitle>Upload tender document</DialogTitle>
          <DialogDescription>
            Upload an RFP or tender document. BidFlow will extract requirements
            automatically using your capability library.
          </DialogDescription>
        </DialogHeader>

        {!uploading ? (
          <FileDropZone
            accept=".pdf,.docx"
            acceptLabel="PDF or DOCX (50–500 pages supported)"
            file={file}
            onFile={setFile}
          />
        ) : (
          <div className="flex flex-col gap-5 rounded-xl border border-[#2a3a60] bg-[#162038] p-5">
            {/* File name pill */}
            {file && (
              <div className="flex items-center gap-2 rounded-lg bg-[#1e2f52] px-3 py-2">
                <FileText className="size-4 shrink-0 text-[#3b7bf6]" />
                <span className="truncate text-xs text-[#94a3b8]">{file.name}</span>
              </div>
            )}
            {/* Steps */}
            <div className="flex flex-col gap-3">
              {STEPS.map((step, idx) => (
                <StepRow key={step.label} step={step} status={getStepStatus(idx)} />
              ))}
            </div>
            {/* Progress bar */}
            <div className="flex flex-col gap-1.5">
              <Progress value={progress} className="h-1.5" />
              <p className="text-right text-[10px] text-[#4a5a80]">
                {Math.round(progress)}% complete
              </p>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button
            disabled={!file || uploading}
            onClick={handleUpload}
            className="bg-[#3b7bf6] text-white hover:bg-[#3b7bf6]/90"
          >
            {uploading ? (
              <>
                <Loader2 data-icon="inline-start" className="animate-spin" />
                Processing…
              </>
            ) : (
              'Upload & Process'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
