import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { localized } from '../../../lib/format.js'
import { useAuth } from '../../../lib/staffAuth.jsx'
import { useApi } from '../../../lib/useApi.js'
import { useStaffQuery } from '../../../lib/useStaffQuery.js'
import BlockForm from './BlockForm.jsx'
import BlockList from './BlockList.jsx'
import BreakForm from './BreakForm.jsx'
import BreakList from './BreakList.jsx'

/** Breaks (part of a day) and blocks (whole days off, closures, unavailable services). */
export default function Schedule() {
  const { t, i18n } = useTranslation('staff')
  const { account } = useAuth()
  const lang = i18n.resolvedLanguage
  const [everyone, setEveryone] = useState(false)

  const barbers = useApi('/barbers')
  const services = useApi('/services')
  const breaks = useStaffQuery(everyone ? '/staff/breaks' : `/staff/breaks?barber_id=${encodeURIComponent(account.barber_id)}`)
  const blocks = useStaffQuery('/staff/blocks')

  // Names come from the public lists; the id is the fallback.
  const barberName = (id) => barbers.data?.find((b) => b.id === id)?.name ?? id
  const serviceName = (id) => {
    const service = services.data?.find((s) => s.id === id)
    return service ? localized(service.name, lang) : id
  }

  return (
    <div className="space-y-12">
      <h1 className="text-3xl font-bold">{t('schedule.title')}</h1>

      <section aria-labelledby="breaks-title" className="space-y-4">
        <h2 id="breaks-title" className="text-2xl font-bold">
          {t('schedule.breaks.title')}
        </h2>
        <p className="text-wall/80">{t('schedule.breaks.hint')}</p>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={everyone} onChange={(e) => setEveryone(e.target.checked)} className="size-5 accent-wall" />
          {t('schedule.breaks.everyone')}
        </label>
        <BreakList query={breaks} barberName={barberName} onChanged={breaks.reload} />
        <BreakForm barbers={barbers.data} onCreated={breaks.reload} />
      </section>

      <section aria-labelledby="blocks-title" className="space-y-4">
        <h2 id="blocks-title" className="text-2xl font-bold">
          {t('schedule.blocks.title')}
        </h2>
        <p className="text-wall/80">{t('schedule.blocks.hint')}</p>
        <BlockList query={blocks} barberName={barberName} serviceName={serviceName} onChanged={blocks.reload} />
        <BlockForm barbers={barbers.data} services={services.data} onCreated={blocks.reload} />
      </section>
    </div>
  )
}
