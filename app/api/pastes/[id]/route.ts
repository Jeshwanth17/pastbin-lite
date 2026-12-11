import { NextResponse } from "next/server";
import Redis from "ioredis";

export const runtime = "nodejs";

let redis: Redis | null = null;

function getRedis() {
  const url = process.env.REDIS_URL;
  if (!url) return null;
  if (!redis) redis = new Redis(url, { maxRetriesPerRequest: 2, enableReadyCheck: true });
  return redis;
}

// Incrementing the view count and enforcing its limit in one Lua script
// prevents simultaneous requests from exceeding the configured maximum.
const OPEN_PASTE_SCRIPT = `
local values = redis.call("HGETALL", KEYS[1])
if #values == 0 then return nil end

local paste = {}
for i = 1, #values, 2 do
  paste[values[i]] = values[i + 1]
end

local now = tonumber(ARGV[1])
local expiresAt = tonumber(paste.expiresAt or "")
if expiresAt and expiresAt > 0 and expiresAt <= now then
  redis.call("DEL", KEYS[1])
  return nil
end

local views = tonumber(paste.views or "0")
local maxViews = tonumber(paste.maxViews or "0")
if maxViews > 0 and views >= maxViews then
  redis.call("DEL", KEYS[1])
  return nil
end

views = views + 1
redis.call("HSET", KEYS[1], "views", tostring(views))
paste.views = tostring(views)
return cjson.encode(paste)
`;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!/^[a-zA-Z0-9]{8,32}$/.test(id)) {
    return NextResponse.json({ error: "Paste not found." }, { status: 404 });
  }

  const client = getRedis();
  if (!client) {
    return NextResponse.json(
      { error: "Backend is not configured. Add REDIS_URL to your environment variables." },
      { status: 503 },
    );
  }

  try {
    const result = await client.eval(OPEN_PASTE_SCRIPT, 1, `paste:${id}`, Date.now());
    if (typeof result !== "string") {
      return NextResponse.json(
        { error: "This paste is unavailable, expired, or has reached its view limit." },
        { status: 404 },
      );
    }

    const row = JSON.parse(result) as Record<string, string>;
    return NextResponse.json({
      paste: {
        id: row.id,
        title: row.title,
        content: row.content,
        createdAt: Number(row.createdAt),
        expiresAt: row.expiresAt ? Number(row.expiresAt) : null,
        maxViews: Number(row.maxViews),
        views: Number(row.views),
      },
    });
  } catch (error) {
    console.error("Redis paste retrieval failed:", error);
    return NextResponse.json({ error: "Could not retrieve this paste. Check your Redis connection." }, { status: 502 });
  }
}
