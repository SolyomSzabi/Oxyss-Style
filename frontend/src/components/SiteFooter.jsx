import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useConsent } from '../lib/consent.jsx'
import { NAV_LINKS, SHOP } from '../lib/shop.js'
import Logo from './Logo.jsx'

const LEGAL_LINKS = [
  { to: '/privacy', key: 'footer.legal.privacy' },
  { to: '/cookies', key: 'footer.legal.cookies' },
  { to: '/terms', key: 'footer.legal.terms' },
]

const linkClass = 'text-muted transition-colors hover:text-ink'
// Footer links are small text; on a phone each still gets a 44px tall tap area.
const tapClass = `${linkClass} inline-flex min-h-11 items-center md:min-h-0`

export default function SiteFooter() {
  const { t } = useTranslation()
  const { openSettings } = useConsent()

  return (
    <footer className="border-t border-paper-line bg-paper-2 text-ink">
      <div className="site-container grid gap-8 py-10 sm:grid-cols-2 sm:gap-10 sm:py-14 lg:grid-cols-4">
        <div>
          <Logo className="h-16" />
          <p className="mt-2 text-muted">{t('footer.brand.tagline')}</p>
          <ul className="mt-3 flex gap-5 text-sm md:mt-5 md:gap-4">
            {SHOP.social.map((s) => (
              <li key={s.name}>
                <a href={s.href} target="_blank" rel="noopener noreferrer" className={tapClass}>
                  {s.name}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="text-base">{t('footer.contactInfo.title')}</h2>
          <address className="mt-2 text-sm not-italic text-muted md:mt-3 md:space-y-2">
            <p>
              <a href={SHOP.mapsUrl} target="_blank" rel="noopener noreferrer" className={tapClass}>
                {t('footer.contactInfo.address')}
              </a>
            </p>
            <p>
              <a href={SHOP.phoneHref} className={tapClass}>
                {SHOP.phoneDisplay}
              </a>
            </p>
            <p>
              <a href={`mailto:${SHOP.email}`} className={tapClass}>
                {SHOP.email}
              </a>
            </p>
          </address>
        </div>

        <div>
          <h2 className="text-base">{t('footer.hoursTitle')}</h2>
          <ul className="mt-3 space-y-2 text-sm text-muted tabular-nums">
            <li>{t('footer.contactInfo.hours.weekdays')}</li>
            <li>{t('footer.contactInfo.hours.saturday')}</li>
            <li>{t('footer.closedSunday')}</li>
          </ul>
        </div>

        {/* Left out on a phone: the same links are in the menu that stays at the top. */}
        <nav aria-label={t('footer.quickLinks.title')} className="hidden sm:block">
          <h2 className="text-base">{t('footer.quickLinks.title')}</h2>
          <ul className="mt-2 text-sm md:mt-3 md:space-y-2">
            {NAV_LINKS.map((link) => (
              <li key={link.to}>
                <Link to={link.to} className={tapClass}>
                  {t(link.key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="border-t border-paper-line">
        <div className="site-container flex flex-col gap-4 py-6 text-xs text-muted lg:flex-row lg:items-center lg:justify-between">
          <p>{t('footer.bottom.copyright')}</p>
          <ul className="flex flex-wrap gap-x-5 md:gap-y-2">
            {LEGAL_LINKS.map((link) => (
              <li key={link.to}>
                <Link to={link.to} className={tapClass}>
                  {t(link.key)}
                </Link>
              </li>
            ))}
            <li>
              <a href="https://anpc.ro" target="_blank" rel="noopener noreferrer" className={tapClass}>
                ANPC
              </a>
            </li>
            <li>
              <button type="button" onClick={openSettings} className={`${tapClass} underline-offset-2`}>
                {t('footer.legal.cookieSettings')}
              </button>
            </li>
            <li>
              {/* A plain link: the panel has one address, without a language in front. */}
              <a href="/staff" rel="nofollow" className={tapClass}>
                {t('footer.bottom.staffLogin')}
              </a>
            </li>
          </ul>
        </div>
        <p className="site-container pb-6 text-xs text-muted">
          {t('footer.developer.madeBy')} {SHOP.developer.name},{' '}
          <a href={SHOP.developer.phoneHref} className={linkClass}>
            {SHOP.developer.phoneDisplay}
          </a>
        </p>
      </div>
    </footer>
  )
}
