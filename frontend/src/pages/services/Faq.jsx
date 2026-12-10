import { useTranslation } from 'react-i18next'

import { faqItems } from '../../lib/faq.js'

/** Questions that open one by one; the answers are in the page either way. */
export default function Faq({ priceList }) {
  const { t, i18n } = useTranslation()

  return (
    <section aria-labelledby="faq-title" className="border-t border-paper-line">
      <div className="site-container grid gap-8 py-16 md:py-24 lg:grid-cols-[2fr_3fr] lg:gap-20">
        <h2 id="faq-title" className="text-3xl md:text-5xl">
          {t('faq.title')}
        </h2>
        <div className="border-t border-paper-line">
          {faqItems(t, i18n.resolvedLanguage, priceList).map(({ id, question, answer }) => (
            <details key={id} className="group border-b border-paper-line">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-6 py-4 text-lg font-semibold transition-colors hover:text-oak [&::-webkit-details-marker]:hidden">
                {question}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  className="h-4 w-4 shrink-0 stroke-oak transition-transform duration-300 group-open:rotate-45 motion-reduce:transition-none"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M8 1.5v13M1.5 8h13" />
                </svg>
              </summary>
              <p className="max-w-[60ch] pb-5 text-ink-2">{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
