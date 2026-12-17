import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Droplets,
  Map as MapIcon,
  MapPin,
  MessageSquarePlus,
  Send,
  UserCheck,
} from "lucide-react";
import type {
  CriticalSite,
  LandmarkRecord,
  PriorityItem,
  RecentReportItem,
  UserReportSubmissionResponse,
} from "../types";

interface Props {
  operator: string;
  items: PriorityItem[];
  geoDmas: any;
  landmarks: LandmarkRecord[];
  criticalSites: CriticalSite[];
  recentReports: RecentReportItem[];
  readOnly: boolean;
  onSubmitReport: (payload: {
    text: string;
    channel: string;
    landmark: string | null;
    dma_id_hint: string | null;
    lat: number | null;
    lon: number | null;
  }) => Promise<UserReportSubmissionResponse>;
  onInspectInController: (dmaId?: string | null) => void;
}

type IssueKey = "leak_burst" | "no_water" | "low_pressure" | "waterlogging";
type TemplateLang = "bn" | "banglish" | "en";

const ISSUE_OPTIONS: { key: IssueKey; label: string; bn: string }[] = [
  { key: "leak_burst", label: "Pipe Leak / Burst", bn: "পাইপ ফাটা / লিক" },
  { key: "no_water", label: "No Water", bn: "পানি নেই" },
  { key: "low_pressure", label: "Low Pressure", bn: "পানির চাপ কম" },
  { key: "waterlogging", label: "Waterlogging", bn: "জলাবদ্ধতা" },
];

const DMA_BN_LABEL: Record<string, string> = {
  "DMA-MDP-007": "মিরপুর-১০ (ব্লক এ)",
  "DMA-GUL-014": "মোহাম্মদপুর বেড়িবাঁধ",
  "DMA-DHN-003": "ধানমন্ডি ২৭ নম্বর রোড",
  "DMA-JTR-002": "যাত্রাবাড়ী কদমতলী",
  "DMA-UTT-011": "উত্তরা সেক্টর ৭",
  "DMA-MDP-019": "মিরপুর-১২ (পল্লবী)",
  "DMA-BRD-005": "জনসন রোড",
  "DMA-MOT-012": "মতিঝিল বাণিজ্যিক এলাকা",
};

function buildDynamicComplaint(
  issue: IssueKey,
  lang: TemplateLang,
  dmaId: string,
  dmaName: string,
  landmark: string
): string {
  const placeEn = landmark || dmaName || "our area";
  const placeBn =
    (dmaId && DMA_BN_LABEL[dmaId]) || landmark || dmaName || "আমাদের এলাকায়";

  if (lang === "bn") {
    switch (issue) {
      case "leak_burst":
        return `${placeBn} এলাকায় মেইন পাইপ ফেটে পরিষ্কার পানি নষ্ট হচ্ছে`;
      case "no_water":
        return `${placeBn} এলাকায় সকাল থেকে কলে এক ফোঁটাও পানি নেই`;
      case "low_pressure":
        return `${placeBn} এলাকায় পানির চাপ খুব কম, কলে পানি ধীরে পড়ছে`;
      case "waterlogging":
        return `বৃষ্টির পর ${placeBn} রাস্তায় ড্রেন বন্ধ হয়ে জলাবদ্ধতা হয়েছে`;
    }
  }
  if (lang === "banglish") {
    switch (issue) {
      case "leak_burst":
        return `${placeEn} e main pipe fete porishkar pani noshto hocche`;
      case "no_water":
        return `${placeEn} e shokal theke bashay kono pani nei, line dry`;
      case "low_pressure":
        return `${placeEn} e panir chap khub kom, shower e matro trickle`;
      case "waterlogging":
        return `${placeEn} rastay drain block hoye jolaboddhota hoyeche`;
    }
  }
  switch (issue) {
    case "leak_burst":
      return `Main WASA pipe burst near ${placeEn}, clean water gushing onto the street`;
    case "no_water":
      return `No water supply since morning near ${placeEn}, taps are completely dry`;
    case "low_pressure":
      return `Very low water pressure near ${placeEn}, barely a thin trickle`;
    case "waterlogging":
      return `Street waterlogging near ${placeEn} due to blocked stormwater drain`;
  }
}

const INTENT_LABEL: Record<string, string> = {
  leak_burst: "Pipe Leak",
  no_water: "No Water",
  low_pressure: "Low Pressure",
  waterlogging: "Waterlogging",
  general: "General",
};

const INTENT_BADGE: Record<string, string> = {
  leak_burst: "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
  no_water: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
  low_pressure: "bg-yellow-50 text-yellow-900 ring-1 ring-yellow-300",
  waterlogging: "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200",
  general: "bg-slate-100 text-slate-600 ring-1 ring-slate-200",
};

const CASE_STATUS_BADGE: Record<string, string> = {
  new: "bg-sky-50 text-sky-700 ring-1 ring-sky-200",
  assigned: "bg-yellow-100 text-yellow-900 ring-1 ring-yellow-300",
  acknowledged: "bg-yellow-100 text-yellow-900 ring-1 ring-yellow-300",
  investigating: "bg-yellow-100 text-yellow-900 ring-1 ring-yellow-300",
  escalated: "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
  closed: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
};

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export const UserPortalView: React.FC<Props> = ({
  operator,
  items,
  geoDmas,
  landmarks,
  criticalSites,
  recentReports,
  readOnly,
  onSubmitReport,
  onInspectInController,
}) => {
  const [selectedIssue, setSelectedIssue] = useState<IssueKey | null>(null);
  const [templateLang, setTemplateLang] = useState<TemplateLang>("bn");
  const [text, setText] = useState("");
  const [isCustomText, setIsCustomText] = useState(false);
  const [dmaHint, setDmaHint] = useState("");
  const [landmark, setLandmark] = useState("");
  const [pinCoords, setPinCoords] = useState<{ lat: number; lon: number } | null>(
    null
  );
  const [showMapPicker, setShowMapPicker] = useState(true);
  const [channel, setChannel] = useState("app");
  const [submitting, setSubmitting] = useState(false);
  const [lastSubmitted, setLastSubmitted] =
    useState<UserReportSubmissionResponse | null>(null);
  const [reportFilter, setReportFilter] = useState<"mine" | "all">("mine");

  // Mini Leaflet Location Picker refs.
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapInstRef = useRef<L.Map | null>(null);
  const pinMarkerRef = useRef<L.Marker | null>(null);

  const dmaById = useMemo(() => {
    const map: Record<
      string,
      { dma_id: string; dma_name: string; lat: number; lon: number }
    > = {};
    for (const f of geoDmas?.features ?? []) {
      const p = f.properties ?? {};
      if (p.dma_id) {
        map[p.dma_id] = {
          dma_id: p.dma_id,
          dma_name: p.name ?? p.dma_id,
          lat: Number(p.centroid_lat ?? 23.78),
          lon: Number(p.centroid_lon ?? 90.39),
        };
      }
    }
    for (const it of items) {
      if (!map[it.dma_id]) {
        map[it.dma_id] = {
          dma_id: it.dma_id,
          dma_name: it.dma_name,
          lat: 23.78,
          lon: 90.39,
        };
      }
    }
    return map;
  }, [geoDmas, items]);

  const dmaLandmarks = useMemo(() => {
    const list: { label: string; lat: number; lon: number; dma_id: string }[] =
      [];
    for (const lm of landmarks) {
      if (!dmaHint || lm.dma_id === dmaHint) {
        list.push({
          label: lm.landmark,
          lat: lm.lat,
          lon: lm.lon,
          dma_id: lm.dma_id,
        });
      }
    }
    for (const site of criticalSites) {
      if (dmaHint && site.dma_id === dmaHint) {
        list.push({
          label: site.name,
          lat: site.lat,
          lon: site.lon,
          dma_id: site.dma_id,
        });
      }
    }
    return list;
  }, [landmarks, criticalSites, dmaHint]);

  const syncTemplateIfActive = (
    nextIssue: IssueKey | null,
    nextLang: TemplateLang,
    nextDmaId: string,
    nextLandmark: string,
    force = false
  ) => {
    if (!nextIssue) return;
    if (isCustomText && !force) return;
    const dmaName = nextDmaId ? dmaById[nextDmaId]?.dma_name ?? nextDmaId : "";
    setText(
      buildDynamicComplaint(nextIssue, nextLang, nextDmaId, dmaName, nextLandmark)
    );
    setIsCustomText(false);
  };

  const handleSelectDma = (nextDmaId: string) => {
    setDmaHint(nextDmaId);
    if (!nextDmaId) {
      setPinCoords(null);
      setLandmark("");
      syncTemplateIfActive(selectedIssue, templateLang, "", "");
      return;
    }
    const matchingLm = landmarks.find((l) => l.dma_id === nextDmaId);
    const nextLm = matchingLm?.landmark ?? dmaById[nextDmaId]?.dma_name ?? "";
    setLandmark(nextLm);
    if (matchingLm) {
      setPinCoords({ lat: matchingLm.lat, lon: matchingLm.lon });
    } else if (dmaById[nextDmaId]) {
      setPinCoords({ lat: dmaById[nextDmaId].lat, lon: dmaById[nextDmaId].lon });
    }
    syncTemplateIfActive(selectedIssue, templateLang, nextDmaId, nextLm);
  };

  const handleSelectLandmarkChip = (chip: {
    label: string;
    lat: number;
    lon: number;
    dma_id: string;
  }) => {
    setDmaHint(chip.dma_id);
    setLandmark(chip.label);
    setPinCoords({ lat: chip.lat, lon: chip.lon });
    syncTemplateIfActive(selectedIssue, templateLang, chip.dma_id, chip.label);
  };

  const handleSelectIssue = (issue: IssueKey) => {
    setSelectedIssue(issue);
    const activeDma = dmaHint || items[0]?.dma_id || "DMA-MDP-007";
    let activeLm = landmark;
    if (!dmaHint) {
      setDmaHint(activeDma);
      const lm = landmarks.find((l) => l.dma_id === activeDma);
      activeLm = lm?.landmark ?? dmaById[activeDma]?.dma_name ?? "";
      setLandmark(activeLm);
      if (lm) setPinCoords({ lat: lm.lat, lon: lm.lon });
    }
    syncTemplateIfActive(issue, templateLang, activeDma, activeLm, true);
  };

  const handleSelectTemplateLang = (lang: TemplateLang) => {
    setTemplateLang(lang);
    if (selectedIssue) {
      syncTemplateIfActive(selectedIssue, lang, dmaHint, landmark, true);
    }
  };

  // Interactive Leaflet Dhaka Pin Picker lifecycle.
  useEffect(() => {
    if (!showMapPicker || !mapElRef.current) return;
    if (mapInstRef.current) {
      mapInstRef.current.invalidateSize();
      return;
    }
    const center: [number, number] = pinCoords
      ? [pinCoords.lat, pinCoords.lon]
      : [23.78, 90.39];

    const map = L.map(mapElRef.current, {
      center,
      zoom: 12,
      zoomControl: true,
      attributionControl: false,
    });

    const maptilerKey: string = (
      geoDmas?.map_config?.maptiler_api_key ||
      (import.meta as any).env?.VITE_MAPTILER_KEY ||
      ""
    ).trim();

    if (maptilerKey) {
      L.tileLayer(
        `https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}@2x.png?key=${encodeURIComponent(
          maptilerKey
        )}`,
        { maxZoom: 19, tileSize: 512, zoomOffset: -1 }
      ).addTo(map);
    } else {
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
      }).addTo(map);
    }

    // Draw DMA zones lightly so citizens can click right inside their neighborhood.
    for (const feat of geoDmas?.features ?? []) {
      if (!feat.geometry) continue;
      const p = feat.properties ?? {};
      L.geoJSON(feat, {
        style: {
          color: "#0284c7",
          weight: 1.5,
          fillColor: "#38bdf8",
          fillOpacity: 0.14,
        },
      })
        .bindTooltip(`${p.name} (${p.dma_id})`, { sticky: true })
        .addTo(map);
    }

    map.on("click", (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      const rounded = {
        lat: Number(lat.toFixed(5)),
        lon: Number(lng.toFixed(5)),
      };
      setPinCoords(rounded);

      // Auto-resolve nearest DMA & landmark from clicked coordinates.
      let bestDma = "";
      let bestDist = Infinity;
      for (const d of Object.values(dmaById)) {
        const dist = haversineKm(rounded.lat, rounded.lon, d.lat, d.lon);
        if (dist < bestDist) {
          bestDist = dist;
          bestDma = d.dma_id;
        }
      }
      if (bestDma) {
        setDmaHint(bestDma);
        const lm = landmarks.find((l) => l.dma_id === bestDma);
        const nextLm = lm?.landmark ?? dmaById[bestDma]?.dma_name ?? "";
        setLandmark(nextLm);
        setSelectedIssue((curIssue) => {
          if (curIssue) {
            const dmaName = dmaById[bestDma]?.dma_name ?? bestDma;
            setText(
              buildDynamicComplaint(
                curIssue,
                templateLang,
                bestDma,
                dmaName,
                nextLm
              )
            );
            setIsCustomText(false);
          }
          return curIssue;
        });
      }
    });

    mapInstRef.current = map;
    return () => {
      map.remove();
      mapInstRef.current = null;
      pinMarkerRef.current = null;
    };
  }, [showMapPicker, geoDmas, dmaById, landmarks, templateLang]);

  // Keep pin marker synced when user selects a DMA or clicks the map.
  useEffect(() => {
    const map = mapInstRef.current;
    if (!map || !pinCoords) return;
    if (pinMarkerRef.current) {
      pinMarkerRef.current.setLatLng([pinCoords.lat, pinCoords.lon]);
    } else {
      const pinIcon = L.divIcon({
        className: "user-pin",
        html: `<div style="position:relative;width:36px;height:36px;display:flex;align-items:center;justify-content:center"><div style="position:absolute;inset:0;border-radius:9999px;background:rgba(253,224,71,0.45);border:1.5px solid #EAB308"></div><div style="position:relative;background:#E11D48;color:#fff;width:20px;height:20px;border-radius:9999px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:10px;border:2px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,0.25)">L</div></div>`,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      });
      pinMarkerRef.current = L.marker([pinCoords.lat, pinCoords.lon], {
        icon: pinIcon,
      }).addTo(map);
    }
    map.panTo([pinCoords.lat, pinCoords.lon], { animate: true });
  }, [pinCoords, showMapPicker]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (trimmed.length < 3 || readOnly) return;
    setSubmitting(true);
    try {
      const res = await onSubmitReport({
        text: trimmed,
        channel,
        landmark: landmark.trim() || null,
        dma_id_hint: dmaHint || null,
        lat: pinCoords?.lat ?? null,
        lon: pinCoords?.lon ?? null,
      });
      setLastSubmitted(res);
      setText("");
      setIsCustomText(false);
      setSelectedIssue(null);
    } finally {
      setSubmitting(false);
    }
  };

  const userPortalReports = recentReports.filter(
    (r) => r.source === "user_portal" || r.submitted_by === operator
  );
  const displayedReports =
    reportFilter === "mine" ? userPortalReports : recentReports;

  const activeAdvisories = items
    .filter((it) => it.priority_score >= 20)
    .slice(0, 3);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left Column: Light-Yellow Guided Citizen Report Form */}
      <div className="space-y-4 lg:col-span-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <MessageSquarePlus className="h-4 w-4 text-yellow-700" />
              Report a Water Problem
            </h2>
            <span className="shrink-0 rounded-full border border-yellow-300 bg-yellow-100 px-2.5 py-0.5 text-[11px] font-semibold text-yellow-900">
              {operator}
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            {/* Issue Type (Light Yellow Active Selection) */}
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-yellow-900">
                  Issue Type
                </span>
                <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5 text-[10px] font-semibold">
                  {(
                    [
                      { id: "bn", label: "বাংলা" },
                      { id: "banglish", label: "Banglish" },
                      { id: "en", label: "EN" },
                    ] as { id: TemplateLang; label: string }[]
                  ).map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => handleSelectTemplateLang(l.id)}
                      className={`rounded px-1.5 py-0.5 transition ${
                        templateLang === l.id
                          ? "bg-white text-yellow-900 shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {ISSUE_OPTIONS.map((opt) => {
                  const active = selectedIssue === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => handleSelectIssue(opt.key)}
                      className={`rounded-xl border px-3 py-2.5 text-left transition ${
                        active
                          ? "border-yellow-400 bg-yellow-50 ring-1 ring-yellow-300"
                          : "border-slate-200 bg-slate-50/70 hover:border-yellow-300 hover:bg-yellow-50/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-semibold ${
                            active ? "text-yellow-900" : "text-slate-800"
                          }`}
                        >
                          {opt.label}
                        </span>
                        {active && (
                          <span className="rounded-full border border-yellow-300 bg-yellow-100 px-2 py-0.5 text-[10px] font-semibold text-yellow-900">
                            Selected
                          </span>
                        )}
                      </div>
                      <div className="font-bengali mt-0.5 text-[11.5px] text-slate-500">
                        {opt.bn}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Location & Interactive Dhaka Mini-Map */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-yellow-900">
                  Location
                </span>
                <button
                  type="button"
                  onClick={() => setShowMapPicker((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-yellow-300 hover:bg-yellow-50 hover:text-yellow-900"
                >
                  <MapIcon className="h-3 w-3" />
                  {showMapPicker ? "Hide Map" : "Show Map"}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    Area / DMA
                  </label>
                  <select
                    aria-label="Area / DMA"
                    value={dmaHint}
                    onChange={(e) => handleSelectDma(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 focus:border-yellow-400 focus:bg-white focus:outline-none"
                  >
                    <option value="">Auto-detect from message</option>
                    {items.map((it) => (
                      <option key={it.dma_id} value={it.dma_id}>
                        {it.dma_name} ({it.dma_id})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    Nearby Landmark
                  </label>
                  <input
                    type="text"
                    aria-label="Nearby Landmark"
                    value={landmark}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLandmark(val);
                      syncTemplateIfActive(selectedIssue, templateLang, dmaHint, val);
                    }}
                    placeholder="Select quick pin or type landmark"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-yellow-400 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {dmaLandmarks.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-400">Quick pins:</span>
                  {dmaLandmarks.slice(0, 6).map((chip, idx) => (
                    <button
                      key={`${chip.dma_id}-${chip.label}-${idx}`}
                      type="button"
                      onClick={() => handleSelectLandmarkChip(chip)}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                        landmark === chip.label && dmaHint === chip.dma_id
                          ? "border-yellow-400 bg-yellow-100 font-semibold text-yellow-900"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:border-yellow-300 hover:bg-yellow-50 hover:text-yellow-900"
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              )}

              {showMapPicker && (
                <div className="relative overflow-hidden rounded-xl border border-sky-200 bg-white">
                  <div
                    ref={mapElRef}
                    className="h-40 w-full cursor-crosshair"
                  />
                  <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-[400] rounded-full border border-slate-200 bg-white/95 px-3 py-1 font-mono text-[10.5px] font-medium text-slate-800 shadow-sm">
                    {landmark || "Dhaka"} · Tap to adjust pin
                  </div>
                </div>
              )}
            </div>

            {/* Description */}
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                Description
              </label>
              <textarea
                rows={3}
                required
                minLength={3}
                maxLength={2000}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setIsCustomText(true);
                }}
                placeholder="Describe the water problem in বাংলা or English..."
                className="font-bengali w-full rounded-lg border border-slate-300 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-yellow-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-yellow-300"
              />
            </div>

            {/* Channel */}
            <div className="grid grid-cols-4 gap-1.5">
              {[
                { id: "app", label: "Mobile App" },
                { id: "call_center", label: "Call Center" },
                { id: "ward_booth", label: "Ward Booth" },
                { id: "social", label: "Social" },
              ].map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setChannel(ch.id)}
                  className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                    channel === ch.id
                      ? "border-yellow-400 bg-yellow-50 font-semibold text-yellow-900"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {ch.label}
                </button>
              ))}
            </div>

            {readOnly && (
              <div className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-800">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                Report submission is temporarily paused in read-only mode.
              </div>
            )}

            <button
              type="submit"
              disabled={readOnly || submitting || text.trim().length < 3}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-yellow-400 bg-yellow-300 px-4 py-2.5 text-xs font-bold text-yellow-950 shadow-sm transition hover:bg-yellow-400 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? "Submitting..." : "Submit Report"}
            </button>
          </form>
        </div>

        {/* Light-Yellow Submission Receipt Card */}
        {lastSubmitted && (
          <div className="rounded-2xl border border-yellow-300 bg-yellow-50 p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-yellow-950">
                <CheckCircle2 className="h-4 w-4 text-yellow-700" />
                Report Logged —{" "}
                <span className="font-mono">{lastSubmitted.report_id}</span>
              </div>
              <span className="rounded-full border border-yellow-300 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-yellow-900">
                {lastSubmitted.submitted_by}
              </span>
            </div>
            <p className="font-bengali mt-2 rounded-lg border border-yellow-200 bg-white px-3 py-2 text-xs text-slate-800">
              “{lastSubmitted.text}”
            </p>
            {lastSubmitted.dma_summary && (
              <div className="mt-2.5 space-y-1.5 text-[11px] text-yellow-950">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span>
                    Area: <strong>{lastSubmitted.dma_summary.dma_name}</strong>
                  </span>
                  <span>
                    Rank: <strong>#{lastSubmitted.dma_summary.rank}</strong>
                  </span>
                </div>
                <p className="font-bengali text-[12.5px] leading-relaxed text-slate-800">
                  {lastSubmitted.dma_summary.bangla_alert}
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={() =>
                onInspectInController(
                  lastSubmitted.nlp?.location?.resolved_dma_id
                )
              }
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-700"
            >
              View in Control Room
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Right Column: My Reports & Area Advisories */}
      <div className="space-y-4 lg:col-span-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <UserCheck className="h-4 w-4 text-yellow-700" />
              My Reports
            </h3>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => setReportFilter("mine")}
                className={`rounded-md px-2.5 py-1 transition ${
                  reportFilter === "mine"
                    ? "bg-yellow-100 font-semibold text-yellow-900 ring-1 ring-yellow-300"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {userPortalReports.length} Active
              </button>
              <button
                type="button"
                onClick={() => setReportFilter("all")}
                className={`rounded-md px-2.5 py-1 transition ${
                  reportFilter === "all"
                    ? "bg-white font-semibold text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                All ({recentReports.length})
              </button>
            </div>
          </div>

          {displayedReports.length === 0 ? (
            <div className="rounded-xl border border-dashed border-yellow-300 bg-yellow-50/50 p-6 text-center text-xs text-slate-600">
              No reports submitted yet. Select an issue type and location on the left to submit a report.
            </div>
          ) : (
            <div className="max-h-[400px] space-y-2.5 overflow-y-auto pr-1">
              {displayedReports.map((r, idx) => {
                const isPortal = r.source === "user_portal";
                return (
                  <div
                    key={r.report_id}
                    className={`rounded-xl border p-3.5 text-xs transition ${
                      isPortal || idx === 0
                        ? "border-yellow-300 bg-yellow-50/80"
                        : "border-slate-200 bg-slate-50/70"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11.5px] font-bold text-slate-900">
                          {r.report_id}
                        </span>
                        {r.intents.map((it) => (
                          <span
                            key={it}
                            className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                              INTENT_BADGE[it] ?? INTENT_BADGE.general
                            }`}
                          >
                            {INTENT_LABEL[it] ?? it}
                          </span>
                        ))}
                      </div>

                      {r.linked_case ? (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                            CASE_STATUS_BADGE[r.linked_case.status] ??
                            CASE_STATUS_BADGE.new
                          }`}
                        >
                          {r.linked_case.owner_crew_id
                            ? `Crew Assigned · ${r.linked_case.owner_crew_id}`
                            : r.linked_case.status}
                        </span>
                      ) : (
                        <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[10.5px] font-semibold text-sky-700">
                          Received
                        </span>
                      )}
                    </div>

                    <p className="font-bengali mt-2 text-[13px] text-slate-800">
                      {r.text}
                    </p>

                    {r.linked_case ? (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold">
                        <span className="rounded-full border border-yellow-300 bg-yellow-100 px-2 py-0.5 text-yellow-900">
                          1. Logged ✓
                        </span>
                        <span className="text-yellow-700">→</span>
                        <span className="rounded-full border border-yellow-300 bg-yellow-100 px-2 py-0.5 text-yellow-900">
                          2. Verified ✓
                        </span>
                        <span className="text-yellow-700">→</span>
                        <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-sky-700">
                          3. Crew Active
                        </span>
                      </div>
                    ) : (
                      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
                        <MapPin className="h-3 w-3 text-yellow-700" />
                        <span>
                          {r.dma_name ?? r.resolved_dma_id ?? "Dhaka"}
                          {r.landmark ? ` · ${r.landmark}` : ""}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Area Advisories (Stacked Full-Width Bangla Cards) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Droplets className="h-4 w-4 text-sky-600" />
              Area Advisories
            </h3>
          </div>
          {activeAdvisories.length === 0 ? (
            <div className="rounded-xl border border-yellow-200 bg-yellow-50/70 p-3 text-xs text-yellow-900">
              All monitored Dhaka areas are operating normally.
            </div>
          ) : (
            <div className="space-y-2.5">
              {activeAdvisories.map((it) => (
                <div
                  key={it.dma_id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      {it.dma_name}
                    </span>
                    <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-sky-700">
                      {it.dma_id}
                    </span>
                  </div>
                  <p className="font-bengali mt-1.5 text-[12.5px] leading-relaxed text-slate-700">
                    {it.explanation.bangla_alert}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
