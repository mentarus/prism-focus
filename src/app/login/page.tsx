'use client'

import { Suspense, useState } from 'react'
import Image from 'next/image'
import { useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

const LOGIN_ERROR_MESSAGES: Record<string, string> = {
  authentication_failed:
    "We couldn't sign you in. Please request a new magic link and try again.",
  exchange_failed:
    'We could not complete your sign in. Please open the link in the same browser you requested it from, or request a new link.',
  otp_expired:
    'This link expired or was already used — some email security scanners open links automatically. Please request a new one.',
  profile_query_failed:
    "We signed you in but couldn't load your profile. Please try again or contact support.",
}

const CODE_PATTERN = /^\d{6,10}$/

function getLoginErrorMessage(code: string | null): string | null {
  if (!code) return null
  const normalized = code.trim().toLowerCase()
  if (normalized === 'link_expired' || normalized.includes('expired')) {
    return LOGIN_ERROR_MESSAGES.otp_expired
  }
  return (
    LOGIN_ERROR_MESSAGES[normalized] ||
    'Sign in failed. Please request a new magic link and try again.'
  )
}

function LoginForm() {
  const searchParams = useSearchParams()
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [linkSentTo, setLinkSentTo] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [verifying, setVerifying] = useState(false)

  const urlErrorMessage = getLoginErrorMessage(searchParams.get('error'))

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    setLoading(true)
    setMessage(null)
    setLinkSentTo(null)
    setCode('')

    const normalizedEmail = email.trim().toLowerCase()

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalizedEmail }),
      })

      const data = await res.json()

      if (!res.ok) {
        setMessage({ type: 'error', text: data.error })
      } else {
        setLinkSentTo(normalizedEmail)
        setMessage({
          type: 'success',
          text: 'Check your email for the magic link!',
        })
      }
    } catch {
      setMessage({ type: 'error', text: 'An error occurred. Please try again.' })
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitted(true)

    const token = code.trim()
    if (!CODE_PATTERN.test(token) || !linkSentTo) {
      setMessage({ type: 'error', text: 'Please enter the code from your email.' })
      return
    }

    setVerifying(true)
    setMessage(null)

    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: linkSentTo, token }),
      })

      const data = await res.json()

      if (!res.ok) {
        setMessage({ type: 'error', text: data.error })
      } else {
        window.location.assign(data.redirect)
      }
    } catch {
      setMessage({ type: 'error', text: 'An error occurred. Please try again.' })
    } finally {
      setVerifying(false)
    }
  }

  const displayedMessage =
    message ||
    (!submitted && urlErrorMessage ? { type: 'error' as const, text: urlErrorMessage } : null)

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            <Image
              src="/assets/prism_logo.png"
              alt="Prism Focus Logo"
              width={64}
              height={64}
              className="h-16 w-16"
            />
          </div>
          <CardTitle className="text-3xl font-bold">Prism Focus</CardTitle>
          <CardDescription>LGBTQ+ Founder Community</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleMagicLink} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
              />
            </div>

            {displayedMessage && (
              <div
                className={`rounded-md p-4 text-sm ${
                  displayedMessage.type === 'success'
                    ? 'bg-green-50 text-green-800'
                    : 'bg-red-50 text-red-800'
                }`}
              >
                {displayedMessage.text}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Sending...' : 'Send Magic Link'}
            </Button>
          </form>

          {linkSentTo && (
            <form onSubmit={handleVerifyCode} className="mt-6 space-y-4 border-t pt-6">
              <div className="space-y-2">
                <Label htmlFor="otp-code">Code from your email</Label>
                <Input
                  id="otp-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Enter code"
                  maxLength={10}
                />
              </div>

              <Button type="submit" className="w-full" disabled={verifying}>
                {verifying ? 'Verifying...' : 'Verify'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  )
}
