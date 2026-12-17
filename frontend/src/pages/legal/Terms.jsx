import { Link } from 'react-router'

import { SHOP } from '../../lib/shop.ts'
import Company from './Company.jsx'
import LegalPage from './LegalPage.jsx'

export default function Terms() {
  return (
    <LegalPage title="Termeni și condiții" updated="decembrie 2026">
      <p>
        Prin folosirea acestui site și prin efectuarea unei programări accepți termenii de mai jos.
        Te rugăm să-i citești cu atenție.
      </p>

      <h2>1. Cine suntem</h2>
      <Company />

      <h2>2. Ce oferă site-ul</h2>
      <ul>
        <li>informații despre serviciile, prețurile și programul salonului;</li>
        <li>programare online la stilistul ales;</li>
        <li>un panou de administrare pentru personalul salonului;</li>
        <li>galerie foto și date de contact.</li>
      </ul>
      <p>
        Te angajezi să folosești site-ul doar în scopuri legale și să nu încerci să-i perturbi
        funcționarea.
      </p>

      <h2>3. Programări</h2>
      <h3>3.1 Confirmarea</h3>
      <p>
        Programarea este confirmată în momentul în care site-ul îți afișează confirmarea; primești
        și un email de confirmare la adresa indicată. Dacă emailul nu sosește în câteva minute,
        verifică și dosarul de spam.
      </p>
      <h3>3.2 Datele necesare</h3>
      <p>
        Pentru o programare ai nevoie de nume, număr de telefon și adresă de email valide. Datele
        false sau incomplete pot duce la anularea programării. Prelucrarea lor este descrisă în{' '}
        <Link to="/privacy">Politica de confidențialitate</Link>.
      </p>
      <h3>3.3 Anulare și reprogramare</h3>
      <p>
        Dacă nu poți ajunge, anunță-ne cu cel puțin 2 ore înainte, la{' '}
        <a href={SHOP.phoneHref}>{SHOP.phoneDisplay}</a> sau la{' '}
        <a href={`mailto:${SHOP.email}`}>{SHOP.email}</a>. În caz de neprezentare, chiar și o
        singură dată, sau de anulări târzii ne rezervăm dreptul de a refuza programări online viitoare. Știm că apar
        situații neprevăzute, așa că te rugăm să ne anunți cât mai devreme.
      </p>

      <h2>4. Prețuri și plată</h2>
      <p>
        Prețurile de pe pagina de servicii sunt prețurile de bază. Unii stiliști au prețuri sau
        durate proprii, afișate înainte să confirmi programarea. Prețul final poate depinde de
        lungimea și complexitatea lucrării și îți este comunicat înainte de serviciu.
      </p>
      <p>
        Plata se face doar la salon, după serviciu, în numerar sau prin metodele acceptate la
        locație. Site-ul nu procesează plăți.
      </p>

      <h2>5. Răspundere</h2>
      <p>
        Ne străduim ca informațiile de pe site să fie corecte și ca sistemul de programări să
        funcționeze permanent, dar nu putem garanta acest lucru. Nu răspundem pentru
        indisponibilitatea temporară a site-ului, pentru erori tehnice care întârzie confirmarea
        sau pentru situații de forță majoră.
      </p>

      <h2>6. Proprietate intelectuală</h2>
      <p>
        Textele, fotografiile, logo-ul și designul site-ului aparțin OXY STYLE S.R.L. sau sunt
        folosite cu acordul deținătorilor. Nu le poți reproduce fără acordul nostru scris.
      </p>

      <h2>7. Linkuri externe</h2>
      <p>
        Site-ul conține linkuri către servicii terțe (Google Maps, Facebook, Instagram, TikTok). Nu
        răspundem pentru conținutul sau practicile acestora.
      </p>

      <h2>8. Legea aplicabilă și litigii</h2>
      <p>
        Acești termeni sunt guvernați de legea română. Încercăm să rezolvăm orice neînțelegere pe
        cale amiabilă; dacă nu reușim, litigiile se soluționează de instanțele competente din
        România. Consumatorii se pot adresa și Autorității Naționale pentru Protecția
        Consumatorilor (
        <a href="https://anpc.ro" target="_blank" rel="noopener noreferrer">
          anpc.ro
        </a>
        ).
      </p>

      <h2>9. Modificări</h2>
      <p>
        Putem modifica acești termeni; versiunea în vigoare este cea publicată pe această pagină,
        cu data afișată sus.
      </p>
    </LegalPage>
  )
}
