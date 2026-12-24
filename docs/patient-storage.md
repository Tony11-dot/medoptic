# Patient storage: one key per patient

Before: every patient lived in one Redis value (`patients`), so each save rewrote all of them.
Now: `patient:<id>` per patient, `patient:<id>:ver` (version counter), `patients:index` (sorted set,
newest first), `patient-idkey:<digits>` (ID number -> folder id, for "same person again").
Code: `src/lib/patientStore.ts`; `db.ts` keeps the same function names the routes use.

## Migration (automatic, first request after deploy)
1. A request finds no `patients:migrated` marker and takes a lock (`patients:migrating`, SET NX, 120 s).
   Other requests keep reading and writing the old value meanwhile.
2. Snapshot of the old value to `backup:patients:pre-migration` (kept 45 days), read back to confirm.
3. Each record is copied to its own key. Identical records are skipped, so a re-run or a resume after a
   timeout changes nothing. The old value is never modified or deleted.
4. Verify: index ids = old ids, every record compared (sha256 over all), ID lookup compared.
   Any difference throws; the marker is not set and the old value keeps serving (retry after 10 minutes).
5. The marker `patients:migrated` ({at, count, checksum, keepLegacyUntil}) is set only if the old value was not
   changed meanwhile (compare-and-set on `patients:ver`); otherwise the copy is redone.
From then on readers and writers use the per-patient keys only. A write still in flight on the old path fails
its check and retries into the new layout.

## Keep the old value 30 days
`patients` and `patients:ver` stay as they are. `keepLegacyUntil` in the marker says when they can be deleted by
hand (Upstash console). Nothing deletes them automatically.

## Rollback
In the Upstash console: set `patients:migration-hold` to `1`, then delete `patients:migrated`.
Readers use the old value again from the next request. **Edits made after the migration are not in the old
value and are not visible after a rollback.** (They stay in the `patient:*` keys.)
To roll forward again: delete `patients:migration-hold`. The next request re-migrates; it makes the per-patient
keys match the old value exactly and first saves what they held to
`backup:patients:keyed-before-remigration:<date>` (45 days). Without the hold key, clearing the marker alone
just re-migrates on the next request.

## Photos
One photo per folder, in its own key `patient-photo:<id>` (`src/lib/patientPhoto.ts`); the folder only holds `photoAt`.
Never in Vercel Blob: files there have public addresses. Photos are served by `/api/patients/<id>/photo` (admin only,
logged). The admin page shrinks them to a JPEG of at most 1400 px (usually 100-300 KB, limit 700 KB).
The nightly off-site export contains them. The 14 daily snapshots inside Redis do not: a folder restored from one
after it was deleted comes back without its picture.

## Backups
`/api/backup/run` (daily, 14 copies) reads every patient through the index, so snapshots contain all folders.
`restorePatients(date)` in `src/lib/backup.ts` puts a snapshot's folders back by id.
