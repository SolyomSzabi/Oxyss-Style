import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useConsent } from '../lib/consent.jsx'
import { NAV_LINKS, SHOP } from '../lib/shop.js'
import Logo from './Logo.jsx'
import LonghornSkull from './LonghornSkull.jsx'

const LEGAL_LINKS = [
  { to: '/privacy', key: 'footer.legal.privacy' },
  { to: '/cookies', key: 'footer.legal.cookies' },
  { to: '/terms', key: 'footer.legal.terms' },
]

const linkClass = 'text-led-dim transition-colors hover:text-led'

export default function SiteFooter() {
  const { t } = useTranslation()
  const { openSettings } = useConsent()

  return (
    <footer className="bg-wall-deep text-led">
      <div className="site-container grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="flex items-end gap-4">
            <Logo className="h-16" />
            <LonghornSkull tone="led" className="mb-1 w-16" />
          </div>
          <p className="mt-2 text-led-dim">{t('footer.brand.tagline')}</p>
          <ul className="mt-5 flex gap-4 text-sm">
            {SHOP.social.map((s) => (
              <li key={s.name}>
                <a href={s.href} target="_blank" rel="noopener noreferrer" className={linkClass}>
                  {s.name}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="text-lg font-semibold">{t('footer.contactInfo.title')}</h2>
          <address className="mt-3 space-y-2 text-sm not-italic text-led-dim">
            <p>
              <a href={SHOP.mapsUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
                {t('footer.contactInfo.address')}
              </a>
            </p>
            <p>
              <a href={SHOP.phoneHref} className={linkClass}>
                {SHOP.phoneDisplay}
              </a>
            </p>
            <p>
              <a href={`mailto:${SHOP.email}`} className={linkClass}>
                {SHOP.email}
              </a>
            </p>
          </address>
        </div>

        <div>
          <h2 className="text-lg font-semibold">{t('footer.hoursTitle')}</h2>
          <ul className="mt-3 space-y-2 text-sm text-led-dim tabular-nums">
            <li>{t('footer.contactInfo.hours.weekdays')}</li>
            <li>{t('footer.contactInfo.hours.saturday')}</li>
            <li>{t('footer.closedSunday')}</li>
          </ul>
        </div>

        <nav aria-label={t('footer.quickLinks.title')}>
          <h2 className="text-lg font-semibold">{t('footer.quickLinks.title')}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {NAV_LINKS.map((link) => (
              <li key={link.to}>
                <Link to={link.to} className={linkClass}>
                  {t(link.key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="border-t border-wall-line">
        <div className="site-container flex flex-col gap-4 py-6 text-xs text-led-dim lg:flex-row lg:items-center lg:justify-between">
          <p>{t('footer.bottom.copyright')}</p>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {LEGAL_LINKS.map((link) => (
              <li key={link.to}>
                <Link to={link.to} className={linkClass}>
                  {t(link.key)}
                </Link>
              </li>
            ))}
            <li>
              <a href="https://anpc.ro" target="_blank" rel="noopener noreferrer" className={linkClass}>
                ANPC
              </a>
            </li>
            <li>
              <button type="button" onClick={openSettings} className={`${linkClass} underline-offset-2`}>
                {t('footer.legal.cookieSettings')}
              </button>
            </li>
            <li>
              <Link to="/staff" className={linkClass}>
                {t('footer.bottom.staffLogin')}
              </Link>
            </li>
          </ul>
        </div>
        <p className="site-container pb-6 text-xs text-led-dim">
          {t('footer.developer.madeBy')} {SHOP.developer.name},{' '}
          <a href={SHOP.developer.phoneHref} className={linkClass}>
            {SHOP.developer.phoneDisplay}
          </a>
        </p>
      </div>
    </footer>
  )
}
