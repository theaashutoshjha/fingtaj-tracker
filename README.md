# TAJ / FinGTaj — Autopilot Online Operations Tracker (`autopilot.fingtaj.com`)

Separate online tracker website for **Ashutosh Kumar (Sir)** — **does NOT touch the `fingtaj.com` main site**.

- **All 21 active members** + explicit `DOES ONLY` boundaries (`Jo jiska kaam hai wahi karega`)
- **Terminated / Vacant Seat Log:** `Sana Khan` removed, seat `VACANT` (Rekha HR alone hires)
- **Work Status:** `Current / Pending / Done / Failed & Held`
- **Hourly Report:** All `15` checkpoints (`7:00 AM – 9:00 PM IST`)
- **Publish Status:** YouTube `@theaashutoshjha` / IG & FB `@fingtajofficial` (`7AM/1PM/7PM IST`), approved social channels, `20` daily blogs/courses (`0` static pages), Search Console indexing status (honest `BLOCKED` until connected)
- **Firewall:** NEVER access Email/Mail & NEVER access Drive (even if Sir says to).

## Cloudflare Pages Setup (`autopilot.fingtaj.com`)
1. Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**
2. Select **`theaashutoshjha/fingtaj-tracker`**, branch **`main`**, **Framework preset:** `None`, **Build command:** *(empty)*, **Build output directory:** `/`
3. Deploy → **Custom domains** → **Set up a custom domain** → **`autopilot.fingtaj.com`** (Cloudflare adds the CNAME automatically without touching `fingtaj.com` root DNS!)

## Syncing Fresh Data
1. Update `/home/antigravity/fingtaj/tracker/*.csv`
2. Run `python3 sync_from_tracker.py`
3. Commit & push to `main` — Cloudflare Pages redeploys automatically.
