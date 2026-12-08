import { useTranslation } from 'react-i18next'

import { useConsent } from '../../lib/consent.jsx'
import { localeFor } from '../../lib/format.js'
import { useApi } from '../../lib/useApi.js'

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
    <section aria-labelledby="reviews-title">
      <div className="site-container py-16 md:py-20">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <h2 id="reviews-title" className="text-4xl md:text-5xl">
            {t('reviews.title')}
          </h2>
          {rating && (
            <p className="text-lg">
              <span className="font-display text-4xl">{rating}</span>
              <span className="text-muted"> / 5, {t('reviews.count', { count: data.total_ratings ?? 0 })}</span>
            </p>
          )}
        </div>

        <ul className="mt-10 grid gap-x-10 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
          {data.reviews.map((review, index) => (
            <li key={index} className="border-l-4 border-oxblood pl-5">
              <Stars rating={review.rating} />
              {review.text && <p className="mt-3 line-clamp-6">{review.text}</p>}
              <div className="mt-4 flex items-center gap-3">
                {googleAllowed && review.avatar_url ? (
                  <img src={review.avatar_url} alt="" referrerPolicy="no-referrer" className="h-9 w-9 rounded-full" loading="lazy" />
                ) : (
                  <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full bg-paper-2 font-semibold text-muted">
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
          <a href={data.url} target="_blank" rel="noopener noreferrer" className="mt-10 inline-flex min-h-11 items-center font-semibold underline decoration-muted underline-offset-4">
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
    // Mustard stars on a small ink plate: mustard alone is too pale on paper (1.9:1).
    <p
      aria-label={t('reviews.stars', { count: rating })}
      className="inline-block rounded-sm bg-ink px-2 py-0.5 text-lg tracking-widest text-mustard"
    >
      <span aria-hidden="true">{'★'.repeat(rating)}</span>
      <span aria-hidden="true" className="text-bone/30">{'★'.repeat(5 - rating)}</span>
    </p>
  )
}
