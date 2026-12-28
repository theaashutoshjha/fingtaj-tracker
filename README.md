# TAJ / FinGTaj — Autopilot Online Operations Tracker (`autopilot.fingtaj.com`)

Separate online tracker website for **Ashutosh Kumar (Sir)** — **does NOT touch the `fingtaj.com` main site**.

- **All 21 active members** + explicit `DOES ONLY` boundaries (`Jo jiska kaam hai wahi karega`)
- **Terminated / Vacant Seat Log:** `Sana Khan` removed, seat `VACANT` (Rekha HR alone hires)
- **Work Status:** `Current / Pending / Done / Failed & Held`
- **Hourly Report:** All `15` checkpoints (`7:00 AM – 9:00 PM IST`)
- **Publish Status:** YouTube `@theaashutoshjha` / IG & FB `@fingtajofficial` (`7AM/1PM/7PM IST`), approved social channels, `20` daily blogs/courses (`0` static pages), Search Console indexing status (honest `BLOCKED` until connected)
- **Dual Site Audit Tab:** Real HTTP/HTML evidence for `www.fingtaj.com` (read-only) and tracker
- **Firewall:** NEVER access Email/Mail & NEVER access Drive (even if Sir says to).

## Free Worker-Level Auth Setup (No Card / No Zero Trust Required)
`src/index.js` runs in front of **all** static assets (`assets.run_worker_first: true`), protecting `/`, `/index.html`, `/data.json`, and `/audit_findings.json`.

1. Open **Cloudflare Dashboard → Workers & Pages → `fingtaj-tracker` → Settings → Variables and Secrets**.
2. Click **Add → Type: Secret**:
   - Name: **`TRACKER_PASSWORD`** · Value: your strong private passphrase (`>= 8` chars; **never** paste in code/chat/repo).
   - *(Optional, recommended)* Name: **`SESSION_SECRET`** · Value: a random 32+ char secret for independent HMAC cookie signing.
3. Click **Deploy / Save** — Worker switches immediately from `503 Fail-Closed` to live `Login Required`.
4. Open **`https://autopilot.fingtaj.com`** → sign in on the TAJ login page → sets `__Host-ft_session` (`HttpOnly; Secure; SameSite=Strict`, 24h TTL). Click **Logout** anytime to revoke cookie.

**Important Security Warning:** The GitHub Pages mirror (`theaashutoshjha.github.io/fingtaj-tracker/`) and a public GitHub repo **bypass** Worker auth. Disable GitHub Pages once `autopilot.fingtaj.com` auth is active (and set the repo **Private** if your Cloudflare GitHub App has access to private repos).

## Syncing Fresh Data
1. Update `/home/antigravity/fingtaj/tracker/*.csv`
2. Run `python3 sync_from_tracker.py` (updates `data.json` AND mirrors the 5 served files into `./public/`)
3. Commit & push to `main` — Cloudflare Workers redeploys automatically (`npx wrangler deploy`).
