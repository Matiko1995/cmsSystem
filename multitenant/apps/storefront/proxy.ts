import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'

export async function proxy(request: NextRequest) {
  const forwarded = new Headers(request.headers)
  forwarded.set('x-cms-locale', request.nextUrl.pathname.startsWith('/zh') || request.nextUrl.pathname.startsWith('/admin') ? 'zh-CN' : 'en')
  forwarded.set('x-cms-admin', /^\/admin(?:\/|$)/.test(request.nextUrl.pathname) ? 'yes' : 'no')
  let response = NextResponse.next({ request: { headers: forwarded } })
  if (request.nextUrl.pathname.startsWith('/admin') && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: values => { values.forEach(({ name, value }) => request.cookies.set(name, value)); response = NextResponse.next({ request: { headers: forwarded } }); values.forEach(({ name, value, options }) => response.cookies.set(name, value, options)) },
    } })
    await client.auth.getUser()
  }
  return response
}
export const config = { matcher: ['/((?!_next/static|_next/image|themes/|favicon.ico).*)'] }
