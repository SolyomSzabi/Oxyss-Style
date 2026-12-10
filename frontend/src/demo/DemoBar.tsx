import type { ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'

import i18n from '../i18n.js'
import en from '../locales/en/demo.json'
import hu from '../locales/hu/demo.json'
import ro from '../locales/ro/demo.json'
import { type DemoRole, currentRole, resetDemo, switchRole } from './start.ts'

for (const [lng, bundle] of Object.entries({ ro, hu, en })) {
  i18n.addResourceBundle(lng, 'demo', bundle, true, true)
}

const linkClass = 'inline-flex min-h-11 items-center px-1 font-semibold underline underline-offset-4'

/** The strip on top of every demo page: what this is, and the way between its two sides. */
export default function DemoBar() {
  const { t } = useTranslation('demo')
  const inPanel = useLocation().pathname.startsWith('/staff')

  function changeRole(event: ChangeEvent<HTMLSelectElement>) {
    switchRole(event.target.value as DemoRole)
    window.location.assign('/demo/staff')
  }

  return (
    <aside aria-label={t('title')} className="demo-bar no-scrollbar overflow-x-auto">
      <p>
        <strong>{t('title')}</strong> <span className="hidden lg:inline">{t('about')}</span>
      </p>
      <div className="ml-auto flex items-center gap-x-2 sm:gap-x-4">
        {inPanel ? (
          <>
            <select
              aria-label={t('role')}
              defaultValue={currentRole()}
              onChange={changeRole}
              className="min-h-9 rounded bg-black/85 px-2 text-white"
            >
              <option value="owner">{t('owner')}</option>
              <option value="barber">{t('barber')}</option>
            </select>
            <Link to="/booking" className={linkClass}>
              {t('toBooking')}
            </Link>
          </>
        ) : (
          <Link to="/staff" className={linkClass}>
            {t('toPanel')}
          </Link>
        )}
        <button
          type="button"
          className={linkClass}
          onClick={() => {
            resetDemo()
            window.location.reload()
          }}
        >
          {t('reset')}
        </button>
      </div>
    </aside>
  )
}
