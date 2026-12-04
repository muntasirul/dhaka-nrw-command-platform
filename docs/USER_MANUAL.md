# User Manual & Parameter Reference: Dhaka Water Loss Command Platform

This manual explains how to run the platform, how every feature works in both the **Controller Panel** and the **Citizen User Panel**, and exactly how rankings, scores, confidence, and alerts react when you change parameters, scenarios, or fault toggles.

---

## 1. Quick Start

### Start with Docker Compose (Recommended)
```bash
docker compose up --build -d
```
Open **`http://localhost:8000`** in your browser. The container automatically initializes `data/neurahack.db`, loads all baseline data from `Data_Pack/`, builds the 28-day rolling baseline, and serves both the FastAPI backend and the React UI on port `8000`.

### Optional: Load 10 Synthetic Dhaka Water Issues onto the Map
To populate all 8 DMAs with 10 diverse color-coded issues (`leak_burst`, `no_water`, `low_pressure`, `waterlogging`) in Bangla, Banglish, and English:
```bash
.venv/bin/python scripts/seed_synthetic_issues.py --base-url http://127.0.0.1:8000
```

### Optional: Use a MapTiler API Key (No Rebuild Needed)
By default, the map uses key-free OpenStreetMap Streets and Esri Light/Satellite tiles. To switch to MapTiler:
```bash
MAPTILER_API_KEY="your_maptiler_key" docker compose up -d
```

---

## 2. Active Operator Actors & Dual-Panel Switching

The **Active Operator (Audit Actor)** selector at the bottom-left of the sidebar records who performed every action in `audit_log` (via the `X-Operator` HTTP header) and stays synced two-way with the **Controller / User Panel** switch:

| Active Operator Option | Panel Mode | Typical Role |
|---|---|---|
| `coord_rahim (Control)` | Controller Panel | Control-room coordinator: reviews queue, opens cases, assigns crews |
| `lead_karim (Night Lead)` | Controller Panel | Night shift lead: acknowledges, investigates, escalates, and closes cases |
| `nrw_analyst_Rudro` | Controller Panel | NRW analyst: inspects 4x4 matrix, replays scenarios, audits billing artifacts |
| `User_Muntasirul(User)` | Citizen User Panel | Dhaka resident: reports water problems and tracks live repair status |

- Selecting `User_Muntasirul(User)` opens the **Citizen User Panel** and hides internal control-room tools.
- Selecting any of the other 3 actors opens the **Controller Panel**.
- Clicking **Switch to User Panel** or **Switch to Controller** (in the top header or sidebar) toggles both the view and the actor automatically while remembering your last controller actor.

---

## 3. Using the Citizen User Panel (`User_Muntasirul`)

1. **Select Your Location:**
   - Pick your neighborhood from **Area / DMA** (8 Dhaka DMAs) or click **Pin on Dhaka Map** and click directly on the Dhaka map to drop a pin (`lat, lon`).
   - Click any **Quick Landmark** chip (pulled live from SQLite `landmark_gazetteer` and `critical_sites`) or type a custom landmark.
2. **Describe the Problem:**
   - Pick a template language (`বাংলা`, `Banglish`, or `EN`) and click any **Quick Issue Template** (`Pipe Leak / Burst`, `No Water`, `Low Pressure`, `Waterlogging`). Changing your Area / DMA automatically updates the landmark and message text to match that area.
   - You can also type freely in any mix of Bangla, Banglish, or English. Phone numbers and emails are automatically masked as `[PHONE]` and `[EMAIL]`.
3. **Preview & Submit:**
   - Click **AI Pre-Check** to preview language detection, intent classification, and DMA resolution before submitting.
   - Select a **Reporting Channel** (`Mobile App`, `Call Center`, `Ward Booth`, `Social`) and click **Submit Water Complaint**.
   - The complaint saves directly to SQLite (`citizen_reports` + `audit_log`), returns a tracking ID (`RPT-USR-XXXX`), shows a grounded Bangla advisory, and appears immediately under **Submitted Water Complaints & Control-Room Status**.
   - Click **View Live Impact in Controller Panel** to jump straight to that DMA in the Controller view.

---

## 4. Using the Controller Command Center

### Top Bar Clocks
- **Green live clock (`BST`):** real-time Bangladesh Standard Time ticking every second with today's date.
- **`Sim:` clock:** the dataset operational timestamp (`as_of`, default `2025-12-01 18:00Z / 00:00 BST`) used for crew shift windows, work-order SLA hours, and sensor lag math. It advances automatically when you replay Scenarios A, D, or E.

### Tab 1: Priority Queue
- **KPI Strip & Crew Shift Strip:** shows actionable DMAs, estimated water loss (kL/day), 72-hour citizen report clusters, and live crew capacity (`CREW-N1` has 2 free night-shift slots).
- **Ranked DMA Priority Queue:** lists all 8 DMAs sorted by priority score (`0` to `100`), with confidence, pattern badge, and recommended crew. Clicking any row updates the right-side **Inline Inspector**.
- **Live Citizen Complaints Feed (SQLite DB):** appears directly below the queue, listing every User Portal and citizen complaint with 1-click **Inspect DMA** and **Open Case** buttons.
- **Persistent Inline Inspector (Right Column):**
  - **Evidence & বাংলা:** natural Bangla alert (`assert_safe: PASS`), 4 role score chips, **Confidence Drivers** + Platt `P(leak)`, safe next step (`auto_dispatch: false`), grounded DB evidence bullets, citizen complaints for that DMA, caveats, and collapsible **Show / Hide** dropdowns for **Alternatives Considered** and **What Humans Still Decide**.
  - **4 Roles & Matrix:** detailed score/confidence bars for Roles 1 to 4 plus the **4x4 Role Agreement/Conflict Matrix**.
  - **28d Trend:** interactive chart switching between the 28-day night-flow/apparent-loss history (synthetic backfill clearly shaded) and the 24-hour Dhaka diurnal profile.

### Tab 2: Geo DMA Map
- Switch basemaps between **Streets** (OSM with Bangla labels), **Light** (Esri Light Gray), and **Satellite** (Esri World Imagery), or **MapTiler** if configured.
- Solid polygon borders indicate surveyed GeoJSON boundaries (`DMA-GUL-014`, `DMA-MDP-007`); dashed borders indicate synthetic centroid squares.
- Elevated color-coded pins show live citizen issues: **`L`** (Red, Pipe Leak), **`N`** (Amber, No Water), **`P`** (Blue, Low Pressure), **`W`** (Indigo, Waterlogging), plus **`H` / `+` / `S`** pins for hospitals, clinics, and schools.

### Tab 3: Cases & Audit
- Open human-owned investigation cases from the Inspector or the form at the top.
- Lifecycle transitions follow strict rules: `new -> assigned -> acknowledged -> investigating -> escalated | closed`.
- **Shift Capacity Guard:** assigning an off-shift or full crew returns HTTP `409` unless the operator supplies an explicit **manual override reason**.
- **Immutable Audit Log:** records every report submission, case transition, and work-order closure with actor attribution (`coord_rahim`, `lead_karim`, `nrw_analyst_Rudro`, `User_Muntasirul`), expandable before/after JSON diffs, and 1-click **JSON** and **CSV** exports.

### Tab 4: Observability
- Component `/health` cards (`db`, `model_service`, `ingest`, `cache`, and all 5 roles) plus link to live Prometheus `/api/v1/metrics`.
- Per-role CPU execution latency chart (ms).
- **Offline Model Validation, Calibration & 5-Fold CV Card:** live metrics from `GET /api/v1/validation/latest` (`PR-AUC`, `F1`, `NDCG@3`, `Brier`, `ECE`, role ablation, and 5-fold CV for both learned models).
- **Live Bilingual NLP & Geo Tester:** type any Bangla, Banglish, or English message (or click Samples 1 to 4) to test script detection, negation handling (`জলাবদ্ধতা না`), calibrated 5-class probabilities, and Dhaka DMA resolution live.
- **CSV Ingest & Quarantine Dropzone:** drag-and-drop any metrics CSV (such as `Data_Pack/samples/invalid_ingest.csv`) to see valid rows accepted and malformed rows rejected into PII-redacted quarantine.

---

## 5. How Everything Changes According to Parameters & Controls

### A. Runtime Environment Parameters (`backend/app/config.py`, `docker-compose.yml`)
| Parameter | Default | What Changes When You Modify It |
|---|---|---|
| `DEFAULT_AS_OF` | `2025-12-01T18:00:00Z` | Shifts the simulated clock; changes crew shift availability (`in_shift`), work-order SLA hours, 72h report lookback window, and sensor lag calculation. |
| `BACKFILL_DAYS` | `28` | Number of synthetic pre-starter history days generated per DMA. Setting below `14` triggers the `short_baseline` flag and multiplies Temporal confidence by `0.80`. |
| `BACKFILL_SEED` | `2026` | Seed for deterministic per-DMA baseline generation (`BACKFILL_SEED ^ crc32(dma_id)`). |
| `MAPTILER_API_KEY` | *(empty)* | Empty uses free OSM/Esri basemaps; providing a key switches the map automatically to MapTiler (`streets-v2`, `dataviz-light`, `hybrid`). |
| `DB_PATH` | `data/neurahack.db` | Path to the SQLite WAL database file. |
| `POLICY_VERSION` / `MODEL_VERSION` | `fusion-policy-1.0.0` / `roles-1.0.0` | Surfaced in every API response, UI sidebar badge, and `/health` payload for traceability. |

### B. Fusion Weights & Role Scoring (`backend/app/intelligence/fusion.py`)
Priority score (`0` to `100`) is the weighted sum of active quantitative roles:
- **Role 1 (Temporal / NRW):** `35%` weight (`0.35`)
- **Role 2 (Hydraulic & Asset):** `20%` weight (`0.20`)
- **Role 3 (Citizen NLP & Geo):** `20%` weight (`0.20`)
- **Role 4 (Monotonic Impact Ranker):** `25%` weight (`0.25`)

**When you disable a role (Sidebar → Disable Role):**
- Remaining active weights automatically re-normalize to sum to `100%` (for example, disabling Temporal shifts Hydraulic to `31%`, NLP to `31%`, Impact to `38%`).
- Overall confidence is multiplied by `sqrt(active_roles / 4)`, `review_required` turns `true`, a purple **Intelligence Role Gap** banner appears, and `/api/v1/health` switches to `degraded`.

### C. Key Signal Thresholds & Pattern Transitions (`temporal.py`, `fusion.py`)
| Condition / Parameter Change | Pattern & Score Effect | Confidence & Flag Effect |
|---|---|---|
| Night-flow uplift `>= 10%`, OR apparent-loss excess `>= max(1.2 * baseline, 25 kL/d)`, OR sustained early leak (`>= 7.5%` NF + CUSUM + `Z >= 3.0` + apparent loss `>= 40%`), OR Platt `P(leak) >= 0.50` | Classified as `night_flow_leak_with_reports` (if citizen reports present) or `night_flow_leak_unverified`; high priority score; `acoustic_survey_verify` | Corroborated live leak reaches **92%** confidence; `review_required: false`, `auto_dispatch: false` |
| `billing_batch` flag OR negative apparent loss (`cur_al < 0`, metered ratio `> 1.15`, inflow ratio near `1.0`) | Classified as `billing_artifact`; score multiplied by **`0.30`**; `excavation_suppressed: true`; next step `meter_billing_audit` | Confidence capped **`<= 70%`**; `review_required: true` |
| Metered and inflow jump together (`>= +4%` DoD) while night flow stays flat (`|DoD| < 3%`) | Pure daytime heat wave: Temporal score capped `<= 0.25`, `normal_monitoring`. If night flow is also elevated: `combined_heat_and_leak` with multi-cause narrative | Preserves leak priority while explaining daytime heat separately |
| Citizen NLP elevated (`score >= 0.35`) while Temporal and Hydraulic stay flat (`< 0.35`) | `reports_vs_scada_conflict`; pattern `report_driven_unverified`; priority score capped **`<= 58.0`**; next step `verification_first` | Hydraulic effective confidence multiplied by `0.60`; agreement factor drops to **`0.70`**; `review_required: true` |
| Pressure sensor `stale` (lag `> 30 min`) or `offline` | Pattern `degraded_stale_pressure`; preserves last known readings & original `observation_ts` separately from `overlay_ts` | Hard safety cap: **`<= 55%` (stale)** or **`<= 40%` (offline)**; `degraded_mode: true`, `review_required: true` |
| Multiple citizen reports in same DMA within `60 min` (TF-IDF cosine `>= 0.60` or same intent + landmark) | Merged via Union-Find into 1 unique cluster; viral social bursts (`social > 60%`) dampened by `log2` so raw flood volume cannot hijack rank | Prevents false certainty from duplicate complaints |
| Ambiguous location (bare `"Mirpur"` without `10`, `12`, or `Pallabi`) | `resolved_dma_id = null`, `needs_review = true`, `geo_confidence = 0.40` | Flagged for manual operator location confirmation |

### D. Scenario Replay Buttons (Sidebar)
| Button | Files Applied | Visible Change in Platform |
|---|---|---|
| **Baseline** | Resets DB from `Data_Pack/samples/` + 28d backfill | `DMA-MDP-007` (#1) and `DMA-GUL-014` (#2) lead at 92% confidence with `CREW-N1` recommended. |
| **A: Billing** | `scenario_a_billing_spike/dma_metrics_overlay.csv` | `DMA-JTR-002` becomes `billing_artifact` (`excavation_suppressed: true`, confidence `<= 70%`, `review_required: true`). |
| **B: Flood** | `scenario_b_report_flood/*` | `DMA-DHN-003` ingests 10 viral reports, deduplicates to `<= 3` clusters, flags `reports_vs_scada_conflict`, caps score `<= 58`, sets `verification_first`. |
| **C: Stale** | `scenario_c_stale_pressure/pressure_feed_status.json` | `DMA-GUL-014` becomes `stale` (`<= 55%`), `DMA-MDP-007` becomes `offline` (`<= 40%`), `DMA-DHN-003` stays `live`; last metrics & timestamps preserved. |
| **B + C** | Applies Scenario B and Scenario C together | Tie-breaker stress test: `DMA-DHN-003` report flood + `GUL/MDP` stale/offline telemetry simultaneously. |
| **D: Heat** | `scenario_d_combined_stress/dma_metrics_overlay.csv` | `DMA-MDP-007` advances to `2025-12-03` and triggers `combined_heat_and_leak` with explicit daytime heat vs overnight leak narrative. |
| **E: Close** | `scenario_e_case_closure/*` | Closes `WO-8831` (preserving owner), closes linked cases in `audit_log`, ingests normalized metrics, and drops `DMA-GUL-014` rank. |
| **Invalid** | `samples/invalid_ingest.csv` | Rejects 6/6 malformed rows into PII-redacted `quarantine` with 0 crashes; switches view to Observability. |

### E. Fault Injection Switches (Sidebar)
| Toggle | System Behavior When ON |
|---|---|
| **Model Fallback** | Disables ML ranking and switches to deterministic [fallback.py](file:///Volumes/Volume%20A/NeuraHack%20Final%20round/backend/app/intelligence/fallback.py); caps all confidences at **`<= 50%`**, sets `fallback_active: true` and `review_required: true`, shows amber banner. |
| **DB Snapshot Mode** | Simulates a SQLite outage; serves last-good rankings from atomic `data/snapshot.json` in read-only mode, disables write actions in both Controller and User panels, and returns **`HTTP 503`** on any write API request. |
| **Disable Role (`Temporal`, `Hydraulic`, `NLP`, `Impact`)** | Turns off that specific role, re-normalizes remaining role weights, lowers confidence via coverage factor, flags `review_required: true`, and surfaces the gap in the UI header & `/api/v1/health`. |
