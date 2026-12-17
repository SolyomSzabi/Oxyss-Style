import { Link } from 'react-router'

import { SHOP } from '../../lib/shop.ts'
import Company from './Company.jsx'
import LegalPage from './LegalPage.jsx'

export default function PrivacyPolicy() {
  return (
    <LegalPage title="Politica de confidențialitate" updated="decembrie 2026">
      <p>
        Această politică explică ce date personale prelucrăm când folosești site-ul nostru și
        când îți faci o programare, de ce le prelucrăm, cât timp le păstrăm și ce drepturi ai,
        conform Regulamentului (UE) 2016/679 (GDPR) și Legii nr. 190/2018.
      </p>

      <h2>1. Cine prelucrează datele</h2>
      <p>Operatorul datelor tale este:</p>
      <Company />
      <p>Pentru orice întrebare legată de datele tale ne poți scrie la adresa de email de mai sus.</p>

      <h2>2. Ce date prelucrăm</h2>
      <h3>Când îți faci o programare</h3>
      <ul>
        <li>numele, numărul de telefon și adresa de email;</li>
        <li>serviciul ales, stilistul, data și ora programării, limba site-ului;</li>
        <li>observațiile pe care alegi să le scrii (opțional, maximum 300 de caractere).</li>
      </ul>
      <p>
        Dacă te programezi la telefon sau la salon, stilistul poate introduce aceleași date în
        sistem; în acest caz adresa de email este opțională.
      </p>
      <h3>Neprezentări și blocarea programărilor online</h3>
      <p>
        Dacă nu te prezinți la o programare, personalul poate nota acest lucru. Când vede o
        programare de-a ta, personalul vede și numărul neprezentărilor anterioare, calculat după
        numărul de telefon sau adresa de email.
      </p>
      <p>
        În caz de neprezentare sau de abuz, administratorul salonului poate bloca programările
        online făcute cu numărul tău de telefon sau cu adresa ta de email. În acest caz păstrăm
        datele blocate, data blocării, numele de utilizator al administratorului și, opțional, o
        scurtă notă privind motivul. Te poți programa în continuare la telefon.
      </p>
      <h3>Date tehnice</h3>
      <ul>
        <li>
          Adresa IP este folosită pe moment pentru a limita numărul de cereri (protecție împotriva
          abuzurilor). Nu o salvăm pentru vizitatori obișnuiți.
        </li>
        <li>
          La încercările eșuate de autentificare în panoul personalului salvăm numele de utilizator
          și adresa IP pentru maximum 15 minute, pentru a bloca ghicirea parolelor.
        </li>
        <li>
          Furnizorii de găzduire pot înregistra automat date tehnice standard (adresă IP, browser,
          pagina accesată) în jurnalele serverului, păstrate maximum 90 de zile.
        </li>
      </ul>
      <h3>Recenziile Google</h3>
      <p>
        Recenziile afișate pe site sunt publice și sunt preluate de serverul nostru de la Google.
        Nu colectăm date despre autorii lor. Fotografiile autorilor și harta se încarcă direct de
        la Google doar dacă îți dai acordul (vezi <Link to="/cookies">Politica de cookie-uri</Link>).
      </p>

      <h2>3. De ce prelucrăm datele și pe ce temei</h2>
      <table>
        <thead>
          <tr>
            <th>Scop</th>
            <th>Temei legal (GDPR)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Gestionarea programării tale</td>
            <td>Art. 6(1)(b), executarea contractului</td>
          </tr>
          <tr>
            <td>Emailul de confirmare a programării</td>
            <td>Art. 6(1)(b), executarea contractului</td>
          </tr>
          <tr>
            <td>Securitatea site-ului și prevenirea abuzurilor</td>
            <td>Art. 6(1)(f), interes legitim</td>
          </tr>
          <tr>
            <td>
              Evidența neprezentărilor și blocarea programărilor online, pentru a evita orele
              rezervate și nefolosite
            </td>
            <td>Art. 6(1)(f), interes legitim</td>
          </tr>
          <tr>
            <td>Afișarea hărții și a fotografiilor Google</td>
            <td>Art. 6(1)(a), consimțământ</td>
          </tr>
          <tr>
            <td>Respectarea obligațiilor legale</td>
            <td>Art. 6(1)(c), obligație legală</td>
          </tr>
        </tbody>
      </table>
      <p>
        Nu folosim datele tale pentru marketing și nu le vindem. Nu luăm decizii exclusiv
        automate: blocarea este decisă întotdeauna de o persoană, nu de sistem.
      </p>

      <h2>4. Cât timp păstrăm datele</h2>
      <ul>
        <li>
          Numele, telefonul, emailul și observațiile dintr-o programare sunt șterse automat la{' '}
          <strong>12 luni de la data programării</strong>. Rămân doar datele fără caracter personal
          (serviciul, stilistul, data), pentru evidența internă.
        </li>
        <li>
          Emailurile de confirmare trimise clienților se șterg din căsuța de email a salonului în
          același termen (sau la cererea ta de ștergere); după mutarea în coșul de gunoi, ele mai
          rămân cel mult 30 de zile, până când coșul se golește automat.
        </li>
        <li>
          Numărul de telefon și adresa de email blocate se păstrează până la ridicarea blocării, cel
          mult <strong>12 luni de la data blocării</strong>. Neprezentările nu mai pot fi asociate cu
          tine după ștergerea datelor din programare.
        </li>
        <li>Încercările eșuate de autentificare: maximum 15 minute.</li>
        <li>Jurnalele tehnice ale serverului: maximum 90 de zile.</li>
        <li>
          Copiile de siguranță ale bazei de date se suprascriu automat în ciclul normal al
          furnizorului; o dată ștearsă din baza de date, o informație dispare și din copii la
          expirarea acestora.
        </li>
      </ul>
      <p>Poți cere ștergerea datelor tale oricând, înainte de aceste termene (secțiunea 6).</p>

      <h2>5. Cine are acces la date</h2>
      <ul>
        <li>
          Stiliștii salonului, autentificați în panoul personalului, pentru organizarea programului.
        </li>
        <li>
          Furnizorii noștri tehnici, care prelucrează datele doar la instrucțiunile noastre: MongoDB
          Atlas (baza de date, servere în UE), Fly.io (serverul aplicației, Amsterdam, UE), Vercel
          (găzduirea paginilor site-ului) și Google (Gmail, pentru trimiterea emailurilor de
          confirmare).
        </li>
        <li>Autoritățile publice, doar când legea ne obligă.</li>
      </ul>
      <p>
        Unii furnizori sunt companii din SUA. Când datele pot ajunge în afara Spațiului Economic
        European, transferul se face cu garanții adecvate: Cadrul UE-SUA privind protecția datelor
        sau Clauzele Contractuale Standard ale Comisiei Europene.
      </p>

      <h2>6. Drepturile tale</h2>
      <ul>
        <li>Dreptul de acces: poți cere o copie a datelor pe care le avem despre tine.</li>
        <li>Dreptul la rectificare: poți cere corectarea datelor greșite.</li>
        <li>Dreptul la ștergere: poți cere ștergerea datelor tale.</li>
        <li>Dreptul la restricționare: poți cere limitarea prelucrării.</li>
        <li>Dreptul la portabilitate: poți primi datele într-un format structurat.</li>
        <li>Dreptul de opoziție: te poți opune prelucrării bazate pe interes legitim.</li>
        <li>Dreptul de a-ți retrage consimțământul pentru conținutul Google, oricând.</li>
      </ul>
      <p>
        Dacă programările tale online au fost blocate, ne poți cere motivul, te poți opune sau poți
        cere ridicarea blocării. Cererea va fi analizată de o persoană din salon.
      </p>
      <p>
        Scrie-ne la <a href={`mailto:${SHOP.email}`}>{SHOP.email}</a>; răspundem în cel mult 30 de
        zile. Ai și dreptul să depui o plângere la Autoritatea Națională de Supraveghere a
        Prelucrării Datelor cu Caracter Personal (ANSPDCP),{' '}
        <a href="https://www.dataprotection.ro" target="_blank" rel="noopener noreferrer">
          www.dataprotection.ro
        </a>
        .
      </p>

      <h2>7. Cum protejăm datele</h2>
      <ul>
        <li>Toate conexiunile sunt criptate (HTTPS).</li>
        <li>
          Datele clienților sunt vizibile doar personalului autentificat; parolele sunt stocate doar
          sub formă criptată ireversibil (bcrypt), iar sesiunile expiră automat.
        </li>
        <li>Paginile publice nu afișează niciodată telefonul sau emailul clienților.</li>
        <li>Numărul de cereri și de încercări de autentificare este limitat.</li>
      </ul>

      <h2>8. Cookie-uri și stocare locală</h2>
      <p>
        Detaliile sunt în <Link to="/cookies">Politica de cookie-uri</Link>.
      </p>

      <h2>9. Modificări</h2>
      <p>
        Putem actualiza această politică. Versiunea în vigoare este cea publicată pe această pagină,
        cu data ultimei actualizări afișată sus.
      </p>
    </LegalPage>
  )
}
