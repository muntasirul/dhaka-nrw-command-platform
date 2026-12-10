#!/usr/bin/env python3
"""Export real backend API snapshots for static GitHub Pages demo hosting.

Runs the real FastAPI application against an isolated temporary SQLite database
(never modifying data/neurahack.db) and serializes authentic responses for
Baseline + Scenarios A, B, C, B+C, D, E, Invalid Ingest, and Model-Down Fallback
into frontend/public/demo-snapshots.json.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
import sys
import tempfile

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"
OUT_PATH = ROOT_DIR / "frontend" / "public" / "demo-snapshots.json"


def capture_state(client, baseline_series: dict[str, list] | None = None) -> dict:
    priorities = client.get("/api/v1/priorities").json()
    details = {}
    for item in priorities.get("items", []):
        dma_id = item["dma_id"]
        d = client.get(f"/api/v1/priorities/{dma_id}").json()
        # Omit redundant `item` (identical to priorities.items entry)
        d.pop("item", None)
        # Deduplicate unchanged 30-day series against baseline
        if baseline_series is not None and d.get("series") == baseline_series.get(dma_id):
            d["series"] = None
        details[dma_id] = d

    return {
        "priorities": priorities,
        "details": details,
        "crews": client.get("/api/v1/crews").json(),
        "clusters": client.get("/api/v1/reports/clusters").json(),
        "recentReports": client.get("/api/v1/reports/recent?limit=80").json(),
        "cases": client.get("/api/v1/cases").json(),
        "audit": client.get("/api/v1/audit?limit=150").json(),
        "scenarioState": client.get("/api/v1/scenarios/state").json(),
        "chaos": client.get("/api/v1/chaos").json(),
        "health": client.get("/api/v1/health").json(),
        "obsSummary": client.get("/api/v1/observability/summary").json(),
        "quarantine": client.get("/api/v1/ingest/quarantine").json(),
    }


def main() -> None:
    with tempfile.TemporaryDirectory(prefix="dhaka_nrw_export_") as tmpdir:
        tmp_db = Path(tmpdir) / "export.db"
        os.environ["DB_PATH"] = str(tmp_db)
        if str(BACKEND_DIR) not in sys.path:
            sys.path.insert(0, str(BACKEND_DIR))

        from fastapi.testclient import TestClient
        from app.main import create_app

        app = create_app()
        with TestClient(app) as client:
            # Ensure clean baseline first
            client.post("/api/v1/scenarios/reset/replay", headers={"X-Operator": "coord_rahim"})

            base_state = capture_state(client, baseline_series=None)
            baseline_series = {
                dma_id: d["series"]
                for dma_id, d in base_state["details"].items()
            }
            for d in base_state["details"].values():
                d["series"] = None

            shared = {
                "geoDmas": client.get("/api/v1/geo/dmas").json(),
                "criticalSites": client.get("/api/v1/critical-sites").json(),
                "landmarks": client.get("/api/v1/landmarks").json(),
                "validation": client.get("/api/v1/validation/latest").json(),
                "baselineSeries": baseline_series,
            }

            scenarios: dict[str, dict] = {"reset": base_state}
            for scen in ["a", "b", "c", "bc", "d", "e", "invalid"]:
                client.post("/api/v1/scenarios/reset/replay", headers={"X-Operator": "coord_rahim"})
                client.post(f"/api/v1/scenarios/{scen}/replay", headers={"X-Operator": "coord_rahim"})
                scenarios[scen] = capture_state(client, baseline_series=baseline_series)

            # Capture authentic Model-Down Fallback snapshot on baseline
            client.post("/api/v1/scenarios/reset/replay", headers={"X-Operator": "coord_rahim"})
            client.post("/api/v1/chaos/model-service", json={"down": True})
            fallback_state = capture_state(client, baseline_series=baseline_series)
            client.post("/api/v1/chaos/model-service", json={"down": False})

        payload = {
            "version": 1,
            "shared": shared,
            "scenarios": scenarios,
            "fallback": fallback_state,
        }

        OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
        OUT_PATH.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        size_kb = OUT_PATH.stat().st_size / 1024.0
        print(f"Exported {OUT_PATH} ({size_kb:.1f} KB) with scenarios: {list(scenarios.keys())}")


if __name__ == "__main__":
    main()
