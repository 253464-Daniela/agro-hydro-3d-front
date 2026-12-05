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
    // Lámina de escurrimiento: pizarra -> azul -> cian brillante
    if (clamped < 0.35) return [0.14, 0.22, 0.32];
    if (clamped < 0.7) return [0.06, 0.52, 0.85];
    return [0.22, 0.9, 0.98];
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
    const maxFlowLog = Math.max(1, Math.log1p(Math.max(1, ...flow_acc.flat())));
    const maxSink = Math.max(0.05, ...sink_depth_m.flat());
    const maxRunoff = simulationGrids
      ? Math.max(0.1, ...simulationGrids.runoff_mm.flat())
      : 1;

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
          t = simulationGrids.runoff_mm[r][c] / maxRunoff;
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
      renderer.dispose();
    };
  }, [heightmap, simulationGrids, exaggeration, layerMode]);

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
      </div>

      {/* Leyenda de cotas */}
      <div className="absolute bottom-3 left-3 z-10 rounded-lg border border-slate-800 bg-[#111921]/90 backdrop-blur px-3 py-2 text-[11px] text-slate-300 space-y-0.5">
        <div>
          Cota: <span className="font-mono text-sky-400">{heightmap.min_elevation_msnm}</span> –{" "}
          <span className="font-mono text-amber-400">{heightmap.max_elevation_msnm}</span> m.s.n.m.
        </div>
        <div>
          Pendiente media: <span className="font-mono">{heightmap.mean_slope_pct}%</span> | Grilla:{" "}
          <span className="font-mono">
            {heightmap.cols}x{heightmap.rows}
          </span>{" "}
          ({heightmap.cell_size_m} m)
        </div>
      </div>
    </div>
  );
}
