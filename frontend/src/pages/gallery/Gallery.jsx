import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import gallery1 from '../../assets/gallery1.webp'
import gallery2 from '../../assets/gallery2.webp'
import gallery3 from '../../assets/gallery3.webp'
import gallery4 from '../../assets/gallery4.webp'
import bike from '../../assets/hero.webp'
import interior from '../../assets/hero2.webp'
import shopChairs from '../../assets/shop-chairs.webp'
import shopDesk from '../../assets/shop-desk.webp'
import shopFloor from '../../assets/shop-floor.webp'
import shopLounge from '../../assets/shop-lounge.webp'
import shopMotorcycle from '../../assets/shop-motorcycle.webp'
import PageHeader from '../../components/PageHeader.jsx'

const PHOTOS = [
  { src: gallery1, key: 'lowFade' },
  { src: gallery2, key: 'curlyTaper' },
  { src: interior, key: 'interior' },
  { src: gallery3, key: 'textured' },
  { src: gallery4, key: 'longBeard' },
  { src: bike, key: 'bike' },
  { src: shopMotorcycle, key: 'shopMotorcycle' },
  { src: shopDesk, key: 'shopDesk' },
  { src: shopFloor, key: 'shopFloor' },
  { src: shopLounge, key: 'shopLounge' },
  { src: shopChairs, key: 'shopChairs' },
]

export default function Gallery() {
  const { t } = useTranslation()
  const dialogRef = useRef(null)
  const [open, setOpen] = useState(null)

  function show(photo) {
    setOpen(photo)
    dialogRef.current?.showModal()
  }

  return (
    <>
      <PageHeader title={t('gallery.page.title')} intro={t('gallery.page.intro')} />

      <div className="site-container py-16 md:py-20">
        <ul className="mr-2 grid grid-cols-2 gap-5 md:grid-cols-3 md:gap-7">
          {PHOTOS.map((photo) => (
            <li key={photo.key}>
              <figure className="border-2 border-ink bg-bone p-2 shadow-[5px_5px_0_var(--color-ink)]">
                <button
                  type="button"
                  onClick={() => show(photo)}
                  className="group block w-full overflow-hidden bg-paper-2"
                  aria-label={t('gallery.page.enlarge', { what: t(`gallery.photos.${photo.key}`) })}
                >
                  <img
                    src={photo.src}
                    alt=""
                    loading="lazy"
                    className="aspect-[3/4] w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
                  />
                </button>
                <figcaption className="px-1 pt-2 pb-1 text-sm text-ink">{t(`gallery.photos.${photo.key}`)}</figcaption>
              </figure>
            </li>
          ))}
        </ul>

        <Link
          to="/booking"
          className="btn-primary mt-14 min-h-12 px-6"
        >
          {t('home.hero.bookNow')}
        </Link>
      </div>

      <dialog
        ref={dialogRef}
        onClose={() => setOpen(null)}
        onClick={(event) => event.target === dialogRef.current && dialogRef.current.close()}
        className="m-auto max-h-[92svh] max-w-[min(92vw,900px)] bg-transparent p-0 backdrop:bg-ink/90"
      >
        {open && (
          <figure className="flex flex-col">
            <img src={open.src} alt={t(`gallery.photos.${open.key}`)} className="max-h-[82svh] w-auto object-contain" />
            <figcaption className="mt-3 flex items-center justify-between gap-4 text-bone">
              <span>{t(`gallery.photos.${open.key}`)}</span>
              <button
                type="button"
                onClick={() => dialogRef.current.close()}
                className="btn-secondary btn-secondary--on-ink min-h-11 px-4 text-sm"
              >
                {t('common.close')}
              </button>
            </figcaption>
          </figure>
        )}
      </dialog>
    </>
  )
}
