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
- Left out: `session:*`, `rl:*`, `txn:done:*`, and `backup:*` (the 14 in-Redis daily snapshots, which would copy every
  patient fifteen times). Everything else is in: patients, the index, the ID lookup, the access log, admin users,
  bookings, content.

## Photos
Patient photos are not in the database, so they have their own step: `scripts/backup-photos.sh` reads
`GET /api/backup/photos` (same `BACKUP_TOKEN`) and keeps one `age`-encrypted file per photo, under the same path as in
the store. It downloads only new ones, and erases a copy 14 days after the photo is erased on the site.
Copy it next to `backup.sh` and call it at the end of that script with `BACKUP_TOKEN`, `AGE_RECIPIENT`, `PHOTOS_DIR` and
`SITE` set. Any exit code but 0 means it stopped early; the next run continues.
To put a photo back, decrypt it and upload it to the private store under its original path (the file's path without `.age`).

## Setting it up (once)
In Vercel (project settings, Environment Variables) add `BACKUP_TOKEN` for Production. The value is made by
`~/Dev/Tools/backups/setup.sh` and copied to the clipboard; paste it, save, redeploy.

## Restoring
See `~/Documents/Backups/RESTORE.md` on the Mac. Values are what Upstash returned (JSON already decoded);
setting them back with the same key and type restores the data. Never restore into production without checking
a copy first.
