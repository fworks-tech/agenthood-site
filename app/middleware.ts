import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

function isAllowedOriginEntry(entry: string): boolean {
  if (entry === "*" || entry.endsWith("/*")) return false;
  try {
    const url = new URL(entry);
    return url.protocol === "https:" && url.origin === entry;
  } catch {
    return false;
  }
}

const ALLOWED_ORIGINS = (
  process.env.NODE_ENV === "development"
    ? ["http://localhost:3000", "http://127.0.0.1:3000"]
    : [
        "https://agenthood.flabs.tech",
        ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
        ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean) : []),
      ]
).filter((o) => {
  const ok = process.env.NODE_ENV === "development" || isAllowedOriginEntry(o);
  if (!ok) console.error("middleware.invalid_origin_entry", { entry: o });
  return ok;
});

// State-changing / private studio endpoints must be same-origin. `agents` is a
// public read-only list and is intentionally excluded.
const ORIGIN_PROTECTED_PREFIXES = [
  "/api/studio/chat",
  "/api/studio/tools",
  "/api/studio/feedback",
  "/api/studio/workspaces",
  "/api/studio/jev",
];

function isOriginProtected(pathname: string): boolean {
  return ORIGIN_PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function validateOrigin(request: NextRequest): void {
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  // No origin/referer (curl, server-to-server) intentionally bypasses: this
  // check is browser-only CSRF defense. Turnstile + rate limiting are the real
  // gates for non-browser callers.
  if (!origin && !referer) return;
  const raw = origin ?? referer ?? "";
  let source: string;
  try {
    source = new URL(raw).origin;
  } catch {
    console.warn("middleware.origin_parse_failed", { raw });
    throw new Error("Cross-origin request rejected");
  }
  const allowed = ALLOWED_ORIGINS.some((o) => source === o);
  if (!allowed) {
    console.warn("middleware.cors_rejected", { source, pathname: request.nextUrl.pathname });
    throw new Error("Cross-origin request rejected");
  }
}

type RateLimits = Record<string, { max: number; windowMs: number }>;

const RATE_LIMITS: RateLimits = {
  "/api/studio/chat": { max: 20, windowMs: 60_000 },
  "/api/studio/workspaces": { max: 120, windowMs: 60_000 },
  // Paid Jev hops — the bridge inherits the same tight budget as the proxy.
  "/api/studio/workspaces/jev": { max: 20, windowMs: 60_000 },
  "/api/studio/jev": { max: 20, windowMs: 60_000 },
  "/api/studio/tools": { max: 100, windowMs: 60_000 },
  "/api/studio/agents": { max: 60, windowMs: 60_000 },
  "/api/studio/feedback": { max: 60, windowMs: 60_000 },
  "/api/news/comments": { max: 30, windowMs: 60_000 },
  // Bearer-gated MCP docs server (server-to-server + dashboard use). Budget is
  // per egress IP (shared across Vercel deploy), so keep at 120/min (same as
  // /api/studio/workspaces); each hit is a cheap fs read. No origin protection
  // by design — the Studio client calls it without an Origin header, bearer is
  // the gate.
  "/api/mcp": { max: 120, windowMs: 60_000 },
};

const MAX_STORE_SIZE = 10_000;

function createInMemoryStore() {
  const store = new Map<string, { count: number; resetAt: number }>();
  let lastCleanup = Date.now();

  function cleanup() {
    const now = Date.now();
    if (now - lastCleanup < 60_000) return;
    lastCleanup = now;
    for (const [key, entry] of store) {
      if (now > entry.resetAt) store.delete(key);
    }
    if (store.size > MAX_STORE_SIZE) {
      const sorted = [...store.entries()].sort((a, b) => a[1].resetAt - b[1].resetAt);
      const toDelete = sorted.slice(0, sorted.length - MAX_STORE_SIZE);
      for (const [key] of toDelete) store.delete(key);
    }
  }

  return { store, cleanup };
}

function createUpstashRatelimiter() {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) {
    const msg = "middleware.upstash_unavailable";
    if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
      console.error(msg, { hasUrl: !!url, hasToken: !!token, note: "rate limiting falls back to per-instance memory in production" });
    } else {
      console.warn("middleware.upstash_unavailable", { hasUrl: !!url, hasToken: !!token });
    }
    return null;
  }

  const redis = new Redis({ url, token });
  const chat = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(RATE_LIMITS["/api/studio/chat"].max, `${RATE_LIMITS["/api/studio/chat"].windowMs}ms`),
    prefix: "ratelimit:chat",
  });
  const jev = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(RATE_LIMITS["/api/studio/jev"].max, `${RATE_LIMITS["/api/studio/jev"].windowMs}ms`),
    prefix: "ratelimit:jev",
  });
  const workspaceJev = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(RATE_LIMITS["/api/studio/workspaces/jev"].max, `${RATE_LIMITS["/api/studio/workspaces/jev"].windowMs}ms`),
    prefix: "ratelimit:workspace-jev",
  });
  const tools = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(RATE_LIMITS["/api/studio/tools"].max, `${RATE_LIMITS["/api/studio/tools"].windowMs}ms`),
    prefix: "ratelimit:tools",
  });
  const agents = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(RATE_LIMITS["/api/studio/agents"].max, `${RATE_LIMITS["/api/studio/agents"].windowMs}ms`),
    prefix: "ratelimit:agents",
  });
  const feedback = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(RATE_LIMITS["/api/studio/feedback"].max, `${RATE_LIMITS["/api/studio/feedback"].windowMs}ms`),
    prefix: "ratelimit:feedback",
  });
  const workspaces = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(RATE_LIMITS["/api/studio/workspaces"].max, `${RATE_LIMITS["/api/studio/workspaces"].windowMs}ms`),
    prefix: "ratelimit:workspaces",
  });
  const comments = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(RATE_LIMITS["/api/news/comments"].max, `${RATE_LIMITS["/api/news/comments"].windowMs}ms`),
    prefix: "ratelimit:comments",
  });
  const mcp = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(RATE_LIMITS["/api/mcp"].max, `${RATE_LIMITS["/api/mcp"].windowMs}ms`),
    prefix: "ratelimit:mcp",
  });

  return { chat, jev, workspaceJev, tools, agents, feedback, workspaces, comments, mcp };
}

const upstash = createUpstashRatelimiter();
const memStore = upstash ? null : createInMemoryStore();

function getClientIp(request: NextRequest): string {
  // Prefer Vercel/real-ip headers over leftmost x-forwarded-for, which the
  // client can spoof when the platform appends. Used only as a rate-limit key.
  return request.headers.get("x-real-ip")?.trim()
    || request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
}

async function checkRateLimit(pathname: string, ip: string): Promise<NextResponse | null> {
  // Match the longest configured prefix so sub-routes (e.g. /api/studio/tools/execute)
  // and trailing-slash pathnames land in the same bucket as their parent.
  const limitKey = Object.keys(RATE_LIMITS)
    .filter((key) => pathname.startsWith(key))
    .sort((a, b) => b.length - a.length)[0];
  if (!limitKey) return null;
  const limits = RATE_LIMITS[limitKey];

  const LIMITER_BY_KEY: Record<string, "chat" | "jev" | "workspaceJev" | "tools" | "agents" | "feedback" | "workspaces" | "comments" | "mcp"> = {
    "/api/studio/chat": "chat",
    "/api/studio/workspaces/jev": "workspaceJev",
    "/api/studio/jev": "jev",
    "/api/studio/tools": "tools",
    "/api/studio/agents": "agents",
    "/api/studio/feedback": "feedback",
    "/api/studio/workspaces": "workspaces",
    "/api/news/comments": "comments",
    "/api/mcp": "mcp",
  };

  if (upstash) {
    const limiter = upstash[LIMITER_BY_KEY[limitKey] ?? "feedback"];
    const { success, limit, remaining, reset } = await limiter.limit(ip);

    if (!success) {
      const retryAfter = Math.ceil((reset - Date.now()) / 1000);
      console.warn("middleware.rate_limited", { pathname, ip, retryAfter });
      return new NextResponse(
        JSON.stringify({ error: "Too many requests. Please slow down.", code: "RATE_LIMITED", retryAfter }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": String(retryAfter),
            "RateLimit-Limit": String(limit),
            "RateLimit-Remaining": "0",
            "RateLimit-Reset": String(retryAfter),
          },
        },
      );
    }

    const response = NextResponse.next();
    response.headers.set("RateLimit-Limit", String(limit));
    response.headers.set("RateLimit-Remaining", String(remaining));
    response.headers.set("RateLimit-Reset", String(Math.ceil((reset - Date.now()) / 1000)));
    return response;
  }

  memStore!.cleanup();

  const key = `${limitKey}:${ip}`;
  const now = Date.now();
  const entry = memStore!.store.get(key);

  if (!entry || now > entry.resetAt) {
    memStore!.store.set(key, { count: 1, resetAt: now + limits.windowMs });
    return null;
  }

  if (entry.count >= limits.max) {
    const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
    console.warn("middleware.rate_limited", { pathname, ip, retryAfter });
    return new NextResponse(
      JSON.stringify({ error: "Too many requests. Please slow down.", code: "RATE_LIMITED", retryAfter }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": String(retryAfter),
          "RateLimit-Limit": String(limits.max),
          "RateLimit-Remaining": "0",
          "RateLimit-Reset": String(retryAfter),
        },
      },
    );
  }

  entry.count++;

  const remaining = limits.max - entry.count;
  const response = NextResponse.next();
  response.headers.set("RateLimit-Limit", String(limits.max));
  response.headers.set("RateLimit-Remaining", String(remaining));
  response.headers.set("RateLimit-Reset", String(Math.ceil((entry.resetAt - now) / 1000)));
  return response;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isOriginProtected(pathname)) {
    try {
      validateOrigin(request);
    } catch {
      return new NextResponse(
        JSON.stringify({ error: "Cross-origin request rejected", code: "FORBIDDEN" }),
        { status: 403, headers: { "Content-Type": "application/json" } },
      );
    }
    // Paid LLM routes fail closed without global rate limiting: the
    // per-instance memory fallback is bypassable across lambdas.
    if (!upstash && (process.env.NODE_ENV === "production" || process.env.VERCEL)) {
      console.error("middleware.kv_required", { pathname });
      return new NextResponse(
        JSON.stringify({ error: "Rate limiting unavailable", code: "SERVICE_UNAVAILABLE" }),
        { status: 503, headers: { "Content-Type": "application/json" } },
      );
    }
  }

  const ip = getClientIp(request);
  const rateLimitResponse = await checkRateLimit(pathname, ip);
  if (rateLimitResponse) return rateLimitResponse;

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/studio/:path*", "/api/news/:path*", "/api/mcp/:path*"],
};
