# Patient photos on the clinic computer

Photos are taken on a phone and end up as ordinary files in a folder on the clinic's one Windows PC (Chrome or
Edge). The server never holds a readable copy.

## Flow
1. **Pairing (owner, Settings → "Photos on this computer").** The browser asks for a folder
   (`showDirectoryPicker`), keeps the folder handle and a new RSA-OAEP key pair (SHA-256, 3072-bit, private key
   non-extractable) in its own IndexedDB with a random device id, and sends only the public key, the id and a label
   to `POST /api/photos/device` (stored as `photos:device`). Pairing again replaces it and drops what still waited
   for the old computer (the page asks first).
2. **Phone.** Patient folder → Photos → "Add photo": the picture is shrunk in the browser (long edge ~2560 px,
   JPEG, at most ~2.8 MB), encrypted with a random AES-256-GCM key (12-byte IV, additional data
   `<patientId>|<photoId>`), the key is wrapped with the computer's public key, and the result is posted to
   `POST /api/photos/inbox` (`photo-inbox:<photoId>`, kept 14 days, at most 300 waiting).
3. **Computer.** While the admin is open on the paired PC it polls the inbox every 30 s and on window focus. For
   each item: fetch, unwrap and decrypt (wrong key or wrong additional data fails), check the bytes are a real
   image, write `<folder>/<Name - first 8 of patient id>/<YYYY-MM-DD HH-mm-ss> <first 8 of photo id>.jpg`, read the
   size back, record it (`patient-photos:<patientId>`), and only then delete the inbox item. Repeating is safe.
4. **On the PC directly.** "Add photos" (file picker or drag and drop) writes straight to the folder and records it.
5. **Viewing.** Thumbnails and the full-size viewer read the local files. Other devices see only
   "N photos on the clinic computer" and "M waiting to be saved".

## What is stored where
| Where | What |
|---|---|
| Redis `photos:device` | public key, device id, label, who paired and when |
| Redis `photo-inbox:<id>` / `photo-inbox:index` | ciphertext waiting for the computer (14-day TTL) |
| Redis `patient-photos:<patientId>` | `[{id, relativePath, takenAt, addedAt, addedBy, note, size, sha256}]` |
| The PC's IndexedDB | folder handle, device id, private key |
| The PC's folder | the photos |

The patient record itself is unchanged. `photo-inbox:*` is left out of the nightly backup; the photo records and the
paired public key are in it (see `backups.md`). The photo files are backed up by whatever backs up that folder
(choose a folder inside OneDrive).

## Limits worth knowing
- A request body may not pass 4.3 MB (Vercel's limit is 4.5 MB). Base64 adds a third, so an encrypted photo is at
  most about 3.1 MB; the phone aims for 2.8 MB before encrypting. The server also refuses over 4 MB decoded.
- If the PC is off for more than 14 days, waiting photos expire. The patient page shows how many wait.
- If the browser's data for the site is cleared, the private key is gone: pair again (photos already in the folder
  stay; waiting ones are lost). Photos in the inbox can only be read by the computer that was paired when they were sent.
- Every add, view and delete is in the patient access log (the 30 s inbox polling is not).
