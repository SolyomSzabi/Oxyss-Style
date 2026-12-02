import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { secondaryButton } from '../../components/staff/styles.js'

export default function StaffNotFound() {
  const { t } = useTranslation('staff')
  return (
    <section>
      <h1 className="text-3xl font-bold">{t('notFound.title')}</h1>
      <Link to="/staff/appointments" className={`${secondaryButton} mt-6`}>
        {t('notFound.back')}
      </Link>
    </section>
  )
}
