'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  createUserWithEmailAndPassword,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup,
} from 'firebase/auth'
import { Loader2, ShieldCheck, Sparkles, Trophy } from 'lucide-react'
import { auth, isFirebaseEnabled } from '@/lib/firebase'
import { BidFlowLogo } from '@/components/brand/bidflow-logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { GoogleIcon } from '@/components/brand/google-icon'

const FEATURES = [
  {
    icon: Sparkles,
    title: 'AI requirement extraction',
    desc: 'Parse 500-page RFPs into structured requirements in minutes.',
  },
  {
    icon: ShieldCheck,
    title: 'Automated compliance',
    desc: 'Match every mandatory requirement against your capability library.',
  },
  {
    icon: Trophy,
    title: 'Win probability scoring',
    desc: 'Get a data-driven GO / NO-GO recommendation before you bid.',
  },
]

export default function SignupPage() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (password !== confirm) {
      setError('Passwords do not match')
      return
    }
    setLoading(true)
    try {
      if (!isFirebaseEnabled || !auth) {
        router.replace('/')
        return
      }
      const cred = await createUserWithEmailAndPassword(auth, email, password)
      if (name) await updateProfile(cred.user, { displayName: name })
      router.replace('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create account')
    } finally {
      setLoading(false)
    }
  }

  async function handleGoogleSignup() {
    setError('')
    setLoading(true)
    try {
      if (!isFirebaseEnabled || !auth) {
        router.replace('/')
        return
      }
      await signInWithPopup(auth, new GoogleAuthProvider())
      router.replace('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sign up')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-[linear-gradient(180deg,#0F1629_0%,#1A2744_100%)] p-12 lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-[#3b7bf6]/20 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-32 -left-16 size-96 rounded-full bg-[#6c4ff6]/20 blur-3xl"
        />
        <BidFlowLogo />
        <div className="relative z-10 max-w-md">
          <h1 className="font-heading text-4xl font-extrabold leading-tight tracking-tight text-balance text-[#f0f4ff]">
            Win more bids. Write less proposals.
          </h1>
          <p className="mt-4 leading-relaxed text-[#94a3b8]">
            Create your BidFlow account and start turning tenders into winning
            proposals today.
          </p>
          <ul className="mt-10 flex flex-col gap-6">
            {FEATURES.map((f) => (
              <li key={f.title} className="flex gap-4">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-[#2a3a60] bg-[#1e2f52]/80 backdrop-blur-md">
                  <f.icon className="size-5 text-[#3b7bf6]" />
                </div>
                <div>
                  <p className="font-semibold text-[#f0f4ff]">{f.title}</p>
                  <p className="text-sm leading-relaxed text-[#94a3b8]">
                    {f.desc}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative z-10 text-xs text-[#4a5568]">
          © 2025 BidFlow. All rights reserved.
        </p>
      </section>

      <section className="flex items-center justify-center bg-background p-6 sm:p-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <BidFlowLogo />
          </div>
          <h2 className="font-heading text-2xl font-bold tracking-tight">
            Create your account
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Start winning more bids with BidFlow.
          </p>

          {error && (
            <Alert variant="destructive" className="mt-6">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleSignup} className="mt-6">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="name">Full name</FieldLabel>
                <Input
                  id="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Jane Doe"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <Input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="confirm">Confirm password</FieldLabel>
                <Input
                  id="confirm"
                  type="password"
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                />
              </Field>
              <Button
                type="submit"
                disabled={loading}
                className="h-10 w-full bg-[linear-gradient(135deg,#3b7bf6_0%,#6c4ff6_100%)] font-semibold text-white shadow-[0_0_24px_rgba(59,123,246,0.3)] hover:opacity-90"
              >
                {loading && <Loader2 data-icon="inline-start" className="animate-spin" />}
                Create account
              </Button>
            </FieldGroup>
          </form>

          <div className="my-6 flex items-center gap-3">
            <span className="h-px flex-1 bg-border" />
            <span className="text-xs text-muted-foreground">
              or continue with
            </span>
            <span className="h-px flex-1 bg-border" />
          </div>

          <Button
            variant="outline"
            onClick={handleGoogleSignup}
            disabled={loading}
            className="h-10 w-full"
          >
            <GoogleIcon data-icon="inline-start" />
            Sign up with Google
          </Button>

          <p className="mt-8 text-center text-sm text-muted-foreground">
            Already have an account?{' '}
            <Link
              href="/login"
              className="font-medium text-[#3b7bf6] hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>
      </section>
    </main>
  )
}
