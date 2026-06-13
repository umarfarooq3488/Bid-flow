import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

const PUBLIC_ROUTES = ['/login', '/signup']
const PROTECTED_PREFIX = ['/dashboard', '/tenders', '/capability-library', '/settings']

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Check if the route is explicitly protected
  const isProtected = PROTECTED_PREFIX.some((p) => pathname.startsWith(p))

  // The root "/" is also protected (it's the dashboard)
  const isRoot = pathname === '/'

  const sessionCookie = request.cookies.get('__session')?.value

  if ((isProtected || isRoot) && !sessionCookie) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  // If user is logged in and hits /login or /signup, redirect to dashboard
  if (PUBLIC_ROUTES.includes(pathname) && sessionCookie) {
    return NextResponse.redirect(new URL('/', request.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
}
