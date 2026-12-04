#!/usr/bin/env python3
"""Seed 15 synthetic water problems across 15 real Dhaka neighborhoods.

Adds 7 synthetic Dhaka DMAs (Bashundhara R/A, Banani, Badda, Gulshan-2, Rampura,
Khilgaon, Farmgate) alongside the 8 starter DMAs — complete with synthetic
GeoJSON polygons (is_synthetic=1), landmarks, critical sites, 28-day rolling
baselines, current-day telemetry, pressure events, and 15 multilingual citizen
complaints covering leak_burst, no_water, low_pressure, and waterlogging.

Never modifies Data_Pack/. Clicking 'Baseline' in the UI resets back to the exact
8 starter DMAs at any time.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import sys
from typing import Any

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import DB_PATH  # noqa: E402
from app.db import bump_state_version, connect, get_as_of  # noqa: E402
from app.history.backfill import backfill  # noqa: E402
from app.cases.service import append_audit  # noqa: E402

NEW_SYNTHETIC_DMAS: list[dict[str, Any]] = [
    {
        "dma_id": "DMA-BSR-021",
        "name": "Bashundhara R/A Block C",
        "zone_code": "BSR",
        "lat": 23.8151,
        "lon": 90.4255,
        "population_est": 48000,
        "pipe_km_est": 19.5,
        "landmark_id": "LM-021",
        "landmark": "Bashundhara R/A",
        "aliases": ["বসুন্ধরা", "বসুন্ধরা আবাসিক", "Bashundhara", "Bashundhara R/A", "Bashundhara Block C"],
        "site": ("SITE-021", "Evercare Hospital Dhaka", "hospital", 23.8103, 90.4314),
        "anchor": (1420.0, 22.5, 1480.0),  # (metered, night_flow, inflow)
        "current": (1435.0, 31.8, 1665.0, ["ok"]),  # +41% night-flow leak
        "pressure_event": ("PE-SYN-021", "high", 124.0, "SNS-BSR-01"),
        "work_order": ("WO-SYN-021", "suspected_leak", "open", "high", 18.0, "crew_lead_night"),
    },
    {
        "dma_id": "DMA-BNN-022",
        "name": "Banani Road 11",
        "zone_code": "BNN",
        "lat": 23.7937,
        "lon": 90.4066,
        "population_est": 36000,
        "pipe_km_est": 14.2,
        "landmark_id": "LM-022",
        "landmark": "Banani Road 11",
        "aliases": ["বনানী", "বনানী ১১", "Banani", "Banani Road 11", "Banani 11"],
        "site": ("SITE-022", "Banani Health Clinic", "clinic", 23.7924, 90.4052),
        "anchor": (1180.0, 17.0, 1228.0),
        "current": (1192.0, 21.1, 1315.0, ["ok"]),  # +24% leak
        "pressure_event": ("PE-SYN-022", "medium", 138.0, "SNS-BNN-01"),
        "work_order": None,
    },
    {
        "dma_id": "DMA-BDD-023",
        "name": "Badda Link Road",
        "zone_code": "BDD",
        "lat": 23.7808,
        "lon": 90.4266,
        "population_est": 54000,
        "pipe_km_est": 21.0,
        "landmark_id": "LM-023",
        "landmark": "Badda Link Road",
        "aliases": ["বাড্ডা", "বাড্ডা লিংক রোড", "Badda", "Badda Link Road", "Middle Badda"],
        "site": ("SITE-023", "Badda General Hospital", "hospital", 23.7795, 90.4255),
        "anchor": (1510.0, 24.0, 1575.0),
        "current": (1525.0, 32.0, 1735.0, ["ok"]),  # +33% leak
        "pressure_event": ("PE-SYN-023", "high", 129.0, "SNS-BDD-01"),
        "work_order": ("WO-SYN-023", "suspected_leak", "open", "high", 22.0, "crew_lead_night"),
    },
    {
        "dma_id": "DMA-GLS-024",
        "name": "Gulshan-2 Circle",
        "zone_code": "GLS",
        "lat": 23.7948,
        "lon": 90.4143,
        "population_est": 31000,
        "pipe_km_est": 13.8,
        "landmark_id": "LM-024",
        "landmark": "Gulshan-2 Circle",
        "aliases": ["গুলশান ২", "গুলশান-২", "Gulshan 2", "Gulshan-2", "Gulshan Circle"],
        "site": ("SITE-024", "United Hospital Gulshan", "hospital", 23.8047, 90.4157),
        "anchor": (1320.0, 16.5, 1368.0),
        "current": (1790.0, 16.6, 1372.0, ["billing_batch"]),  # Billing spike artifact
        "pressure_event": None,
        "work_order": None,
    },
    {
        "dma_id": "DMA-RMP-025",
        "name": "Rampura TV Center",
        "zone_code": "RMP",
        "lat": 23.7612,
        "lon": 90.4208,
        "population_est": 49000,
        "pipe_km_est": 17.4,
        "landmark_id": "LM-025",
        "landmark": "Rampura TV Center",
        "aliases": ["রামপুরা", "রামপুরা টিভি সেন্টার", "Rampura", "Rampura TV Center"],
        "site": ("SITE-025", "Rampura Model School", "school", 23.7601, 90.4198),
        "anchor": (1260.0, 19.0, 1312.0),
        "current": (1268.0, 19.2, 1318.0, ["ok"]),  # Flat SCADA + citizen no-water reports
        "pressure_event": None,
        "work_order": None,
    },
    {
        "dma_id": "DMA-KHL-026",
        "name": "Khilgaon Taltola",
        "zone_code": "KHL",
        "lat": 23.7516,
        "lon": 90.4259,
        "population_est": 52000,
        "pipe_km_est": 18.6,
        "landmark_id": "LM-026",
        "landmark": "Khilgaon Taltola",
        "aliases": ["খিলগাঁও", "তালতলা", "Khilgaon", "Khilgaon Taltola", "Taltola"],
        "site": ("SITE-026", "Khilgaon Community Clinic", "clinic", 23.7508, 90.4249),
        "anchor": (1340.0, 20.5, 1396.0),
        "current": (1348.0, 24.3, 1474.0, ["ok"]),  # +18.5% early leak
        "pressure_event": ("PE-SYN-026", "medium", 141.0, "SNS-KHL-01"),
        "work_order": None,
    },
    {
        "dma_id": "DMA-FMG-027",
        "name": "Farmgate Khamarbari",
        "zone_code": "FMG",
        "lat": 23.7574,
        "lon": 90.3897,
        "population_est": 44000,
        "pipe_km_est": 15.9,
        "landmark_id": "LM-027",
        "landmark": "Farmgate Khamarbari",
        "aliases": ["ফার্মগেট", "খামারবাড়ি", "Farmgate", "Khamarbari"],
        "site": ("SITE-027", "Khamarbari Govt School", "school", 23.7582, 90.3885),
        "anchor": (1290.0, 18.5, 1344.0),
        "current": (1302.0, 22.5, 1428.0, ["ok"]),  # +21.6% leak
        "pressure_event": ("PE-SYN-027", "medium", 136.0, "SNS-FMG-01"),
        "work_order": ("WO-SYN-027", "suspected_leak", "open", "medium", 30.0, "crew_lead_night"),
    },
]

SYNTHETIC_15_ISSUES: list[dict[str, Any]] = [
    # 7 New Dhaka Neighborhoods
    {
        "report_id": "RPT-SYN-0001",
        "dma_id": "DMA-BSR-021",
        "landmark": "Bashundhara R/A Block C",
        "lat": 23.8154,
        "lon": 90.4258,
        "channel": "app",
        "language": "bn",
        "text": "বসুন্ধরা আবাসিক এলাকা ব্লক সি রোডে মেইন পাইপ ফেটে প্রচুর পরিষ্কার পানি নষ্ট হচ্ছে",
    },
    {
        "report_id": "RPT-SYN-0002",
        "dma_id": "DMA-BNN-022",
        "landmark": "Banani Road 11",
        "lat": 23.7939,
        "lon": 90.4069,
        "channel": "call_center",
        "language": "mixed",
        "text": "Banani Road 11 e shokal theke panir chap khub kom, uporer floor e pani uthe na",
    },
    {
        "report_id": "RPT-SYN-0003",
        "dma_id": "DMA-BDD-023",
        "landmark": "Badda Link Road",
        "lat": 23.7811,
        "lon": 90.4269,
        "channel": "app",
        "language": "en",
        "text": "Major underground WASA pipe burst on Badda Link Road flooding the street with clean drinking water",
    },
    {
        "report_id": "RPT-SYN-0004",
        "dma_id": "DMA-GLS-024",
        "landmark": "Gulshan-2 Circle",
        "lat": 23.7950,
        "lon": 90.4146,
        "channel": "app",
        "language": "en",
        "text": "Very low water pressure reported near Gulshan-2 Circle residential lane since noon",
    },
    {
        "report_id": "RPT-SYN-0005",
        "dma_id": "DMA-RMP-025",
        "landmark": "Rampura TV Center",
        "lat": 23.7615,
        "lon": 90.4211,
        "channel": "ward_booth",
        "language": "bn",
        "text": "রামপুরা টিভি সেন্টার সংলগ্ন গলিতে দুদিন ধরে ওয়াসার লাইনে এক ফোঁটা পানি নেই",
    },
    {
        "report_id": "RPT-SYN-0006",
        "dma_id": "DMA-KHL-026",
        "landmark": "Khilgaon Taltola",
        "lat": 23.7519,
        "lon": 90.4262,
        "channel": "social",
        "language": "bn",
        "text": "বৃষ্টির পর খিলগাঁও তালতলা মার্কেট রোডে ড্রেন জ্যাম হয়ে হাঁটু সমান জলাবদ্ধতা হয়েছে",
    },
    {
        "report_id": "RPT-SYN-0007",
        "dma_id": "DMA-FMG-027",
        "landmark": "Farmgate Khamarbari",
        "lat": 23.7577,
        "lon": 90.3901,
        "channel": "call_center",
        "language": "mixed",
        "text": "Farmgate Khamarbari area te shokal theke tap completely dry, kono pani asche na",
    },
    # 8 Existing Dhaka Neighborhoods
    {
        "report_id": "RPT-SYN-0008",
        "dma_id": "DMA-MDP-007",
        "landmark": "Mirpur-10 Circle Block A",
        "lat": 23.8069,
        "lon": 90.3688,
        "channel": "app",
        "language": "bn",
        "text": "মিরপুর-১০ গোলচত্বর ব্লক এ রোডে মেইন পাইপ ফেটে পরিষ্কার পানি নষ্ট হচ্ছে",
    },
    {
        "report_id": "RPT-SYN-0009",
        "dma_id": "DMA-MDP-019",
        "landmark": "Mirpur-12 Pallabi Bus Stand",
        "lat": 23.8225,
        "lon": 90.3572,
        "channel": "app",
        "language": "mixed",
        "text": "Mirpur-12 Pallabi bus stand er pashe main pipe fete clean pani ber hocche",
    },
    {
        "report_id": "RPT-SYN-0010",
        "dma_id": "DMA-GUL-014",
        "landmark": "Mohammadpur Beribadh Road",
        "lat": 23.7568,
        "lon": 90.3694,
        "channel": "call_center",
        "language": "bn",
        "text": "মোহাম্মদপুর বেড়িবাঁধ রোডে সকাল থেকে পানির চাপ খুব কম, দোতলায় পানি উঠছে না",
    },
    {
        "report_id": "RPT-SYN-0011",
        "dma_id": "DMA-DHN-003",
        "landmark": "Dhanmondi Road 27 West",
        "lat": 23.7465,
        "lon": 90.3829,
        "channel": "app",
        "language": "en",
        "text": "Complete water outage on Dhanmondi Road 27 West since early morning, taps completely dry",
    },
    {
        "report_id": "RPT-SYN-0012",
        "dma_id": "DMA-JTR-002",
        "landmark": "Jatrabari Kadamtali Crossing",
        "lat": 23.7106,
        "lon": 90.4436,
        "channel": "social",
        "language": "bn",
        "text": "বৃষ্টির পর যাত্রাবাড়ী কদমতলী মোড়ে ড্রেন বন্ধ হয়ে হাঁটু সমান জলাবদ্ধতা হয়েছে",
    },
    {
        "report_id": "RPT-SYN-0013",
        "dma_id": "DMA-UTT-011",
        "landmark": "Uttara Sector 7 Lake Drive",
        "lat": 23.8752,
        "lon": 90.3990,
        "channel": "ward_booth",
        "language": "mixed",
        "text": "Uttara Sector 7 lake drive e shokal theke bashay kono pani nei, line dry",
    },
    {
        "report_id": "RPT-SYN-0014",
        "dma_id": "DMA-BRD-005",
        "landmark": "Johnson Road Court Area",
        "lat": 23.7244,
        "lon": 90.4117,
        "channel": "call_center",
        "language": "en",
        "text": "Underground WASA distribution pipe burst near Johnson Road Court Area, clean water spraying",
    },
    {
        "report_id": "RPT-SYN-0015",
        "dma_id": "DMA-MOT-012",
        "landmark": "Motijheel Shapla Square",
        "lat": 23.7312,
        "lon": 90.4180,
        "channel": "social",
        "language": "mixed",
        "text": "Motijheel Shapla Square rastay drain block hoye jolaboddhota hoyeche",
    },
]


def _make_square_polygon(lat: float, lon: float, delta: float = 0.0028) -> dict[str, Any]:
    return {
        "type": "Polygon",
        "coordinates": [
            [
                [round(lon - delta, 6), round(lat - delta, 6)],
                [round(lon + delta, 6), round(lat - delta, 6)],
                [round(lon + delta, 6), round(lat + delta, 6)],
                [round(lon - delta, 6), round(lat + delta, 6)],
                [round(lon - delta, 6), round(lat - delta, 6)],
            ]
        ],
    }


def seed_all(db_path: Path) -> None:
    conn = connect(db_path)
    now_utc = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    as_of = get_as_of(conn)

    try:
        # Clean previous synthetic-15 records if re-run.
        conn.execute("DELETE FROM citizen_reports WHERE source = 'synthetic_dhaka_15' OR report_id LIKE 'RPT-USR-%'")
        conn.execute("DELETE FROM pressure_events WHERE source = 'synthetic_dhaka_15'")
        conn.execute("DELETE FROM work_orders WHERE source = 'synthetic_dhaka_15'")
        conn.execute("DELETE FROM dma_metrics WHERE source = 'synthetic_dhaka_15'")

        # 1. Insert the 7 new Dhaka synthetic DMAs + boundaries + landmarks + sites + telemetry.
        for d in NEW_SYNTHETIC_DMAS:
            dma_id = d["dma_id"]
            conn.execute(
                """
                INSERT OR REPLACE INTO dma_master(
                    dma_id, name, zone_code, centroid_lat, centroid_lon,
                    population_est, pipe_km_est, parent_dma_id
                ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)
                """,
                (
                    dma_id,
                    d["name"],
                    d["zone_code"],
                    d["lat"],
                    d["lon"],
                    d["population_est"],
                    d["pipe_km_est"],
                ),
            )
            conn.execute(
                """
                INSERT OR REPLACE INTO dma_boundaries(dma_id, name, geometry, is_synthetic)
                VALUES (?, ?, ?, 1)
                """,
                (dma_id, d["name"], json.dumps(_make_square_polygon(d["lat"], d["lon"]))),
            )
            conn.execute(
                """
                INSERT OR REPLACE INTO landmark_gazetteer(
                    landmark_id, landmark, aliases, dma_id, lat, lon
                ) VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    d["landmark_id"],
                    d["landmark"],
                    json.dumps(d["aliases"], ensure_ascii=False),
                    dma_id,
                    d["lat"],
                    d["lon"],
                ),
            )
            s_id, s_name, s_type, s_lat, s_lon = d["site"]
            conn.execute(
                """
                INSERT OR REPLACE INTO critical_sites(site_id, name, site_type, dma_id, lat, lon)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (s_id, s_name, s_type, dma_id, s_lat, s_lon),
            )

            # Anchor pre-onset day (2025-11-28) so 28-day backfill builds clean history.
            m0, nf0, in0 = d["anchor"]
            conn.execute(
                """
                INSERT OR REPLACE INTO dma_metrics(
                    dma_id, ts, metered_consumption_kl, night_flow_kl_h, inflow_kl,
                    data_quality_flags, source, is_synthetic, is_point_in_time, ingested_at
                ) VALUES (?, '2025-11-28T00:00:00Z', ?, ?, ?, '["ok"]', 'synthetic_dhaka_15', 1, 0, ?)
                """,
                (dma_id, m0, nf0, in0, now_utc),
            )
            # Current observation day (2025-12-01).
            mc, nfc, inc, flg = d["current"]
            conn.execute(
                """
                INSERT OR REPLACE INTO dma_metrics(
                    dma_id, ts, metered_consumption_kl, night_flow_kl_h, inflow_kl,
                    data_quality_flags, source, is_synthetic, is_point_in_time, ingested_at
                ) VALUES (?, '2025-12-01T00:00:00Z', ?, ?, ?, ?, 'synthetic_dhaka_15', 1, 0, ?)
                """,
                (dma_id, mc, nfc, inc, json.dumps(flg), now_utc),
            )

            if d["pressure_event"]:
                pe_id, sev, kpa, sns = d["pressure_event"]
                conn.execute(
                    """
                    INSERT OR REPLACE INTO pressure_events(
                        event_id, dma_id, ts_start, ts_end, severity, pressure_kpa,
                        sensor_id, feed_status, source
                    ) VALUES (?, ?, '2025-12-01T10:00:00Z', NULL, ?, ?, ?, 'live', 'synthetic_dhaka_15')
                    """,
                    (pe_id, dma_id, sev, kpa, sns),
                )
                conn.execute(
                    """
                    INSERT OR REPLACE INTO sensor_status(
                        sensor_id, dma_id, feed_status, last_live_at, updated_at, source
                    ) VALUES (?, ?, 'live', '2025-12-01T17:55:00Z', ?, 'synthetic_dhaka_15')
                    """,
                    (sns, dma_id, now_utc),
                )

            if d["work_order"]:
                wo_id, w_type, w_stat, w_prio, sla, role = d["work_order"]
                conn.execute(
                    """
                    INSERT OR REPLACE INTO work_orders(
                        wo_id, dma_id, opened_at, type, status, priority_hint,
                        sla_hours_remaining, assignee_role, closed_at, resolution_code,
                        notes, source, updated_at
                    ) VALUES (?, ?, '2025-11-26T09:00:00Z', ?, ?, ?, ?, ?, NULL, NULL,
                              'Synthetic Dhaka expansion work order', 'synthetic_dhaka_15', ?)
                    """,
                    (wo_id, dma_id, w_type, w_stat, w_prio, sla, role, now_utc),
                )

        conn.commit()
        # Generate 28-day rolling baseline for any new DMAs missing synthetic_backfill.
        backfill(conn)

        # 2. Insert all 15 multilingual citizen issues across all 15 Dhaka locations.
        for item in SYNTHETIC_15_ISSUES:
            conn.execute(
                """
                INSERT OR REPLACE INTO citizen_reports(
                    report_id, ts, channel, text, language_tag, landmark,
                    dma_id_hint, lat, lon, duplicate_of, source, ingested_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'user_portal', ?)
                """,
                (
                    item["report_id"],
                    as_of,
                    item["channel"],
                    item["text"],
                    item["language"],
                    item["landmark"],
                    item["dma_id"],
                    item["lat"],
                    item["lon"],
                    now_utc,
                ),
            )
            append_audit(
                conn,
                actor="User_Muntasirul",
                entity_type="citizen_report",
                entity_id=item["report_id"],
                action="submit_report",
                before=None,
                after={
                    "report_id": item["report_id"],
                    "dma_id_hint": item["dma_id"],
                    "landmark": item["landmark"],
                    "channel": item["channel"],
                    "source": "synthetic_dhaka_15",
                },
                note=f"Seeded synthetic Dhaka issue ({item['landmark']})",
                sim_ts=as_of,
            )

        conn.commit()
        new_ver = bump_state_version(conn)
        dma_cnt = conn.execute("SELECT COUNT(*) FROM dma_master").fetchone()[0]
        rep_cnt = conn.execute("SELECT COUNT(*) FROM citizen_reports").fetchone()[0]
        print(
            f"Seeded 15 synthetic Dhaka problems across {dma_cnt} DMAs "
            f"(total citizen_reports={rep_cnt}, state_version={new_ver})."
        )
    finally:
        conn.close()


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Seed 15 synthetic Dhaka water problems (incl. Bashundhara R/A, Banani, Badda)"
    )
    parser.add_argument("--db-path", default=str(DB_PATH))
    args = parser.parse_args()
    seed_all(Path(args.db_path))


if __name__ == "__main__":
    main()
