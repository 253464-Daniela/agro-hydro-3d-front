"use client";

import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import { Camera, Compass } from "lucide-react";

import { ElevationPointItem, SimulationGrids, TerrainHeightmapData } from "@/lib/api";

export interface ParcelFeature {
  id: string;
  code: string;
  name: string;
  area_ha: number;
  utm_epsg: number;
  boundary_geojson: GeoJSON.Polygon;
}

interface MapViewer2DProps {
  parcels: ParcelFeature[];
  selectedParcelId?: string | null;
  elevationPoints?: ElevationPointItem[];
  drainageNetwork?: GeoJSON.FeatureCollection | null;
  heightmap?: TerrainHeightmapData | null;
  simulationGrids?: SimulationGrids | null;
  isDrawing?: boolean;
  draftCoords?: [number, number][];
  onAddVertex?: (coord: [number, number]) => void;
}

type BasemapMode = "osm" | "satellite" | "topo";

export default function MapViewer2D({
  parcels,
  selectedParcelId,
  elevationPoints = [],
  drainageNetwork = null,
  heightmap = null,
  simulationGrids = null,
  isDrawing = false,
  draftCoords = [],
  onAddVertex,
}: MapViewer2DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const isDrawingRef = useRef(isDrawing);
  const onAddVertexRef = useRef(onAddVertex);
  const parcelsRef = useRef(parcels);
  const selectedParcelIdRef = useRef(selectedParcelId);
  const draftCoordsRef = useRef(draftCoords);
  const pointsRef = useRef(elevationPoints);
  const drainageRef = useRef(drainageNetwork);
  const heightmapRef = useRef(heightmap);
  const simGridsRef = useRef(simulationGrids);

  const [basemap, setBasemap] = useState<BasemapMode>("osm");
  const [overlayOpacity, setOverlayOpacity] = useState<number>(0.85);
  const [cursorInfo, setCursorInfo] = useState<{
    lat: number;
    lon: number;
    elev?: number;
    slope?: number;
    runoff?: number;
    flood?: number;
    erosion?: number;
  } | null>(null);

  isDrawingRef.current = isDrawing;
  onAddVertexRef.current = onAddVertex;
  parcelsRef.current = parcels;
  selectedParcelIdRef.current = selectedParcelId;
  draftCoordsRef.current = draftCoords;
  pointsRef.current = elevationPoints;
  drainageRef.current = drainageNetwork;
  heightmapRef.current = heightmap;
  simGridsRef.current = simulationGrids;

  function syncDrainageOnMap(map: maplibregl.Map) {
    const source = map.getSource("drainage-source") as maplibregl.GeoJSONSource | undefined;
    if (!source) return;
    source.setData(drainageRef.current || { type: "FeatureCollection", features: [] });
  }

  function syncPointsOnMap(map: maplibregl.Map) {
    const source = map.getSource("gps-points-source") as maplibregl.GeoJSONSource | undefined;
    if (!source) return;
    const features: GeoJSON.Feature[] = pointsRef.current.map((pt) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [pt.lon, pt.lat] },
      properties: { elevation_msnm: pt.elevation_msnm, source: pt.source },
    }));
    source.setData({ type: "FeatureCollection", features });
  }

  function syncParcelsOnMap(map: maplibregl.Map) {
    const source = map.getSource("parcels-source") as maplibregl.GeoJSONSource | undefined;
    if (!source) return;

    const currentParcels = parcelsRef.current;
    const currentSelectedId = selectedParcelIdRef.current;

    const features: GeoJSON.Feature[] = currentParcels.map((p) => ({
      type: "Feature",
      geometry: p.boundary_geojson,
      properties: {
        id: p.id,
        code: p.code,
        name: p.name,
        selected: p.id === currentSelectedId,
      },
    }));

    source.setData({ type: "FeatureCollection", features });

    const selected = currentParcels.find((p) => p.id === currentSelectedId);
    if (selected && selected.boundary_geojson.coordinates[0]?.length > 0) {
      const coords = selected.boundary_geojson.coordinates[0];
      const bounds = coords.reduce(
        (b, c) => b.extend([c[0], c[1]]),
        new maplibregl.LngLatBounds(
          [coords[0][0], coords[0][1]],
          [coords[0][0], coords[0][1]]
        )
      );
      map.fitBounds(bounds, { padding: 60, maxZoom: 17, duration: 500 });
    }
  }

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      preserveDrawingBuffer: true,
      style: {
        version: 8,
        sources: {
          osm: {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            attribution: "&copy; OpenStreetMap contributors",
          },
          satellite: {
            type: "raster",
            tiles: [
              "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
            attribution: "&copy; Esri World Imagery",
          },
          topo: {
            type: "raster",
            tiles: ["https://tile.opentopomap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            maxzoom: 17,
            attribution: "&copy; OpenTopoMap",
          },
        },
        layers: [
          {
            id: "osm-basemap",
            type: "raster",
            source: "osm",
            layout: { visibility: "visible" },
          },
          {
            id: "satellite-basemap",
            type: "raster",
            source: "satellite",
            layout: { visibility: "none" },
          },
          {
            id: "topo-basemap",
            type: "raster",
            source: "topo",
            layout: { visibility: "none" },
          },
        ],
      },
      center: [-99.1345, 19.4325],
      zoom: 14,
    });

    map.addControl(new maplibregl.NavigationControl(), "top-right");
    map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-right");

    const initLayers = () => {
      if (map.getSource("parcels-source")) return;

      map.addSource("parcels-source", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: "parcels-fill",
        type: "fill",
        source: "parcels-source",
        paint: {
          "fill-color": [
            "case",
            ["boolean", ["get", "selected"], false],
            "#0ea5e9",
            "#22c55e",
          ],
          "fill-opacity": 0.28,
        },
      });

      map.addLayer({
        id: "parcels-outline",
        type: "line",
        source: "parcels-source",
        paint: {
          "line-color": [
            "case",
            ["boolean", ["get", "selected"], false],
            "#38bdf8",
            "#4ade80",
          ],
          "line-width": 2.5,
        },
      });

      // Capa de dibujo interactivo de polígono
      map.addSource("draft-source", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: "draft-fill",
        type: "fill",
        source: "draft-source",
        filter: ["==", "$type", "Polygon"],
        paint: {
          "fill-color": "#f59e0b",
          "fill-opacity": 0.25,
        },
      });

      map.addLayer({
        id: "draft-line",
        type: "line",
        source: "draft-source",
        paint: {
          "line-color": "#fbbf24",
          "line-width": 2,
          "line-dasharray": [2, 2],
        },
      });

      map.addLayer({
        id: "draft-points",
        type: "circle",
        source: "draft-source",
        filter: ["==", "$type", "Point"],
        paint: {
          "circle-radius": 5,
          "circle-color": "#fbbf24",
          "circle-stroke-width": 1.5,
          "circle-stroke-color": "#0b1116",
        },
      });

      map.addSource("gps-points-source", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: "gps-points-layer",
        type: "circle",
        source: "gps-points-source",
        paint: {
          "circle-radius": 4,
          "circle-color": "#38bdf8",
          "circle-stroke-width": 1.2,
          "circle-stroke-color": "#ffffff",
        },
      });

      map.addSource("drainage-source", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: "drainage-lines",
        type: "line",
        source: "drainage-source",
        filter: ["==", "$type", "LineString"],
        paint: {
          "line-color": "#06b6d4",
          "line-width": 2.2,
          "line-opacity": 0.9,
        },
      });

      map.addLayer({
        id: "pour-points-layer",
        type: "circle",
        source: "drainage-source",
        filter: ["==", ["get", "feature_type"], "pour_point"],
        paint: {
          "circle-radius": 6,
          "circle-color": "#f59e0b",
          "circle-stroke-width": 2,
          "circle-stroke-color": "#ffffff",
        },
      });

      syncParcelsOnMap(map);
      syncPointsOnMap(map);
      syncDrainageOnMap(map);
      map.resize();
    };

    map.on("style.load", initLayers);
    map.on("load", initLayers);

    map.on("click", (e) => {
      if (isDrawingRef.current && onAddVertexRef.current) {
        onAddVertexRef.current([
          Number(e.lngLat.lng.toFixed(6)),
          Number(e.lngLat.lat.toFixed(6)),
        ]);
      }
    });

    map.on("mousemove", (e) => {
      const lon = e.lngLat.lng;
      const lat = e.lngLat.lat;
      const sel = parcelsRef.current.find((p) => p.id === selectedParcelIdRef.current);
      const hm = heightmapRef.current;
      const sg = simGridsRef.current;
      let extra: Partial<NonNullable<typeof cursorInfo>> = {};

      if (sel && hm && sel.boundary_geojson.coordinates[0]?.length > 0) {
        const ring = sel.boundary_geojson.coordinates[0];
        let minLon = Infinity,
          maxLon = -Infinity,
          minLat = Infinity,
          maxLat = -Infinity;
        for (const [x, y] of ring) {
          if (x < minLon) minLon = x;
          if (x > maxLon) maxLon = x;
          if (y < minLat) minLat = y;
          if (y > maxLat) maxLat = y;
        }
        if (lon >= minLon && lon <= maxLon && lat >= minLat && lat <= maxLat) {
          const u = (lon - minLon) / Math.max(1e-9, maxLon - minLon);
          const v = (maxLat - lat) / Math.max(1e-9, maxLat - minLat);
          const r = Math.min(hm.rows - 1, Math.max(0, Math.round(v * (hm.rows - 1))));
          const c = Math.min(hm.cols - 1, Math.max(0, Math.round(u * (hm.cols - 1))));
          extra = {
            elev: hm.elevations[r]?.[c],
            slope: hm.slopes_pct[r]?.[c],
            runoff: sg?.runoff_mm[r]?.[c],
            flood: sg?.flood_isi[r]?.[c],
            erosion: sg?.erosion_ies[r]?.[c],
          };
        }
      }
      setCursorInfo({ lat, lon, ...extra });
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = isDrawing ? "crosshair" : "";
  }, [isDrawing]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource("parcels-source")) return;
    syncParcelsOnMap(map);
  }, [parcels, selectedParcelId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource("gps-points-source")) return;
    syncPointsOnMap(map);
  }, [elevationPoints]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource("drainage-source")) return;
    syncDrainageOnMap(map);
  }, [drainageNetwork]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const source = map.getSource("draft-source") as maplibregl.GeoJSONSource | undefined;
    if (!source) return;

    const features: GeoJSON.Feature[] = draftCoords.map((coord) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: coord },
      properties: {},
    }));

    if (draftCoords.length === 2) {
      features.push({
        type: "Feature",
        geometry: { type: "LineString", coordinates: draftCoords },
        properties: {},
      });
    } else if (draftCoords.length >= 3) {
      features.push({
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [[...draftCoords, draftCoords[0]]],
        },
        properties: {},
      });
    }

    source.setData({ type: "FeatureCollection", features });
  }, [draftCoords]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    (["osm", "satellite", "topo"] as BasemapMode[]).forEach((mode) => {
      const layerId = `${mode}-basemap`;
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, "visibility", basemap === mode ? "visible" : "none");
      }
    });
  }, [basemap]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    if (map.getLayer("drainage-lines")) {
      map.setPaintProperty("drainage-lines", "line-opacity", overlayOpacity);
    }
    if (map.getLayer("parcels-fill")) {
      map.setPaintProperty("parcels-fill", "fill-opacity", Math.min(0.45, overlayOpacity * 0.35));
    }
  }, [overlayOpacity]);

  function handleExportCartoPng() {
    const map = mapRef.current;
    if (!map) return;
    const srcCanvas = map.getCanvas();
    const out = document.createElement("canvas");
    out.width = srcCanvas.width;
    out.height = srcCanvas.height;
    const ctx = out.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(srcCanvas, 0, 0);

    // Banda superior cartográfica
    const sel = parcels.find((p) => p.id === selectedParcelId);
    ctx.fillStyle = "rgba(11, 17, 22, 0.85)";
    ctx.fillRect(16, 16, 440, 62);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText(
      sel ? `AgroHydro 3D — ${sel.code}: ${sel.name}` : "AgroHydro 3D — Lámina Cartográfica",
      28,
      40
    );
    ctx.fillStyle = "#38bdf8";
    ctx.font = "12px monospace";
    const c = map.getCenter();
    ctx.fillText(
      `Centro: ${c.lat.toFixed(5)}, ${c.lng.toFixed(5)} | RESULTADO ESTIMADO (RN-TRA-01)`,
      28,
      62
    );

    // Norte geográfico
    const nx = out.width - 46;
    const ny = 48;
    ctx.fillStyle = "rgba(11, 17, 22, 0.85)";
    ctx.beginPath();
    ctx.arc(nx, ny, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("N", nx, ny - 4);
    ctx.fillText("▲", nx, ny + 14);

    const link = document.createElement("a");
    link.download = `lamina_cartografica_${sel?.code || "parcela"}.png`;
    link.href = out.toDataURL("image/png");
    link.click();
  }

  return (
    <div className="relative flex-1 w-full h-full min-h-[500px] rounded-xl overflow-hidden border border-slate-800">
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />

      {/* Controles de capa base, opacidad y exportación cartográfica (RF-07.8, RF-07.10) */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-[#111921]/90 backdrop-blur px-2.5 py-1.5 text-[11px] text-slate-200">
        <div className="flex rounded border border-slate-700 bg-slate-950 p-0.5">
          {(
            [
              ["osm", "Mapa"],
              ["satellite", "Satelital"],
              ["topo", "Topo"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setBasemap(id)}
              className={`px-2 py-0.5 rounded transition ${
                basemap === id
                  ? "bg-sky-500/25 text-sky-300 font-medium"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-1.5 text-slate-300">
          <span>Opacidad:</span>
          <input
            type="range"
            min={0.15}
            max={1}
            step={0.05}
            value={overlayOpacity}
            onChange={(e) => setOverlayOpacity(Number(e.target.value))}
            className="w-16 accent-sky-400"
          />
        </label>

        <button
          type="button"
          onClick={handleExportCartoPng}
          className="flex items-center gap-1 rounded bg-slate-800 hover:bg-slate-700 px-2 py-1 text-sky-300 transition"
          title="Exportar lámina cartográfica PNG con norte y sello de trazabilidad"
        >
          <Camera className="w-3.5 h-3.5" />
          Lámina PNG
        </button>
      </div>

      {/* Norte geográfico visual */}
      <div className="absolute top-28 right-3 z-10 flex flex-col items-center rounded-lg border border-slate-800 bg-[#111921]/85 px-2 py-1 text-[10px] font-bold text-slate-200">
        <Compass className="w-3.5 h-3.5 text-sky-400" />
        <span>N</span>
      </div>

      {/* Inspector de coordenadas y valores bajo el cursor (RF-07.5) */}
      {cursorInfo && (
        <div className="absolute bottom-3 left-3 z-10 rounded-lg border border-slate-800 bg-[#111921]/90 backdrop-blur px-3 py-1.5 text-[11px] text-slate-200 space-y-0.5">
          <div className="font-mono text-sky-300">
            {cursorInfo.lat.toFixed(5)}, {cursorInfo.lon.toFixed(5)}
          </div>
          {cursorInfo.elev !== undefined && (
            <div className="text-[10px] text-slate-300">
              Cota: <span className="font-mono">{cursorInfo.elev.toFixed(1)} m</span> · Pend:{" "}
              <span className="font-mono">{cursorInfo.slope?.toFixed(1)}%</span>
              {cursorInfo.runoff !== undefined && (
                <>
                  {" "}
                  · Q: <span className="font-mono text-sky-300">{cursorInfo.runoff} mm</span>
                </>
              )}
              {cursorInfo.flood !== undefined && (
                <>
                  {" "}
                  · ISI: <span className="font-mono text-amber-300">{cursorInfo.flood}</span>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {isDrawing && (
        <div className="absolute top-14 left-3 z-10 rounded-lg bg-amber-500/90 text-slate-950 px-3 py-1.5 text-xs font-semibold shadow-lg">
          Modo dibujo activo: haz clic en el mapa para agregar vértices
        </div>
      )}
    </div>
  );
}
