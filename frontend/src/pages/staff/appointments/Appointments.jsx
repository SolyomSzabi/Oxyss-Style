import { useTranslation } from 'react-i18next'

import { useAuth } from '../../../lib/staffAuth.jsx'

export default function Appointments() {
  const { t } = useTranslation('staff')
  const { account } = useAuth()
  return (
    <section>
      <h1 className="text-3xl font-bold">{t('nav.appointments')}</h1>
      <p className="mt-2">{account?.barber_name ?? account?.username}</p>
    </section>
  )
}
