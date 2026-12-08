import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import lowFade from '../../assets/gallery1.jpg'
import shopDesk from '../../assets/shop-desk.jpg'
import shopMotorcycle from '../../assets/shop-motorcycle.jpg'
import FramedPhoto from '../../components/FramedPhoto.jsx'

const PHOTOS = [
  { src: shopDesk, key: 'shopDesk', className: 'col-span-2 md:col-span-1' },
  { src: lowFade, key: 'lowFade', className: '' },
  { src: shopMotorcycle, key: 'shopMotorcycle', className: '' },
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
        <ul className="mt-8 mr-2 grid grid-cols-2 items-start gap-5 md:mr-3 md:grid-cols-[1.3fr_1fr_1fr] md:gap-7">
          {PHOTOS.map((photo) => (
            <li key={photo.key} className={photo.className}>
              <FramedPhoto
                src={photo.src}
                alt=""
                caption={t(`gallery.photos.${photo.key}`)}
                aspect="aspect-[3/4]"
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
