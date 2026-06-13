'use client'

import { create } from 'zustand'
import { onAuthStateChanged, type User } from 'firebase/auth'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { auth, isFirebaseEnabled } from '@/lib/firebase'

interface AuthState {
  user: User | null
  loading: boolean
  setUser: (user: User | null) => void
  setLoading: (loading: boolean) => void
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loading: true,
  setUser: (user) => set({ user }),
  setLoading: (loading) => set({ loading }),
}))

// Demo user used when Firebase credentials are not configured.
const DEMO_USER = {
  uid: 'demo-user',
  displayName: 'Demo User',
  email: 'demo@bidflow.app',
} as unknown as User

const PUBLIC_ROUTES = ['/login', '/signup']

/**
 * Set or clear the __session cookie so the Next.js middleware can
 * perform server-side route protection without calling Firebase.
 */
function setSessionCookie(token: string | null) {
  if (token) {
    document.cookie = `__session=${token}; path=/; max-age=${60 * 60 * 24 * 7}; SameSite=Lax`
  } else {
    document.cookie = '__session=; path=/; max-age=0'
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { setUser, setLoading, user, loading } = useAuthStore()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (!isFirebaseEnabled || !auth) {
      // Demo mode: sign in automatically with a mock user.
      setUser(DEMO_USER)
      setSessionCookie('demo')
      setLoading(false)
      return
    }
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        // Get the ID token and set the session cookie for middleware
        const token = await firebaseUser.getIdToken()
        setSessionCookie(token)
      } else {
        setSessionCookie(null)
      }
      setUser(firebaseUser)
      setLoading(false)
    })
    return () => unsubscribe()
  }, [setUser, setLoading])

  useEffect(() => {
    if (loading) return
    const isPublic = PUBLIC_ROUTES.includes(pathname)
    if (!user && !isPublic) {
      router.replace('/login')
    } else if (user && isPublic) {
      router.replace('/')
    }
  }, [user, loading, pathname, router])

  return <>{children}</>
}

