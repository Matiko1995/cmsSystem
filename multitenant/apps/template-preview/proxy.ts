import { NextResponse, type NextRequest } from 'next/server'

export function proxy(request: NextRequest) {
  const host = request.headers.get('host') ?? ''
  if (!/^(?:127\.0\.0\.1|localhost|\[::1\]):3430$/.test(host)) return new NextResponse('Local template preview only', { status: 404, headers: { 'X-Robots-Tag': 'noindex, nofollow' } })
  const headers = new Headers(request.headers)
  headers.set('x-template-locale', request.nextUrl.pathname.split('/')[1] === 'en' ? 'en' : 'zh')
  return NextResponse.next({ request: { headers } })
}
