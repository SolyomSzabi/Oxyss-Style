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
import Reveal from '../../components/Reveal.jsx'

const CUTS = [
  { src: gallery1, key: 'lowFade' },
  { src: gallery2, key: 'curlyTaper' },
  { src: gallery3, key: 'textured' },
  { src: gallery4, key: 'longBeard' },
]

// The first one is twice as wide, so seven photos fill whole rows of two and of four.
const SALON = [
  { src: interior, key: 'interior', wide: true },
  { src: bike, key: 'bike' },
  { src: shopMotorcycle, key: 'shopMotorcycle' },
  { src: shopDesk, key: 'shopDesk' },
  { src: shopFloor, key: 'shopFloor' },
  { src: shopLounge, key: 'shopLounge' },
  { src: shopChairs, key: 'shopChairs' },
]

function PhotoGroup({ id, title, photos, onShow }) {
  const { t } = useTranslation()

  return (
    <section aria-labelledby={`gallery-${id}`}>
      <h2 id={`gallery-${id}`} className="text-3xl md:text-4xl">
        {title}
      </h2>
      <ul className="mt-6 grid grid-cols-2 gap-x-3 gap-y-8 md:mt-8 md:grid-cols-4 md:gap-x-5 md:gap-y-10">
        {photos.map((photo, index) => (
          <li key={photo.key} className={photo.wide ? 'col-span-2' : ''}>
            <Reveal as="figure" style={{ '--i': index % 4 }} className="flex h-full flex-col">
              <button
                type="button"
                onClick={() => onShow(photo)}
                className={`group relative block w-full ${photo.wide ? 'aspect-[3/2] md:aspect-auto md:flex-1' : 'aspect-[3/4]'}`}
                aria-label={t('gallery.page.enlarge', { what: t(`gallery.photos.${photo.key}`) })}
              >
                <span className="cut-in absolute inset-0 block overflow-hidden bg-paper-2">
                  <img
                    src={photo.src}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none"
                  />
                </span>
              </button>
              <figcaption className="mt-3 text-sm text-muted">{t(`gallery.photos.${photo.key}`)}</figcaption>
            </Reveal>
          </li>
        ))}
      </ul>
    </section>
  )
}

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
        <div className="space-y-16 md:space-y-24">
          <PhotoGroup id="cuts" title={t('gallery.page.cuts')} photos={CUTS} onShow={show} />
          <PhotoGroup id="salon" title={t('gallery.page.salon')} photos={SALON} onShow={show} />
        </div>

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
        className="m-auto max-h-[92svh] max-w-[min(92vw,900px)] bg-transparent p-0 backdrop:bg-paper/90"
      >
        {open && (
          <figure className="flex flex-col">
            <img src={open.src} alt={t(`gallery.photos.${open.key}`)} className="max-h-[82svh] w-auto object-contain" />
            <figcaption className="mt-3 flex items-center justify-between gap-4 text-ink">
              <span>{t(`gallery.photos.${open.key}`)}</span>
              <button
                type="button"
                onClick={() => dialogRef.current.close()}
                className="btn-secondary min-h-11 px-4 text-sm"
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
