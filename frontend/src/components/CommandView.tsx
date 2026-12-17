import React, { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  FolderPlus,
  MapPin,
  MessageSquareText,
  Radio,
  ShieldCheck,
} from "lucide-react";
import { formatUtcAndLocal } from "../api";
import type {
  CrewRecord,
  PrioritiesResponse,
  PriorityDetailResponse,
  PriorityItem,
  RecentReportItem,
  ReportCluster,
} from "../types";
import { InlineInspector } from "./InlineInspector";

interface Props {
  priorities: PrioritiesResponse | null;
  crews: CrewRecord[];
  clusters: ReportCluster[];
  recentReports: RecentReportItem[];
  selectedDmaId: string | null;
  onSelectDma: (dmaId: string) => void;
  detail: PriorityDetailResponse | null;
  detailLoading: boolean;
  onOpenCase: (
    dmaId: string,
    pattern: string,
    nextStep: string,
    rank: number
  ) => void;
  readOnly: boolean;
}

const PATTERN_BADGE: Record<string, { label: string; cls: string }> = {
  night_flow_leak_with_reports: {
    label: "Leak + Reports",
    cls: "bg-rose-50 text-rose-700 border-rose-200",
  },
  night_flow_leak_unverified: {
    label: "Night-Flow Leak",
    cls: "bg-orange-50 text-orange-700 border-orange-200",
  },
  combined_heat_and_leak: {
    label: "Heat + Leak",
    cls: "bg-rose-100 text-rose-800 border-rose-300",
  },
  degraded_stale_pressure: {
    label: "Stale / Offline",
    cls: "bg-amber-50 text-amber-800 border-amber-300",
  },
  report_driven_unverified: {
    label: "Report Flood",
    cls: "bg-yellow-50 text-yellow-800 border-yellow-300",
  },
  billing_artifact: {
    label: "Billing Artifact",
    cls: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  normal_monitoring: {
    label: "Normal",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
};

const INTENT_LABEL: Record<string, string> = {
  leak_burst: "Pipe Leak",
  no_water: "No Water",
  low_pressure: "Low Pressure",
  waterlogging: "Waterlogging",
  general: "General",
};

function MiniStackedBar({ item }: { item: PriorityItem }) {
  const w = item.weights ?? {};
  const r = item.roles ?? {};
  const t = (w.temporal ?? 0) * (r.temporal?.score ?? 0) * 100;
  const h = (w.hydraulic ?? 0) * (r.hydraulic?.score ?? 0) * 100;
  const c = (w.citizen_nlp ?? 0) * (r.citizen_nlp?.score ?? 0) * 100;
  const i = (w.impact_ranker ?? 0) * (r.impact_ranker?.score ?? 0) * 100;

  return (
    <div className="mt-1.5 flex h-1.5 w-28 overflow-hidden rounded-full bg-slate-100">
      <div style={{ width: `${Math.min(100, t)}%` }} className="bg-sky-500" />
      <div style={{ width: `${Math.min(100, h)}%` }} className="bg-amber-500" />
      <div style={{ width: `${Math.min(100, c)}%` }} className="bg-violet-500" />
      <div style={{ width: `${Math.min(100, i)}%` }} className="bg-rose-500" />
    </div>
  );
}

export const CommandView: React.FC<Props> = ({
  priorities,
  crews,
  clusters,
  recentReports,
  selectedDmaId,
  onSelectDma,
  detail,
  detailLoading,
  onOpenCase,
  readOnly,
}) => {
  const [queueFilter, setQueueFilter] = useState<
    "all" | "leak" | "review" | "normal"
  >("all");
  const items = priorities?.items ?? [];
  const actionable = items.filter((i) => i.pattern !== "normal_monitoring").length;
  const reviewCount = items.filter((i) => i.review_required).length;
  const normalCount = items.filter((i) => i.pattern === "normal_monitoring").length;
  const filteredItems = items.filter((i) => {
    if (queueFilter === "leak") return i.pattern !== "normal_monitoring";
    if (queueFilter === "review") return Boolean(i.review_required);
    if (queueFilter === "normal") return i.pattern === "normal_monitoring";
    return true;
  });

  const totalLossMid = Math.round(
    items.reduce((acc, it) => {
      const band = it.roles?.impact_ranker?.features?.loss_band_kl_day;
      if (!band || it.excavation_suppressed) return acc;
      return acc + (Number(band[0] ?? 0) + Number(band[1] ?? 0)) / 2;
    }, 0)
  );
  const totalFreeSlots = crews.reduce((acc, c) => acc + c.remaining_capacity, 0);
  const availableCrews = crews.filter((c) => c.available_now);
  const busyCrews = crews.filter((c) => !c.available_now && c.status === "busy");
  const offShiftCount = crews.filter(
    (c) => !c.available_now && c.status !== "busy"
  ).length;

  return (
    <div className="space-y-4">
      {/* 4 Crisp White KPI Cards (Civic Daylight Pro) */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
            <span>Priority Areas</span>
            <span className="text-[10.5px] font-semibold text-rose-600">
              {actionable} active
            </span>
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {actionable}{" "}
            <span className="font-sans text-xs font-normal text-slate-400">
              / {items.length || 8} DMAs
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
            <span>Est. Water Loss</span>
            <span className="text-[10.5px] font-semibold text-rose-600">
              {totalLossMid > 200 ? "High" : "Moderate"}
            </span>
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {totalLossMid}{" "}
            <span className="font-sans text-xs font-normal text-slate-400">
              kL/day
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
            <span>Citizen Reports</span>
            <span className="text-[10.5px] font-semibold text-sky-700">
              Last 72h
            </span>
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {clusters.length}{" "}
            <span className="font-sans text-xs font-normal text-slate-400">
              active
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
            <span>Available Crews</span>
            <span className="text-[10.5px] font-semibold text-emerald-700">
              On Shift
            </span>
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {totalFreeSlots}{" "}
            <span className="font-sans text-xs font-normal text-slate-400">
              ready
            </span>
          </div>
        </div>
      </div>

      {/* Compact Single-Row Field Shift Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-800">Field Shift:</span>
          {availableCrews.map((c) => (
            <span
              key={c.crew_id}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
              {c.crew_id} · {c.remaining_capacity}/{c.max_jobs_per_shift} free
            </span>
          ))}
          {busyCrews.map((c) => (
            <span
              key={c.crew_id}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              {c.crew_id} · Busy
            </span>
          ))}
          {offShiftCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
              <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
              Off Shift ({offShiftCount})
            </span>
          )}
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
          <ShieldCheck className="h-3.5 w-3.5" />
          Manual Approval Only
        </span>
      </div>

      {/* Main Split: Ranked Priority Queue + Live Citizen Feed (7 cols) + Sticky Inspector (5 cols) */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-7">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="space-y-2.5 border-b border-slate-200 px-4 py-3.5">
            <h2 className="text-sm font-bold text-slate-900">
              Ranked DMA Priority Queue
            </h2>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => setQueueFilter("all")}
                className={`rounded-full border px-2.5 py-0.5 font-semibold transition ${
                  queueFilter === "all"
                    ? "border-sky-200 bg-sky-50 text-sky-700"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
              >
                All DMAs ({items.length})
              </button>
              <button
                type="button"
                onClick={() => setQueueFilter("leak")}
                className={`rounded-full border px-2.5 py-0.5 font-semibold transition ${
                  queueFilter === "leak"
                    ? "border-rose-300 bg-rose-50 text-rose-700"
                    : "border-rose-200 bg-rose-50/50 text-rose-700 hover:bg-rose-50"
                }`}
              >
                Leak + Reports ({actionable})
              </button>
              <button
                type="button"
                onClick={() => setQueueFilter("review")}
                className={`rounded-full border px-2.5 py-0.5 font-semibold transition ${
                  queueFilter === "review"
                    ? "border-amber-300 bg-amber-50 text-amber-800"
                    : "border-amber-200 bg-amber-50/50 text-amber-800 hover:bg-amber-50"
                }`}
              >
                Review Req ({reviewCount})
              </button>
              <button
                type="button"
                onClick={() => setQueueFilter("normal")}
                className={`rounded-full border px-2.5 py-0.5 font-semibold transition ${
                  queueFilter === "normal"
                    ? "border-slate-300 bg-slate-100 text-slate-800"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
              >
                Normal ({normalCount})
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Rank &amp; DMA</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Score</th>
                  <th className="px-3 py-2.5 text-right">Conf</th>
                  <th className="px-4 py-2.5">Crew</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((item) => {
                  const badge =
                    PATTERN_BADGE[item.pattern] ?? PATTERN_BADGE.normal_monitoring;
                  const selected = selectedDmaId === item.dma_id;
                  const hFeat = item.roles?.hydraulic?.features ?? {};
                  const confPct = Math.round(item.confidence * 100);

                  return (
                    <tr
                      key={item.dma_id}
                      onClick={() => onSelectDma(item.dma_id)}
                      className={`cursor-pointer transition ${
                        selected
                          ? "bg-sky-50/90"
                          : "hover:bg-slate-50"
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex h-5 w-6 items-center justify-center rounded font-mono text-[11px] font-bold tabular-nums ${
                              item.rank <= 2 && item.pattern !== "normal_monitoring"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            #{item.rank}
                          </span>
                          <div>
                            <div
                              className={`font-mono font-bold ${
                                selected ? "text-sky-900" : "text-slate-900"
                              }`}
                            >
                              {item.dma_id}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {item.dma_name}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                          {item.review_required && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              <AlertTriangle className="h-2.5 w-2.5" />
                              Review
                            </span>
                          )}
                          {item.conflict_detected && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-yellow-100 px-1.5 py-0.5 text-[10px] font-semibold text-yellow-900">
                              <AlertCircle className="h-2.5 w-2.5" />
                              Conflict
                            </span>
                          )}
                          {item.degraded_mode && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-amber-700">
                              <Radio className="h-2.5 w-2.5" />
                              {Math.round(hFeat.lag_minutes ?? 0)}m
                            </span>
                          )}
                        </div>
                        <MiniStackedBar item={item} />
                      </td>

                      <td className="px-3 py-3 text-right font-mono text-sm font-extrabold tabular-nums text-slate-900">
                        {item.priority_score.toFixed(1)}
                      </td>

                      <td className="px-3 py-3 text-right">
                        <span
                          className={`font-mono text-xs font-bold tabular-nums ${
                            confPct >= 70
                              ? "text-emerald-700"
                              : confPct >= 50
                              ? "text-amber-600"
                              : "text-rose-600"
                          }`}
                        >
                          {confPct}%
                        </span>
                      </td>

                      <td className="px-4 py-3 font-mono text-[11px]">
                        {item.recommended_crew_id ? (
                          <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 ring-1 ring-emerald-200">
                            {item.recommended_crew_id}
                          </span>
                        ) : (
                          <span className="text-slate-400">
                            {item.pattern === "normal_monitoring"
                              ? "Routine"
                              : "Queued"}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </div>

          {/* Recent Citizen Reports Feed */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-emerald-50/60 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <MessageSquareText className="h-4 w-4 text-emerald-700" />
                <h2 className="text-xs font-bold text-emerald-900">
                  Recent Citizen Reports
                </h2>
              </div>
              <span className="rounded-full border border-emerald-200 bg-white px-2.5 py-0.5 text-[10.5px] font-semibold text-emerald-800">
                {recentReports.length} total
              </span>
            </div>

            {recentReports.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500">
                No citizen reports yet.
              </div>
            ) : (
              <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                {recentReports.slice(0, 12).map((r) => {
                  const isPortal = r.source === "user_portal";
                  const dmaItem = items.find((i) => i.dma_id === r.resolved_dma_id);
                  return (
                    <div
                      key={r.report_id}
                      className={`px-4 py-2.5 text-xs transition hover:bg-slate-50 ${
                        isPortal ? "bg-yellow-50/40" : ""
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-slate-900">
                            {r.report_id}
                          </span>
                          {isPortal && (
                            <span className="rounded-full border border-yellow-300 bg-yellow-100 px-2 py-0.5 text-[10px] font-semibold text-yellow-900">
                              {r.submitted_by || "Citizen Portal"}
                            </span>
                          )}
                          {r.intents.map((intent) => (
                            <span
                              key={intent}
                              className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 ring-1 ring-rose-200"
                            >
                              {INTENT_LABEL[intent] ?? intent}
                            </span>
                          ))}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {r.resolved_dma_id && (
                            <button
                              type="button"
                              onClick={() => onSelectDma(r.resolved_dma_id!)}
                              className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-sky-700 transition hover:border-sky-300 hover:bg-sky-50"
                            >
                              Inspect {r.resolved_dma_id}
                            </button>
                          )}
                          {r.resolved_dma_id && dmaItem && !r.linked_case && (
                            <button
                              type="button"
                              disabled={readOnly}
                              onClick={() =>
                                onOpenCase(
                                  dmaItem.dma_id,
                                  dmaItem.pattern,
                                  dmaItem.safe_next_step,
                                  dmaItem.rank
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-2 py-0.5 text-[10px] font-semibold text-white transition hover:bg-sky-700 disabled:opacity-40"
                            >
                              <FolderPlus className="h-3 w-3" />
                              Open Case
                            </button>
                          )}
                          {r.linked_case && (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase text-emerald-700 ring-1 ring-emerald-200">
                              {r.linked_case.case_id}: {r.linked_case.status}
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="font-bengali mt-1 text-[12.5px] text-slate-800">
                        {r.text}
                      </p>

                      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-sky-600" />
                          {r.dma_name ?? r.resolved_dma_id ?? "Unresolved"}
                          {r.landmark ? ` · ${r.landmark}` : ""}
                        </span>
                        <span className="font-mono tabular-nums">
                          {formatUtcAndLocal(r.ts)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Persistent Inline Deep Inspector */}
        <div className="xl:col-span-5">
          <InlineInspector
            detail={detail}
            loading={detailLoading}
            recentReports={recentReports}
            onOpenCase={onOpenCase}
            readOnly={readOnly}
          />
        </div>
      </div>
    </div>
  );
};
