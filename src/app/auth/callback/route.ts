import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

const ALLOWED_OTP_TYPES = [
  'magiclink',
  'email',
  'signup',
  'invite',
  'recovery',
  'email_change',
] as const

type AllowedOtpType = (typeof ALLOWED_OTP_TYPES)[number]

function isAllowedOtpType(value: string | null): value is AllowedOtpType {
  return value !== null && (ALLOWED_OTP_TYPES as readonly string[]).includes(value)
}

function getSafeNext(searchParams: URLSearchParams): string | null {
  const next = searchParams.get('next')
  if (!next) return null
  if (!next.startsWith('/') || next.startsWith('//')) return null
  return next
}

function sanitizeErrorCode(value: string | null): string {
  if (!value) return 'authentication_failed'
  const normalized = value.trim().toLowerCase()
  if (normalized.includes('expired')) return 'otp_expired'
  const sanitized = normalized
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 64)
  return sanitized || 'authentication_failed'
}

function loginRedirect(origin: string, errorCode: string, next: string | null) {
  const params = new URLSearchParams({ error: sanitizeErrorCode(errorCode) })
  if (next) params.set('next', next)
  return NextResponse.redirect(`${origin}/login?${params.toString()}`)
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const tokenHash = searchParams.get('token_hash')
  const otpType = searchParams.get('type')
  const next = getSafeNext(searchParams)

  // Supabase may redirect back with error details instead of a code/token hash.
  const errorValues = [
    searchParams.get('error_code'),
    searchParams.get('error'),
    searchParams.get('error_description'),
  ].filter((value): value is string => Boolean(value))
  if (errorValues.length > 0) {
    const hasExpired = errorValues.some((value) => value.toLowerCase().includes('expired'))
    return loginRedirect(origin, hasExpired ? 'otp_expired' : errorValues[0], next)
  }

  if (!tokenHash && !code) {
    console.error('No code or token_hash in callback')
    return loginRedirect(origin, 'authentication_failed', next)
  }

  const supabase = await createClient()

  if (tokenHash) {
    if (!isAllowedOtpType(otpType)) {
      console.error('Invalid OTP type in auth callback')
      return loginRedirect(origin, 'authentication_failed', next)
    }

    const { error: verifyError } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: otpType,
    })

    if (verifyError) {
      console.error('OTP verification error:', verifyError)
      const isExpired =
        verifyError.code === 'otp_expired' || /expired/i.test(verifyError.message)
      return loginRedirect(origin, isExpired ? 'otp_expired' : 'authentication_failed', next)
    }
  } else if (code) {
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)

    if (exchangeError) {
      console.error('Session exchange error:', exchangeError)
      return loginRedirect(origin, 'exchange_failed', next)
    }
  }

  // Check if user needs onboarding
  const { data: { user }, error: userError } = await supabase.auth.getUser()

  if (userError) {
    console.error('Get user error:', userError)
    return loginRedirect(origin, 'get_user_failed', next)
  }

  if (!user) {
    console.error('No user after authentication')
    return loginRedirect(origin, 'no_user', next)
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('onboarding_completed')
    .eq('id', user.id)
    .maybeSingle()

  if (profileError) {
    console.error('Profile query error:', profileError)
    return loginRedirect(origin, 'profile_query_failed', next)
  }

  console.log('Onboarding completed:', profile?.onboarding_completed)

  // Missing profile row or incomplete onboarding both go to onboarding
  if (!profile || !profile.onboarding_completed) {
    return NextResponse.redirect(`${origin}/onboarding`)
  }

  return NextResponse.redirect(`${origin}${next ?? '/dashboard'}`)
}
