"use client";

import { useState } from "react";
import { FileSpreadsheet, FileText, GitCompare } from "lucide-react";
import {
  compareSimulations,
  ComparisonRowItem,
  downloadSimulationReport,
  SimulationItem,
} from "@/lib/api";

interface CompareAndReportsPanelProps {
  simulations: SimulationItem[];
  activeSimulation: SimulationItem | null;
}

export default function CompareAndReportsPanel({
  simulations,
  activeSimulation,
}: CompareAndReportsPanelProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [comparison, setComparison] = useState<ComparisonRowItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleSim(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleCompare() {
    if (selectedIds.length < 2) return;
    setLoading(true);
    setError(null);
    try {
      const rows = await compareSimulations(selectedIds);
      setComparison(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error comparando escenarios");
    } finally {
      setLoading(false);
    }
  }

  async function handleExport(fmt: "xlsx" | "pdf") {
    if (!activeSimulation) return;
    setError(null);
    try {
      await downloadSimulationReport(activeSimulation.id, fmt);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error descargando reporte");
    }
  }

  if (!activeSimulation && simulations.length === 0) return null;

  return (
    <div className="pt-3 border-t border-slate-800 space-y-2.5 text-xs">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
        <GitCompare className="w-3.5 h-3.5 text-emerald-400" />
        Reportes y Comparador (Fase 4)
      </h3>

      {activeSimulation && (
        <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 space-y-2.5">
          <div className="text-[11px] font-semibold text-slate-200">
            Infografía Hidrológica Rápida
          </div>

          {/* Barra de Balance Hídrico */}
          {(() => {
            const qMm = Number(activeSimulation.estimated_runoff_depth_mm || 0);
            const fMm = Number(activeSimulation.estimated_infiltration_mm || 0);
            const totalRain = Math.max(0.01, qMm + fMm);
            const runoffPct = Math.round((qMm / totalRain) * 100);
            const infiltPct = 100 - runoffPct;
            return (
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] text-slate-300">
                  <span>
                    Escurrimiento:{" "}
                    <strong className="text-sky-300">
                      {qMm} mm ({runoffPct}%)
                    </strong>
                  </span>
                  <span>
                    Infiltración:{" "}
                    <strong className="text-emerald-300">
                      {fMm} mm ({infiltPct}%)
                    </strong>
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-800">
                  <div
                    className="bg-sky-500 h-full"
                    style={{ width: `${runoffPct}%` }}
                    title={`Escurrimiento: ${qMm} mm`}
                  />
                  <div
                    className="bg-emerald-500 h-full"
                    style={{ width: `${infiltPct}%` }}
                    title={`Infiltración: ${fMm} mm`}
                  />
                </div>
              </div>
            );
          })()}

          {/* Semáforo de riesgo (Inundación y Erosión) */}
          {(["INUNDACION", "EROSION"] as const).map((rType) => {
            const items = (activeSimulation.risk_summaries || []).filter(
              (r) => r.risk_type === rType
            );
            if (items.length === 0) return null;
            const colorMap: Record<string, string> = {
              MUY_BAJA: "#0f7347",
              BAJA: "#33cc66",
              MEDIA: "#f2cc26",
              ALTA: "#f2731a",
              MUY_ALTA: "#e02626",
            };
            const labelMap: Record<string, string> = {
              MUY_BAJA: "Muy Bajo",
              BAJA: "Bajo",
              MEDIA: "Medio",
              ALTA: "Alto",
              MUY_ALTA: "Muy Alto",
            };
            const order = ["MUY_BAJA", "BAJA", "MEDIA", "ALTA", "MUY_ALTA"];
            const ordered = order
              .map((lvl) => items.find((i) => i.level === lvl))
              .filter(Boolean);
            return (
              <div key={rType} className="space-y-1">
                <div className="text-[10px] font-medium text-slate-300">
                  {rType === "INUNDACION" ? "Riesgo Inundación" : "Riesgo Erosión"}
                </div>
                <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-800">
                  {ordered.map((it) =>
                    it && it.affected_area_pct > 0 ? (
                      <div
                        key={it.level}
                        style={{
                          width: `${it.affected_area_pct}%`,
                          backgroundColor: colorMap[it.level] || "#64748b",
                        }}
                        title={`${labelMap[it.level]}: ${it.affected_area_pct}% (${it.affected_area_ha} ha)`}
                      />
                    ) : null
                  )}
                </div>
                <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[9px] text-slate-400">
                  {ordered.map((it) =>
                    it && it.affected_area_pct > 0 ? (
                      <span key={it.level} className="inline-flex items-center gap-1">
                        <span
                          className="inline-block w-2 h-2 rounded-sm"
                          style={{ backgroundColor: colorMap[it.level] || "#64748b" }}
                        />
                        {labelMap[it.level]} {it.affected_area_pct}%
                      </span>
                    ) : null
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {activeSimulation && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleExport("pdf")}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 py-1.5 px-2 text-slate-200 transition"
          >
            <FileText className="w-3.5 h-3.5 text-red-400" />
            Reporte PDF
          </button>
          <button
            type="button"
            onClick={() => handleExport("xlsx")}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 py-1.5 px-2 text-slate-200 transition"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            Excel (.xlsx)
          </button>
        </div>
      )}

      {simulations.length >= 2 && (
        <div className="space-y-1.5">
          <div className="text-[11px] text-slate-400">
            Comparar escenarios ({selectedIds.length} seleccionados):
          </div>
          <div className="max-h-28 overflow-y-auto space-y-1">
            {simulations.map((s) => (
              <label
                key={s.id}
                className="flex items-center gap-2 rounded bg-slate-900/60 px-2 py-1 cursor-pointer hover:bg-slate-900"
              >
                <input
                  type="checkbox"
                  checked={selectedIds.includes(s.id)}
                  onChange={() => toggleSim(s.id)}
                  className="accent-emerald-400"
                />
                <span className="truncate text-[11px] text-slate-300">{s.name}</span>
              </label>
            ))}
          </div>

          <button
            type="button"
            disabled={selectedIds.length < 2 || loading}
            onClick={handleCompare}
            className="w-full rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 py-1.5 font-semibold text-slate-950 transition"
          >
            {loading ? "Comparando..." : "Comparar Δ Escenarios"}
          </button>
        </div>
      )}

      {error && (
        <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded px-2 py-1">
          {error}
        </p>
      )}

      {comparison && (
        <div className="rounded-lg border border-slate-800 bg-slate-950 p-2 space-y-2 text-[10px]">
          <div className="font-semibold text-emerald-400">Matriz Diferencial (vs Base)</div>
          {(() => {
            const maxQ = Math.max(1, ...comparison.map((r) => r.runoff_depth_mm));
            return comparison.map((row) => (
              <div key={row.simulation_id} className="space-y-1 border-t border-slate-800/80 pt-1.5">
                <div className="flex justify-between">
                  <span className="truncate max-w-[120px] text-slate-300">{row.name}</span>
                  <span className="font-mono text-sky-300">
                    Q: {row.runoff_depth_mm}mm ({row.delta_runoff_mm >= 0 ? "+" : ""}
                    {row.delta_runoff_mm})
                  </span>
                </div>
                <div className="h-1.5 w-full rounded bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-sky-400"
                    style={{ width: `${Math.min(100, (row.runoff_depth_mm / maxQ) * 100)}%` }}
                  />
                </div>
              </div>
            ));
          })()}
        </div>
      )}
    </div>
  );
}
