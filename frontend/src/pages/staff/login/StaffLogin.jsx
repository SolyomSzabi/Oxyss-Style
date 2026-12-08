import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useLocation } from 'react-router'

import LanguageSwitcher from '../../../components/LanguageSwitcher.jsx'
import Logo from '../../../components/Logo.jsx'
import Notice from '../../../components/staff/Notice.jsx'
import { inputClass, primaryButton } from '../../../components/staff/styles.js'
import { useAuth } from '../../../lib/staffAuth.jsx'

const REASONS = ['ended', 'expired', 'signedOut']

/** Only ever return to a page inside the staff panel. */
function safeTarget(from) {
  return typeof from === 'string' && /^\/staff([/?]|$)/.test(from) ? from : '/staff'
}

function failureKey(error) {
  switch (error?.status) {
    case 401:
      return 'login.wrong'
    case 429:
      return 'login.tooMany'
    case 0:
      return 'errors.network'
    case 422:
      return 'errors.invalid'
    default:
      return 'errors.generic'
  }
}

export default function StaffLogin() {
  const { t } = useTranslation('staff')
  const { status, login } = useAuth()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)

  const reason = REASONS.includes(location.state?.reason) ? location.state.reason : null

  if (status === 'in') return <Navigate to={safeTarget(location.state?.from)} replace />

  async function onSubmit(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setFailure(null)
    try {
      // The username is trimmed, the password never is.
      await login(username.trim(), password)
    } catch (error) {
      setFailure(failureKey(error))
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-svh flex-col bg-ink text-bone">
      <div className="neon-edge-b site-container relative flex h-16 items-center justify-between">
        <Logo className="h-9" label="Oxyss" />
        <LanguageSwitcher />
      </div>
      <main className="flex flex-1 items-start justify-center px-5 pt-8 pb-16 md:items-center md:pt-0">
        <div className="w-full max-w-sm border-2 border-bone bg-paper p-6 text-ink shadow-[6px_6px_0_var(--color-mustard)] md:p-8">
          <h1 className="text-3xl">{t('login.title')}</h1>
          {reason && <Notice className="mt-4">{t(`login.reasons.${reason}`)}</Notice>}
          <form method="post" onSubmit={onSubmit} className="mt-6 space-y-5">
            <div>
              <label htmlFor="staff-username" className="font-semibold">
                {t('login.username')}
              </label>
              <input
                id="staff-username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required
                maxLength={64}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="staff-password" className="font-semibold">
                {t('login.password')}
              </label>
              <input
                id="staff-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                maxLength={128}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={inputClass}
              />
            </div>
            <Notice tone="error">{failure && t(failure)}</Notice>
            <button type="submit" disabled={busy} className={`${primaryButton} min-h-12 w-full`}>
              {busy ? t('login.submitting') : t('login.submit')}
            </button>
          </form>
        </div>
      </main>
    </div>
  )
}
