import { useTranslation } from 'react-i18next'

import OpenStatus from '../../components/OpenStatus.jsx'
import PageHeader from '../../components/PageHeader.jsx'
import { useConsent } from '../../lib/consent.jsx'
import { SHOP } from '../../lib/shop.js'

const MAP_EMBED =
  'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d2712.6948477512888!2d22.86645967677371!3d47.16383061844748!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x474865cedc1de883%3A0xeb99241c438a7776!2sOxyss%20Style!5e0!3m2!1shu!2sro!4v1763506134238!5m2!1shu!2sro'

export default function Contact() {
  const { t } = useTranslation()

  return (
    <>
      <PageHeader title={t('contact.page.title')} intro={t('contact.page.intro')} />

      <div className="site-container grid gap-14 py-16 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:py-20">
        <div className="space-y-10">
          <section aria-labelledby="visit-title">
            <h2 id="visit-title" className="text-2xl">{t('contact.page.visit')}</h2>
            <address className="mt-2 text-lg not-italic">{t('footer.contactInfo.address')}</address>
            <a href={SHOP.mapsUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center font-semibold underline decoration-muted underline-offset-4">
              {t('contact.page.directions')}
            </a>
          </section>

          <section aria-labelledby="call-title">
            <h2 id="call-title" className="text-2xl">{t('contact.page.call')}</h2>
            <p className="mt-2 text-lg">{t('contact.page.callText')}</p>
            <a href={SHOP.phoneHref} className="mt-2 inline-flex min-h-11 items-center font-display text-2xl tabular-nums underline decoration-oxblood decoration-4 underline-offset-4">
              {SHOP.phoneDisplay}
            </a>
            <p className="mt-1">
              <a href={`mailto:${SHOP.email}`} className="inline-flex min-h-11 items-center underline decoration-muted underline-offset-4">
                {SHOP.email}
              </a>
            </p>
          </section>

          <section aria-labelledby="hours-title">
            <h2 id="hours-title" className="text-2xl">{t('footer.hoursTitle')}</h2>
            <ul className="mt-2 space-y-1 text-lg tabular-nums">
              <li>{t('footer.contactInfo.hours.weekdays')}</li>
              <li>{t('footer.contactInfo.hours.saturday')}</li>
              <li>{t('footer.closedSunday')}</li>
            </ul>
            <OpenStatus className="mt-3 font-semibold" />
          </section>
        </div>

        <MapPanel />
      </div>
    </>
  )
}

function MapPanel() {
  const { t } = useTranslation()
  const { googleAllowed, choose } = useConsent()

  return (
    <div className="relative min-h-80 border-2 border-ink bg-paper-2 shadow-[6px_6px_0_var(--color-ink)] md:min-h-0">
      {googleAllowed ? (
        <iframe
          src={MAP_EMBED}
          title={t('contact.page.mapTitle')}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="absolute inset-0 h-full w-full border-0"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-start justify-center gap-4 p-8">
          <p className="max-w-[36ch] text-lg">{t('contact.page.mapConsent')}</p>
          <button
            type="button"
            onClick={() => choose(true)}
            className="btn-primary min-h-11 px-5"
          >
            {t('contact.page.showMap')}
          </button>
        </div>
      )}
    </div>
  )
}
