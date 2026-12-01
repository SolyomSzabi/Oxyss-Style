"""Confirmation email text per language. Plain text only.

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
        "Serviciu: {service}\n"
        "Frizer: {barber}\n"
        "Data: {date}\n"
        "Ora: {time}\n"
        "Preț: {price} RON\n\n"
        "{phone_line}"
        "Te așteptăm!\n"
    ),
    "hu": (
        "Szia!\n\n"
        "A foglalásod megerősítettük.\n\n"
        "Szolgáltatás: {service}\n"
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
        "Service: {service}\n"
        "Barber: {barber}\n"
        "Date: {date}\n"
        "Time: {time}\n"
        "Price: {price} RON\n\n"
        "{phone_line}"
        "See you soon!\n"
    ),
}

# Added only when SHOP_PHONE is set.
PHONE_LINES = {
    "ro": "Pentru modificări sună la {phone}.\n",
    "hu": "Módosításhoz hívj minket: {phone}.\n",
    "en": "To change your booking call {phone}.\n",
}
