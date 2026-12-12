import React, { useState } from 'react'
import { Building2, GraduationCap, Lock, Mail, User, X } from 'lucide-react'
import { post, setStoredSession } from '../api'
import type { AuthResponse, UserProfile, UserRole } from '../types'
import { Logo } from './UiPrimitives'

export function AuthModal({
  onClose,
  onSuccess,
}: {
  onClose: () => void
  onSuccess: (user: UserProfile) => void
}) {
  const [mode, setMode] = useState<'login' | 'register'>('register')
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<UserRole>('founder')
  const [institution, setInstitution] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res =
        mode === 'register'
          ? await post<AuthResponse>('/auth/register', {
              email,
              full_name: fullName,
              password,
              role,
              institution,
            })
          : await post<AuthResponse>('/auth/login', {
              email,
              password,
            })
      setStoredSession(res.access_token, res.user)
      onSuccess(res.user)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Account authentication">
      <div className="modal-panel">
        <div className="modal-head">
          <Logo />
          <button className="icon-button" onClick={onClose} aria-label="Close authentication modal">
            <X />
          </button>
        </div>

        <div className="segmented-tabs">
          <button
            type="button"
            className={mode === 'register' ? 'active' : ''}
            onClick={() => {
              setMode('register')
              setError('')
            }}
          >
            Create Account
          </button>
          <button
            type="button"
            className={mode === 'login' ? 'active' : ''}
            onClick={() => {
              setMode('login')
              setError('')
            }}
          >
            Sign In
          </button>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {mode === 'register' && (
            <>
              <div className="role-selector">
                <button
                  type="button"
                  className={role === 'founder' ? 'role-card active' : 'role-card'}
                  onClick={() => setRole('founder')}
                >
                  <GraduationCap />
                  <div>
                    <b>Student / Founder</b>
                    <small>Plan, simulate & track ventures</small>
                  </div>
                </button>
                <button
                  type="button"
                  className={role === 'incubator' ? 'role-card active' : 'role-card'}
                  onClick={() => setRole('incubator')}
                >
                  <Building2 />
                  <div>
                    <b>Incubator / Mentor</b>
                    <small>View consented student cohorts</small>
                  </div>
                </button>
              </div>

              <label className="field">
                <span>Full Name</span>
                <div className="input-icon">
                  <User />
                  <input
                    required
                    minLength={2}
                    placeholder="Aarav Mehta"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
              </label>

              <label className="field">
                <span>College / E-Cell / Institution (optional)</span>
                <div className="input-icon">
                  <Building2 />
                  <input
                    placeholder="IIT / NIT / Campus E-Cell"
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                  />
                </div>
              </label>
            </>
          )}

          <label className="field">
            <span>Email Address</span>
            <div className="input-icon">
              <Mail />
              <input
                type="email"
                required
                placeholder="founder@campus.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </label>

          <label className="field">
            <span>Password {mode === 'register' && <small>(min 8 characters)</small>}</span>
            <div className="input-icon">
              <Lock />
              <input
                type="password"
                required
                minLength={mode === 'register' ? 8 : 1}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </label>

          {error && <div className="inline-alert error">{error}</div>}

          <button type="submit" className="button primary full-width" disabled={busy}>
            {busy ? 'Authenticating…' : mode === 'register' ? 'Create Workspace Account' : 'Sign In to Workspace'}
          </button>

          <button type="button" className="button ghost full-width" onClick={onClose}>
            Continue in Registration-Free Demo Mode
          </button>
        </form>
      </div>
    </div>
  )
}
