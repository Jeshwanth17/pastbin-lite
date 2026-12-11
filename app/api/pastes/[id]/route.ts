import { NextResponse } from "next/server";

export const runtime = "nodejs";

function supabaseConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return { url: url.replace(/\/$/, ""), key };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!/^[a-zA-Z0-9]{8,32}$/.test(id)) {
    return NextResponse.json({ error: "Paste not found." }, { status: 404 });
  }

  const config = supabaseConfig();
  if (!config) {
    return NextResponse.json(
      { error: "Backend is not configured. Add the Supabase environment variables." },
      { status: 503 },
    );
  }

  try {
    const response = await fetch(`${config.url}/rest/v1/rpc/open_paste`, {
      method: "POST",
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${config.key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ paste_id: id }),
      cache: "no-store",
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      console.error("Supabase paste retrieval failed:", data);
      return NextResponse.json({ error: "Could not retrieve this paste." }, { status: 502 });
    }
    if (!Array.isArray(data) || data.length === 0) {
      return NextResponse.json(
        { error: "This paste is unavailable, expired, or has reached its view limit." },
        { status: 404 },
      );
    }
    const row = data[0];
    return NextResponse.json({
      paste: {
        id: row.id,
        title: row.title,
        content: row.content,
        createdAt: new Date(row.created_at).getTime(),
        expiresAt: row.expires_at ? new Date(row.expires_at).getTime() : null,
        maxViews: row.max_views,
        views: row.views,
      },
    });
  } catch (error) {
    console.error("Paste retrieval failed:", error);
    return NextResponse.json({ error: "The paste service is temporarily unavailable." }, { status: 502 });
  }
}
