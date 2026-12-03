# Green Parrot Solutions website starter (reconstructed)

This is a reconstructed, integrated baseline based on the code and database information shared in the ChatGPT conversation. It is not a byte-for-byte copy of the original website: some original CSS, page templates and JavaScript files were not supplied, so those parts have been recreated.

## Before starting
1. Keep a backup of your existing website folder.
2. Extract this ZIP into a new folder first. Do not overwrite the live project until you have tested it.
3. Copy `.env.example` to `.env`.
4. Enter only the Green Parrot Supabase project URL and publishable key in `.env`. Never use a service-role key.
5. In VS Code, open the extracted folder. Open the integrated terminal and run `npm install`, then `npm run dev`.
6. Visit `http://localhost:3000` and `http://localhost:3000/admin/login`.

## Admin access
The login uses Supabase Auth. The signed-in user's UUID must already exist in `public.admin_users.user_id`. This project does not create an administrator or change passwords.

## Content images
The content forms accept image URLs. Upload images to the existing `gps-media` bucket using your approved upload workflow, then paste the public URL into the relevant image URL field. This baseline does not include a binary upload UI.

## Important limitations to review before production
- The SQL file is separate and must be reviewed/run in the Green Parrot Supabase SQL editor only.
- The testimonials table definition is provided as a safe create-if-missing starter. If you already have a testimonials table with a different schema, inspect it before running the SQL.
- Team member optional fields are added with `ADD COLUMN IF NOT EXISTS`.
- Existing homepage and service page styling has been recreated from the information supplied; it will not exactly match source files that were not pasted.
- The admin editor uses a whitelist of known tables and authenticated user access. Existing RLS policies must permit the signed-in admin user to select/insert/update/delete the relevant rows.
- JSON fields must contain valid JSON. Examples: `[]` for arrays and `{}` for objects.
- Set production environment variables in your hosting provider. Do not commit `.env`.

## Included
- Express/EJS website
- Supabase Auth login and admin allowlist check
- Admin CRUD for clients, portfolio projects, team, influencers, services, testimonials and blog posts
- Enquiry review and status update
- Dynamic homepage sections and team page
- Client detail and service detail pages
- Contact enquiry API
- Separate SQL setup file
