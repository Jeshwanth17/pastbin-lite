# Pastebin Lite

A lightweight paste-sharing app built with Next.js. Paste content is stored in Supabase so a link can be opened from another device or browser.

## Backend setup (Supabase)

1. Create a project at https://supabase.com/.
2. Open the project's **SQL Editor**.
3. Open `supabase/schema.sql` from this repository, copy its full contents, and run it in the SQL Editor.
4. In Supabase, open **Project Settings → API**. Copy the Project URL and the **service_role** secret key.
5. In the Vercel project, open **Settings → Environment Variables** and add:
   - `SUPABASE_URL` = your Supabase Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` = your service_role secret key
6. Add the same variables to `.env.local` when running locally. Use `.env.example` as a template.
7. Redeploy the Vercel project after adding the variables.

**Security:** `SUPABASE_SERVICE_ROLE_KEY` is a secret. It must remain server-side. Do not add the `NEXT_PUBLIC_` prefix, commit the real key, or paste it into client-side code. The API routes use this key on the server only.

## API

- `POST /api/pastes` creates a paste. JSON body: `{ "title": "Optional title", "content": "Paste text", "expiry": "never", "maxViews": 0 }`.
- `GET /api/pastes/:id` opens a paste and atomically increments its view count. A paste is unavailable after its expiry or view limit is reached.

Expiry values: `never`, `10m`, `1h`, `1d`, `7d`, `30d`. A `maxViews` value of `0` means unlimited.

## Local development

```bash
npm install
npm run dev
```

Create `.env.local` with the Supabase values before testing paste creation.
