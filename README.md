# Pastebin Lite

A lightweight paste-sharing app built with Next.js and Redis. Paste content is stored in Redis so a link can be opened from another device or browser.

## Redis setup

1. Create or open your Redis database/provider and copy its connection URL.
2. In Vercel, open **Project → Settings → Environment Variables**.
3. Add `REDIS_URL` with the complete Redis connection string (often starts with `rediss://` for TLS).
4. Apply it to Production and Preview as needed, save, then redeploy.
5. For local development, put the same variable in `.env.local`. Use `.env.example` as a template.

Keep `REDIS_URL` private. Do not prefix it with `NEXT_PUBLIC_`, commit the real value, or expose it in client-side code.

## API

- `POST /api/pastes` creates a paste. JSON body: `{ "title": "Optional title", "content": "Paste text", "expiry": "never", "maxViews": 0 }`.
- `GET /api/pastes/:id` opens a paste and atomically increments its view count.

Expiry values: `never`, `10m`, `1h`, `1d`, `7d`, `30d`. A `maxViews` value of `0` means unlimited. Redis TTL automatically removes pastes after their selected expiry; a Lua script enforces view limits atomically.

## Local development

```bash
npm install
npm run dev
```

Configure `REDIS_URL` in `.env.local` before creating or opening pastes.
