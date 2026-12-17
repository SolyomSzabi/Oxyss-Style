# Admin commands

Barbers, services and offers can also be edited in the staff panel by an admin. The command
line is for setting the shop up, for login accounts (which are never created over HTTP) and for
personal data. It reads the same environment variables or `.env` as the API. Prices are in RON;
`--help` on any command lists all options.

```bash
cd backend
python -m app.cli barbers create <slug> --name "Name" [--image-url https://...] [--sort-order N]
python -m app.cli barbers update <slug> [--name ...] [--image-url ...] [--sort-order N] [--active|--no-active]
python -m app.cli barbers deactivate <slug>
python -m app.cli barbers list

python -m app.cli services create <slug> --name-ro ... --name-hu ... --name-en ... \
    --category men|women|children --duration 30 --price 60 [--after-hours-price 120]
python -m app.cli services update <slug> [--price ...] [--duration ...] [--active|--no-active] ...
python -m app.cli services deactivate <slug>
python -m app.cli services list

# which barber offers which service; --price/--duration override the service defaults
python -m app.cli offers set <barber> <service> [--price 70] [--duration 45]
python -m app.cli offers remove <barber> <service>
python -m app.cli offers list <barber>

# breaks within one day, shop local time
python -m app.cli breaks add <barber> --date 2026-12-14 --start 12:00 --end 13:00 [--title Lunch]
python -m app.cli breaks remove <id>
python -m app.cli breaks list <barber>

# close services between two dates (inclusive). With no --barber/--service/--category
# the whole shop is closed; each option narrows the block.
python -m app.cli blocks add --from 2026-12-24 --to 2026-12-26 [--barber <id>] \
    [--service <id> | --category men|women|children] [--reason "..."]
python -m app.cli blocks remove <id>
python -m app.cli blocks list

# bookings (customers book through POST /api/appointments)
python -m app.cli appointments list <barber> [--date 2026-12-14]
python -m app.cli appointments cancel <id>
# erase name, phone, email and note of appointments older than CUSTOMER_DATA_RETENTION_DAYS
python -m app.cli appointments purge [--dry-run]
# a customer asks for their data to be deleted: anonymize all their appointments and
# cancel upcoming ones (phone is matched in any format, email case-insensitively)
python -m app.cli appointments erase --phone "0741 123 456" [--email ...] [--dry-run]
# --include-mail also cleans the mailbox, --include-blocklist also lifts an online booking block
```

Moving from the old site's database, once, just before the switch. It needs `LEGACY_MONGO_URL` (a
read-only user of the old database) and only writes with `--apply`:

```bash
python -m app.cli legacy import [--apply]
```

Login accounts ask for the password instead of taking it as an option, so it does not end up in
the shell history. A password has at least 12 characters:

```bash
python -m app.cli accounts create <username> --barber <id> [--admin]
python -m app.cli accounts reset-password <username>      # also signs the user out
python -m app.cli accounts deactivate|activate <username>
python -m app.cli accounts list
```
