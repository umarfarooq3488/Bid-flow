'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { signOut } from 'firebase/auth'
import {
  Database,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
} from 'lucide-react'
import { auth } from '@/lib/firebase'
import { useAuthStore } from '@/components/auth-provider'
import { BidFlowLogo } from '@/components/brand/bidflow-logo'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/tenders', label: 'Tenders', icon: FileText },
  { href: '/capability-library', label: 'Capability Library', icon: Database },
  { href: '/settings', label: 'Settings', icon: Settings },
]

function deriveTitle(pathname: string): string {
  if (pathname === '/') return 'Dashboard'
  if (pathname.startsWith('/tenders')) return 'Tenders'
  if (pathname.startsWith('/capability-library')) return 'Capability Library'
  if (pathname.startsWith('/settings')) return 'Settings'
  return 'BidFlow'
}

export function Topbar() {
  const pathname = usePathname()
  const router = useRouter()
  const title = deriveTitle(pathname)

  function isActive(href: string) {
    if (href === '/') return pathname === '/'
    return pathname.startsWith(href)
  }

  async function handleSignOut() {
    if (auth) await signOut(auth)
    document.cookie = '__session=; path=/; max-age=0'
    router.replace('/login')
  }

  return (
    <header className="flex h-16 shrink-0 items-center gap-3 border-b border-[#2a3a60] bg-[#0f1629]/80 px-4 backdrop-blur-md md:px-8">
      <Sheet>
        <SheetTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label="Open menu"
            />
          }
        >
          <Menu />
        </SheetTrigger>
        <SheetContent side="left" className="w-64 border-[#2a3a60] bg-[#1a2744] p-0">
          <SheetHeader className="border-b border-[#2a3a60] px-5 py-4">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <BidFlowLogo />
          </SheetHeader>
          <nav className="flex flex-col gap-1 p-3">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.href)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex items-center gap-3 rounded-lg border-l-2 px-3 py-2.5 text-sm font-medium',
                    active
                      ? 'border-[#3b7bf6] bg-[#1e2f52] text-[#f0f4ff]'
                      : 'border-transparent text-[#94a3b8]',
                  )}
                >
                  <item.icon className="size-5" />
                  {item.label}
                </Link>
              )
            })}
            <button
              type="button"
              onClick={handleSignOut}
              className="mt-2 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-[#94a3b8] hover:text-[#ef4444]"
            >
              <LogOut className="size-5" />
              Sign out
            </button>
          </nav>
        </SheetContent>
      </Sheet>

      <h1 className="font-heading text-lg font-bold tracking-tight text-[#f0f4ff]">
        {title}
      </h1>
    </header>
  )
}
