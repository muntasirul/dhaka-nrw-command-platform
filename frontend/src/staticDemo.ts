import type {
  AuditEntry,
  CaseRecord,
  ChaosState,
  CrewRecord,
  CriticalSite,
  HealthResponse,
  LandmarkRecord,
  MetricPoint,
  PrioritiesResponse,
  PriorityDetailResponse,
  QuarantineRow,
  RecentReportItem,
  ReportCluster,
  ScenarioState,
  UserReportSubmissionResponse,
} from "./types";

interface ScenarioBundle {
  priorities: PrioritiesResponse;
  details: Record<string, Omit<PriorityDetailResponse, "item" | "series"> & { series: MetricPoint[] | null }>;
  crews: { as_of: string; degraded_read_only: boolean; crews: CrewRecord[] };
  clusters: { degraded_read_only: boolean; clusters: ReportCluster[]; reports: any[] };
  recentReports: { degraded_read_only: boolean; as_of: string | null; reports: RecentReportItem[] };
  cases: { degraded_read_only: boolean; cases: CaseRecord[] };
  audit: { degraded_read_only: boolean; entries: AuditEntry[] };
  scenarioState: ScenarioState;
  chaos: ChaosState;
  health: HealthResponse;
  obsSummary: any;
  quarantine: { degraded_read_only: boolean; count: number; items: QuarantineRow[] };
}

interface SnapshotPayload {
  version: number;
  shared: {
    geoDmas: any;
    criticalSites: { degraded_read_only: boolean; sites: CriticalSite[] };
    landmarks: { degraded_read_only: boolean; landmarks: LandmarkRecord[] };
    validation: any;
    baselineSeries: Record<string, MetricPoint[]>;
  };
  scenarios: Record<string, ScenarioBundle>;
  fallback: ScenarioBundle;
}

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val));
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

class StaticDemoStore {
  private payloadPromise: Promise<SnapshotPayload> | null = null;
  private payload: SnapshotPayload | null = null;

  private activeScenario = "reset";
  private chaos: ChaosState = {
    model_service_down: false,
    disabled_roles: [],
    db_fail: false,
  };

  // Mutable in-browser overlays for interactive demo actions
  private cases: CaseRecord[] = [];
  private audit: AuditEntry[] = [];
  private recentReports: RecentReportItem[] = [];
  private clusters: ReportCluster[] = [];
  private quarantine: QuarantineRow[] = [];
  private crews: CrewRecord[] = [];
  private caseCounter = 100;
  private reportCounter = 100;
  private auditCounter = 500;

  private async ensureLoaded(): Promise<SnapshotPayload> {
    if (this.payload) return this.payload;
    if (!this.payloadPromise) {
      const base = (import.meta.env.BASE_URL || "./").replace(/\/?$/, "/");
      const url = `${base}demo-snapshots.json`;
      this.payloadPromise = fetch(url).then(async (res) => {
        if (!res.ok) {
          throw new Error(`Failed to load static demo snapshot (${res.status})`);
        }
        const data = (await res.json()) as SnapshotPayload;
        this.payload = data;
        this.loadScenarioState("reset");
        return data;
      });
    }
    return this.payloadPromise;
  }

  private currentBundle(): ScenarioBundle {
    const p = this.payload!;
    if (this.chaos.model_service_down && this.activeScenario === "reset") {
      return p.fallback;
    }
    return p.scenarios[this.activeScenario] || p.scenarios["reset"];
  }

  private loadScenarioState(name: string) {
    const p = this.payload!;
    const key = p.scenarios[name] ? name : "reset";
    this.activeScenario = key;
    const bundle = p.scenarios[key];
    this.cases = deepClone(bundle.cases.cases);
    this.audit = deepClone(bundle.audit.entries);
    this.recentReports = deepClone(bundle.recentReports.reports);
    this.clusters = deepClone(bundle.clusters.clusters);
    this.quarantine = deepClone(bundle.quarantine.items);
    this.crews = deepClone(bundle.crews.crews);
    this.chaos = {
      model_service_down: false,
      disabled_roles: [],
      db_fail: false,
    };
  }

  private recomputeCrewCapacities() {
    const activeByCrew = new Map<string, number>();
    for (const c of this.cases) {
      if (c.owner_crew_id && c.status !== "closed") {
        activeByCrew.set(c.owner_crew_id, (activeByCrew.get(c.owner_crew_id) || 0) + 1);
      }
    }
    for (const cr of this.crews) {
      const active = activeByCrew.get(cr.crew_id) || 0;
      cr.active_cases = active;
      cr.remaining_capacity = Math.max(0, cr.max_jobs_per_shift - active);
      cr.available_now = cr.in_shift && cr.remaining_capacity > 0 && cr.status === "available";
    }
  }

  private appendAudit(
    actor: string,
    entityType: string,
    entityId: string,
    action: string,
    before: Record<string, unknown> | null,
    after: Record<string, unknown> | null,
    note: string | null = null
  ) {
    const now = new Date().toISOString();
    const simTs = this.currentBundle().priorities.as_of;
    this.auditCounter += 1;
    this.audit.unshift({
      id: this.auditCounter,
      ts: now,
      sim_ts: simTs,
      actor,
      entity_type: entityType,
      entity_id: entityId,
      action,
      before,
      after,
      note,
    });
  }

  private runClientNlp(
    text: string,
    opts?: { landmark?: string | null; dma_id_hint?: string | null; lat?: number | null; lon?: number | null }
  ) {
    const t0 = performance.now();
    const raw = (text || "").trim();
    const lower = raw.toLowerCase();
    const hasBangla = /[\u0980-\u09FF]/.test(raw);
    const hasLatin = /[a-zA-Z]/.test(raw);
    const detectedLanguage = hasBangla && hasLatin ? "mixed" : hasBangla ? "bn" : "en";

    const intents: string[] = [];
    const probs: Record<string, number> = {
      leak_burst: 0.08,
      no_water: 0.06,
      low_pressure: 0.07,
      waterlogging: 0.05,
    };

    if (/burst|leak|gush|pipe|ফাট|লিক|পাইপ|পানি পড়|পানি বের|fata|fete/i.test(raw)) {
      intents.push("leak_burst");
      probs.leak_burst = 0.91;
    }
    if (/no water|outage|dry|পানি নেই|পানি নাই|পানি আস|pani nai|pani nei|bondho/i.test(raw)) {
      intents.push("no_water");
      probs.no_water = 0.89;
    }
    if (/low pressure|weak|slow|কম চাপ|প্রেসার কম|pressure kom|chap kom/i.test(raw)) {
      intents.push("low_pressure");
      probs.low_pressure = 0.86;
    }
    const negatedWaterlogging = /no rain|bina brishti|বৃষ্টি ছাড়া|বৃষ্টি না|not rain/i.test(raw);
    if (/waterlog|flood|stagnant|জলাবদ্ধ|জমে|rasta dobe|pani jome/i.test(raw)) {
      intents.push("waterlogging");
      probs.waterlogging = negatedWaterlogging ? 0.62 : 0.87;
    }
    if (intents.length === 0) {
      intents.push("leak_burst");
      probs.leak_burst = 0.72;
    }

    const landmarks = this.payload!.shared.landmarks.landmarks;
    let resolvedDmaId: string | null = opts?.dma_id_hint || null;
    let matchedAlias: string | null = null;
    let resolutionMethod = resolvedDmaId ? "dma_hint" : "unresolved";
    let geoConfidence = resolvedDmaId ? 0.92 : 0.35;

    const searchText = `${raw} ${opts?.landmark || ""}`.toLowerCase();
    for (const lm of landmarks) {
      const candidates = [lm.landmark, lm.dma_name, ...lm.aliases];
      for (const alias of candidates) {
        if (alias && alias.length >= 3 && searchText.includes(alias.toLowerCase())) {
          resolvedDmaId = lm.dma_id;
          matchedAlias = alias;
          resolutionMethod = "gazetteer_alias";
          geoConfidence = 0.94;
          break;
        }
      }
      if (matchedAlias) break;
    }

    if (!resolvedDmaId && opts?.lat != null && opts?.lon != null) {
      let best: { dma_id: string; name: string; dist: number } | null = null;
      for (const lm of landmarks) {
        const d = haversineKm(opts.lat, opts.lon, lm.lat, lm.lon);
        if (!best || d < best.dist) {
          best = { dma_id: lm.dma_id, name: lm.landmark, dist: d };
        }
      }
      if (best) {
        resolvedDmaId = best.dma_id;
        matchedAlias = best.name;
        resolutionMethod = "gps_nearest_dma";
        geoConfidence = best.dist < 3 ? 0.88 : 0.68;
      }
    }

    return {
      raw_text: raw,
      normalized_text: lower.replace(/\s+/g, " "),
      detected_language: detectedLanguage,
      intents,
      negated_waterlogging: negatedWaterlogging,
      calibrated_probabilities: probs,
      location: {
        resolved_dma_id: resolvedDmaId,
        geo_confidence: geoConfidence,
        resolution_method: resolutionMethod,
        needs_review: geoConfidence < 0.7,
        matched_alias: matchedAlias,
      },
      latency_ms: Math.max(1.2, Number((performance.now() - t0).toFixed(2))),
    };
  }

  async getPriorities(): Promise<PrioritiesResponse> {
    await this.ensureLoaded();
    const res = deepClone(this.currentBundle().priorities);
    res.fallback_active = this.chaos.model_service_down || res.fallback_active;
    if (this.chaos.model_service_down && !res.fallback_reason) {
      res.fallback_reason = "Model service unavailable (simulated chaos) — deterministic fallback active";
    }
    res.disabled_roles = [...this.chaos.disabled_roles];
    res.degraded_read_only = this.chaos.db_fail;

    if (this.chaos.disabled_roles.length > 0) {
      const disabledSet = new Set(this.chaos.disabled_roles);
      for (const item of res.items) {
        item.disabled_roles = [...this.chaos.disabled_roles];
        item.degraded_mode = true;
        item.review_required = true;
        item.confidence = Number(Math.max(0.25, item.confidence - 0.1 * disabledSet.size).toFixed(2));
        for (const r of disabledSet) {
          if (item.roles[r]) {
            item.roles[r].status = "down";
          }
          if (item.weights[r] != null) {
            item.weights[r] = 0;
          }
        }
      }
    }
    return res;
  }

  async getPriorityDetail(dmaId: string): Promise<PriorityDetailResponse> {
    await this.ensureLoaded();
    const bundle = this.currentBundle();
    const priorities = await this.getPriorities();
    const item =
      priorities.items.find((x) => x.dma_id === dmaId) || priorities.items[0];
    const rawDetail = bundle.details[item.dma_id] || Object.values(bundle.details)[0];
    const series =
      rawDetail.series ??
      this.payload!.shared.baselineSeries[item.dma_id] ??
      [];
    const dmaCases = this.cases.filter((c) => c.dma_id === item.dma_id);

    return {
      ...deepClone(rawDetail),
      degraded_read_only: this.chaos.db_fail,
      item,
      series: deepClone(series),
      cases: deepClone(dmaCases),
    };
  }

  async getGeoDmas(): Promise<any> {
    await this.ensureLoaded();
    const geo = deepClone(this.payload!.shared.geoDmas);
    const priorities = await this.getPriorities();
    const byId = new Map(priorities.items.map((it) => [it.dma_id, it]));
    if (Array.isArray(geo.features)) {
      for (const f of geo.features) {
        const it = byId.get(f?.properties?.dma_id);
        if (it && f.properties) {
          f.properties.rank = it.rank;
          f.properties.priority_score = it.priority_score;
          f.properties.confidence = it.confidence;
          f.properties.pattern = it.pattern;
          f.properties.review_required = it.review_required;
          f.properties.degraded_mode = it.degraded_mode;
        }
      }
    }
    return { ...geo, degraded_read_only: this.chaos.db_fail };
  }

  async getCriticalSites(): Promise<{ degraded_read_only: boolean; sites: CriticalSite[] }> {
    await this.ensureLoaded();
    return {
      degraded_read_only: this.chaos.db_fail,
      sites: deepClone(this.payload!.shared.criticalSites.sites),
    };
  }

  async getLandmarks(): Promise<{ degraded_read_only: boolean; landmarks: LandmarkRecord[] }> {
    await this.ensureLoaded();
    return {
      degraded_read_only: this.chaos.db_fail,
      landmarks: deepClone(this.payload!.shared.landmarks.landmarks),
    };
  }

  async getCrews(): Promise<{ as_of: string; degraded_read_only: boolean; crews: CrewRecord[] }> {
    await this.ensureLoaded();
    this.recomputeCrewCapacities();
    return {
      as_of: this.currentBundle().crews.as_of,
      degraded_read_only: this.chaos.db_fail,
      crews: deepClone(this.crews),
    };
  }

  async getReportClusters(): Promise<{ degraded_read_only: boolean; clusters: ReportCluster[]; reports: any[] }> {
    await this.ensureLoaded();
    return {
      degraded_read_only: this.chaos.db_fail,
      clusters: deepClone(this.clusters),
      reports: [],
    };
  }

  async getRecentReports(limit = 50): Promise<{
    degraded_read_only: boolean;
    as_of: string | null;
    reports: RecentReportItem[];
  }> {
    await this.ensureLoaded();
    return {
      degraded_read_only: this.chaos.db_fail,
      as_of: this.currentBundle().priorities.as_of,
      reports: deepClone(this.recentReports.slice(0, limit)),
    };
  }

  async submitCitizenReport(
    payload: {
      text: string;
      channel?: string;
      language?: string;
      landmark?: string | null;
      dma_id_hint?: string | null;
      lat?: number | null;
      lon?: number | null;
    },
    operator: string
  ): Promise<UserReportSubmissionResponse> {
    await this.ensureLoaded();
    if (this.chaos.db_fail) {
      throw new Error("Database read-only snapshot mode active — writes disabled");
    }
    const nlp = this.runClientNlp(payload.text, {
      landmark: payload.landmark,
      dma_id_hint: payload.dma_id_hint,
      lat: payload.lat,
      lon: payload.lon,
    });
    const now = new Date().toISOString();
    this.reportCounter += 1;
    const reportId = `RPT-DEMO-${this.reportCounter}`;
    const priorities = await this.getPriorities();
    const matchedDma = priorities.items.find(
      (i) => i.dma_id === nlp.location.resolved_dma_id
    );
    const lm = this.payload!.shared.landmarks.landmarks.find(
      (l) => l.dma_id === nlp.location.resolved_dma_id
    );

    const newItem: RecentReportItem = {
      report_id: reportId,
      ts: now,
      ingested_at: now,
      channel: payload.channel || "web_portal",
      text: payload.text,
      landmark: payload.landmark || nlp.location.matched_alias || lm?.landmark || null,
      lat: payload.lat ?? lm?.lat ?? null,
      lon: payload.lon ?? lm?.lon ?? null,
      source: "user_portal",
      submitted_by: operator,
      detected_language: nlp.detected_language,
      intents: nlp.intents,
      resolved_dma_id: nlp.location.resolved_dma_id,
      dma_name: matchedDma?.dma_name ?? lm?.dma_name ?? null,
      geo_confidence: nlp.location.geo_confidence,
      needs_review: nlp.location.needs_review,
      dma_rank: matchedDma?.rank ?? null,
      dma_pattern: matchedDma?.pattern ?? null,
      bangla_alert: matchedDma?.explanation?.bangla_alert ?? null,
      linked_case: null,
    };

    this.recentReports.unshift(newItem);

    this.clusters.unshift({
      cluster_id: `CL-${reportId}`,
      dma_id: newItem.resolved_dma_id,
      report_ids: [reportId],
      raw_count: 1,
      earliest_ts: now,
      latest_ts: now,
      age_hours: 0,
      intents: nlp.intents,
      landmark: newItem.landmark,
      channels: [newItem.channel],
      social_count: 0,
      mean_geo_confidence: nlp.location.geo_confidence,
      needs_review: nlp.location.needs_review,
      lat: newItem.lat ?? null,
      lon: newItem.lon ?? null,
      sample_text: payload.text,
    });

    this.appendAudit(
      operator,
      "citizen_report",
      reportId,
      "citizen_report_submitted",
      null,
      { dma_id: newItem.resolved_dma_id, intents: nlp.intents },
      payload.text.slice(0, 120)
    );

    return {
      report_id: reportId,
      submitted_by: operator,
      ts: now,
      ingested_at: now,
      channel: newItem.channel,
      text: payload.text,
      landmark: newItem.landmark,
      dma_id_hint: payload.dma_id_hint ?? null,
      source: "user_portal",
      nlp,
      dma_summary: matchedDma
        ? {
            dma_id: matchedDma.dma_id,
            dma_name: matchedDma.dma_name,
            rank: matchedDma.rank,
            priority_score: matchedDma.priority_score,
            confidence: matchedDma.confidence,
            pattern: matchedDma.pattern,
            safe_next_step: matchedDma.safe_next_step,
            bangla_alert: matchedDma.explanation.bangla_alert,
          }
        : null,
    };
  }

  async getCases(): Promise<{ degraded_read_only: boolean; cases: CaseRecord[] }> {
    await this.ensureLoaded();
    return {
      degraded_read_only: this.chaos.db_fail,
      cases: deepClone(this.cases),
    };
  }

  async createCase(
    payload: {
      dma_id: string;
      wo_id?: string | null;
      pattern?: string | null;
      next_step?: string | null;
      rank_at_open?: number | null;
      notes?: string;
    },
    operator: string
  ): Promise<CaseRecord> {
    await this.ensureLoaded();
    if (this.chaos.db_fail) {
      throw new Error("Database read-only snapshot mode active — cannot open case");
    }
    this.caseCounter += 1;
    const now = new Date().toISOString();
    const simTs = this.currentBundle().priorities.as_of;
    const rec: CaseRecord = {
      case_id: `CASE-${this.caseCounter}`,
      dma_id: payload.dma_id,
      wo_id: payload.wo_id ?? null,
      status: "new",
      owner_crew_id: null,
      assignee_role: null,
      created_at: now,
      updated_at: now,
      sim_ts: simTs,
      pattern: payload.pattern ?? null,
      next_step: payload.next_step ?? null,
      rank_at_open: payload.rank_at_open ?? null,
      resolution_code: null,
      notes: payload.notes ?? null,
    };
    this.cases.unshift(rec);
    this.appendAudit(operator, "case", rec.case_id, "case_created", null, rec as unknown as Record<string, unknown>, rec.notes);
    return deepClone(rec);
  }

  async assignCase(
    caseId: string,
    payload: { crew_id: string; note?: string; override_reason?: string },
    operator: string
  ): Promise<CaseRecord> {
    await this.ensureLoaded();
    if (this.chaos.db_fail) {
      throw new Error("Database read-only snapshot mode active — cannot assign crew");
    }
    const c = this.cases.find((x) => x.case_id === caseId);
    if (!c) throw new Error(`Case ${caseId} not found`);
    this.recomputeCrewCapacities();
    const crew = this.crews.find((cr) => cr.crew_id === payload.crew_id);
    if (!crew) throw new Error(`Crew ${payload.crew_id} not found`);

    if ((!crew.in_shift || crew.remaining_capacity <= 0) && !payload.override_reason) {
      throw new Error(
        `Crew ${crew.crew_id} (${crew.shift}) is outside active shift window or at capacity (${crew.active_cases}/${crew.max_jobs_per_shift}). Provide override_reason to assign.`
      );
    }

    const before = deepClone(c);
    c.owner_crew_id = crew.crew_id;
    c.assignee_role = crew.assignee_role;
    c.status = "assigned";
    c.updated_at = new Date().toISOString();
    if (payload.note || payload.override_reason) {
      c.notes = [payload.note, payload.override_reason ? `Override: ${payload.override_reason}` : ""]
        .filter(Boolean)
        .join(" | ");
    }
    this.recomputeCrewCapacities();
    this.appendAudit(
      operator,
      "case",
      c.case_id,
      "case_assigned",
      before as unknown as Record<string, unknown>,
      c as unknown as Record<string, unknown>,
      c.notes
    );
    return deepClone(c);
  }

  async transitionCase(
    caseId: string,
    action: "acknowledge" | "investigate" | "escalate" | "close",
    payload: { note?: string; resolution_code?: string },
    operator: string
  ): Promise<CaseRecord> {
    await this.ensureLoaded();
    if (this.chaos.db_fail) {
      throw new Error("Database read-only snapshot mode active — cannot update case");
    }
    const c = this.cases.find((x) => x.case_id === caseId);
    if (!c) throw new Error(`Case ${caseId} not found`);
    const map: Record<typeof action, CaseRecord["status"]> = {
      acknowledge: "acknowledged",
      investigate: "investigating",
      escalate: "escalated",
      close: "closed",
    };
    const before = deepClone(c);
    c.status = map[action];
    c.updated_at = new Date().toISOString();
    if (payload.resolution_code) c.resolution_code = payload.resolution_code;
    if (payload.note) c.notes = payload.note;
    this.recomputeCrewCapacities();
    this.appendAudit(
      operator,
      "case",
      c.case_id,
      `case_${action}`,
      before as unknown as Record<string, unknown>,
      c as unknown as Record<string, unknown>,
      payload.note ?? null
    );
    return deepClone(c);
  }

  async getAudit(limit = 150): Promise<{ degraded_read_only: boolean; entries: AuditEntry[] }> {
    await this.ensureLoaded();
    return {
      degraded_read_only: this.chaos.db_fail,
      entries: deepClone(this.audit.slice(0, limit)),
    };
  }

  async replayScenario(name: string, operator: string): Promise<any> {
    await this.ensureLoaded();
    const key = name.toLowerCase();
    this.loadScenarioState(key);
    this.appendAudit(
      operator,
      "scenario",
      key,
      "scenario_replayed",
      null,
      { scenario: key },
      `Static demo replay: ${key}`
    );
    return {
      status: "ok",
      scenario: key,
      state: this.currentBundle().scenarioState,
    };
  }

  async getScenarioState(): Promise<ScenarioState> {
    await this.ensureLoaded();
    return {
      ...deepClone(this.currentBundle().scenarioState),
      degraded_read_only: this.chaos.db_fail,
    };
  }

  async getChaos(): Promise<ChaosState> {
    await this.ensureLoaded();
    return deepClone(this.chaos);
  }

  async setModelServiceDown(down: boolean): Promise<ChaosState> {
    await this.ensureLoaded();
    this.chaos.model_service_down = down;
    return deepClone(this.chaos);
  }

  async setRoleDisabled(role: string, disabled: boolean): Promise<ChaosState> {
    await this.ensureLoaded();
    const set = new Set(this.chaos.disabled_roles);
    if (disabled) set.add(role);
    else set.delete(role);
    this.chaos.disabled_roles = Array.from(set);
    return deepClone(this.chaos);
  }

  async setDbFail(fail: boolean): Promise<ChaosState> {
    await this.ensureLoaded();
    this.chaos.db_fail = fail;
    return deepClone(this.chaos);
  }

  async getHealth(): Promise<HealthResponse> {
    await this.ensureLoaded();
    const h = deepClone(this.currentBundle().health);
    if (this.chaos.db_fail) {
      h.status = "degraded";
      h.components.db = "down (snapshot read-only)";
    }
    if (this.chaos.model_service_down) {
      h.status = "degraded";
      h.components.model_service = "down (fallback active)";
    }
    for (const r of this.chaos.disabled_roles) {
      h.status = "degraded";
      h.components.roles[r] = "disabled";
    }
    return h;
  }

  async getObsSummary(): Promise<any> {
    await this.ensureLoaded();
    return deepClone(this.currentBundle().obsSummary);
  }

  async getObsLogs(limit = 80): Promise<{ logs: any[] }> {
    await this.ensureLoaded();
    return { logs: [].slice(0, limit) };
  }

  async getQuarantine(): Promise<{ degraded_read_only: boolean; count: number; items: QuarantineRow[] }> {
    await this.ensureLoaded();
    return {
      degraded_read_only: this.chaos.db_fail,
      count: this.quarantine.length,
      items: deepClone(this.quarantine),
    };
  }

  async getLoadTestLatest(): Promise<any> {
    await this.ensureLoaded();
    return {};
  }

  async getValidationLatest(): Promise<any> {
    await this.ensureLoaded();
    return deepClone(this.payload!.shared.validation);
  }

  async previewNlp(
    text: string,
    opts?: { landmark?: string; dma_id_hint?: string; lat?: number | null; lon?: number | null }
  ): Promise<any> {
    await this.ensureLoaded();
    return this.runClientNlp(text, opts);
  }

  async uploadIngestCsv(file: File, entity = "dma_metrics", _source = "api"): Promise<any> {
    await this.ensureLoaded();
    const content = await file.text();
    const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const dataRows = Math.max(0, lines.length - 1);
    let quarantined = 0;
    let accepted = 0;
    const now = new Date().toISOString();
    lines.slice(1).forEach((line, idx) => {
      if (line.includes("NaN") || line.includes(",,") || line.split(",").length < 3) {
        quarantined += 1;
        this.quarantine.unshift({
          id: Date.now() + idx,
          ingested_at: now,
          source_file: file.name,
          row_number: idx + 2,
          entity,
          reasons: ["schema_validation_failed (demo parser)"],
          raw_redacted: { raw_line: line.slice(0, 120) },
        });
      } else {
        accepted += 1;
      }
    });
    return {
      status: "ok",
      file: file.name,
      entity,
      total_rows: dataRows,
      accepted,
      quarantined,
    };
  }
}

export const staticDemo = new StaticDemoStore();
