import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'
import { debugError } from '@/lib/debug'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const TOKEN_PATTERN = /^\d{6,10}$/

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const rawEmail = typeof body?.email === 'string' ? body.email : ''
    const email = rawEmail.trim().toLowerCase()
    const rawToken = typeof body?.token === 'string' ? body.token : ''
    const token = rawToken.trim()

    if (!email || !EMAIL_PATTERN.test(email)) {
      return NextResponse.json(
        { error: 'Please enter a valid email address.' },
        { status: 400 }
      )
    }

    if (!TOKEN_PATTERN.test(token)) {
      return NextResponse.json(
        { error: 'Please enter the code from your email.' },
        { status: 400 }
      )
    }

    const supabase = await createClient()
    const { error: verifyError } = await supabase.auth.verifyOtp({
      email,
      token,
      type: 'email',
    })

    if (verifyError) {
      debugError('OTP verification error:', verifyError)
      return NextResponse.json({ error: verifyError.message }, { status: 400 })
    }

    const { data: { user }, error: userError } = await supabase.auth.getUser()
    if (userError || !user) {
      debugError('Get user error after OTP verification:', userError)
      return NextResponse.json(
        { error: "We couldn't complete sign in. Please request a new code and try again." },
        { status: 400 }
      )
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('onboarding_completed')
      .eq('id', user.id)
      .maybeSingle()

    if (profileError) {
      debugError('Profile query error:', profileError)
      return NextResponse.json(
        { error: "We signed you in but couldn't load your profile. Please try again." },
        { status: 400 }
      )
    }

    const redirect = !profile || !profile.onboarding_completed ? '/onboarding' : '/dashboard'
    return NextResponse.json({ redirect })
  } catch (err) {
    debugError('Verify OTP API error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
