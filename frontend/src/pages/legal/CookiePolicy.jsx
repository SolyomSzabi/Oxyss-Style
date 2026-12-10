import { Link } from 'react-router'

import { useConsent } from '../../lib/consent.jsx'
import { SHOP } from '../../lib/shop.js'
import LegalPage from './LegalPage.jsx'

export default function CookiePolicy() {
  const { openSettings } = useConsent()

  return (
    <LegalPage title="Politica de cookie-uri" updated="decembrie 2026">
      <p>
        Această pagină explică ce informații salvează site-ul pe dispozitivul tău și ce conținut de
        la terți se încarcă, precum și cum poți controla acest lucru.
      </p>

      <h2>1. Pe scurt</h2>
      <ul>
        <li>
          Singurul cookie propriu este cel care reține limba aleasă de tine, iar el este strict
          necesar pentru asta. Nu folosim programe de analiză sau publicitate.
        </li>
        <li>
          În rest salvăm în browser (localStorage) doar decizia ta privind conținutul Google.
        </li>
        <li>
          Harta și fotografiile autorilor recenziilor se încarcă de la Google, care poate seta
          cookie-uri, dar numai după ce îți dai acordul.
        </li>
      </ul>

      <h2>2. Ce salvăm pe dispozitivul tău</h2>
      <table>
        <thead>
          <tr>
            <th>Nume</th>
            <th>Tip</th>
            <th>Scop</th>
            <th>Durată</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>oxyss_consent</td>
            <td>localStorage, necesar</td>
            <td>Reține dacă ai permis sau nu conținutul Google</td>
            <td>Până îl ștergi sau îți schimbi alegerea</td>
          </tr>
          <tr>
            <td>lang</td>
            <td>cookie propriu, necesar</td>
            <td>Reține limba aleasă (RO, HU, EN); apare doar dacă alegi o limbă</td>
            <td>1 an</td>
          </tr>
          <tr>
            <td>oxyss_staff_session</td>
            <td>sessionStorage, necesar</td>
            <td>Doar pentru personalul salonului: menține autentificarea în panoul de administrare</td>
            <td>Până la închiderea filei sau deconectare</td>
          </tr>
        </tbody>
      </table>
      <p>Aceste informații rămân în browserul tău și nu sunt folosite pentru a te urmări.</p>

      <h2>3. Conținut Google (doar cu acordul tău)</h2>
      <p>
        Pe pagina de contact putem afișa harta Google Maps, iar în secțiunea de recenzii
        fotografiile autorilor, încărcate de pe serverele Google. La încărcarea lor, Google primește
        adresa ta IP și poate seta propriile cookie-uri (de exemplu NID), conform{' '}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">
          Politicii de confidențialitate Google
        </a>
        . Fără acordul tău, harta nu se încarcă, iar în locul fotografiilor apare inițiala
        autorului.
      </p>

      <h2>4. Cum îți schimbi alegerea</h2>
      <p>
        Poți reveni oricând asupra deciziei:{' '}
        <button type="button" onClick={openSettings} className="font-semibold underline decoration-muted underline-offset-2">
          deschide setările cookie
        </button>{' '}
        (linkul se găsește și în subsolul fiecărei pagini). Poți de asemenea să ștergi datele
        site-ului din setările browserului.
      </p>

      <h2>5. Contact</h2>
      <p>
        Pentru întrebări scrie-ne la <a href={`mailto:${SHOP.email}`}>{SHOP.email}</a> sau citește{' '}
        <Link to="/privacy">Politica de confidențialitate</Link>.
      </p>
    </LegalPage>
  )
}
