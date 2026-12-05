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
        <div className="rounded-lg border border-slate-800 bg-slate-950 p-2 space-y-1 text-[10px]">
          <div className="font-semibold text-emerald-400">Matriz Diferencial (vs Base)</div>
          {comparison.map((row) => (
            <div key={row.simulation_id} className="flex justify-between border-t border-slate-800/80 pt-1">
              <span className="truncate max-w-[120px] text-slate-300">{row.name}</span>
              <span className="font-mono text-sky-300">
                Q: {row.runoff_depth_mm}mm ({row.delta_runoff_mm >= 0 ? "+" : ""}
                {row.delta_runoff_mm})
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
