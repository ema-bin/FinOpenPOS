import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { cookies, headers } from 'next/headers'
import { isSecureRequest } from '@/lib/supabase/secure-cookies'
import { withSessionCookieOptions } from '@/lib/supabase/session-cookies'
import { clubIdFromAuthCookies } from '@/lib/clubs/session-club'
import { scopeClubClient } from '@/lib/clubs/scope-club-client'

export function createClient() {
  const cookieStore = cookies()

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY!,
    {
      cookieOptions: { httpOnly: true, sameSite: "lax", path: "/" },
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(
          cookiesToSet: Array<{
            name: string
            value: string
            options?: CookieOptions
          }>
        ) {
          try {
            const secure = isSecureRequest(headers())
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, withSessionCookieOptions(secure, options))
            )
          } catch {
            // Called from a Server Component – safe to ignore
          }
        },
      },
    }
  )

  const clubId = clubIdFromAuthCookies(cookieStore.getAll())
  return clubId == null ? supabase : scopeClubClient(supabase, clubId)
}
