import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import desk from '../../assets/shop-desk.webp'
import floor from '../../assets/shop-floor.webp'
import Photo from '../../components/Photo.jsx'
import SectionTitle from '../../components/SectionTitle.jsx'

export default function HomeAbout() {
  const { t } = useTranslation()

  return (
    <section aria-labelledby="about-title" className="bg-paper-2">
      <div className="site-container grid gap-12 py-20 md:py-28 lg:grid-cols-[2fr_3fr] lg:gap-20">
        <div className="lg:self-end">
          <SectionTitle id="about-title">
            {t('home.about.title')}
          </SectionTitle>
          <p className="mt-5 max-w-[44ch] text-lg text-ink-2">{t('home.about.text')}</p>
          <Link to="/gallery" className="btn-secondary mt-8">
            {t('home.about.more')}
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 md:gap-5">
          <Photo src={desk} alt={t('gallery.photos.shopDesk')} imgClassName="salon-tone" className="drift-down" />
          <Photo src={floor} alt={t('gallery.photos.shopFloor')} imgClassName="salon-tone" order={1} className="drift-up mt-12 md:mt-20" />
        </div>
      </div>
    </section>
  )
}
