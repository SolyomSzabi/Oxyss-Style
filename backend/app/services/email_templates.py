"""Confirmation and change emails: plain text, HTML and a calendar file, per language.

No text typed by the visitor (e.g. the name) goes into the email: the address is not
verified, so that would let anyone send their own text from the shop's mailbox. Every
value below comes from the shop's own data, and is still escaped in the HTML.
"""

from dataclasses import dataclass
from datetime import date, datetime
from html import escape
from urllib.parse import quote

# Fixed per language: services/mailbox.py recognises the app's sent emails by them, so a
# new wording must keep the old one there too.
SUBJECTS = {
    "ro": "Programarea ta la Oxyss este confirmată",
    "hu": "Foglalásod az Oxyss-nál megerősítve",
    "en": "Your Oxyss appointment is confirmed",
}

CHANGE_SUBJECTS = {
    "ro": "Programarea ta la Oxyss a fost modificată",
    "hu": "Foglalásod az Oxyss-nál módosult",
    "en": "Your Oxyss appointment has been changed",
}

SHOP_NAME = "Oxyss Style"
SHOP_ADDRESS = "Str. Ratinului nr. 959, Crasna, Sălaj, România"
MAPS_URL = "https://maps.google.com/?q=" + quote("Str. Ratinului 959, Crasna, Sălaj, România")

_MONTHS = {
    "ro": (
        "ianuarie", "februarie", "martie", "aprilie", "mai", "iunie", "iulie",
        "august", "septembrie", "octombrie", "noiembrie", "decembrie",
    ),
    "hu": (
        "január", "február", "március", "április", "május", "június", "július",
        "augusztus", "szeptember", "október", "november", "december",
    ),
    "en": (
        "January", "February", "March", "April", "May", "June", "July",
        "August", "September", "October", "November", "December",
    ),
}  # fmt: skip

_WEEKDAYS = {
    "ro": ("luni", "marți", "miercuri", "joi", "vineri", "sâmbătă", "duminică"),
    "hu": ("hétfő", "kedd", "szerda", "csütörtök", "péntek", "szombat", "vasárnap"),
    "en": ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"),
}

TEXTS = {
    "ro": {
        "greeting": "Bună,",
        "intro": "Îți mulțumim pentru programare! Te așteptăm la Oxyss.",
        "change_intro": "Programarea ta a fost modificată. Iată detaliile noi:",
        "when": "Când",
        "service": ("Serviciu", "Servicii"),
        "barber": "Stilist",
        "duration": "Durată",
        "minutes": "cca. {n} minute",
        "price": "Preț",
        "after_hours": "În afara programului, la prețul pentru această oră.",
        "where": "Unde",
        "directions": "Indicații de orientare",
        "change_call": "Dacă vrei să modifici sau să anulezi programarea, sună-ne:",
        "calendar": "Programarea este atașată și ca eveniment de calendar.",
        "sign_off": "Cu drag,",
        "team": "{barber} și echipa Oxyss",
    },
    "hu": {
        "greeting": "Szia!",
        "intro": "Köszönjük a foglalást, várunk szeretettel az Oxyss-ban!",
        "change_intro": "A foglalásod módosult. Az új adatok:",
        "when": "Időpont",
        "service": ("Szolgáltatás", "Szolgáltatások"),
        "barber": "Fodrász",
        "duration": "Időtartam",
        "minutes": "kb. {n} perc",
        "price": "Ár",
        "after_hours": "Munkaidőn kívüli időpont, az erre az időre szóló áron.",
        "where": "Helyszín",
        "directions": "Útvonal a térképen",
        "change_call": "Ha módosítanád vagy lemondanád az időpontot, hívj minket:",
        "calendar": "Az időpontot naptárbejegyzésként is csatoltuk.",
        "sign_off": "Üdvözlettel,",
        "team": "{barber} és az Oxyss csapata",
    },
    "en": {
        "greeting": "Hello,",
        "intro": "Thank you for booking! We look forward to seeing you at Oxyss.",
        "change_intro": "Your appointment has been changed. The new details:",
        "when": "When",
        "service": ("Service", "Services"),
        "barber": "Stylist",
        "duration": "Duration",
        "minutes": "about {n} minutes",
        "price": "Price",
        "after_hours": "Outside opening hours, at the price for that time.",
        "where": "Where",
        "directions": "Directions",
        "change_call": "To change or cancel your appointment, call us:",
        "calendar": "The appointment is attached as a calendar event.",
        "sign_off": "Best regards,",
        "team": "{barber} and the Oxyss team",
    },
}


def long_date(day: date, lang: str) -> str:
    """'2026. december 18., péntek', 'vineri, 18 decembrie 2026', 'Friday, 18 December 2026'."""
    month = _MONTHS[lang][day.month - 1]
    weekday = _WEEKDAYS[lang][day.weekday()]
    if lang == "hu":
        return f"{day.year}. {month} {day.day}., {weekday}"
    return f"{weekday}, {day.day} {month} {day.year}"


@dataclass(frozen=True)
class Booking:
    """What one email says, already in the shop's time zone and the booking's language."""

    lang: str
    start: datetime
    service: str
    several_services: bool
    barber: str
    duration_minutes: int | None
    price: str  # "60" or "60.50"
    after_hours: bool
    phone: str | None
    changed: bool

    def rows(self) -> list[tuple[str, str]]:
        t = TEXTS[self.lang]
        when = f"{long_date(self.start.date(), self.lang)}, {self.start:%H:%M}"
        rows = [
            (t["when"], when),
            (t["service"][self.several_services], self.service),
            (t["barber"], self.barber),
        ]
        if self.duration_minutes:
            rows.append((t["duration"], t["minutes"].format(n=self.duration_minutes)))
        rows.append((t["price"], f"{self.price} RON"))
        return rows


def render_text(b: Booking) -> str:
    t = TEXTS[b.lang]
    width = max(len(label) for label, _ in b.rows()) + 1
    lines = [t["greeting"], "", t["change_intro"] if b.changed else t["intro"], ""]
    lines += [f"{label + ':':<{width}} {value}" for label, value in b.rows()]
    if b.after_hours:
        lines.append(t["after_hours"])
    lines += ["", f"{t['where']}: {SHOP_ADDRESS}", f"{t['directions']}: {MAPS_URL}", ""]
    if b.phone:
        lines += [t["change_call"], b.phone, ""]
    lines += [t["calendar"], "", t["sign_off"], t["team"].format(barber=b.barber), ""]
    return "\n".join(lines)


# Inline styles only: most mail apps drop <style> blocks. Colours of the site.
_INK = "#191715"
_GOLD = "#dfa83a"
_MUTED = "#6b6560"
_LINE = "#e7e2dc"


def render_html(b: Booking) -> str:
    t = TEXTS[b.lang]
    e = escape
    rows = "".join(
        f'<tr><td style="padding:10px 0;border-top:1px solid {_LINE};color:{_MUTED};'
        f'font-size:14px;width:38%;vertical-align:top">{e(label)}</td>'
        f'<td style="padding:10px 0;border-top:1px solid {_LINE};font-size:16px;'
        f'font-weight:600;color:{_INK}">{e(value)}</td></tr>'
        for label, value in b.rows()
    )
    after_hours = (
        f'<p style="margin:12px 0 0;font-size:14px;color:{_MUTED}">{e(t["after_hours"])}</p>'
        if b.after_hours
        else ""
    )
    call = ""
    if b.phone:
        tel = "tel:" + "".join(ch for ch in b.phone if ch.isdigit() or ch == "+")
        call = (
            f'<p style="margin:24px 0 8px;font-size:15px">{e(t["change_call"])}</p>'
            f'<a href="{e(tel)}" style="display:inline-block;background:{_GOLD};color:{_INK};'
            f"text-decoration:none;font-weight:700;font-size:16px;padding:12px 22px;"
            f'border-radius:6px">{e(b.phone)}</a>'
        )
    intro = t["change_intro"] if b.changed else t["intro"]
    return f"""<!DOCTYPE html>
<html lang="{e(b.lang)}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f2ef">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f2ef">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:10px;overflow:hidden;font-family:Helvetica,Arial,sans-serif;color:{_INK}">
<tr><td style="background:{_INK};padding:26px 32px;border-bottom:4px solid {_GOLD}">
<div style="font-family:Georgia,'Times New Roman',serif;font-size:30px;font-weight:700;letter-spacing:1px;color:#f4f2ef">Oxyss</div>
<div style="font-size:13px;color:{_GOLD};margin-top:2px">{e(SHOP_NAME)}, Crasna</div>
</td></tr>
<tr><td style="padding:30px 32px 8px">
<p style="margin:0 0 6px;font-size:17px">{e(t["greeting"])}</p>
<p style="margin:0 0 22px;font-size:17px;line-height:1.5">{e(intro)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">{rows}</table>
{after_hours}
<p style="margin:26px 0 4px;color:{_MUTED};font-size:14px">{e(t["where"])}</p>
<p style="margin:0;font-size:16px">{e(SHOP_ADDRESS)}</p>
<p style="margin:6px 0 0"><a href="{e(MAPS_URL)}" style="color:{_INK};font-weight:600">{e(t["directions"])}</a></p>
{call}
<p style="margin:26px 0 0;font-size:14px;color:{_MUTED}">{e(t["calendar"])}</p>
<p style="margin:26px 0 30px;font-size:16px;line-height:1.5">{e(t["sign_off"])}<br><strong>{e(t["team"].format(barber=b.barber))}</strong></p>
</td></tr>
<tr><td style="background:#f9f7f5;padding:16px 32px;font-size:12px;color:{_MUTED};border-top:1px solid {_LINE}">{e(SHOP_NAME)}, {e(SHOP_ADDRESS)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
"""


def _ics_text(value: str) -> str:
    return value.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


def _fold(line: str) -> str:
    """Lines of at most 75 octets, continued with a space (RFC 5545 3.1)."""
    out, current = [], b""
    for ch in line:
        encoded = ch.encode()
        if len(current) + len(encoded) > 75:
            out.append(current.decode())
            current = b" "
        current += encoded
    out.append(current.decode())
    return "\r\n".join(out)


def render_ics(b: Booking, *, uid: str, end_utc: datetime, now_utc: datetime) -> str:
    """One event; the same uid with a higher SEQUENCE updates it in the customer's calendar."""
    stamp = "%Y%m%dT%H%M%SZ"
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Oxyss//Booking//EN",
        "METHOD:PUBLISH",
        "BEGIN:VEVENT",
        f"UID:{uid}@oxyss",
        f"SEQUENCE:{int(now_utc.timestamp())}",
        f"DTSTAMP:{now_utc.strftime(stamp)}",
        f"DTSTART:{b.start.astimezone(end_utc.tzinfo).strftime(stamp)}",
        f"DTEND:{end_utc.strftime(stamp)}",
        f"SUMMARY:{_ics_text(f'Oxyss: {b.service} ({b.barber})')}",
        f"LOCATION:{_ics_text(SHOP_ADDRESS)}",
    ]
    if b.phone:
        lines.append(f"DESCRIPTION:{_ics_text(TEXTS[b.lang]['change_call'] + ' ' + b.phone)}")
    lines += ["END:VEVENT", "END:VCALENDAR"]
    return "\r\n".join(_fold(line) for line in lines) + "\r\n"
