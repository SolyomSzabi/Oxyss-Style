import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import gallery1 from '../../assets/gallery1.jpg'
import gallery2 from '../../assets/gallery2.jpg'
import gallery3 from '../../assets/gallery3.jpg'
import gallery4 from '../../assets/gallery4.jpg'
import bike from '../../assets/hero.jpg'
import interior from '../../assets/hero2.jpg'
import PageHeader from '../../components/PageHeader.jsx'

const PHOTOS = [
  { src: gallery1, key: 'lowFade' },
  { src: gallery2, key: 'curlyTaper' },
  { src: interior, key: 'interior' },
  { src: gallery3, key: 'textured' },
  { src: gallery4, key: 'longBeard' },
  { src: bike, key: 'bike' },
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

      <div className="mx-auto max-w-6xl px-5 py-16 md:py-20">
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5">
          {PHOTOS.map((photo) => (
            <li key={photo.key}>
              <figure>
                <button
                  type="button"
                  onClick={() => show(photo)}
                  className="group block w-full overflow-hidden bg-marble-shade"
                  aria-label={t('gallery.page.enlarge', { what: t(`gallery.photos.${photo.key}`) })}
                >
                  <img
                    src={photo.src}
                    alt=""
                    loading="lazy"
                    className="aspect-[3/4] w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
                  />
                </button>
                <figcaption className="mt-2 text-sm text-vein">{t(`gallery.photos.${photo.key}`)}</figcaption>
              </figure>
            </li>
          ))}
        </ul>

        <Link
          to="/booking"
          className="mt-14 inline-flex min-h-12 items-center bg-neon px-6 font-semibold text-white transition-colors hover:bg-neon-hover"
        >
          {t('home.hero.bookNow')}
        </Link>
      </div>

      <dialog
        ref={dialogRef}
        onClose={() => setOpen(null)}
        onClick={(event) => event.target === dialogRef.current && dialogRef.current.close()}
        className="m-auto max-h-[92svh] max-w-[min(92vw,900px)] bg-transparent p-0 backdrop:bg-wall-deep/90"
      >
        {open && (
          <figure className="flex flex-col">
            <img src={open.src} alt={t(`gallery.photos.${open.key}`)} className="max-h-[82svh] w-auto object-contain" />
            <figcaption className="mt-3 flex items-center justify-between gap-4 text-led">
              <span>{t(`gallery.photos.${open.key}`)}</span>
              <button
                type="button"
                onClick={() => dialogRef.current.close()}
                className="min-h-11 border border-led-dim px-4 font-semibold hover:border-led"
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
