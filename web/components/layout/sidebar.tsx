'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { signOut } from 'firebase/auth'
import { useRouter } from 'next/navigation'
import {
  Database,
  FileText,
  LayoutDashboard,
  LogOut,
  Settings,
} from 'lucide-react'
import { auth } from '@/lib/firebase'
import { useAuthStore } from '@/components/auth-provider'
import { BidFlowLogo } from '@/components/brand/bidflow-logo'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/tenders', label: 'Tenders', icon: FileText },
  { href: '/capability-library', label: 'Capability Library', icon: Database },
]

export function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const user = useAuthStore((s) => s.user)

  function isActive(href: string) {
    if (href === '/') return pathname === '/'
    return pathname.startsWith(href)
  }

  async function handleSignOut() {
    if (auth) await signOut(auth)
    document.cookie = '__session=; path=/; max-age=0'
    router.replace('/login')
  }

  const initials =
    user?.displayName
      ?.split(' ')
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() ||
    user?.email?.[0]?.toUpperCase() ||
    'U'

  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-[#2a3a60] bg-[#1a2744] md:flex">
      <div className="flex h-16 items-center border-b border-[#2a3a60] px-5">
        <BidFlowLogo />
      </div>

      <nav className="flex flex-1 flex-col gap-1 p-3">
        {NAV_ITEMS.map((item) => {
          const active = isActive(item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-3 rounded-lg border-l-2 px-3 py-2.5 text-sm font-medium transition-colors',
                active
                  ? 'border-[#3b7bf6] bg-[#1e2f52] text-[#f0f4ff]'
                  : 'border-transparent text-[#94a3b8] hover:bg-[#1e2f52]/60 hover:text-[#f0f4ff]',
              )}
            >
              <item.icon className="size-5" />
              {item.label}
            </Link>
          )
        })}

        <div className="mt-auto">
          <Link
            href="/settings"
            className={cn(
              'flex items-center gap-3 rounded-lg border-l-2 px-3 py-2.5 text-sm font-medium transition-colors',
              isActive('/settings')
                ? 'border-[#3b7bf6] bg-[#1e2f52] text-[#f0f4ff]'
                : 'border-transparent text-[#94a3b8] hover:bg-[#1e2f52]/60 hover:text-[#f0f4ff]',
            )}
          >
            <Settings className="size-5" />
            Settings
          </Link>
        </div>
      </nav>

      <div className="border-t border-[#2a3a60] p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <Avatar className="size-9">
            <AvatarFallback className="bg-[#3b7bf6]/20 text-sm font-semibold text-[#3b7bf6]">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-[#f0f4ff]">
              {user?.displayName || 'User'}
            </p>
            <p className="truncate text-xs text-[#94a3b8]">
              {user?.email || ''}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            aria-label="Sign out"
            className="flex size-8 items-center justify-center rounded-md text-[#94a3b8] transition-colors hover:bg-[#1e2f52] hover:text-[#ef4444]"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </aside>
  )
}
