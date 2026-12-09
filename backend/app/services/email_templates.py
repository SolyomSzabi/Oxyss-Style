"""Confirmation and change email text per language. Plain text only.

No text typed by the visitor (e.g. the name) goes into the email: the address is not
verified, so that would let anyone send their own text from the shop's mailbox.
"""

SUBJECTS = {
    "ro": "Programarea ta la Oxyss este confirmată",
    "hu": "Foglalásod az Oxyss-nál megerősítve",
    "en": "Your Oxyss appointment is confirmed",
}

BODIES = {
    "ro": (
        "Bună,\n\n"
        "Programarea ta este confirmată.\n\n"
        "{service_label}: {service}\n"
        "Stilist: {barber}\n"
        "Data: {date}\n"
        "Ora: {time}\n"
        "Preț: {price} RON\n\n"
        "{phone_line}"
        "Te așteptăm!\n"
    ),
    "hu": (
        "Szia!\n\n"
        "A foglalásod megerősítettük.\n\n"
        "{service_label}: {service}\n"
        "Fodrász: {barber}\n"
        "Dátum: {date}\n"
        "Időpont: {time}\n"
        "Ár: {price} RON\n\n"
        "{phone_line}"
        "Várunk szeretettel!\n"
    ),
    "en": (
        "Hello,\n\n"
        "Your appointment is confirmed.\n\n"
        "{service_label}: {service}\n"
        "Stylist: {barber}\n"
        "Date: {date}\n"
        "Time: {time}\n"
        "Price: {price} RON\n\n"
        "{phone_line}"
        "See you soon!\n"
    ),
}

# Sent when staff moved the appointment (new time and/or barber). Same rule as above: only
# values from the shop's own data go in, never text typed by the customer.
CHANGE_SUBJECTS = {
    "ro": "Programarea ta la Oxyss a fost modificată",
    "hu": "Foglalásod az Oxyss-nál módosult",
    "en": "Your Oxyss appointment has been changed",
}

CHANGE_BODIES = {
    "ro": (
        "Bună,\n\n"
        "Programarea ta a fost modificată. Detaliile noi:\n\n"
        "{service_label}: {service}\n"
        "Stilist: {barber}\n"
        "Data: {date}\n"
        "Ora: {time}\n"
        "Preț: {price} RON\n\n"
        "{phone_line}"
        "Îți mulțumim pentru înțelegere!\n"
    ),
    "hu": (
        "Szia!\n\n"
        "A foglalásod módosult. Az új adatok:\n\n"
        "{service_label}: {service}\n"
        "Fodrász: {barber}\n"
        "Dátum: {date}\n"
        "Időpont: {time}\n"
        "Ár: {price} RON\n\n"
        "{phone_line}"
        "Köszönjük a megértésed!\n"
    ),
    "en": (
        "Hello,\n\n"
        "Your appointment has been changed. The new details:\n\n"
        "{service_label}: {service}\n"
        "Stylist: {barber}\n"
        "Date: {date}\n"
        "Time: {time}\n"
        "Price: {price} RON\n\n"
        "{phone_line}"
        "Thank you for your understanding!\n"
    ),
}

# "Service" or "Services": a booking may hold several (joined in service_name).
SERVICE_LABELS = {
    "ro": ("Serviciu", "Servicii"),
    "hu": ("Szolgáltatás", "Szolgáltatások"),
    "en": ("Service", "Services"),
}

# Added only when SHOP_PHONE is set.
PHONE_LINES = {
    "ro": "Pentru modificări sună la {phone}.\n",
    "hu": "Módosításhoz hívj minket: {phone}.\n",
    "en": "To change your booking call {phone}.\n",
}
