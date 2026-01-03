import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getToken } from 'next-auth/jwt'

// Paths that require authentication
const protectedPaths = [
  '/dashboard',
  '/documents',
]

// Paths that should redirect authenticated users
const authPaths = [
  '/api/auth/signin',
]

// Public paths that don't require authentication
const publicPaths = [
  '/',
  '/sign',
  '/api/auth',
  '/api/documents', // Document API needs partial public access for signers
]

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Check if this is a protected path
  const isProtectedPath = protectedPaths.some(
    (path) => pathname.startsWith(path)
  )

  // Check if this is an auth path (signin, etc.)
  const isAuthPath = authPaths.some((path) => pathname.startsWith(path))

  // Check if this is a public path
  const isPublicPath = publicPaths.some((path) => pathname.startsWith(path))

  // Get the session token
  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  })

  const isAuthenticated = !!token

  // Redirect unauthenticated users trying to access protected routes
  if (isProtectedPath && !isAuthenticated) {
    const signInUrl = new URL('/api/auth/signin', request.url)
    signInUrl.searchParams.set('callbackUrl', pathname)
    return NextResponse.redirect(signInUrl)
  }

  // Redirect authenticated users away from auth pages to dashboard
  if (isAuthPath && isAuthenticated) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  // For API routes, add some security headers
  if (pathname.startsWith('/api/')) {
    const response = NextResponse.next()

    // Add security headers
    response.headers.set('X-Content-Type-Options', 'nosniff')
    response.headers.set('X-Frame-Options', 'DENY')
    response.headers.set('X-XSS-Protection', '1; mode=block')

    return response
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public files (public folder)
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
