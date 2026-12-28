/**
 * TAJ / FinGTaj Autopilot Command Center — Cloudflare Worker Auth Gate (Rev 7.1)
 *
 * Security design (zero paid add-ons, zero card required, zero secrets in code):
 * - Runs in front of ALL static assets (`assets.run_worker_first: true`).
 * - Fail-closed: if `env.TRACKER_PASSWORD` is missing or < 8 chars -> HTTP 503 everywhere.
 * - Constant-time verification using SHA-256 digests + bitwise XOR accumulator.
 * - Signed `__Host-ft_session` cookie (HMAC-SHA-256, HttpOnly, Secure, SameSite=Strict, 24h TTL).
 * - Optional `env.SESSION_SECRET` (recommended); falls back to domain-separated SHA-256 derivation.
 * - Per-IP brute-force lockout (5 failures -> 15 min HTTP 429; isolate-local memory — zero KV cost).
 * - Protects ALL routes including `/`, `/index.html`, `/data.json`, `/audit_findings.json`.
 * - Enforces `X-Robots-Tag: noindex, nofollow, noarchive` + `private, no-store` + strict CSP.
 */

const COOKIE_NAME = "__Host-ft_session";
const SESSION_TTL_SEC = 60 * 60 * 24; // 24 hours
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
const FAIL_DELAY_MS = 400;

// Isolate-local brute-force tracker (resets on cold start / per PoP; no paid KV required).
const failedAttempts = new Map();

const enc = new TextEncoder();

const SECURITY_HEADERS = {
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cache-Control": "private, no-store, max-age=0",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};

function withSecurityHeaders(body, init = {}) {
  const headers = new Headers(init.headers || {});
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    headers.set(k, v);
  }
  headers.delete("Access-Control-Allow-Origin");
  return new Response(body, { ...init, headers });
}

function toBase64Url(bytes) {
  let bin = "";
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(str) {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function sha256Bytes(text) {
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return new Uint8Array(buf);
}

// Constant-time comparison of arbitrary strings via fixed-length SHA-256 digests.
async function timingSafeEqualStrings(a, b) {
  const [da, db] = await Promise.all([sha256Bytes(a), sha256Bytes(b)]);
  let diff = 0;
  for (let i = 0; i < da.length; i++) diff |= da[i] ^ db[i];
  return diff === 0;
}

async function getSigningKey(env) {
  const rawSecret =
    env.SESSION_SECRET && env.SESSION_SECRET.trim().length >= 16
      ? env.SESSION_SECRET.trim()
      : "fingtaj-autopilot-hmac-v1:" + env.TRACKER_PASSWORD;
  const keyBytes = await sha256Bytes(rawSecret);
  return crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function createSessionToken(env) {
  const now = Math.floor(Date.now() / 1000);
  const nonce = new Uint8Array(16);
  crypto.getRandomValues(nonce);
  const payload = {
    v: 1,
    iat: now,
    exp: now + SESSION_TTL_SEC,
    jti: toBase64Url(nonce),
  };
  const payloadB64 = toBase64Url(enc.encode(JSON.stringify(payload)));
  const key = await getSigningKey(env);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payloadB64));
  return `${payloadB64}.${toBase64Url(sig)}`;
}

async function verifySessionCookie(request, env) {
  const cookieHeader = request.headers.get("Cookie") || "";
  const parts = cookieHeader.split(";");
  let token = "";
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const name = part.slice(0, idx).trim();
    if (name === COOKIE_NAME) {
      token = part.slice(idx + 1).trim();
      break;
    }
  }
  if (!token) return false;
  const dot = token.indexOf(".");
  if (dot <= 0 || dot !== token.lastIndexOf(".")) return false;
  const payloadB64 = token.slice(0, dot);
  const sigB64 = token.slice(dot + 1);
  if (!payloadB64 || !sigB64) return false;
  try {
    const key = await getSigningKey(env);
    const sigBytes = fromBase64Url(sigB64);
    const ok = await crypto.subtle.verify("HMAC", key, sigBytes, enc.encode(payloadB64));
    if (!ok) return false;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64)));
    const now = Math.floor(Date.now() / 1000);
    return (
      payload &&
      payload.v === 1 &&
      typeof payload.exp === "number" &&
      payload.exp > now &&
      typeof payload.iat === "number" &&
      payload.iat <= now + 60
    );
  } catch {
    return false;
  }
}

function getClientIp(request) {
  return request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() || "unknown";
}

function checkLockout(ip) {
  const now = Date.now();
  const entry = failedAttempts.get(ip);
  if (!entry) return { locked: false, retryAfterSec: 0 };
  if (entry.lockUntil && entry.lockUntil > now) {
    return { locked: true, retryAfterSec: Math.ceil((entry.lockUntil - now) / 1000) };
  }
  if (entry.lockUntil && entry.lockUntil <= now) {
    failedAttempts.delete(ip);
    return { locked: false, retryAfterSec: 0 };
  }
  return { locked: false, retryAfterSec: 0 };
}

function recordFailure(ip) {
  const now = Date.now();
  const entry = failedAttempts.get(ip) || { count: 0, lockUntil: 0 };
  entry.count += 1;
  if (entry.count >= MAX_ATTEMPTS) {
    entry.lockUntil = now + LOCKOUT_MS;
    entry.count = 0;
  }
  failedAttempts.set(ip, entry);
  // Prevent unbounded growth
  if (failedAttempts.size > 5000) {
    const oldest = failedAttempts.keys().next().value;
    failedAttempts.delete(oldest);
  }
}

function clearFailures(ip) {
  failedAttempts.delete(ip);
}

function isJsonOrApiRequest(url, request) {
  const p = url.pathname.toLowerCase();
  if (p.endsWith(".json") || p.startsWith("/api/")) return true;
  const accept = (request.headers.get("Accept") || "").toLowerCase();
  return accept.includes("application/json") && !accept.includes("text/html");
}

function escHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

function renderLoginPage(errorMsg = "", statusCode = 200) {
  const errBlock = errorMsg
    ? `<div class="err" role="alert">${escHtml(errorMsg)}</div>`
    : "";
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Sign In — TAJ / FinGTaj Autopilot</title>
  <meta name="robots" content="noindex, nofollow, noarchive" />
  <meta name="referrer" content="no-referrer" />
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%2307172c'/%3E%3Crect x='7' y='17' width='4.5' height='8.5' rx='1.2' fill='%23f5c518'/%3E%3Crect x='13.75' y='12' width='4.5' height='13.5' rx='1.2' fill='%23f5c518'/%3E%3Crect x='20.5' y='6.5' width='4.5' height='19' rx='1.2' fill='%23f5c518'/%3E%3C/svg%3E" />
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 20px;
      font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      background:
        radial-gradient(640px 360px at 15% 15%, rgba(245,197,24,.18), transparent 60%),
        radial-gradient(600px 360px at 85% 85%, rgba(22,54,99,.45), transparent 60%),
        linear-gradient(155deg, #050d1a 0%, #07172c 55%, #0d2444 100%);
      color: #f4f7fc;
    }
    .card {
      width: 100%; max-width: 400px;
      background: rgba(13, 29, 52, .88);
      border: 1px solid rgba(245,197,24,.28);
      border-top: 4px solid #f5c518;
      border-radius: 20px;
      padding: 28px 26px 24px;
      box-shadow: 0 24px 60px rgba(0,0,0,.48);
    }
    .pill {
      display: inline-flex; align-items: center; gap: 6px;
      background: #f5c518; color: #07172c; font-weight: 900; font-size: 11px;
      letter-spacing: .05em; text-transform: uppercase;
      padding: 4px 11px; border-radius: 999px; margin-bottom: 14px;
    }
    h1 { margin: 0 0 6px; font-size: 22px; letter-spacing: -.02em; }
    h1 span { color: #f5c518; }
    p { margin: 0 0 18px; font-size: 13px; color: rgba(238,244,252,.72); line-height: 1.48; }
    label { display: block; font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: rgba(238,244,252,.82); margin-bottom: 6px; }
    input {
      width: 100%; padding: 12px 14px; border-radius: 11px;
      border: 1px solid rgba(255,255,255,.18); background: rgba(5,13,26,.7); color: #fff;
      font-size: 15px; outline: none; transition: border-color .15s ease;
    }
    input:focus { border-color: #f5c518; box-shadow: 0 0 0 3px rgba(245,197,24,.18); }
    button {
      width: 100%; margin-top: 14px; padding: 12px 16px; border: none; border-radius: 11px;
      background: #f5c518; color: #07172c; font-size: 14px; font-weight: 900; cursor: pointer;
      transition: background .15s ease, transform .1s ease;
    }
    button:hover { background: #ffd43b; }
    button:active { transform: translateY(1px); }
    .err {
      background: rgba(180,35,24,.22); border: 1px solid rgba(248,147,139,.55);
      color: #fecaca; padding: 10px 12px; border-radius: 10px; font-size: 12.5px; font-weight: 600;
      margin-bottom: 14px;
    }
    .meta {
      margin-top: 18px; padding-top: 14px; border-top: 1px solid rgba(255,255,255,.1);
      display: flex; justify-content: space-between; font-size: 11px; color: rgba(238,244,252,.55);
    }
  </style>
</head>
<body>
  <main class="card">
    <div class="pill">
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
      TAJ · FinGTaj Private
    </div>
    <svg width="100%" height="68" viewBox="0 0 320 68" aria-hidden="true" style="margin-bottom:12px;">
      <rect x="0" y="0" width="320" height="68" rx="12" fill="rgba(5,13,26,0.6)" stroke="rgba(245,197,24,0.22)"/>
      <circle cx="38" cy="34" r="19" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="5"/>
      <circle cx="38" cy="34" r="19" fill="none" stroke="#f5c518" stroke-width="5" stroke-dasharray="84 120" stroke-linecap="round" transform="rotate(-90 38 34)"/>
      <rect x="82" y="38" width="14" height="16" rx="3" fill="rgba(255,255,255,0.2)"/>
      <rect x="104" y="28" width="14" height="26" rx="3" fill="#f5c518"/>
      <rect x="126" y="32" width="14" height="22" rx="3" fill="rgba(255,255,255,0.25)"/>
      <rect x="148" y="18" width="14" height="36" rx="3" fill="#f5c518"/>
      <path d="M186 44 L214 30 L240 36 L270 18 L298 22" fill="none" stroke="#34d37d" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="298" cy="22" r="4" fill="#34d37d"/>
    </svg>
    <h1>Autopilot <span>Deck</span></h1>
    <p>Owner access only.</p>
    ${errBlock}
    <form method="POST" action="/login" autocomplete="off">
      <label for="pw">Passphrase</label>
      <input id="pw" name="password" type="password" required autofocus autocomplete="current-password" placeholder="••••••••••••" />
      <button type="submit">Unlock</button>
    </form>
    <div class="meta">
      <span>HMAC-SHA256</span>
      <span>FAIL-CLOSED · NOINDEX</span>
    </div>
  </main>
</body>
</html>`;
  return withSecurityHeaders(html, {
    status: statusCode,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

function renderNotConfigured() {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Auth Setup Required — TAJ / FinGTaj Autopilot</title>
  <meta name="robots" content="noindex, nofollow, noarchive" />
  <style>
    body { margin:0; min-height:100vh; display:grid; place-items:center; background:#07172c; color:#f4f7fc; font-family:system-ui,sans-serif; padding:20px; }
    .box { max-width:500px; background:#0d2444; border:1px solid #f5c518; border-radius:16px; padding:24px; }
    h1 { margin:0 0 8px; color:#f5c518; font-size:20px; }
    p { font-size:13.5px; line-height:1.5; color:#d8e3f2; }
    code { background:rgba(255,255,255,.12); padding:2px 6px; border-radius:5px; }
  </style>
</head>
<body>
  <div class="box">
    <h1>Fail-Closed: Secret Not Configured</h1>
    <p>This console refuses all requests until the owner sets the <code>TRACKER_PASSWORD</code> secret (minimum 8 characters) in Cloudflare Workers &amp; Pages → <strong>fingtaj-tracker</strong> → Settings → Variables and Secrets.</p>
    <p>Optional stronger setting: also add <code>SESSION_SECRET</code> (random 32+ char secret).</p>
  </div>
</body>
</html>`;
  return withSecurityHeaders(html, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    // 1. Always serve strict Disallow robots.txt without exposing any operational data.
    if (path === "/robots.txt") {
      return withSecurityHeaders("User-agent: *\nDisallow: /\n", {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }

    // 2. FAIL CLOSED if TRACKER_PASSWORD secret is unset or too short.
    const configuredPw = typeof env?.TRACKER_PASSWORD === "string" ? env.TRACKER_PASSWORD.trim() : "";
    if (configuredPw.length < 8) {
      if (isJsonOrApiRequest(url, request)) {
        return withSecurityHeaders(JSON.stringify({ error: "Auth secret not configured (fail-closed)." }), {
          status: 503,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        });
      }
      return renderNotConfigured();
    }

    // 3. Logout route (clears cookie; accepts POST or GET for clean UX).
    if (path === "/logout") {
      return withSecurityHeaders(null, {
        status: 303,
        headers: {
          Location: "/login",
          "Set-Cookie": `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`,
        },
      });
    }

    // 4. Login routes.
    if (path === "/login") {
      if (request.method === "GET" || request.method === "HEAD") {
        const already = await verifySessionCookie(request, env);
        if (already) {
          return withSecurityHeaders(null, { status: 302, headers: { Location: "/" } });
        }
        return renderLoginPage("", 200);
      }

      if (request.method === "POST") {
        // Basic CSRF / cross-origin form protection
        const origin = request.headers.get("Origin");
        if (origin && origin !== url.origin) {
          return renderLoginPage("Cross-origin login request blocked.", 403);
        }

        const ip = getClientIp(request);
        const lock = checkLockout(ip);
        if (lock.locked) {
          return withSecurityHeaders(
            renderLoginPage(`Too many failed attempts. Locked for ${Math.ceil(lock.retryAfterSec / 60)} min.`, 429).body,
            {
              status: 429,
              headers: {
                "Content-Type": "text/html; charset=utf-8",
                "Retry-After": String(lock.retryAfterSec),
              },
            }
          );
        }

        let submitted = "";
        const ct = (request.headers.get("Content-Type") || "").toLowerCase();
        try {
          if (ct.includes("application/x-www-form-urlencoded") || ct.includes("multipart/form-data")) {
            const fd = await request.formData();
            submitted = String(fd.get("password") || "");
          } else if (ct.includes("application/json")) {
            const j = await request.json();
            submitted = String(j?.password || "");
          }
        } catch {
          submitted = "";
        }

        const ok = await timingSafeEqualStrings(submitted, configuredPw);
        if (!ok) {
          recordFailure(ip);
          await sleep(FAIL_DELAY_MS);
          const after = checkLockout(ip);
          const msg = after.locked
            ? "Too many failed attempts. Locked for 15 minutes."
            : "Invalid passphrase. Access denied.";
          return renderLoginPage(msg, after.locked ? 429 : 401);
        }

        clearFailures(ip);
        const token = await createSessionToken(env);
        return withSecurityHeaders(null, {
          status: 303,
          headers: {
            Location: "/",
            "Set-Cookie": `${COOKIE_NAME}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_TTL_SEC}`,
          },
        });
      }

      return withSecurityHeaders("Method Not Allowed", { status: 405 });
    }

    // 5. ALL OTHER ROUTES (/, /index.html, /data.json, /audit_findings.json, etc.) REQUIRE VALID SESSION.
    const authed = await verifySessionCookie(request, env);
    if (!authed) {
      if (isJsonOrApiRequest(url, request)) {
        return withSecurityHeaders(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        });
      }
      return withSecurityHeaders(null, {
        status: 302,
        headers: { Location: "/login" },
      });
    }

    // 6. Authenticated -> serve static asset from ./public with strict noindex & private headers.
    const assetRes = await env.ASSETS.fetch(request);
    const headers = new Headers(assetRes.headers);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
      headers.set(k, v);
    }
    headers.delete("Access-Control-Allow-Origin");
    return new Response(assetRes.body, {
      status: assetRes.status,
      statusText: assetRes.statusText,
      headers,
    });
  },
};
