import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'
import { debug, debugError } from '@/lib/debug'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const rawEmail = typeof body?.email === 'string' ? body.email : ''
    const email = rawEmail.trim().toLowerCase()
    debug('Login API called')

    if (!email || !EMAIL_PATTERN.test(email)) {
      return NextResponse.json(
        { error: 'Please enter a valid email address.' },
        { status: 400 }
      )
    }

    const supabase = await createClient()
    debug('Supabase client created')

    const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim()
    const baseUrl = (configuredAppUrl || new URL(request.url).origin).replace(/\/+$/, '')
    const redirectUrl = `${baseUrl}/auth/callback`
    debug('Redirect URL:', redirectUrl)

    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: redirectUrl,
      },
    })

    if (error) {
      debugError('OTP error:', error)
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    debug('OTP sent successfully')
    return NextResponse.json({ success: true })
  } catch (err) {
    debugError('API error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
