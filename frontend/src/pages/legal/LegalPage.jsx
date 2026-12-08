import { useTranslation } from 'react-i18next'

import PageHeader from '../../components/PageHeader.jsx'

/*
  Shared frame for the legal pages. Their text is in Romanian only on purpose: the
  Romanian version is the legally binding one (owner decision, 2026-12-02), so it lives
  in the page components instead of the translation files. Visitors reading in another
  language get a one-line note saying so.
*/
export default function LegalPage({ title, updated, children }) {
  const { t, i18n } = useTranslation()

  return (
    <>
      <PageHeader title={title} intro={`Ultima actualizare: ${updated}`} />
      <div className="site-container py-14 md:py-20">
        {i18n.resolvedLanguage !== 'ro' && (
          <p lang={i18n.resolvedLanguage} className="mb-10 max-w-[70ch] border-l-2 border-oxblood pl-4 text-lg">
            {t('legal.romanianOnly')}
          </p>
        )}
        <article
          lang="ro"
          className="max-w-[70ch] text-[1.05rem] leading-relaxed [&_a]:font-semibold [&_a]:underline [&_a]:decoration-muted [&_a]:underline-offset-2 [&_h2]:mt-12 [&_h2]:mb-3 [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:text-lg [&_h3]:font-semibold [&_li]:mt-1.5 [&_p]:mt-3 [&_table]:mt-4 [&_table]:w-full [&_table]:text-left [&_table]:text-sm [&_td]:border-b [&_td]:border-paper-2 [&_td]:py-2 [&_td]:pr-4 [&_td]:align-top [&_th]:border-b-2 [&_th]:border-muted/40 [&_th]:py-2 [&_th]:pr-4 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-6"
        >
          {children}
        </article>
      </div>
    </>
  )
}
