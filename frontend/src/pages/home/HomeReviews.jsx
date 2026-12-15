import { useTranslation } from 'react-i18next'

import SectionTitle from '../../components/SectionTitle.jsx'
import { useConsent } from '../../lib/consent.jsx'
import { localeFor } from '../../lib/format.ts'
import { useApi } from '../../lib/useApi.ts'

/*
  Review texts come through our own API, so they show for everyone. Reviewer photos load
  from Google's servers, so they only appear after consent; otherwise an initial is shown.
*/
export default function HomeReviews() {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const { googleAllowed } = useConsent()
  const { data } = useApi(`/reviews?lang=${lang}`)

  if (!data?.reviews?.length) return null

  const rating = data.rating?.toLocaleString(localeFor(lang), { maximumFractionDigits: 1 })

  return (
    <section aria-labelledby="reviews-title" className="bg-paper-2">
      <div className="site-container py-20 md:py-28">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <SectionTitle id="reviews-title">
              {t('reviews.title')}
            </SectionTitle>
            {/* Google requires this attribution wherever its place data is shown. */}
            <p translate="no" className="mt-3 text-sm text-muted">
              {t('reviews.source')}
            </p>
          </div>
          {rating && (
            <p className="text-lg">
              <span className="text-4xl font-semibold">{rating}</span>
              <span className="text-muted"> / 5, {t('reviews.count', { count: data.total_ratings ?? 0 })}</span>
            </p>
          )}
        </div>

        <ul className="mt-10 grid gap-x-10 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
          {data.reviews.map((review, index) => (
            <li key={index} className="border-t border-ink/20 pt-5">
              <Stars rating={review.rating} />
              {review.text && <p className="mt-3 line-clamp-6">{review.text}</p>}
              <div className="mt-4 flex items-center gap-3">
                {googleAllowed && review.avatar_url ? (
                  <img src={review.avatar_url} alt="" referrerPolicy="no-referrer" className="h-9 w-9 rounded-full" loading="lazy" />
                ) : (
                  <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full bg-paper font-semibold text-muted">
                    {review.author.charAt(0)}
                  </span>
                )}
                <p className="text-sm">
                  {review.author_url ? (
                    <a href={review.author_url} target="_blank" rel="noopener noreferrer" className="font-semibold underline-offset-2 hover:underline">
                      {review.author}
                    </a>
                  ) : (
                    <span className="font-semibold">{review.author}</span>
                  )}
                  <span className="block text-muted">{review.relative_time}</span>
                </p>
              </div>
            </li>
          ))}
        </ul>

        {data.url && (
          <a href={data.url} target="_blank" rel="noopener noreferrer" className="text-link mt-10">
            {t('reviews.viewAll')}
          </a>
        )}
      </div>
    </section>
  )
}

function Stars({ rating }) {
  const { t } = useTranslation()
  return (
    <p
      aria-label={t('reviews.stars', { count: rating })}
      className="text-lg tracking-widest text-ink"
    >
      <span aria-hidden="true" className="text-oak">{'★'.repeat(rating)}</span>
      <span aria-hidden="true" className="text-ink/25">{'★'.repeat(5 - rating)}</span>
    </p>
  )
}
