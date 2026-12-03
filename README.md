# Green Parrot Solutions — Agency Website

Express + EJS + vanilla JS + GSAP, per the design brief.

## Run locally

```
npm install
npm run dev
```

Open http://localhost:3000

## Project structure

```
green-parrot-solutions/
├── server.js
├── package.json
├── content.js / servicePages.js   (public content + defaults)
├── leads.js                      (contact-form handling)
├── admin.js / adminContent.js / adminMedia.js
├── supabase/ (SQL setup files)
├── .env
├── .gitignore
├── vercel.json
├── public/
│   ├── css/ (style.css, responsive.css)
│   ├── js/ (main.js, animations.js, contact.js)
│   ├── images/ (logo, hero, services, crm, icons — add real assets here)
│   └── favicon/
├── views/
│   ├── index.ejs
│   ├── legal.ejs
│   └── partials/ (header.ejs, footer.ejs)
```

## Backend (Supabase)

Environment variables (`.env` locally, Project Settings → Environment Variables on Vercel):

```
SUPABASE_URL=...
SUPABASE_PUBLISHABLE_KEY=...
GMAIL_USER=...
GMAIL_APP_PASSWORD=...
```

**One-time database setup:** open Supabase → SQL Editor and run
`supabase/backend-setup.sql` (safe to re-run). It creates the `leads`,
`portfolio_projects` and `service_pages` tables, adds the columns the admin needs to
`clients`, sets row-level-security policies, and imports your current six
portfolio projects. `supabase/media-setup.sql` (image bucket) is separate and
already run.

What the admin (`/admin`) manages:

| Page | What it does |
|------|--------------|
| Leads | Every contact-form / call-back enquiry. Set status, add private notes, search, export CSV. |
| Our Clients | Logos/profiles shown in the homepage "Our Clients" section. |
| Portfolio | Website cards on the homepage (live preview, or an uploaded image). |
| Service Pages | Edit the text of each `/services/...` page; "Restore original" undoes edits. |
| Media Library | Upload images, copy their links into the forms above. |

How it stays safe:

- Enquiries are saved to Supabase **and** emailed. The visitor sees success if either
  works, so a Gmail problem no longer loses a lead.
- Public pages fall back to built-in content (`servicePages.js`, `content.js`) if
  Supabase is unreachable or the tables don't exist yet, so the site never goes down
  because of the database.
- Admin edits show on the live site within ~30 seconds.
- The contact API has a hidden spam-trap field, a per-IP rate limit and input
  validation; lead emails are HTML-escaped.

## Models & Influencers

**One-time setup:** run `supabase/influencers-setup.sql` in the Supabase SQL Editor (safe to re-run).

| URL | Who | What |
|-----|-----|------|
| `/join` | Public (send this link to people) | Application form: photo, phone, city, service areas, interests, Instagram, past work, ready-to-collaborate, about, consent |
| `/models` | Public | Search by name/Instagram, serviceable area, interested field, type, ready-to-collaborate |
| `/models/<slug>` | Public | Full profile page for one approved person |
| `/admin/influencers` | Admins | Review applications, add profiles, filter, WhatsApp/call, approve/hide/delete |

How it works:

- New applications are saved as **pending** and you get an email. Nothing is public until an admin clicks **Approve**.
- **Phone numbers are private at the database level**: the public database role has no permission to read the `phone`, `admin_notes` or `consent_at` columns. They appear only in the admin panel.
- Applicants must confirm they are 18+ and agree to public display; the consent time is stored. Admins cannot approve a profile without recorded consent.
- Photos are checked (real JPG/PNG/WebP, max 3 MB), resized in the browser, and stored in the public `influencer-photos` bucket. Deleting a profile also deletes its photo.
- The interest categories live in `influencers.js` (`INTERESTS`) — edit that list to add or rename fields.
- The form is limited to 4 submissions per hour per IP and has a hidden spam-trap field.

## Deploying to Vercel (works, with the caveat above)

```
vercel.json is already configured to run server.js as a Node
serverless function. Push this repo to GitHub, import it in Vercel as
a new project, and it will deploy automatically — no extra config
needed for the site itself to load and render correctly.
```

## Placeholder content to replace before launch

- Logo: currently a temporary SVG parrot icon + text wordmark in
  `views/partials/header.ejs` and `footer.ejs` — replace with a real
  logo file once available.
- Social links in the footer point to placeholder URLs
  (instagram.com, facebook.com, etc.) — update to your actual profiles.
- Privacy Policy and Terms pages (`views/legal.ejs`) have placeholder
  body text — replace with real legal content before launch.
- Favicon: add a real file at `public/favicon/favicon.ico`.

## Sections intentionally excluded (per the brief)

"Brands We've Helped Grow" and "Real People. Real Results." were left
out for now, to be added later without a redesign.
