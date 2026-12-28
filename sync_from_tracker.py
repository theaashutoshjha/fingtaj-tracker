#!/usr/bin/env python3
"""Sync TAJ / FinGTaj master tracker CSVs into data.json for GitHub Pages."""

import csv
import datetime
import json
import os

TRACKER_CSV_DIR = "/home/antigravity/fingtaj/tracker"
OUT_PATH = "/home/antigravity/fingtaj-tracker/data.json"


def read_csv(filename):
    path = os.path.join(TRACKER_CSV_DIR, filename)
    with open(path, "r", encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def main():
    org_active = read_csv("org_chart_active.csv")
    org_terminated = read_csv("org_chart_terminated.csv")
    research = read_csv("research_queue.csv")
    shorts = read_csv("shorts_pipeline.csv")
    blogs = read_csv("blogs_courses_day1.csv")
    calc_comp = read_csv("calculators_and_competitors.csv")
    channels = read_csv("channels_and_policy.csv")
    blockers_sla = read_csv("blockers_and_hourly_sla.csv")
    training_sections = read_csv("training_registry_sections.csv")
    training_roles = read_csv("training_registry_roles.csv")

    blockers = [r for r in blockers_sla if str(r.get("ID / Slot", "")).startswith("B-")]
    hourly_sla = [r for r in blockers_sla if str(r.get("ID / Slot", "")).startswith("SLA ")]
    calculators = [r for r in calc_comp if str(r.get("Item ID", "")).startswith("CALC")]
    competitors = [r for r in calc_comp if str(r.get("Item ID", "")).startswith("COMP")]

    # Real verified work items across Current / Pending / Done / Failed-Held
    work_items = [
        {"id": "W-01", "bucket": "DONE", "task": "Master Charter Rev 5 (all 21 members + DOES ONLY + responsibility lists)", "owner": "Vikram Mehta / Rekha", "evidence": "00_CHARTER_AND_ORG_CHART.md + org_chart_active.csv (qa_audit PASS)"},
        {"id": "W-02", "bucket": "DONE", "task": "Permanent Complete Training Manual (8/8 sections + Mail/Drive firewall)", "owner": "Vikram Mehta / Rekha", "evidence": "06_COMPLETE_TRAINING_MANUAL.md + Training Registry sheet"},
        {"id": "W-03", "bucket": "DONE", "task": "Master Tracker Workbook (9 sheets, live Excel formulas + 10 CSV mirrors)", "owner": "Kunal Bhatt (data) / Vikram", "evidence": "FinGTaj_Operations_Tracker.xlsx (qa_audit RESULT: PASS — ZERO ERRORS)"},
        {"id": "W-04", "bucket": "DONE", "task": "Fresh Research Queue (12 Dec 2026 topics, zero old topics)", "owner": "Priya Nair / Sameer Qureshi", "evidence": "01_RESEARCH_BRIEF_2026-12-28.md + research_queue.csv"},
        {"id": "W-05", "bucket": "DONE", "task": "Competitor Analysis (6 India platforms) & AdSense Blueprint", "owner": "Kunal Bhatt / Yash Thakur", "evidence": "02_COMPETITOR_AND_ADSENSE_AUDIT.md"},
        {"id": "W-06", "bucket": "DONE", "task": "Day 1 Shorts Scripts Pack (SH-001/002/003, white-BG 3D per clause)", "owner": "Arjun Malhotra / Sameer Qureshi", "evidence": "04_SHORTS_PRODUCTION_SCRIPTS_BATCH1.md"},
        {"id": "W-07", "bucket": "DONE", "task": "Wave 1 + CALC-05 Calculators (EMI, ITR Fee, SIP Pause, UPI/ATM ₹100/day)", "owner": "Arnav Mehta / Sameer Qureshi", "evidence": "calculators/wave1_calculators.html + calc05_upi_atm_compensation.html (4/8 built & Node-tested)"},
        {"id": "W-08", "bucket": "DONE", "task": "Top 3 Blog Drafts (BL-001, BL-002 math-fixed, BL-003) with GEO & FAQ schema", "owner": "Kavya / Yash / Sameer", "evidence": "drafts/2026-12-29/BL-001..003.md"},
        {"id": "W-09", "bucket": "DONE", "task": "Sana Khan terminated & removed; vacant seat logged by HR alone", "owner": "Rekha (HR alone)", "evidence": "org_chart_terminated.csv (EX = TERMINATED, VAC = VACANT)"},
        {"id": "W-19", "bucket": "DONE", "task": "Autopilot Tracker LIVE at https://autopilot.fingtaj.com (CF Workers Static Assets)", "owner": "Arnav Mehta / Meera Joshi", "evidence": "HTTP/2 200 on /, /data.json (no-store), /audit_findings.json, /robots.txt + security headers; www.fingtaj.com untouched"},
        {"id": "W-10", "bucket": "CURRENT", "task": "Optional archival check of primary rbi.org.in Dec 24 PDF for BL-001", "owner": "Sameer Qureshi", "evidence": "10-mode table already verified via Upstox Dec 27 report (B-04)"},
        {"id": "W-11", "bucket": "CURRENT", "task": "Source replacement for vacant Reports/Personal seat", "owner": "Rekha (HR alone)", "evidence": "Awaiting Sir approval (B-05)"},
        {"id": "W-12", "bucket": "PENDING", "task": "Draft remaining 17 of 20 daily blogs/courses (BL-004..015, CR-001..005)", "owner": "Kavya / Yash / Sameer", "evidence": "Queued in blogs_courses_day1.csv (CMS publish blocked on B-01)"},
        {"id": "W-13", "bucket": "PENDING", "task": "Build & verify remaining 4 calculators (CALC-02, 06, 07, 08)", "owner": "Arnav Mehta", "evidence": "4/8 already built & Node-tested; queued in calculators_and_competitors.csv"},
        {"id": "W-14", "bucket": "PENDING", "task": "Render 3D white-BG Shorts MP4s & TAJ-logo PNG thumbnails", "owner": "Kabir / Manav / Aditya / Ananya", "evidence": "Blocked on B-02 (official logo) & B-03 (render/TTS stack)"},
        {"id": "W-15", "bucket": "PENDING", "task": "Live Search Console indexing fixes, index requests & GA4 metrics", "owner": "Yash Thakur / Kunal Bhatt / Varun", "evidence": "Blocked on B-01 (no GSC/GA4/CMS connected — zero invented numbers)"},
        {"id": "W-16", "bucket": "FAILED", "task": "HELD: SH-001, SH-002, SH-003 cannot publish yet (Triple Gate incomplete)", "owner": "Meera (QA) / Ishita (Comp) / Nikhil", "evidence": "Missing MP4, PNG thumbnail, official TAJ logo (B-02/B-03) — held honestly"},
        {"id": "W-17", "bucket": "FAILED", "task": "CAUGHT & FIXED: BL-002 initial SIP pause-12m mental math off by ₹40,576", "owner": "Sameer Qureshi / Meera Joshi", "evidence": "Unit test caught ₹43,23,604 → fixed to ₹43,64,180 (gap ₹6,81,580) & re-verified"},
        {"id": "W-18", "bucket": "FAILED", "task": "UNSUPPORTED: Unattended 24/7 hourly chat auto-mode loop (7AM–9PM IST)", "owner": "Platform Limit (B-07)", "evidence": "Turn-triggered chat runtime only; needs external scheduler/APIs"},
    ]

    ist = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
    now_ist = datetime.datetime.now(ist).strftime("%Y-%m-%d %H:%M IST")

    payload = {
        "meta": {
            "title": "TAJ / FinGTaj Autopilot Operations Tracker",
            "revision": "Rev 7 · Autopilot Private Console",
            "owner": "Ashutosh Kumar (Sir)",
            "working_hours": "7:00 AM – 9:00 PM IST (15 Hourly Checkpoints)",
            "last_synced_ist": now_ist,
            "source": "Synced directly from /home/antigravity/fingtaj/tracker/*.csv",
            "firewall": "NEVER access Email/Mail & NEVER access Drive — even if Sir says to. Zero LinkedIn, Medium, WhatsApp, personal accounts.",
            "honesty_note": "Zero fake statuses or invented analytics. All live uploads, GA4, and Search Console metrics remain explicitly marked BLOCKED until permitted connectors are added."
        },
        "kpis": {
            "active_members": len(org_active),
            "terminated_members": sum(1 for r in org_terminated if "TERMINATED" in str(r.get("Status", "")).upper()),
            "vacant_seats": sum(1 for r in org_terminated if "VACANT" in str(r.get("Status", "")).upper()),
            "hourly_checkpoints": len(hourly_sla),
            "shorts_live": sum(1 for r in shorts if "PUBLISHED" in str(r.get("Publish Gate (Auto Formula)", "")).upper()),
            "shorts_scheduled": len(shorts),
            "blogs_total": len(blogs),
            "static_pages": sum(1 for r in blogs if str(r.get("Type", "")).strip().lower() == "page"),
            "calculators_built": sum(1 for r in calculators if "BUILT" in str(r.get("Status", "")).upper()),
            "calculators_total": len(calculators),
            "allowed_channels": sum(1 for r in channels if str(r.get("Policy Status", "")).upper() == "ALLOWED"),
            "forbidden_channels": sum(1 for r in channels if str(r.get("Policy Status", "")).upper() == "FORBIDDEN"),
            "open_blockers": sum(1 for r in blockers if any(k in str(r.get("Status", "")).upper() for k in ["OPEN", "AWAITING"])),
            "training_sections": len(training_sections),
        },
        "org_active": org_active,
        "org_terminated": org_terminated,
        "work_items": work_items,
        "research": research,
        "shorts": shorts,
        "blogs": blogs,
        "calculators": calculators,
        "competitors": competitors,
        "channels": channels,
        "blockers": blockers,
        "hourly_sla": hourly_sla,
        "training_sections": training_sections,
        "training_roles": training_roles,
    }

    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)

    # Mirror ONLY public static web files into ./public for Cloudflare Workers Static Assets
    import shutil
    repo_dir = os.path.dirname(OUT_PATH)
    pub_dir = os.path.join(repo_dir, "public")
    os.makedirs(pub_dir, exist_ok=True)
    for fn in ["index.html", "data.json", "audit_findings.json", "robots.txt", "_headers"]:
        src = os.path.join(repo_dir, fn)
        if os.path.isfile(src):
            shutil.copy2(src, os.path.join(pub_dir, fn))

    print(f"SYNCED: {OUT_PATH} + {pub_dir}/ ({sorted(os.listdir(pub_dir))})")
    print(f"KPIs: {payload['kpis']}")


if __name__ == "__main__":
    main()
