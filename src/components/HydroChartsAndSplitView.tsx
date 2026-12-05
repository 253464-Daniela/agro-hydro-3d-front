"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as echarts from "echarts";
import { BarChart3, Columns2 } from "lucide-react";
import { SimulationItem } from "@/lib/api";

interface HydroChartsAndSplitViewProps {
  simulations: SimulationItem[];
  activeSimulation: SimulationItem | null;
}

function EChartBox({ option, height = 240 }: { option: echarts.EChartsOption; height?: number }) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const chart = echarts.init(el, undefined, { renderer: "canvas" });
    chart.setOption(option);

    const rafId = requestAnimationFrame(() => chart.resize());
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(el);
    const onResize = () => chart.resize();
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener("resize", onResize);
      chart.dispose();
    };
  }, [option]);

  return <div ref={ref} style={{ width: "100%", height }} />;
}

function highRiskPct(sim: SimulationItem, type: "INUNDACION" | "EROSION"): number {
  return Number(
    (sim.risk_summaries || [])
      .filter((r) => r.risk_type === type && (r.level === "ALTA" || r.level === "MUY_ALTA"))
      .reduce((acc, r) => acc + r.affected_area_pct, 0)
      .toFixed(1)
  );
}

export default function HydroChartsAndSplitView({
  simulations,
  activeSimulation,
}: HydroChartsAndSplitViewProps) {
  const simList = simulations.length > 0 ? simulations : activeSimulation ? [activeSimulation] : [];
  const primary = activeSimulation || simList[0] || null;

  const [leftId, setLeftId] = useState<string>(simList[0]?.id || "");
  const [rightId, setRightId] = useState<string>(simList[1]?.id || simList[0]?.id || "");

  const leftSim = simList.find((s) => s.id === leftId) || simList[0] || null;
  const rightSim = simList.find((s) => s.id === rightId) || simList[1] || simList[0] || null;

  const hyetographOption = useMemo<echarts.EChartsOption>(() => {
    if (!primary) return {};
    const qMm = Number(primary.estimated_runoff_depth_mm || 0);
    const fMm = Number(primary.estimated_infiltration_mm || 0);
    const totalRain = qMm + fMm;
    const weights = [0.06, 0.14, 0.34, 0.24, 0.14, 0.08];
    const labels = ["t1", "t2", "t3 (pico)", "t4", "t5", "t6"];
    const rainBars = weights.map((w) => Number((totalRain * w).toFixed(2)));
    const runoffBars = weights.map((w) => Number((qMm * w).toFixed(2)));
    const infilBars = weights.map((w) => Number((fMm * w).toFixed(2)));

    return {
      backgroundColor: "transparent",
      tooltip: { trigger: "axis" },
      legend: {
        top: 2,
        data: ["Lluvia (mm)", "Escurrimiento (mm)", "Infiltración (mm)"],
        textStyle: { color: "#cbd5e1", fontSize: 11 },
      },
      grid: { left: 16, right: 18, top: 42, bottom: 16, containLabel: true },
      xAxis: { type: "category", data: labels, axisLabel: { color: "#cbd5e1", fontSize: 11 } },
      yAxis: {
        type: "value",
        name: "Lámina (mm)",
        nameTextStyle: { color: "#94a3b8", fontSize: 11 },
        axisLabel: { color: "#94a3b8", fontSize: 11 },
        splitLine: { lineStyle: { color: "#1e293b" } },
      },
      series: [
        { name: "Lluvia (mm)", type: "bar", data: rainBars, itemStyle: { color: "#38bdf8" } },
        { name: "Escurrimiento (mm)", type: "line", smooth: true, data: runoffBars, itemStyle: { color: "#f59e0b" } },
        { name: "Infiltración (mm)", type: "line", smooth: true, data: infilBars, itemStyle: { color: "#10b981" } },
      ],
    };
  }, [primary]);

  const hydrographOption = useMemo<echarts.EChartsOption>(() => {
    if (!primary) return {};
    const qp = primary.estimated_peak_flow_m3_s ?? 0;
    const tc = primary.time_of_concentration_min ?? 25;
    const tp = Math.max(5, Number((0.6 * tc + 15).toFixed(1)));
    const tb = Number((2.67 * tp).toFixed(1));
    const points = [
      [0, 0],
      [Number((tp * 0.5).toFixed(1)), Number((qp * 0.45).toFixed(3))],
      [tp, Number(qp.toFixed(3))],
      [Number((tp + (tb - tp) * 0.45).toFixed(1)), Number((qp * 0.5).toFixed(3))],
      [tb, 0],
    ];
    return {
      backgroundColor: "transparent",
      tooltip: { trigger: "axis" },
      grid: { left: 16, right: 20, top: 32, bottom: 18, containLabel: true },
      xAxis: {
        type: "value",
        name: "Tiempo (min)",
        nameLocation: "middle",
        nameGap: 24,
        nameTextStyle: { color: "#94a3b8", fontSize: 11 },
        axisLabel: { color: "#94a3b8", fontSize: 11 },
        splitLine: { lineStyle: { color: "#1e293b" } },
      },
      yAxis: {
        type: "value",
        name: "Caudal (m³/s)",
        nameTextStyle: { color: "#94a3b8", fontSize: 11 },
        axisLabel: { color: "#94a3b8", fontSize: 11 },
        splitLine: { lineStyle: { color: "#1e293b" } },
      },
      series: [
        {
          name: "Caudal SCS",
          type: "line",
          smooth: 0.2,
          data: points,
          areaStyle: { color: "rgba(56, 189, 248, 0.22)" },
          lineStyle: { color: "#38bdf8", width: 2.5 },
          itemStyle: { color: "#38bdf8" },
        },
      ],
    };
  }, [primary]);

  const compareOption = useMemo<echarts.EChartsOption>(() => {
    const names = simList.map((s) => s.name);
    return {
      backgroundColor: "transparent",
      tooltip: { trigger: "axis" },
      legend: {
        top: 2,
        data: ["Escurrimiento (mm)", "Infiltración (mm)", "Riesgo Alto Inund. (%)"],
        textStyle: { color: "#cbd5e1", fontSize: 11 },
      },
      grid: { left: 16, right: 18, top: 42, bottom: 16, containLabel: true },
      xAxis: {
        type: "category",
        data: names,
        axisLabel: { color: "#cbd5e1", fontSize: 11, interval: 0, width: 120, overflow: "truncate" },
      },
      yAxis: {
        type: "value",
        axisLabel: { color: "#94a3b8", fontSize: 11 },
        splitLine: { lineStyle: { color: "#1e293b" } },
      },
      series: [
        { name: "Escurrimiento (mm)", type: "bar", data: simList.map((s) => s.estimated_runoff_depth_mm), itemStyle: { color: "#0ea5e9" } },
        { name: "Infiltración (mm)", type: "bar", data: simList.map((s) => s.estimated_infiltration_mm), itemStyle: { color: "#10b981" } },
        { name: "Riesgo Alto Inund. (%)", type: "bar", data: simList.map((s) => highRiskPct(s, "INUNDACION")), itemStyle: { color: "#f97316" } },
      ],
    };
  }, [simList]);

  if (!primary) {
    return (
      <div className="flex-1 flex items-center justify-center rounded-xl border border-slate-800 bg-[#111921] text-sm text-slate-400">
        Ejecuta al menos una simulación hidrológica para visualizar gráficas científicas y comparativa.
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto space-y-4 pr-1">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#111921] p-4 space-y-2">
          <div>
            <div className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-sky-400 shrink-0" />
              <span>Hietograma y Balance Hídrico</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5 break-words">
              Escenario: <span className="text-sky-300">{primary.name}</span> · Escurrimiento{" "}
              <span className="font-mono text-slate-200">{primary.estimated_runoff_depth_mm} mm</span>{" "}
              / Infiltración{" "}
              <span className="font-mono text-emerald-300">{primary.estimated_infiltration_mm} mm</span>
            </p>
          </div>
          <EChartBox option={hyetographOption} height={260} />
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111921] p-4 space-y-2">
          <div>
            <div className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>Hidrograma Triangular SCS</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5 break-words">
              Caudal pico Qp:{" "}
              <span className="font-mono text-cyan-300">{primary.estimated_peak_flow_m3_s ?? 0} m³/s</span>{" "}
              · Tc:{" "}
              <span className="font-mono text-slate-200">{primary.time_of_concentration_min ?? "N/A"} min</span>
            </p>
          </div>
          <EChartBox option={hydrographOption} height={260} />
        </div>
      </div>

      {simList.length >= 2 && (
        <div className="rounded-xl border border-slate-800 bg-[#111921] p-4 space-y-2">
          <div>
            <div className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Comparativa Multi-Escenario</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Contraste de lámina escurrida, infiltración y porcentaje de superficie en riesgo alto de inundación
            </p>
          </div>
          <EChartBox option={compareOption} height={260} />
        </div>
      )}

      {/* Comparador Split-View lado a lado */}
      {leftSim && rightSim && (
        <div className="rounded-xl border border-slate-800 bg-[#111921] p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Columns2 className="w-4 h-4 text-amber-400" />
              Comparador Split-View Lado a Lado
            </div>
            <div className="flex items-center gap-2 text-xs">
              <select
                value={leftSim.id}
                onChange={(e) => setLeftId(e.target.value)}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-200"
              >
                {simList.map((s) => (
                  <option key={s.id} value={s.id}>
                    A: {s.name}
                  </option>
                ))}
              </select>
              <span className="text-slate-500">vs</span>
              <select
                value={rightSim.id}
                onChange={(e) => setRightId(e.target.value)}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-200"
              >
                {simList.map((s) => (
                  <option key={s.id} value={s.id}>
                    B: {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {[
              { tag: "Escenario A", sim: leftSim },
              { tag: "Escenario B", sim: rightSim },
            ].map(({ tag, sim }) => (
              <div key={`${tag}-${sim.id}`} className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-1.5">
                <div className="flex justify-between font-semibold text-sky-300">
                  <span>{tag}: {sim.name}</span>
                  <span className="font-mono text-slate-400">{sim.amc_condition}</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-300">
                  <div>CN Ponderado: <strong className="font-mono">{sim.weighted_cn}</strong></div>
                  <div>Lámina Q: <strong className="font-mono text-sky-300">{sim.estimated_runoff_depth_mm} mm</strong></div>
                  <div>Volumen V: <strong className="font-mono">{sim.estimated_runoff_volume_m3} m³</strong></div>
                  <div>Caudal Qp: <strong className="font-mono">{sim.estimated_peak_flow_m3_s ?? "N/A"} m³/s</strong></div>
                  <div>Inund. Alto+: <strong className="font-mono text-amber-300">{highRiskPct(sim, "INUNDACION")}%</strong></div>
                  <div>Erosión Alto+: <strong className="font-mono text-red-300">{highRiskPct(sim, "EROSION")}%</strong></div>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200 flex flex-wrap gap-4">
            <span>
              Δ Lámina Q (B − A):{" "}
              <strong className="font-mono">
                {(rightSim.estimated_runoff_depth_mm - leftSim.estimated_runoff_depth_mm).toFixed(2)} mm
              </strong>
            </span>
            <span>
              Δ Volumen (B − A):{" "}
              <strong className="font-mono">
                {(rightSim.estimated_runoff_volume_m3 - leftSim.estimated_runoff_volume_m3).toFixed(1)} m³
              </strong>
            </span>
            <span>
              Δ Riesgo Alto Inundación:{" "}
              <strong className="font-mono">
                {(highRiskPct(rightSim, "INUNDACION") - highRiskPct(leftSim, "INUNDACION")).toFixed(1)}%
              </strong>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
