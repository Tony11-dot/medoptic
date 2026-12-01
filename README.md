# MEDOPTIC — Website & Admin Platform

A premium single-page site for an optometry clinic & eyewear store, plus a full
admin dashboard. Built with **Next.js 16 (App Router) · React 19 · Tailwind v4 ·
Framer Motion**.

## Quick start

```bash
npm install
npm run dev      # http://localhost:3000
```

Build & run production:

```bash
npm run build
npm start
```

## What's included

### Public site (`/`) — single page, scroll-based
- Sticky navbar with scroll-spy active highlighting + smooth anchor scrolling
- **Hero** ("Who We Are") with parallax + animated entrance
- **Products** grid with category filter and a details modal
- **Optometrists** cards with staggered scroll reveals
- **Booking** form (קביעת תור) — validated (phone/required/email), success state
- **Footer** (contact / hours / address / social) — all editable from admin
- Scroll progress bar, toasts, modals, hover/morph micro-interactions

### Tri-lingual (he / en / ru)
- Navbar language switcher, preference saved to `localStorage`
- **Hebrew is RTL**; English/Russian are LTR — `dir`/`lang` swap on `<html>`
- UI strings live in `src/lib/i18n/dictionary.ts`; page *content* is localized in
  the data layer and edited per-language in the admin.

### Admin dashboard (`/admin`)
- **Login** — the owner signs in with the admin password and no email (set in Settings; `ADMIN_PASSWORD` until one is set); the owner adds staff logins (name, email, password) under Admin users
- **Overview** — pending / approved-this-month / products / total stat cards
- **Appointments** — table with status & service filters, search, approve/decline
  (with custom decline reason), **bulk actions**, details modal. Approving or
  declining sends the customer an SMS (sms4free) and, when they gave one, an email.
- **Products** — full CRUD with tri-lingual name/description, price, category and
  image upload. Changes appear on the site immediately.
- **Content** — tabbed editor (Who We Are / Optometrists / Footer) with image
  uploads and per-language fields.

> The admin UI itself is in English (a staff tool); the public site is fully
> tri-lingual as specified.

## Architecture

```
src/
  app/
    page.tsx              public single-page site (server component, reads data)
    layout.tsx            Rubik font + Language/Toast providers
    admin/                login, overview, queue, products, content
    api/                  route handlers (Next 16 async params/cookies)
      appointments, products, content, auth, notify, upload
  components/
    site/   Navbar, Hero, Products, Optometrists, Booking, Footer, Reveal…
    admin/  AdminShell (auth guard + nav), LocalizedField, ImageUpload
    ui/     Button, Modal, Toast, Logo, ImageBlock
  lib/
    db.ts          Upstash Redis in production (compare-and-set writes); JSON files locally
    seed.ts        default content + sample products
    i18n/          dictionary + LanguageProvider
    auth.ts        admin password (salted hash) and session cookie
    notify.ts      SMS (sms4free) + email (Gmail) notifications
    validation.ts  shared form/API validation
data/              runtime JSON store (gitignored; reseeds from seed.ts)
public/uploads/    uploaded images (gitignored)
```

## Notes
- **Notifications** (`src/lib/notify.ts`) — SMS via sms4free, email via Gmail;
  each logs instead of sending until its env vars are set.
- **Images** — uploads use a plain `<img>`; `next/image` would optimise them.

## Environment variables
| Var | Purpose |
| --- | --- |
| `ADMIN_PASSWORD` | Admin password until one is set from Settings. There is no default: with neither, nobody can sign in |
| `SMS_DAILY_LIMIT` | Optional: most SMS sent per day (default 200) |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Upstash Redis (production storage) |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob (image uploads) |
| `SMS4FREE_KEY`, `SMS4FREE_USER`, `SMS4FREE_PASS`, `SMS4FREE_SENDER` | Customer SMS |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `MEDOPTIC_ADMIN_EMAIL` | Email |
| `CRON_SECRET` | Authenticates the daily reminder and backup crons. Also the root the admin two-step secrets are encrypted under (HKDF, own label): changing it means each admin turns the second step on again |

## Two-step sign-in (admins, opt-in)
Each admin (the owner and every user) can turn on a code from an authenticator app in Settings; accounts that
have not are unaffected. Backup codes (10, one use each) are shown once. A code works once. Lost phone: the
owner resets a user from the Users page; the owner's own way back is to sign in with the password and
`ADMIN_RESET_CODE` as the code (each value works once; set a new one in Vercel and redeploy first).
