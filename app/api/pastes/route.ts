import { NextResponse } from "next/server";
import Redis from "ioredis";

export const runtime = "nodejs";

const expiryDurations: Record<string, number | null> = {
  never: null,
  "10m": 10 * 60 * 1000,
  "1h": 60 * 60 * 1000,
  "1d": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
};

let redis: Redis | null = null;

function getRedis() {
  const url = process.env.REDIS_URL;
  if (!url) return null;
  if (!redis) redis = new Redis(url, { maxRetriesPerRequest: 2, enableReadyCheck: true });
  return redis;
}

export async function POST(request: Request) {
  const client = getRedis();
  if (!client) {
    return NextResponse.json(
      { error: "Backend is not configured. Add REDIS_URL to your environment variables." },
      { status: 503 },
    );
  }

  let body: { title?: unknown; content?: unknown; expiry?: unknown; maxViews?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request." }, { status: 400 });
  }

  const title = typeof body.title === "string" ? body.title.trim().slice(0, 100) : "";
  const content = typeof body.content === "string" ? body.content : "";
  const expiry = typeof body.expiry === "string" ? body.expiry : "never";
  const maxViews = Number(body.maxViews ?? 0);

  if (!content.trim()) return NextResponse.json({ error: "Paste content is required." }, { status: 400 });
  if (content.length > 200000) return NextResponse.json({ error: "Paste content must be 200,000 characters or fewer." }, { status: 400 });
  if (!(expiry in expiryDurations)) return NextResponse.json({ error: "Invalid expiry option." }, { status: 400 });
  if (!Number.isInteger(maxViews) || maxViews < 0 || maxViews > 100000) {
    return NextResponse.json({ error: "Invalid maximum view count." }, { status: 400 });
  }

  const now = Date.now();
  const duration = expiryDurations[expiry];
  const paste = {
    id: crypto.randomUUID().replaceAll("-", "").slice(0, 12),
    title: title || "Untitled paste",
    content,
    createdAt: now,
    expiresAt: duration === null ? null : now + duration,
    maxViews,
    views: 0,
  };

  try {
    const key = `paste:${paste.id}`;
    const fields = Object.fromEntries(
      Object.entries(paste).map(([field, value]) => [field, value === null ? "" : String(value)]),
    );
    await client.hset(key, fields);
    if (duration !== null) await client.pexpire(key, duration);
    return NextResponse.json({ paste }, { status: 201 });
  } catch (error) {
    console.error("Redis paste creation failed:", error);
    return NextResponse.json({ error: "Could not save the paste. Check your Redis connection." }, { status: 502 });
  }
}
