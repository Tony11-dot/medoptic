# Off-site backup (nightly, encrypted, on the owner's Mac)

A job on the owner's Mac (`~/Dev/Tools/backups/backup.sh`) copies the whole database every night at 03:30 and
encrypts it with `age` before it touches the disk. The key to open it is in the Mac's Keychain. 14 nights are kept.

## The route
`GET /api/backup/export?cursor=<n>` (`src/app/api/backup/export/route.ts`, logic in `src/lib/backupExport*.ts`)

- Needs `Authorization: Bearer <BACKUP_TOKEN>`. Not an admin route; no cookie works.
- With `BACKUP_TOKEN` unset (or under 32 characters) the route answers 404, as if it did not exist.
- Constant-time token check, 300 calls per hour per address (wrong guesses count too).
- Each page is logged in the patient access log as a `backup` access: time, address, "Nightly backup". No contents.
- A page is a stream of JSON lines, `{"key","type","value"}`, then `{"cursor","keys","skipped"}`. Repeat with the
  returned cursor until it is `0`. If a page breaks half-way the download fails; it never ends as a short, clean page.
- Left out: `session:*`, `rl:*`, `txn:done:*`, `photo-inbox:*` (encrypted patient photos waiting up to 14 days for the
  clinic computer: large, temporary, unreadable by the server), and `backup:*` (the 14 in-Redis daily snapshots, which would copy every
  patient fifteen times). Everything else is in: patients, the index, the ID lookup, the access log, admin users,
  bookings, content, and the photo records (`patient-photos:*`: file names and hashes only, no pictures; the
  pictures live in the folder on the clinic computer, see `docs/photos.md`) plus the paired computer's public key (`photos:device`).

## Setting it up (once)
In Vercel (project settings, Environment Variables) add `BACKUP_TOKEN` for Production. The value is made by
`~/Dev/Tools/backups/setup.sh` and copied to the clipboard; paste it, save, redeploy.

## Restoring
See `~/Documents/Backups/RESTORE.md` on the Mac. Values are what Upstash returned (JSON already decoded);
setting them back with the same key and type restores the data. Never restore into production without checking
a copy first.
