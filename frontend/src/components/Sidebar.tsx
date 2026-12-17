import React, { useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronRight,
  Cpu,
  Database,
  Droplets,
  FileWarning,
  Layers,
  Map as MapIcon,
  MessageSquarePlus,
  Play,
  RotateCcw,
  Shield,
  ShieldAlert,
  User,
  UserCheck,
} from "lucide-react";
import {
  ACTIVE_OPERATORS,
  type ChaosState,
  type PanelMode,
  type PrioritiesResponse,
  type ScenarioState,
} from "../types";

export type NavTab = "queue" | "map" | "cases" | "observability";

interface Props {
  panelMode: PanelMode;
  onPanelModeChange: (mode: PanelMode) => void;
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  operator: string;
  onOperatorChange: (op: string) => void;
  priorities: PrioritiesResponse | null;
  scenarioState: ScenarioState | null;
  chaos: ChaosState | null;
  busy: boolean;
  onReplay: (name: string) => void;
  onToggleModelDown: () => void;
  onToggleRole: (role: string) => void;
  onToggleDbFail: () => void;
  openCaseCount: number;
  userReportCount: number;
}

const SCENARIO_BUTTONS: {
  id: string;
  label: string;
  highlight?: boolean;
  danger?: boolean;
}[] = [
  { id: "reset", label: "Baseline" },
  { id: "bc", label: "B + C", highlight: true },
  { id: "a", label: "A: Billing" },
  { id: "b", label: "B: Flood" },
  { id: "c", label: "C: Stale" },
  { id: "d", label: "D: Heat" },
  { id: "e", label: "E: Close" },
  { id: "invalid", label: "Invalid", danger: true },
];

const QUANT_ROLES = [
  { id: "temporal", label: "Temporal" },
  { id: "hydraulic", label: "Hydraulic" },
  { id: "citizen_nlp", label: "NLP" },
  { id: "impact_ranker", label: "Impact" },
];

export const Sidebar: React.FC<Props> = ({
  panelMode,
  onPanelModeChange,
  activeTab,
  onTabChange,
  operator,
  onOperatorChange,
  priorities,
  scenarioState,
  chaos,
  busy,
  onReplay,
  onToggleModelDown,
  onToggleRole,
  onToggleDbFail,
  openCaseCount,
  userReportCount,
}) => {
  const applied = new Set(scenarioState?.applied_scenarios ?? []);
  const disabledRoles = chaos?.disabled_roles ?? [];
  const [showSystemLab, setShowSystemLab] = useState(false);

  const hasActiveFaultOrScenario =
    Boolean(chaos?.model_service_down || chaos?.db_fail) ||
    disabledRoles.length > 0 ||
    applied.size > 0;

  const actorInitials = operator
    .replace(/[^a-zA-Z_]/g, "")
    .split("_")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "OP";

  const navItems: {
    id: NavTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: "queue",
      label: "Priority Queue",
      icon: <Layers className="h-4 w-4" />,
    },
    {
      id: "map",
      label: "Geo DMA Map",
      icon: <MapIcon className="h-4 w-4" />,
    },
    {
      id: "cases",
      label: "Cases & Audit",
      icon: <UserCheck className="h-4 w-4" />,
      badge: openCaseCount,
    },
    {
      id: "observability",
      label: "Observability",
      icon: <Activity className="h-4 w-4" />,
    },
  ];

  return (
    <aside className="flex w-full shrink-0 flex-col justify-between gap-5 border-b border-slate-200 bg-white p-4 lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:overflow-y-auto lg:border-b-0 lg:border-r">
      <div className="space-y-4">
        {/* Brand — Always Ocean Blue bg-sky-600 + white Lucide Droplets */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white shadow-sm shadow-sky-600/30">
            <Droplets className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold tracking-tight text-slate-900">
              Dhaka NRW
            </div>
            <div
              className={`text-[11px] font-medium ${
                panelMode === "user" ? "text-yellow-800" : "text-slate-500"
              }`}
            >
              {panelMode === "user" ? "Citizen Portal" : "Control Center"}
            </div>
          </div>
        </div>

        {/* Panel Mode Switcher (Control Room <-> Citizen Portal) */}
        <div className="rounded-xl border border-slate-200 bg-slate-100/80 p-1">
          <div className="grid grid-cols-2 gap-1 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => onPanelModeChange("controller")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition ${
                panelMode === "controller"
                  ? "bg-white text-sky-700 shadow-sm ring-1 ring-sky-200"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              Control Room
            </button>
            <button
              type="button"
              onClick={() => onPanelModeChange("user")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition ${
                panelMode === "user"
                  ? "bg-white text-yellow-900 shadow-sm ring-1 ring-yellow-300"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <User className="h-3.5 w-3.5" />
              Citizen Portal
            </button>
          </div>
        </div>

        {panelMode === "user" ? (
          <div className="space-y-3">
            {/* Compact Light-Yellow Summary Card */}
            <div className="rounded-xl border border-yellow-300 bg-yellow-50/90 p-3 text-xs">
              <div className="font-bold text-yellow-900">Summary</div>
              <div className="mt-2 flex items-center justify-between rounded-lg border border-yellow-300 bg-white px-2.5 py-2 text-xs">
                <span className="font-medium text-slate-600">My Reports</span>
                <span className="font-mono text-sm font-bold text-yellow-900 tabular-nums">
                  {userReportCount}
                </span>
              </div>
            </div>

            {/* Citizen Services Nav */}
            <div className="space-y-1">
              <div className="px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Citizen Services
              </div>
              <div className="flex w-full items-center gap-2.5 rounded-lg border border-yellow-300 bg-yellow-50 px-3 py-2 text-xs font-semibold text-yellow-900">
                <MessageSquarePlus className="h-4 w-4 text-yellow-800" />
                Report a Water Problem
              </div>
            </div>

            <button
              type="button"
              onClick={() => onPanelModeChange("controller")}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 hover:text-slate-900"
            >
              <Shield className="h-3.5 w-3.5 text-sky-600" />
              Control Room
            </button>
          </div>
        ) : (
          <>
            {/* Primary Navigation */}
            <div className="space-y-1">
              <div className="px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Operations
              </div>
              <nav aria-label="Primary navigation" className="space-y-1">
                {navItems.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onTabChange(item.id)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition ${
                        active
                          ? "bg-sky-50 font-semibold text-sky-700 ring-1 ring-inset ring-sky-200"
                          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <span className={active ? "text-sky-600" : "text-slate-400"}>
                          {item.icon}
                        </span>
                        {item.label}
                      </span>
                      {item.badge != null && item.badge > 0 && (
                        <span className="tabular-nums rounded-full bg-sky-100 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-700">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Clean Collapsible System Status & Controls Drawer */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/80">
              <button
                type="button"
                onClick={() => setShowSystemLab((v) => !v)}
                aria-expanded={showSystemLab}
                className="flex w-full items-center justify-between px-3 py-2.5 text-left transition hover:bg-slate-100/70"
              >
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    System Status
                  </div>
                  <div
                    className={`mt-0.5 text-[11px] font-medium ${
                      hasActiveFaultOrScenario
                        ? "text-amber-700"
                        : "text-emerald-700"
                    }`}
                  >
                    {hasActiveFaultOrScenario
                      ? "Simulation Active"
                      : "All Systems Online"}
                  </div>
                </div>
                {showSystemLab ? (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                )}
              </button>

              {showSystemLab && (
                <div className="space-y-3 border-t border-slate-200 bg-white p-3">
                  {/* Scenario Replay Controls */}
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <Play className="h-3 w-3 text-sky-600" />
                      Scenarios
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {SCENARIO_BUTTONS.map((btn) => {
                        const isApplied = applied.has(btn.id);
                        const cls =
                          btn.id === "reset"
                            ? "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                            : btn.highlight
                            ? "border-sky-300 bg-sky-50 font-semibold text-sky-800 hover:bg-sky-100"
                            : btn.danger
                            ? "border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100"
                            : isApplied
                            ? "border-emerald-300 bg-emerald-50 font-semibold text-emerald-800"
                            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900";

                        return (
                          <button
                            key={btn.id}
                            type="button"
                            disabled={busy}
                            onClick={() => onReplay(btn.id)}
                            className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${cls}`}
                          >
                            {btn.id === "reset" && <RotateCcw className="h-3 w-3" />}
                            {btn.id === "invalid" && <FileWarning className="h-3 w-3" />}
                            {btn.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Resilience Toggles */}
                  <div className="space-y-2 border-t border-slate-100 pt-2.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-700">
                      <ShieldAlert className="h-3 w-3 text-amber-600" />
                      Resilience Tests
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={onToggleModelDown}
                      className="flex w-full items-center justify-between text-[11px] text-slate-700 transition hover:text-slate-900 disabled:opacity-50"
                    >
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <Cpu className="h-3.5 w-3.5 text-slate-400" />
                        Fallback Mode
                      </span>
                      <span
                        className={`inline-flex h-4 w-8 items-center rounded-full p-0.5 transition ${
                          chaos?.model_service_down ? "bg-amber-500" : "bg-slate-300"
                        }`}
                      >
                        <span
                          className={`h-3 w-3 rounded-full bg-white shadow transition-transform ${
                            chaos?.model_service_down ? "translate-x-4" : "translate-x-0"
                          }`}
                        />
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={onToggleDbFail}
                      className="flex w-full items-center justify-between text-[11px] text-slate-700 transition hover:text-slate-900 disabled:opacity-50"
                    >
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <Database className="h-3.5 w-3.5 text-slate-400" />
                        Read-Only Mode
                      </span>
                      <span
                        className={`inline-flex h-4 w-8 items-center rounded-full p-0.5 transition ${
                          chaos?.db_fail ? "bg-rose-500" : "bg-slate-300"
                        }`}
                      >
                        <span
                          className={`h-3 w-3 rounded-full bg-white shadow transition-transform ${
                            chaos?.db_fail ? "translate-x-4" : "translate-x-0"
                          }`}
                        />
                      </span>
                    </button>

                    <div className="grid grid-cols-2 gap-1 pt-1">
                      {QUANT_ROLES.map((r) => {
                        const isOff = disabledRoles.includes(r.id);
                        return (
                          <button
                            key={r.id}
                            type="button"
                            disabled={busy}
                            onClick={() => onToggleRole(r.id)}
                            className={`rounded-md border px-1.5 py-1 text-[10px] font-medium transition ${
                              isOff
                                ? "border-purple-300 bg-purple-100 font-semibold text-purple-800"
                                : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                            }`}
                          >
                            {r.label} {isOff ? "OFF" : ""}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Operator / Account Footer Card */}
      <div
        className={`rounded-xl border p-2.5 ${
          panelMode === "user"
            ? "border-yellow-300 bg-yellow-50/90"
            : "border-slate-200 bg-slate-50/80"
        }`}
      >
        <label
          className={`block text-[10px] font-bold uppercase tracking-wider ${
            panelMode === "user" ? "text-yellow-900" : "text-slate-400"
          }`}
        >
          {panelMode === "user" ? "Account" : "Operator"}
        </label>
        <div className="mt-1.5 flex items-center gap-2">
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
              panelMode === "user"
                ? "bg-yellow-300 text-yellow-950 ring-1 ring-yellow-400"
                : "bg-sky-50 text-sky-700 ring-1 ring-sky-200"
            }`}
          >
            {actorInitials}
          </span>
          <select
            aria-label="Active operator"
            value={operator}
            onChange={(e) => onOperatorChange(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:border-sky-500 focus:outline-none"
          >
            {ACTIVE_OPERATORS.map((act) => (
              <option key={act.id} value={act.id}>
                {act.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </aside>
  );
};
