"use client";

import { useState } from "react";
import { CloudRain, Play, AlertTriangle, Upload } from "lucide-react";
import {
  createRainfallEvent,
  createSimulation,
  fetchRainfallEvents,
  importRainfallFile,
  RainfallEventItem,
  SimulationItem,
} from "@/lib/api";

interface SimulationPanelProps {
  parcelId: string;
  hasDem: boolean;
  activeSimulation: SimulationItem | null;
  onSimulated: (sim: SimulationItem) => void;
}

const LEVEL_COLORS: Record<string, string> = {
  MUY_BAJA: "bg-emerald-700",
  BAJA: "bg-emerald-400",
  MEDIA: "bg-amber-400",
  ALTA: "bg-orange-500",
  MUY_ALTA: "bg-red-600",
};

export default function SimulationPanel({
  parcelId,
  hasDem,
  activeSimulation,
  onSimulated,
}: SimulationPanelProps) {
  const [rainMm, setRainMm] = useState(65);
  const [durationH, setDurationH] = useState(2);
  const [amc, setAmc] = useState<"AMC_I" | "AMC_II" | "AMC_III">("AMC_II");
  const [eventDate, setEventDate] = useState("");
  const [thresholdsStr, setThresholdsStr] = useState("20,40,60,80");
  const [filterYear, setFilterYear] = useState("");
  const [filterMonth, setFilterMonth] = useState("");
  const [filteredEvents, setFilteredEvents] = useState<RainfallEventItem[] | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    if (!hasDem || parcelId.startsWith("demo-")) {
      setError("Genera primero el Modelo 3D (DEM) de una parcela real.");
      return;
    }
    const parsedThresholds = thresholdsStr
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n));
    setRunning(true);
    setError(null);
    try {
      const event = await createRainfallEvent({
        parcel_id: parcelId,
        event_name: `Tormenta ${rainMm}mm / ${durationH}h`,
        total_depth_mm: rainMm,
        duration_hours: durationH,
        antecedent_5d_rain_mm: amc === "AMC_I" ? 10 : amc === "AMC_II" ? 40 : 65,
        started_at: eventDate ? `${eventDate}T12:00:00Z` : undefined,
      });
      const sim = await createSimulation({
        parcel_id: parcelId,
        rainfall_event_id: event.id,
        name: `Simulación ${rainMm}mm (${amc})`,
        amc_condition: amc,
        risk_thresholds: parsedThresholds.length === 4 ? parsedThresholds : undefined,
      });
      onSimulated(sim);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error ejecutando simulación");
    } finally {
      setRunning(false);
    }
  }

  async function handleFilterRainfall() {
    if (parcelId.startsWith("demo-")) return;
    try {
      const list = await fetchRainfallEvents({
        parcel_id: parcelId,
        year: filterYear ? Number(filterYear) : undefined,
        month: filterMonth ? Number(filterMonth) : undefined,
      });
      setFilteredEvents(list);
    } catch {
      setFilteredEvents([]);
    }
  }

  const floodSummary =
    activeSimulation?.risk_summaries.filter((r) => r.risk_type === "INUNDACION") || [];
  const erosionSummary =
    activeSimulation?.risk_summaries.filter((r) => r.risk_type === "EROSION") || [];

  return (
    <div className="pt-3 border-t border-slate-800 space-y-3">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
        <CloudRain className="w-3.5 h-3.5 text-sky-400" />
        Simulación Hidrológica
      </h3>

      <form onSubmit={handleRun} className="space-y-2 text-xs">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] text-slate-400 mb-0.5">Lluvia P (mm)</label>
            <input
              type="number"
              min={1}
              max={1000}
              step={1}
              value={rainMm}
              onChange={(e) => setRainMm(Number(e.target.value))}
              className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-0.5">Duración (h)</label>
            <input
              type="number"
              min={0.25}
              max={72}
              step={0.25}
              value={durationH}
              onChange={(e) => setDurationH(Number(e.target.value))}
              className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] text-slate-400 mb-0.5">Fecha evento (opc.)</label>
            <input
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-0.5">Umbrales riesgo</label>
            <input
              type="text"
              value={thresholdsStr}
              onChange={(e) => setThresholdsStr(e.target.value)}
              placeholder="20,40,60,80"
              className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-slate-100"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] text-slate-400 mb-0.5">Humedad Antecedente (AMC)</label>
          <select
            value={amc}
            onChange={(e) => setAmc(e.target.value as "AMC_I" | "AMC_II" | "AMC_III")}
            className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100"
          >
            <option value="AMC_I">AMC I — Suelo Seco</option>
            <option value="AMC_II">AMC II — Normal</option>
            <option value="AMC_III">AMC III — Húmedo / Saturado</option>
          </select>
        </div>

        {error && (
          <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded px-2 py-1">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={running || !hasDem}
          className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 py-2 text-xs font-semibold text-slate-950 transition"
        >
          <Play className="w-3.5 h-3.5" />
          {running ? "Simulando SCS-CN..." : "Simular Escurrimiento y Riesgo"}
        </button>

        <label className="flex items-center justify-center gap-1.5 rounded border border-slate-700 bg-slate-900 hover:bg-slate-800 py-1.5 text-[11px] text-slate-300 cursor-pointer transition">
          <Upload className="w-3 h-3 text-sky-400" />
          Importar Lluvias (CSV / Excel)
          <input
            type="file"
            accept=".csv,.xlsx"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const res = await importRainfallFile(f, parcelId);
                setError(
                  `Lluvias importadas: ${res.imported_events} (duplicados omitidos: ${res.skipped_duplicates}).`
                );
              } catch (err) {
                setError(err instanceof Error ? err.message : "Error importando lluvias");
              }
            }}
          />
        </label>
      </form>

      <div className="flex items-center gap-1.5 text-[11px]">
        <input
          type="number"
          placeholder="Año"
          value={filterYear}
          onChange={(e) => setFilterYear(e.target.value)}
          className="w-16 rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-slate-200"
        />
        <input
          type="number"
          min={1}
          max={12}
          placeholder="Mes"
          value={filterMonth}
          onChange={(e) => setFilterMonth(e.target.value)}
          className="w-14 rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-slate-200"
        />
        <button
          type="button"
          onClick={handleFilterRainfall}
          className="flex-1 rounded border border-slate-700 bg-slate-900 hover:bg-slate-800 py-1 text-sky-300"
        >
          Consultar lluvias
        </button>
      </div>

      {filteredEvents && (
        <div className="max-h-24 overflow-y-auto rounded border border-slate-800 bg-slate-950 p-1.5 space-y-1 text-[10px]">
          {filteredEvents.length === 0 ? (
            <div className="text-slate-500">Sin eventos para ese filtro.</div>
          ) : (
            filteredEvents.map((ev) => (
              <div key={ev.id} className="flex justify-between text-slate-300">
                <span className="truncate max-w-[140px]">{ev.event_name}</span>
                <span className="font-mono text-sky-300">
                  {ev.total_depth_mm}mm / {ev.duration_hours}h
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {activeSimulation && (
        <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 space-y-2 text-[11px]">
          <div className="text-[10px] font-semibold text-sky-400 uppercase tracking-wide">
            {activeSimulation.origin_tag}
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-slate-300">
            <div>
              Escurrimiento Q:{" "}
              <span className="font-mono text-sky-300">
                {activeSimulation.estimated_runoff_depth_mm} mm
              </span>
            </div>
            <div>
              Infiltración F:{" "}
              <span className="font-mono text-emerald-300">
                {activeSimulation.estimated_infiltration_mm} mm
              </span>
            </div>
            <div>
              Volumen V:{" "}
              <span className="font-mono text-sky-300">
                {activeSimulation.estimated_runoff_volume_m3} m³
              </span>
            </div>
            <div>
              Caudal Pico Qp:{" "}
              <span className="font-mono text-amber-300">
                {activeSimulation.estimated_peak_flow_m3_s !== null
                  ? `${activeSimulation.estimated_peak_flow_m3_s} m³/s`
                  : "N/A"}
              </span>
            </div>
          </div>

          {floodSummary.length > 0 && (
            <div>
              <div className="text-slate-400 mb-1">Riesgo Inundación (TWI/ISI)</div>
              <div className="flex h-2 w-full rounded overflow-hidden bg-slate-800">
                {floodSummary.map((item) => (
                  <div
                    key={item.level}
                    style={{ width: `${item.affected_area_pct}%` }}
                    className={LEVEL_COLORS[item.level] || "bg-slate-600"}
                    title={`${item.level}: ${item.affected_area_pct}%`}
                  />
                ))}
              </div>
            </div>
          )}

          {erosionSummary.length > 0 && (
            <div>
              <div className="text-slate-400 mb-1">Riesgo Erosión (SPI/RUSLE)</div>
              <div className="flex h-2 w-full rounded overflow-hidden bg-slate-800">
                {erosionSummary.map((item) => (
                  <div
                    key={item.level}
                    style={{ width: `${item.affected_area_pct}%` }}
                    className={LEVEL_COLORS[item.level] || "bg-slate-600"}
                    title={`${item.level}: ${item.affected_area_pct}%`}
                  />
                ))}
              </div>
            </div>
          )}

          {activeSimulation.model_warnings.length > 0 && (
            <div className="flex items-start gap-1.5 text-[10px] text-amber-300/90 pt-1">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{activeSimulation.model_warnings[0]}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
