# Untangle — decisions (29 Nov 2026)

Read: all of `src/` (101 files, ~14,200 lines; `dictionary.ts` is strings). Branch `refactor/untangle`.
Extras chosen: **Comments** (restating and stale comments go). **Tests**: there are none to prune.
Rule: intended behaviour stays the same; the API's request and response shapes don't change.

## Fixes, each above the problems it solves

- **One way into an admin route** (`lib/api.ts`: `adminRoute`, `readJson`). Every admin handler checks the
  session and parses JSON by hand.
  - ~20 copies of `if (!(await isAuthed())) return 401` + `try { await request.json() } catch { 400 }` across
    `api/appointments`, `patients`, `products`, `services`, `content`, `booking-settings`, `vacations`,
    `notify`, `activity`, `auth/password`, `upload-local`, `patients/import`.
- **One appointment lifecycle** (`lib/appointments.ts`): what an event records, who hears of it, and the
  rules a booking follows, in one place.
  - The activity-log entry is built field by field from an appointment in five places
    (`appointments` POST, `[id]` PATCH and DELETE, `[id]/self` cancel and reschedule) — a field added to one
    is missing from the others.
  - "Remove, tell the office, tell the customer, log it" is written twice (admin DELETE, self cancel).
  - Stamping `notifiedAt` after a customer send is written three times (`appointments` POST, `[id]` PATCH,
    `notify` POST).
  - "An upcoming, not declined appointment" is decided three ways: `canSelfChange`, the per-phone cap in
    `appointments` POST, and the reminder filter in `reminders/run`.
  - An appointment's length (`a.durationMinutes ?? byService(a.service) ?? DEFAULT_DURATION_MINUTES`) is
    copied in `[id]` PATCH, `[id]/self` and `availability` — it belongs in `schedule.ts`.
  - "Is this time one the grid offers, the busy list taken from now on" is written twice (new booking and
    self reschedule).
- **One description of the three languages** (`lib/localized.ts`: `LOCALES`, `emptyLocalized`,
  `parseLocalized`).
  - `localized()` is copied four times on the server (`products`, `products/[id]`, `services`,
    `services/[id]`), `emptyLocalized` three times in the admin (`products`, `content`, `GalleryEditor`) —
    a fourth language means finding all seven.
- **One list of image types** (`lib/images.ts`).
  - The allowed types and their extensions are listed in `api/upload`, `api/upload-local` and
    `components/admin/ImageUpload.tsx`.
- **One rule for who a phone number or ID number is** (`lib/validation.ts`: `phoneKey`, `idKey`).
  - Digits-only ID keys in `api/patients` and `lib/importTests.ts`; the phone key lives inside one route.
- **One merge of a patient folder** (`lib/patient.ts`: `mergeExams` used by `api/patients` POST).
  - `mergeExams` exists and is never called; the route merges inline (and also backfills the birth date).
- **The compiler says how each content field is saved** (`CONTENT_MERGE` beside `SiteContent`).
  - `api/content` PATCH lists all sixteen `SiteContent` fields by hand; a new field that isn't added there is
    silently never saved.
## Kept, on purpose

- `withRetry` and the CAS loop in `db.ts`: Upstash is reached over HTTPS and the retries are what made saves
  reliable (an external fact the code can't show).
- `resolveBlobToken` scanning the environment: Vercel names a connected store's token after the store.
- The in-memory rate limiter: per instance by design (see its comment); a shared one is a security item.
- `toLocalIL` (notify) vs `phoneKey`: the SMS provider's format and "same caller" are different rules.
- The admin screens' raw `fetch` calls: each reads its own statuses (409, 422…); a wrapper would only hide
  the two lines that say "JSON".
- Comments that state an external fact (Upstash over HTTPS, serverless freezing after the response, Safari's
  upload-path rule) stay. Stale ones went: "logs until a real provider is wired in", "(placeholder)
  notification", and the README's demo password, placeholder auth and JSON-file storage.

## Verified

- `tsc` clean; `next build` clean; lint unchanged from the baseline (11 errors, 6 warnings, all pre-existing).
- The same 72-call API script (every route above, the error paths included: bad JSON, signed out, not
  found, slot taken, phone cap, invalid input) against a build of `main` and of this branch, each on empty
  data: identical responses and identical stored data.

## Security items seen while reading (for the audit, not changed here)

- Admin password falls back to a built-in default and the session cookie is a constant token
  (PR #5 removes both; it is waiting for the owner).
- No rate limit on `/api/auth/login`; password minimum is 4 characters; a password change doesn't end
  other sessions.
- `GET /api/notify` is public (says which provider variables are set).
- SVG uploads are allowed.
