import { useTranslation } from 'react-i18next'

import type { Answer } from '../../api/types.ts'
import SectionTitle from '../../components/SectionTitle.jsx'
import { useConsent } from '../../lib/consent.jsx'
import { localeFor } from '../../lib/format.ts'
import { useApi } from '../../lib/useApi.ts'

type Reviews = Answer<'/reviews'>
type Review = Reviews['reviews'][number]

/*
  Review texts come through our own API, so they show for everyone. Reviewer photos load
  from Google's servers, so they only appear after consent; otherwise an initial is shown.
*/
export default function HomeReviews() {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const { data } = useApi<Reviews>(`/reviews?lang=${lang}`)

  if (!data?.reviews.length) return null

  return (
    <section aria-labelledby="reviews-title" className="bg-paper-2">
      <div className="site-container py-20 md:py-28">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-8">
          <SectionTitle id="reviews-title">{t('reviews.title')}</SectionTitle>
          {data.rating != null && <Summary rating={data.rating} total={data.total_ratings ?? 0} lang={lang} />}
        </div>

        <ul className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {data.reviews.map((review, index) => (
            <ReviewCard key={index} review={review} />
          ))}
          {/* Google sends at most five, so on three columns this fills the sixth place. */}
          {data.url && (
            <li className="flex items-center justify-center rounded-lg border border-ink/15 p-6">
              <a href={data.url} target="_blank" rel="noopener noreferrer" className="text-link">
                {t('reviews.viewAll')}
              </a>
            </li>
          )}
        </ul>
      </div>
    </section>
  )
}

/** The average and how many reviews it comes from; the count names Google Maps, as Google requires. */
function Summary({ rating, total, lang }: { rating: number; total: number; lang: string | undefined }) {
  const { t } = useTranslation()
  const average = rating.toLocaleString(localeFor(lang), { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  return (
    <div className="flex items-center gap-4">
      <p className="text-6xl leading-none font-semibold tabular-nums">
        {average}
        <span className="sr-only"> / 5</span>
      </p>
      <div>
        <Stars rating={Math.round(rating)} className="text-xl" />
        <p className="mt-1 text-sm text-muted">
          {t('reviews.count', { count: total })}
        </p>
      </div>
    </div>
  )
}

function ReviewCard({ review }: { review: Review }) {
  const { googleAllowed } = useConsent()
  return (
    <li className="flex flex-col rounded-lg bg-paper p-6">
      <div className="flex items-center justify-between gap-4">
        <Stars rating={review.rating} />
        <span className="text-sm text-muted">{review.relative_time}</span>
      </div>
      {review.text && <p className="mt-4 line-clamp-6 flex-1">{review.text}</p>}
      <div className="mt-6 flex items-center gap-3 border-t border-ink/15 pt-4">
        {googleAllowed && review.avatar_url ? (
          <img src={review.avatar_url} alt="" referrerPolicy="no-referrer" className="h-9 w-9 rounded-full" loading="lazy" />
        ) : (
          <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full bg-paper-2 font-semibold text-muted">
            {review.author.charAt(0)}
          </span>
        )}
        {review.author_url ? (
          <a href={review.author_url} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold underline-offset-2 hover:underline">
            {review.author}
          </a>
        ) : (
          <span className="text-sm font-semibold">{review.author}</span>
        )}
      </div>
    </li>
  )
}

function Stars({ rating, className = 'text-lg' }: { rating: number; className?: string }) {
  const { t } = useTranslation()
  return (
    <p aria-label={t('reviews.stars', { count: rating })} className={`tracking-widest ${className}`}>
      <span aria-hidden="true" className="text-oak">{'★'.repeat(rating)}</span>
      <span aria-hidden="true" className="text-ink/25">{'★'.repeat(5 - rating)}</span>
    </p>
  )
}
