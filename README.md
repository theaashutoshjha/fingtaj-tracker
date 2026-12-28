# TAJ / FinGTaj — Online Operations Tracker

Live public operations tracker synced directly from the master TAJ / FinGTaj tracker CSVs (`Rev 5`).

- **Owner:** Ashutosh Kumar (Sir)
- **Rules:** *Jo jiska kaam hai wahi karega* · 21 active single-role members · Sana Khan removed (`VACANT`, Rekha HR alone hires) · **NEVER access mail/Drive (even if asked)** · Evidence before claims · Zero fake status.

## Updating the Live Site
1. Update the master tracker CSVs under `/home/antigravity/fingtaj/tracker/`.
2. Run `python3 sync_from_tracker.py` to regenerate `data.json`.
3. Commit and push to `main` — GitHub Pages updates automatically.
