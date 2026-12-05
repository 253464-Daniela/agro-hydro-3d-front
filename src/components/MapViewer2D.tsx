"use client";

import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";

import { ElevationPointItem } from "@/lib/api";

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
  isDrawing?: boolean;
  draftCoords?: [number, number][];
  onAddVertex?: (coord: [number, number]) => void;
}

export default function MapViewer2D({
  parcels,
  selectedParcelId,
  elevationPoints = [],
  drainageNetwork = null,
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

  isDrawingRef.current = isDrawing;
  onAddVertexRef.current = onAddVertex;
  parcelsRef.current = parcels;
  selectedParcelIdRef.current = selectedParcelId;
  draftCoordsRef.current = draftCoords;
  pointsRef.current = elevationPoints;
  drainageRef.current = drainageNetwork;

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
      style: {
        version: 8,
        sources: {
          osm: {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            attribution: "&copy; OpenStreetMap contributors",
          },
        },
        layers: [
          {
            id: "osm-basemap",
            type: "raster",
            source: "osm",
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
        paint: {
          "line-color": "#06b6d4",
          "line-width": 2.2,
          "line-opacity": 0.9,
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

  return (
    <div className="relative flex-1 w-full h-full min-h-[500px] rounded-xl overflow-hidden border border-slate-800">
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />
      {isDrawing && (
        <div className="absolute top-3 left-3 z-10 rounded-lg bg-amber-500/90 text-slate-950 px-3 py-1.5 text-xs font-semibold shadow-lg">
          Modo dibujo activo: haz clic en el mapa para agregar vértices
        </div>
      )}
    </div>
  );
}
