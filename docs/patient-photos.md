# Patient photos

Any number per folder, in a **private** Vercel Blob store used for nothing else (`src/lib/photoStore.ts`,
`src/lib/patientPhotos.ts`). Files there have no address that opens without the store's credentials. They leave only
through `/api/patients/<id>/photos` (admins, every call in the patient access log) and `/api/backup/photos` (backup token).
The website's own pictures stay in the public store.

## Setting it up (once)
1. Vercel, project, Storage: create a **Blob** store with **Private** access.
2. Connect it to the project with the environment variable prefix `PATIENT_PHOTOS`. That gives either
   `PATIENT_PHOTOS_READ_WRITE_TOKEN` or `PATIENT_PHOTOS_STORE_ID`; both work.
   **Do not leave the default prefix `BLOB`**: that belongs to the public store.
3. Redeploy. Until then the photo button answers "photo storage is not connected yet"; everything else works.

## How it works
- The admin page redraws each photo as a JPEG (at most 1400 px and 700 KB, which also drops GPS data) plus a preview.
- The store is the list, newest first, 24 to a page. The folder holds only `photoCount` for the button.
- Deleting a folder erases its photos first; if that fails the folder stays, so it can be repeated.
- The daily snapshots inside Redis hold no photos. The Mac backup does: see `docs/backups.md`.
