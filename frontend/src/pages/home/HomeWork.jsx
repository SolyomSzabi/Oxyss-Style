import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import lowFade from '../../assets/gallery1.jpg'
import textured from '../../assets/gallery3.jpg'
import longBeard from '../../assets/gallery4.jpg'

export default function HomeWork() {
  const { t } = useTranslation()

  return (
    <section aria-labelledby="work-title" className="bg-marble">
      <div className="site-container pb-20">
        <div className="flex flex-wrap items-end justify-between gap-4 border-t border-marble-shade pt-16">
          <h2 id="work-title" className="text-4xl font-bold md:text-5xl">
            {t('home.work.title')}
          </h2>
          <Link to="/gallery" className="inline-flex min-h-11 items-center font-semibold underline decoration-vein underline-offset-4">
            {t('home.work.all')}
          </Link>
        </div>
        {/* One tall photo and two stacked ones, rather than a uniform grid. */}
        <div className="mt-10 grid grid-cols-2 gap-3 md:h-[min(78svh,680px)] md:grid-cols-[3fr_2fr] md:grid-rows-2 md:gap-5">
          <figure className="col-span-2 md:col-span-1 md:row-span-2">
            <img
              src={lowFade}
              alt={t('gallery.photos.lowFade')}
              loading="lazy"
              className="aspect-[4/5] h-full w-full object-cover md:aspect-auto"
            />
          </figure>
          <figure>
            <img
              src={longBeard}
              alt={t('gallery.photos.longBeard')}
              loading="lazy"
              className="aspect-square h-full w-full object-cover object-[50%_45%] md:aspect-auto"
            />
          </figure>
          <figure>
            <img
              src={textured}
              alt={t('gallery.photos.textured')}
              loading="lazy"
              className="aspect-square h-full w-full object-cover object-[50%_45%] md:aspect-auto"
            />
          </figure>
        </div>
      </div>
    </section>
  )
}
