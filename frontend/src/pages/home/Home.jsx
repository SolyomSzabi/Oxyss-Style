import { useTranslation } from 'react-i18next'

export default function Home() {
  const { t } = useTranslation()

  return (
    <main className="flex min-h-svh items-center justify-center bg-neutral-950 text-neutral-100">
      <h1 className="text-4xl font-semibold tracking-tight">{t('home.hero.title')}</h1>
    </main>
  )
}
