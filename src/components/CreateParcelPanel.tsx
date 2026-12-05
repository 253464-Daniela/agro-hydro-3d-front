"use client";

import { useMemo, useState } from "react";
import { Check, MapPin, Pencil, Trash2 } from "lucide-react";
import { createParcel, ParcelItem } from "@/lib/api";

interface CreateParcelPanelProps {
  isDrawing: boolean;
  onToggleDraw: (active: boolean) => void;
  draftCoords: [number, number][];
  onClearDraft: () => void;
  onCreated: (parcel: ParcelItem) => void;
}

function parseCoordinateLines(raw: string): {
  coords: [number, number][];
  invalidLine: string | null;
} {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const coords: [number, number][] = [];
  for (const line of lines) {
    const parts = line.split(/[,\s;]+/).filter(Boolean);
    if (parts.length < 2) {
      return { coords: [], invalidLine: line };
    }
    const lat = Number(parts[0]);
    const lon = Number(parts[1]);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      return { coords: [], invalidLine: line };
    }
    coords.push([lon, lat]);
  }
  return { coords, invalidLine: null };
}

export default function CreateParcelPanel({
  isDrawing,
  onToggleDraw,
  draftCoords,
  onClearDraft,
  onCreated,
}: CreateParcelPanelProps) {
  const [mode, setMode] = useState<"map" | "coords">("map");
  const [coordsText, setCoordsText] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const parsed = useMemo(() => parseCoordinateLines(coordsText), [coordsText]);
  const activeCoords = mode === "map" ? draftCoords : parsed.coords;

  const canSubmit =
    code.trim().length >= 2 &&
    name.trim().length >= 2 &&
    activeCoords.length >= 3 &&
    (mode === "map" || !parsed.invalidLine);

  function switchMode(nextMode: "map" | "coords") {
    setMode(nextMode);
    setError(null);
    if (nextMode === "coords" && isDrawing) {
      onToggleDraw(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setError(null);
    setSaving(true);
    try {
      const closedRing = [...activeCoords, activeCoords[0]];
      const parcel = await createParcel({
        code: code.trim(),
        name: name.trim(),
        description: description.trim() || undefined,
        boundary_geojson: {
          type: "Polygon",
          coordinates: [closedRing],
        },
      });
      setCode("");
      setName("");
      setDescription("");
      setCoordsText("");
      onClearDraft();
      onToggleDraw(false);
      onCreated(parcel);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear la parcela");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleCreate}
      className="p-3 rounded-lg border border-slate-800 bg-slate-900/60 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-200">Nueva Parcela</span>
        <div className="flex rounded border border-slate-700 bg-slate-950 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => switchMode("map")}
            className={`flex items-center gap-1 px-2 py-0.5 rounded transition ${
              mode === "map"
                ? "bg-sky-500/20 text-sky-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Pencil className="w-3 h-3" />
            Mapa
          </button>
          <button
            type="button"
            onClick={() => switchMode("coords")}
            className={`flex items-center gap-1 px-2 py-0.5 rounded transition ${
              mode === "coords"
                ? "bg-sky-500/20 text-sky-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <MapPin className="w-3 h-3" />
            Coordenadas
          </button>
        </div>
      </div>

      {mode === "map" && (
        <button
          type="button"
          onClick={() => onToggleDraw(!isDrawing)}
          className={`w-full flex items-center justify-center gap-1 px-2 py-1 rounded text-xs font-medium transition ${
            isDrawing
              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
              : "bg-sky-500/15 text-sky-400 border border-sky-500/30 hover:bg-sky-500/25"
          }`}
        >
          <Pencil className="w-3 h-3" />
          {isDrawing ? "Dibujando en mapa..." : "Activar dibujo en mapa"}
        </button>
      )}

      <input
        type="text"
        placeholder="Código (ej. PAR-002)"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
      />
      <input
        type="text"
        placeholder="Nombre de parcela"
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
      />
      <input
        type="text"
        placeholder="Descripción (opcional)"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
      />

      {mode === "coords" ? (
        <div className="space-y-1">
          <textarea
            rows={4}
            placeholder={"lat, lon (un vértice por línea)\n19.4320, -99.1355\n19.4320, -99.1310\n19.4285, -99.1310\n19.4285, -99.1355"}
            value={coordsText}
            onChange={(e) => setCoordsText(e.target.value)}
            className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
          />
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Vértices válidos: {parsed.coords.length} (mín. 3)</span>
            {coordsText && (
              <button
                type="button"
                onClick={() => setCoordsText("")}
                className="text-red-400 hover:text-red-300 flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" /> Limpiar
              </button>
            )}
          </div>
          {parsed.invalidLine && (
            <p className="text-[11px] text-amber-300">
              Línea inválida: <code className="font-mono">{parsed.invalidLine}</code> (usa
              lat, lon)
            </p>
          )}
        </div>
      ) : (
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>Vértices trazados: {draftCoords.length} (mín. 3)</span>
          {draftCoords.length > 0 && (
            <button
              type="button"
              onClick={onClearDraft}
              className="text-red-400 hover:text-red-300 flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3" /> Limpiar
            </button>
          )}
        </div>
      )}

      {error && (
        <p className="text-[11px] text-red-400 bg-red-500/10 border border-red-500/30 rounded px-2 py-1">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={!canSubmit || saving}
        className="w-full flex items-center justify-center gap-1.5 rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 py-1.5 text-xs font-semibold text-slate-950 transition"
      >
        <Check className="w-3.5 h-3.5" />
        {saving ? "Guardando..." : "Guardar Parcela (UTM)"}
      </button>
    </form>
  );
}
