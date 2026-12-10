import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

export default function NotFound() {
  const { t } = useTranslation()

  return (
    <section className="site-container py-24">
      <meta name="robots" content="noindex" />
      <h1 className="text-4xl md:text-5xl">{t('notFound.title')}</h1>
      <p className="mt-4 max-w-prose text-lg">{t('notFound.text')}</p>
      <Link
        to="/"
        className="btn-primary mt-8 min-h-11 px-5"
      >
        {t('notFound.home')}
      </Link>
    </section>
  )
}
