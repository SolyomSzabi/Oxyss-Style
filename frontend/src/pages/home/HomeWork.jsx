import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import lowFade from '../../assets/gallery1.webp'
import curlyTaper from '../../assets/gallery2.webp'
import textured from '../../assets/gallery3.webp'
import longBeard from '../../assets/gallery4.webp'
import FramedPhoto from '../../components/FramedPhoto.jsx'

// Finished cuts only; the salon itself is on the gallery page.
const PHOTOS = [
  { src: lowFade, key: 'lowFade' },
  { src: curlyTaper, key: 'curlyTaper' },
  { src: textured, key: 'textured' },
  { src: longBeard, key: 'longBeard' },
]

export default function HomeWork() {
  const { t } = useTranslation()

  return (
    <section aria-labelledby="work-title">
      <div className="site-container py-16 md:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="work-title" className="text-4xl md:text-5xl">
            {t('home.work.title')}
          </h2>
          <Link to="/gallery" className="btn-secondary min-h-11 px-5 text-sm">
            {t('home.work.all')}
          </Link>
        </div>
        <ul className="mt-8 mr-2 grid grid-cols-2 gap-5 md:mr-3 md:grid-cols-4 md:gap-7">
          {PHOTOS.map((photo) => (
            <li key={photo.key}>
              <FramedPhoto
                src={photo.src}
                alt=""
                caption={t(`gallery.photos.${photo.key}`)}
                aspect="aspect-[3/4]"
                className="h-full *:h-full"
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
