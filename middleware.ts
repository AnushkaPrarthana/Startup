// This middleware runs on every request before the page renders.
// It handles three concerns:
// 1. Block unauthenticated access to protected routes
// 2. Redirect authenticated users away from auth pages
// 3. Force new users to complete the diagnostic before accessing any other page
//
// Performance note: the student_model query adds ~50-100ms latency per request.
// This is acceptable for an EdTech platform where page transitions are not
// sub-100ms critical. If this becomes a bottleneck, cache diagnostic_complete
// in the session JWT using Supabase custom claims.

import { createMiddlewareClient } from '@supabase/auth-helpers-nextjs';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  const response = NextResponse.next();
  const supabase = createMiddlewareClient({ req: request, res: response });

  const {
    data: { session },
  } = await supabase.auth.getSession();

  const { pathname } = request.nextUrl;

  // Public routes - always allow
  const publicRoutes = ['/', '/login', '/signup', '/auth/callback'];
  if (publicRoutes.includes(pathname)) {
    // If already logged in and visiting login/signup, redirect to dashboard
    if (session && (pathname === '/login' || pathname === '/signup')) {
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }
    return response;
  }

  // API routes - let them handle their own auth
  if (pathname.startsWith('/api/')) {
    return response;
  }

  // Protected routes - must be logged in
  if (!session) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // Logged in - check diagnostic completion
  // Only redirect to /diagnostic if not already there
  if (pathname !== '/diagnostic' && !pathname.startsWith('/diagnostic/')) {
    const { data: studentModel } = await supabase
      .from('student_model')
      .select('diagnostic_complete')
      .eq('user_id', session.user.id)
      .eq('diagnostic_complete', true)
      .limit(1)
      .maybeSingle();

    const diagnosticComplete = studentModel?.diagnostic_complete ?? false;

    if (!diagnosticComplete) {
      return NextResponse.redirect(new URL('/diagnostic', request.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
