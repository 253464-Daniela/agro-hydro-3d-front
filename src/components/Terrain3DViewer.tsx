"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { SimulationGrids, TerrainHeightmapData } from "@/lib/api";

type LayerMode = "elevation" | "slope" | "flow_acc" | "sinks" | "runoff" | "flood" | "erosion";

interface Terrain3DViewerProps {
  heightmap: TerrainHeightmapData;
  simulationGrids?: SimulationGrids | null;
}

function rampColor(t: number, mode: LayerMode): [number, number, number] {
  const clamped = Math.max(0, Math.min(1, t));
  if (mode === "runoff") {
    // Lámina de escurrimiento: gradiente continuo pizarra -> azul -> cian brillante
    if (clamped < 0.5) {
      const k = clamped * 2;
      return [0.14 - 0.08 * k, 0.22 + 0.3 * k, 0.32 + 0.53 * k];
    }
    const k = (clamped - 0.5) * 2;
    return [0.06 + 0.16 * k, 0.52 + 0.38 * k, 0.85 + 0.13 * k];
  }
  if (mode === "flood" || mode === "erosion") {
    // Semáforo de riesgo 5 niveles: verde oscuro -> verde -> amarillo -> naranja -> rojo
    if (clamped < 0.2) return [0.06, 0.45, 0.28];
    if (clamped < 0.4) return [0.2, 0.8, 0.4];
    if (clamped < 0.6) return [0.95, 0.8, 0.15];
    if (clamped < 0.8) return [0.95, 0.45, 0.1];
    return [0.88, 0.15, 0.15];
  }
  if (mode === "flow_acc") {
    // Terreno pizarra oscuro hacia cian/azul brillante en cauces
    if (clamped < 0.25) return [0.16, 0.21, 0.26];
    if (clamped < 0.6) return [0.05, 0.45, 0.72];
    return [0.22, 0.85, 0.98];
  }
  if (mode === "sinks") {
    if (clamped <= 0.01) return [0.2, 0.28, 0.34];
    return [0.55, 0.25, 0.95];
  }
  if (mode === "slope") {
    // Verde -> Amarillo -> Rojo
    if (clamped < 0.5) {
      const k = clamped * 2;
      return [0.15 + 0.8 * k, 0.75 + 0.15 * k, 0.25 * (1 - k)];
    }
    const k = (clamped - 0.5) * 2;
    return [0.95, 0.9 * (1 - k) + 0.2 * k, 0.1];
  }
  // Elevación hipsométrica: azul -> cian -> verde -> amarillo -> rojo
  if (clamped < 0.25) {
    const k = clamped / 0.25;
    return [0.1, 0.3 + 0.5 * k, 0.85];
  }
  if (clamped < 0.5) {
    const k = (clamped - 0.25) / 0.25;
    return [0.1 + 0.15 * k, 0.8, 0.85 - 0.55 * k];
  }
  if (clamped < 0.75) {
    const k = (clamped - 0.5) / 0.25;
    return [0.25 + 0.7 * k, 0.8 + 0.05 * k, 0.3 - 0.2 * k];
  }
  const k = (clamped - 0.75) / 0.25;
  return [0.95, 0.85 - 0.65 * k, 0.1];
}

export default function Terrain3DViewer({
  heightmap,
  simulationGrids,
}: Terrain3DViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [exaggeration, setExaggeration] = useState<number>(2.0);
  const [layerMode, setLayerMode] = useState<LayerMode>("elevation");
  const [showContours, setShowContours] = useState<boolean>(true);
  const [showFlow3D, setShowFlow3D] = useState<boolean>(true);
  const [slopeUnit, setSlopeUnit] = useState<"pct" | "deg">("pct");

  const toSlopeDisplay = (pct: number) =>
    slopeUnit === "pct" ? pct : (Math.atan(pct / 100) * 180) / Math.PI;
  const slopeSuffix = slopeUnit === "pct" ? "%" : "°";

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 520;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0b1116");

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(42, 34, 48);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;

    // Iluminación direccional para hillshading en tiempo real
    const ambient = new THREE.AmbientLight(0xffffff, 0.55);
    scene.add(ambient);
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.15);
    dirLight.position.set(40, 70, 30);
    scene.add(dirLight);

    const { rows, cols, elevations, slopes_pct, flow_acc, sink_depth_m } = heightmap;
    const minZ = heightmap.min_elevation_msnm;
    const spanZ = Math.max(0.5, heightmap.max_elevation_msnm - minZ);

    const planeW = 50;
    const planeH = (50 * rows) / Math.max(1, cols);
    const geometry = new THREE.PlaneGeometry(planeW, planeH, cols - 1, rows - 1);
    geometry.rotateX(-Math.PI / 2);

    const posAttr = geometry.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);

    const maxSlope = Math.max(1, ...slopes_pct.flat());
    const maxFlowRaw = Math.max(1, ...flow_acc.flat());
    const maxFlowLog = Math.max(1, Math.log1p(maxFlowRaw));
    const maxSink = Math.max(0.05, ...sink_depth_m.flat());
    const runoffFlat = simulationGrids ? simulationGrids.runoff_mm.flat() : [0];
    const minRunoff = Math.min(...runoffFlat);
    const maxRunoff = Math.max(...runoffFlat);
    const spanRunoff = maxRunoff - minRunoff;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const zVal = elevations[r][c];
        const normZ = (zVal - minZ) / spanZ;
        // RN-DEM-05: Exageración vertical estrictamente visual en el cliente
        posAttr.setY(idx, normZ * 6.0 * exaggeration);

        let t = normZ;
        if (layerMode === "slope") {
          t = slopes_pct[r][c] / maxSlope;
        } else if (layerMode === "flow_acc") {
          t = Math.log1p(flow_acc[r][c]) / maxFlowLog;
        } else if (layerMode === "sinks") {
          t = sink_depth_m[r][c] / maxSink;
        } else if (layerMode === "runoff" && simulationGrids) {
          t =
            spanRunoff > 1e-4
              ? (simulationGrids.runoff_mm[r][c] - minRunoff) / spanRunoff
              : simulationGrids.runoff_mm[r][c] > 0
                ? 0.6
                : 0;
        } else if (layerMode === "flood" && simulationGrids) {
          t = simulationGrids.flood_isi[r][c] / 100.0;
        } else if (layerMode === "erosion" && simulationGrids) {
          t = simulationGrids.erosion_ies[r][c] / 100.0;
        }

        const [cr, cg, cb] = rampColor(t, layerMode);
        colors[idx * 3] = cr;
        colors[idx * 3 + 1] = cg;
        colors[idx * 3 + 2] = cb;
      }
    }

    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    const terrainMesh = new THREE.Mesh(geometry, material);
    scene.add(terrainMesh);

    // Plano basal de referencia (RF-02.6)
    const gridHelper = new THREE.GridHelper(60, 20, 0x334155, 0x1e293b);
    gridHelper.position.y = -0.5;
    scene.add(gridHelper);

    const extraGeometries: THREE.BufferGeometry[] = [];
    const extraMaterials: THREE.Material[] = [];

    // Curvas de nivel sobre el relieve 3D + proyección en el plano basal (RF-02.6)
    if (showContours && rows >= 2 && cols >= 2) {
      const contourPositions: number[] = [];
      const reliefPositions: number[] = [];
      const levels = 8;
      const basalY = -0.46;
      const toX = (cPos: number) => -planeW / 2 + (cPos / Math.max(1, cols - 1)) * planeW;
      const toZ = (rPos: number) => -planeH / 2 + (rPos / Math.max(1, rows - 1)) * planeH;

      for (let lvl = 1; lvl < levels; lvl++) {
        const iso = minZ + (lvl / levels) * (heightmap.max_elevation_msnm - minZ);
        const reliefY = ((iso - minZ) / spanZ) * 6.0 * exaggeration + 0.05;
        for (let r = 0; r < rows - 1; r++) {
          for (let c = 0; c < cols - 1; c++) {
            const z00 = elevations[r][c];
            const z10 = elevations[r][c + 1];
            const z11 = elevations[r + 1][c + 1];
            const z01 = elevations[r + 1][c];
            const pts: [number, number][] = [];

            const checkEdge = (za: number, zb: number, xa: number, ya: number, xb: number, yb: number) => {
              if ((za < iso && zb >= iso) || (zb < iso && za >= iso)) {
                const f = (iso - za) / (zb - za || 1e-9);
                pts.push([xa + f * (xb - xa), ya + f * (yb - ya)]);
              }
            };
            checkEdge(z00, z10, c, r, c + 1, r);
            checkEdge(z10, z11, c + 1, r, c + 1, r + 1);
            checkEdge(z11, z01, c + 1, r + 1, c, r + 1);
            checkEdge(z01, z00, c, r + 1, c, r);

            if (pts.length >= 2) {
              const xA = toX(pts[0][0]);
              const zA = toZ(pts[0][1]);
              const xB = toX(pts[1][0]);
              const zB = toZ(pts[1][1]);
              reliefPositions.push(xA, reliefY, zA, xB, reliefY, zB);
              contourPositions.push(xA, basalY, zA, xB, basalY, zB);
            }
          }
        }
      }

      if (reliefPositions.length > 0) {
        const reliefGeo = new THREE.BufferGeometry();
        reliefGeo.setAttribute(
          "position",
          new THREE.Float32BufferAttribute(reliefPositions, 3)
        );
        const reliefMat = new THREE.LineBasicMaterial({
          color: 0x0f172a,
          transparent: true,
          opacity: 0.6,
        });
        scene.add(new THREE.LineSegments(reliefGeo, reliefMat));
        extraGeometries.push(reliefGeo);
        extraMaterials.push(reliefMat);
      }

      if (contourPositions.length > 0) {
        const contourGeo = new THREE.BufferGeometry();
        contourGeo.setAttribute(
          "position",
          new THREE.Float32BufferAttribute(contourPositions, 3)
        );
        const contourMat = new THREE.LineBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.25,
        });
        scene.add(new THREE.LineSegments(contourGeo, contourMat));
        extraGeometries.push(contourGeo);
        extraMaterials.push(contourMat);
      }
    }

    // Rutas de flujo D8 superpuestas en 3D con desplazamiento +ε (RF-05.10)
    if (showFlow3D && rows >= 2 && cols >= 2) {
      const flowThreshold = Math.max(2, maxFlowRaw * 0.12);
      const flowPositions: number[] = [];
      const toX = (cPos: number) => -planeW / 2 + (cPos / Math.max(1, cols - 1)) * planeW;
      const toZ = (rPos: number) => -planeH / 2 + (rPos / Math.max(1, rows - 1)) * planeH;
      const toY = (rPos: number, cPos: number) =>
        ((elevations[rPos][cPos] - minZ) / spanZ) * 6.0 * exaggeration + 0.14;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (flow_acc[r][c] < flowThreshold) continue;
          let bestR = r;
          let bestC = c;
          let bestZ = elevations[r][c];
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              if (dr === 0 && dc === 0) continue;
              const nr = r + dr;
              const nc = c + dc;
              if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
                if (elevations[nr][nc] < bestZ) {
                  bestZ = elevations[nr][nc];
                  bestR = nr;
                  bestC = nc;
                }
              }
            }
          }
          if (bestR !== r || bestC !== c) {
            flowPositions.push(
              toX(c),
              toY(r, c),
              toZ(r),
              toX(bestC),
              toY(bestR, bestC),
              toZ(bestR)
            );
          }
        }
      }

      if (flowPositions.length > 0) {
        const flowGeo = new THREE.BufferGeometry();
        flowGeo.setAttribute(
          "position",
          new THREE.Float32BufferAttribute(flowPositions, 3)
        );
        const flowMat = new THREE.LineBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.88,
        });
        scene.add(new THREE.LineSegments(flowGeo, flowMat));
        extraGeometries.push(flowGeo);
        extraMaterials.push(flowMat);
      }
    }

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
      controls.dispose();
      geometry.dispose();
      material.dispose();
      extraGeometries.forEach((g) => g.dispose());
      extraMaterials.forEach((m) => m.dispose());
      renderer.dispose();
    };
  }, [heightmap, simulationGrids, exaggeration, layerMode, showContours, showFlow3D]);

  const maxSlopeVal = Math.max(1, ...heightmap.slopes_pct.flat());
  const maxFlowVal = Math.max(1, ...heightmap.flow_acc.flat());
  const maxSinkVal = Math.max(0.05, ...heightmap.sink_depth_m.flat());
  const runoffFlat = simulationGrids ? simulationGrids.runoff_mm.flat() : [0];
  const minRunoffVal = Math.min(...runoffFlat);
  const maxRunoffVal = Math.max(...runoffFlat);

  const legendInfo: Record<
    LayerMode,
    {
      title: string;
      gradient?: string;
      stops?: Array<{ color: string; label: string }>;
      minLabel: string;
      midLabel: string;
      maxLabel: string;
      meaning: string;
    }
  > = {
    elevation: {
      title: "Elevación (m.s.n.m.)",
      gradient: "linear-gradient(90deg, #1a4dd9, #1accda, #40cc4d, #f2d91a, #f2331a)",
      minLabel: `${heightmap.min_elevation_msnm.toFixed(1)} m`,
      midLabel: `${((heightmap.min_elevation_msnm + heightmap.max_elevation_msnm) / 2).toFixed(1)} m`,
      maxLabel: `${heightmap.max_elevation_msnm.toFixed(1)} m`,
      meaning: "Azul: zona baja/valle · Verde/Amarillo: media · Rojo: parte alta",
    },
    slope: {
      title: `Pendiente del Terreno (${slopeSuffix})`,
      gradient: "linear-gradient(90deg, #26bf40, #f2e61a, #f2331a)",
      minLabel: `0${slopeSuffix}`,
      midLabel: `${(toSlopeDisplay(maxSlopeVal) / 2).toFixed(1)}${slopeSuffix}`,
      maxLabel: `${toSlopeDisplay(maxSlopeVal).toFixed(1)}${slopeSuffix}`,
      meaning: "Verde: plano/suave · Amarillo: moderada · Rojo: ladera escarpada",
    },
    flow_acc: {
      title: "Acumulación de Flujo (D8)",
      gradient: "linear-gradient(90deg, #293642, #0d73b8, #38d9fa)",
      minLabel: "1 celda",
      midLabel: "Escurrimiento",
      maxLabel: `${maxFlowVal} celdas`,
      meaning: "Oscuro: divisoria · Azul: flujo difuso · Cian: cauce principal",
    },
    sinks: {
      title: "Depresiones / Sumideros",
      stops: [
        { color: "#334757", label: "Sin depresión (0 m)" },
        { color: "#8c40f2", label: `Estancamiento (≤ ${maxSinkVal.toFixed(2)} m)` },
      ],
      minLabel: "0 m",
      midLabel: "",
      maxLabel: `${maxSinkVal.toFixed(2)} m`,
      meaning: "Morado indica hondonadas donde el agua tiende a acumularse",
    },
    runoff: {
      title: "Escurrimiento SCS-CN (mm)",
      gradient: "linear-gradient(90deg, #243852, #0f85d9, #38ebfa)",
      minLabel: `${minRunoffVal.toFixed(1)} mm`,
      midLabel: `${((minRunoffVal + maxRunoffVal) / 2).toFixed(1)} mm`,
      maxLabel: `${maxRunoffVal.toFixed(1)} mm`,
      meaning: "Azul oscuro: menor lámina · Cian brillante: mayor lámina escurrida",
    },
    flood: {
      title: "Riesgo de Inundación (TWI / ISI)",
      stops: [
        { color: "#0f7347", label: "Muy Bajo" },
        { color: "#33cc66", label: "Bajo" },
        { color: "#f2cc26", label: "Medio" },
        { color: "#f2731a", label: "Alto" },
        { color: "#e02626", label: "Muy Alto" },
      ],
      minLabel: "0",
      midLabel: "50",
      maxLabel: "100",
      meaning: "Semáforo de susceptibilidad por acumulación hídrica topográfica",
    },
    erosion: {
      title: "Riesgo de Erosión (SPI / RUSLE)",
      stops: [
        { color: "#0f7347", label: "Muy Bajo" },
        { color: "#33cc66", label: "Bajo" },
        { color: "#f2cc26", label: "Medio" },
        { color: "#f2731a", label: "Alto" },
        { color: "#e02626", label: "Muy Alto" },
      ],
      minLabel: "0",
      midLabel: "50",
      maxLabel: "100",
      meaning: "Semáforo de pérdida potencial de suelo por arrastre superficial",
    },
  };

  const activeLegend = legendInfo[layerMode];

  return (
    <div className="relative w-full h-full min-h-[520px] rounded-xl overflow-hidden border border-slate-800 bg-[#0b1116]">
      <div ref={mountRef} className="w-full h-full" />

      {/* Controles del Visor 3D */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-3 rounded-lg border border-slate-800 bg-[#111921]/90 backdrop-blur px-3 py-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-slate-400">Capa:</span>
          <select
            value={layerMode}
            onChange={(e) => setLayerMode(e.target.value as LayerMode)}
            className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100 focus:outline-none"
          >
            <option value="elevation">Elevación (m.s.n.m.)</option>
            <option value="slope">Pendiente (%)</option>
            <option value="flow_acc">Acumulación de Flujo (D8)</option>
            <option value="sinks">Depresiones / Sumideros</option>
            {simulationGrids && (
              <>
                <option value="runoff">Escurrimiento SCS-CN (mm)</option>
                <option value="flood">Riesgo Inundación (TWI/ISI)</option>
                <option value="erosion">Riesgo Erosión (SPI/RUSLE)</option>
              </>
            )}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-slate-400">Exageración Z:</span>
          <input
            type="range"
            min={1}
            max={5}
            step={0.5}
            value={exaggeration}
            onChange={(e) => setExaggeration(Number(e.target.value))}
            className="w-24 accent-sky-400"
          />
          <span className="font-mono text-sky-400">{exaggeration.toFixed(1)}x</span>
        </div>

        <button
          type="button"
          onClick={() => setShowContours((v) => !v)}
          className={`px-2 py-1 rounded border text-[11px] transition ${
            showContours
              ? "border-sky-500/50 bg-sky-500/20 text-sky-300"
              : "border-slate-700 bg-slate-900 text-slate-400"
          }`}
        >
          Curvas
        </button>
        <button
          type="button"
          onClick={() => setShowFlow3D((v) => !v)}
          className={`px-2 py-1 rounded border text-[11px] transition ${
            showFlow3D
              ? "border-cyan-500/50 bg-cyan-500/20 text-cyan-300"
              : "border-slate-700 bg-slate-900 text-slate-400"
          }`}
        >
          Flujo 3D
        </button>
        {layerMode === "slope" && (
          <button
            type="button"
            onClick={() => setSlopeUnit((u) => (u === "pct" ? "deg" : "pct"))}
            className="px-2 py-1 rounded border border-amber-500/50 bg-amber-500/15 text-amber-300 text-[11px]"
            title="Alternar pendiente entre porcentaje (%) y grados (°)"
          >
            Unidad: {slopeSuffix}
          </button>
        )}
      </div>

      {/* Leyenda de cotas */}
      <div className="absolute bottom-3 left-3 z-10 rounded-lg border border-slate-800 bg-[#111921]/90 backdrop-blur px-3 py-2 text-[11px] text-slate-300 space-y-0.5">
        <div>
          Cota: <span className="font-mono text-sky-400">{heightmap.min_elevation_msnm}</span> –{" "}
          <span className="font-mono text-amber-400">{heightmap.max_elevation_msnm}</span> m.s.n.m.
        </div>
        <div>
          Pendiente media:{" "}
          <span className="font-mono">
            {toSlopeDisplay(heightmap.mean_slope_pct).toFixed(1)}
            {slopeSuffix}
          </span>{" "}
          | Grilla:{" "}
          <span className="font-mono">
            {heightmap.cols}x{heightmap.rows}
          </span>{" "}
          ({heightmap.cell_size_m} m)
        </div>
      </div>

      {/* Barra dinámica de significado de colores */}
      <div className="absolute bottom-3 right-3 z-10 w-64 rounded-lg border border-slate-800 bg-[#111921]/90 backdrop-blur px-3 py-2 text-[11px] text-slate-200 space-y-1.5">
        <div className="font-semibold text-slate-100">{activeLegend.title}</div>
        {activeLegend.gradient ? (
          <>
            <div
              className="h-2.5 w-full rounded border border-slate-700"
              style={{ background: activeLegend.gradient }}
            />
            <div className="flex justify-between font-mono text-[10px] text-slate-300">
              <span>{activeLegend.minLabel}</span>
              <span>{activeLegend.midLabel}</span>
              <span>{activeLegend.maxLabel}</span>
            </div>
          </>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {activeLegend.stops?.map((s) => (
              <span key={s.label} className="inline-flex items-center gap-1 text-[10px]">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-sm border border-slate-700"
                  style={{ backgroundColor: s.color }}
                />
                {s.label}
              </span>
            ))}
          </div>
        )}
        <div className="text-[10px] text-slate-400 leading-snug">{activeLegend.meaning}</div>
      </div>
    </div>
  );
}
