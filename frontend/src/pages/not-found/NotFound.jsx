import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import LonghornSkull from '../../components/LonghornSkull.jsx'

export default function NotFound() {
  const { t } = useTranslation()

  return (
    <section className="site-container py-24">
      <LonghornSkull className="mb-10 w-48" />
      <h1 className="text-4xl font-bold md:text-5xl">{t('notFound.title')}</h1>
      <p className="mt-4 max-w-prose text-lg">{t('notFound.text')}</p>
      <Link
        to="/"
        className="mt-8 inline-flex min-h-11 items-center bg-wall px-5 font-semibold text-led transition-colors hover:bg-wall-deep"
      >
        {t('notFound.home')}
      </Link>
    </section>
  )
}
