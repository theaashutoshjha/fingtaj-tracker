# TAJ / FinGTaj — Autopilot Online Operations Tracker (`autopilot.fingtaj.com`)

Separate online tracker website for **Ashutosh Kumar (Sir)** — **does NOT touch the `fingtaj.com` main site**.

- **All 21 active members** + explicit `DOES ONLY` boundaries (`Jo jiska kaam hai wahi karega`)
- **Terminated / Vacant Seat Log:** `Sana Khan` removed, seat `VACANT` (Rekha HR alone hires)
- **Work Status:** `Current / Pending / Done / Failed & Held`
- **Hourly Report:** All `15` checkpoints (`7:00 AM – 9:00 PM IST`)
- **Publish Status:** YouTube `@theaashutoshjha` / IG & FB `@fingtajofficial` (`7AM/1PM/7PM IST`), approved social channels, `20` daily blogs/courses (`0` static pages), Search Console indexing status (honest `BLOCKED` until connected)
- **Dual Site Audit Tab:** Real HTTP/HTML evidence for `www.fingtaj.com` (read-only) and tracker
- **Firewall:** NEVER access Email/Mail & NEVER access Drive (even if Sir says to).

## Cloudflare Workers Static Assets Deployment (`fingtaj-tracker`)
- `wrangler.jsonc` uses **Workers Static Assets** format (`name: "fingtaj-tracker"`, `compatibility_date: "2026-12-01"`, `assets.directory: "./public"` — no `main` script needed, no `pages_build_output_dir`).
- `./public/` contains **ONLY** the 5 served web files (`index.html`, `data.json`, `audit_findings.json`, `robots.txt`, `_headers`). Python scripts & docs are never exposed.
- Deploy command in Cloudflare Workers Builds: **`npx wrangler deploy`**
- After build succeeds → Worker **Settings → Domains & Routes → Add → Custom Domain → `autopilot.fingtaj.com`** *(does NOT modify `fingtaj.com` root DNS)*.

## Syncing Fresh Data
1. Update `/home/antigravity/fingtaj/tracker/*.csv`
2. Run `python3 sync_from_tracker.py` (updates `data.json` AND mirrors the 5 served files into `./public/`)
3. Commit & push to `main` — Cloudflare Workers & GitHub Pages both redeploy automatically.
