import { SHOP } from '../../lib/shop.ts'

/** The legal identity of the business, shown on the legal pages (Romanian). */
export default function Company() {
  return (
    <ul>
      <li>Denumire: OXY STYLE S.R.L. (nume comercial: Oxyss)</li>
      <li>CUI: 51184625, Nr. Registrul Comerțului: J28/205/2025</li>
      <li>Sediu social: Sat Crasna, Comuna Crasna, Nr. 1444, Jud. Sălaj, România</li>
      <li>Salon: Str. Ratinului, nr. 959, Crasna, Jud. Sălaj, România</li>
      <li>
        Telefon: <a href={SHOP.phoneHref}>{SHOP.phoneDisplay}</a>
      </li>
      <li>
        Email: <a href={`mailto:${SHOP.email}`}>{SHOP.email}</a>
      </li>
    </ul>
  )
}
