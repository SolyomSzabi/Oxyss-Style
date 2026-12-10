import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import Photo from '../../components/Photo.jsx'
import SectionTitle from '../../components/SectionTitle.jsx'

// Finished cuts only; the salon itself is on the gallery page. `crop` centres the head.
const PHOTOS = [
  { name: 'gallery1', key: 'lowFade', crop: 'object-[50%_35%]' },
  { name: 'gallery2', key: 'curlyTaper', crop: 'object-[50%_55%]' },
  { name: 'gallery3', key: 'textured', crop: 'object-[50%_50%]' },
  { name: 'gallery4', key: 'longBeard', crop: 'object-[50%_45%]' },
]

export default function HomeWork() {
  const { t } = useTranslation()

  return (
    <section aria-labelledby="work-title" className="overflow-x-clip py-20 md:py-28">
      <div className="site-container flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
        <SectionTitle id="work-title">
          {t('home.work.title')}
        </SectionTitle>
        <Link to="/gallery" className="text-link">
          {t('home.work.all')}
        </Link>
      </div>
      {/* Edge to edge, side by side like the mirrors in the salon. */}
      <ul className="work-strip mt-10 grid grid-cols-2 gap-x-1 gap-y-6 md:mt-14 lg:grid-cols-4">
        {PHOTOS.map((photo, index) => (
          <li key={photo.key} style={{ '--i': index }}>
            <Photo
              name={photo.name}
              sizes="(width >= 64rem) 25vw, 50vw"
              caption={<span className="block px-3 lg:px-4">{t(`gallery.photos.${photo.key}`)}</span>}
              order={index}
              imgClassName={photo.crop}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}
