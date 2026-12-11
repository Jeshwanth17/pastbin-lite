import { NextResponse } from "next/server";

export const runtime = "nodejs";

const expiryDurations: Record<string, number | null> = {
  never: null,
  "10m": 10 * 60 * 1000,
  "1h": 60 * 60 * 1000,
  "1d": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
};

function supabaseConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return { url: url.replace(/\/$/, ""), key };
}

export async function POST(request: Request) {
  const config = supabaseConfig();
  if (!config) {
    return NextResponse.json(
      { error: "Backend is not configured. Add the Supabase environment variables." },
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

  if (!content.trim()) {
    return NextResponse.json({ error: "Paste content is required." }, { status: 400 });
  }
  if (content.length > 200000) {
    return NextResponse.json({ error: "Paste content must be 200,000 characters or fewer." }, { status: 400 });
  }
  if (!(expiry in expiryDurations)) {
    return NextResponse.json({ error: "Invalid expiry option." }, { status: 400 });
  }
  if (!Number.isInteger(maxViews) || maxViews < 0 || maxViews > 100000) {
    return NextResponse.json({ error: "Invalid maximum view count." }, { status: 400 });
  }

  const now = new Date();
  const duration = expiryDurations[expiry];
  const paste = {
    id: crypto.randomUUID().replaceAll("-", "").slice(0, 12),
    title: title || "Untitled paste",
    content,
    created_at: now.toISOString(),
    expires_at: duration === null ? null : new Date(now.getTime() + duration).toISOString(),
    max_views: maxViews,
    views: 0,
  };

  try {
    const response = await fetch(`${config.url}/rest/v1/pastes`, {
      method: "POST",
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${config.key}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify(paste),
      cache: "no-store",
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      console.error("Supabase paste insert failed:", data);
      return NextResponse.json({ error: "Could not save the paste. Check the database setup." }, { status: 502 });
    }
    return NextResponse.json({ paste: data?.[0] }, { status: 201 });
  } catch (error) {
    console.error("Paste creation failed:", error);
    return NextResponse.json({ error: "The paste service is temporarily unavailable." }, { status: 502 });
  }
}
