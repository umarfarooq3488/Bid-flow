'use client'

import { signOut } from 'firebase/auth'
import { useRouter } from 'next/navigation'
import { LogOut } from 'lucide-react'
import { auth } from '@/lib/firebase'
import { useAuthStore } from '@/components/auth-provider'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'

export default function SettingsPage() {
  const router = useRouter()
  const user = useAuthStore((s) => s.user)
  const apiUrl =
    process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1'

  async function handleSignOut() {
    if (auth) await signOut(auth)
    router.replace('/login')
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div>
        <h2 className="font-heading text-2xl font-bold tracking-tight">
          Settings
        </h2>
        <p className="text-sm text-muted-foreground">
          Manage your profile and environment.
        </p>
      </div>

      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardHeader>
          <CardTitle className="text-base">Profile</CardTitle>
          <CardDescription>Read-only account details.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-muted-foreground">Display name</span>
            <span className="text-sm font-medium text-[#f0f4ff]">
              {user?.displayName || '—'}
            </span>
          </div>
          <Separator className="bg-[#2a3a60]" />
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-muted-foreground">Email</span>
            <span className="text-sm font-medium text-[#f0f4ff]">
              {user?.email || '—'}
            </span>
          </div>
        </CardContent>
      </Card>

      <Card className="border-[#2a3a60] bg-[#1a2744]">
        <CardHeader>
          <CardTitle className="text-base">Environment</CardTitle>
          <CardDescription>Backend connection details.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-muted-foreground">API URL</span>
            <span className="font-mono text-sm text-[#f0f4ff]">{apiUrl}</span>
          </div>
        </CardContent>
      </Card>

      <Button
        variant="outline"
        onClick={handleSignOut}
        className="w-fit border-[#ef4444]/30 text-[#ef4444] hover:bg-[#ef4444]/10 hover:text-[#ef4444]"
      >
        <LogOut data-icon="inline-start" />
        Sign out
      </Button>
    </div>
  )
}
