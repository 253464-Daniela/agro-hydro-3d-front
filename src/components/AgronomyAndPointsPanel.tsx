"use client";

import { useState } from "react";
import { History, Sprout, Upload } from "lucide-react";
import {
  importElevationPointsFile,
  importManualElevationPoints,
  LandUnitZoneItem,
  ParcelSnapshotItem,
  updateLandUnits,
} from "@/lib/api";

interface AgronomyAndPointsPanelProps {
  parcelId: string;
  pointsCount: number;
  landUnits: LandUnitZoneItem[];
  snapshots: ParcelSnapshotItem[];
  onPointsImported: () => void;
  onLandUnitsSaved: () => void;
}

export default function AgronomyAndPointsPanel({
  parcelId,
  pointsCount,
  landUnits,
  snapshots,
  onPointsImported,
  onLandUnitsSaved,
}: AgronomyAndPointsPanelProps) {
  const current = landUnits[0];
  const [openSection, setOpenSection] = useState<"none" | "points" | "agro">("none");

  const [period, setPeriod] = useState("Primavera-Verano 2026");
  const [soilName, setSoilName] = useState(current?.soil_type_name || "Franco Agrícola");
  const [texture, setTexture] = useState(current?.texture || "FRANCO");
  const [hsg, setHsg] = useState<"A" | "B" | "C" | "D">(current?.hydrologic_group || "B");
  const [infiltration, setInfiltration] = useState(current?.infiltration_rate_mm_h || 5.2);
  const [landUse, setLandUse] = useState(current?.land_use_type || "CULTIVO_HILERA");
  const [cropName, setCropName] = useState(current?.crop_name || "Maíz");
  const [coverPct, setCoverPct] = useState(current?.vegetal_cover_pct || 70);
  const [practice, setPractice] = useState(current?.practice || "CONTORNO");
  const [condition, setCondition] = useState<"BUENA" | "MALA">(
    current?.hydrologic_condition || "BUENA"
  );
  const [rationalC, setRationalC] = useState(current?.rational_c_coeff || 0.42);

  const [manualLat, setManualLat] = useState("");
  const [manualLon, setManualLon] = useState("");
  const [manualElev, setManualElev] = useState("");

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!parcelId || parcelId.startsWith("demo-")) return null;

  async function handleManualPointSubmit(e: React.FormEvent) {
    e.preventDefault();
    const lat = Number(manualLat);
    const lon = Number(manualLon);
    const elevation_msnm = Number(manualElev);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      !Number.isFinite(elevation_msnm) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      setStatusMsg("Coordenadas inválidas (lat [-90,90], lon [-180,180], cota numérica).");
      return;
    }
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await importManualElevationPoints(parcelId, [{ lat, lon, elevation_msnm }]);
      setStatusMsg(`Punto GPS agregado (${res.imported_points} pt).`);
      setManualLat("");
      setManualLon("");
      setManualElev("");
      onPointsImported();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Error agregando punto manual");
    } finally {
      setSaving(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await importElevationPointsFile(parcelId, file);
      const detail = res.errors && res.errors.length > 0 ? ` (${res.errors[0]})` : "";
      setStatusMsg(
        `Importados: ${res.imported_points} pts (rechazados: ${res.rejected_rows})${detail}`
      );
      onPointsImported();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Error importando puntos");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAgro(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const perm =
        hsg === "A" ? "ALTA" : hsg === "B" ? "MODERADA" : hsg === "C" ? "BAJA" : "MUY_BAJA";
      const snap = await updateLandUnits(parcelId, {
        agricultural_period: period,
        change_reason: "Actualización desde panel agronómico",
        zones: [
          {
            soil_type_name: soilName,
            texture,
            hydrologic_group: hsg,
            infiltration_rate_mm_h: infiltration,
            permeability_class: perm,
            land_use_type: landUse,
            crop_name: cropName,
            vegetal_cover_pct: coverPct,
            practice,
            hydrologic_condition: condition,
            rational_c_coeff: rationalC,
          },
        ],
      });
      setStatusMsg(`Guardado Snapshot v${snap.version_number} (${snap.agricultural_period}).`);
      onLandUnitsSaved();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Error guardando agronomía");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="pt-3 border-t border-slate-800 space-y-2 text-xs">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setOpenSection((s) => (s === "points" ? "none" : "points"))}
          className={`flex-1 flex items-center justify-center gap-1 rounded border py-1.5 px-2 transition ${
            openSection === "points"
              ? "border-sky-500 bg-sky-500/15 text-sky-300"
              : "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
          }`}
        >
          <Upload className="w-3.5 h-3.5" />
          Puntos GPS ({pointsCount})
        </button>
        <button
          type="button"
          onClick={() => setOpenSection((s) => (s === "agro" ? "none" : "agro"))}
          className={`flex-1 flex items-center justify-center gap-1 rounded border py-1.5 px-2 transition ${
            openSection === "agro"
              ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
              : "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
          }`}
        >
          <Sprout className="w-3.5 h-3.5" />
          Suelo / Cultivo
        </button>
      </div>

      {openSection === "points" && (
        <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 space-y-2">
          <div className="text-[11px] text-slate-300">
            Subir puntos topográficos (<code>.csv</code>, <code>.xlsx</code>,{" "}
            <code>.geojson</code>):
          </div>
          <input
            type="file"
            accept=".csv,.xlsx,.geojson,.json"
            onChange={handleFileUpload}
            disabled={saving}
            className="w-full text-[11px] text-slate-300 file:mr-2 file:rounded file:border-0 file:bg-sky-500/20 file:px-2 file:py-1 file:text-sky-300"
          />
          <form
            onSubmit={handleManualPointSubmit}
            className="pt-2 border-t border-slate-800 space-y-1.5"
          >
            <div className="text-[11px] text-slate-400">O ingresar punto GPS manual:</div>
            <div className="grid grid-cols-3 gap-1">
              <input
                type="number"
                step="any"
                placeholder="Lat"
                value={manualLat}
                onChange={(e) => setManualLat(e.target.value)}
                className="rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-[11px] text-slate-100"
              />
              <input
                type="number"
                step="any"
                placeholder="Lon"
                value={manualLon}
                onChange={(e) => setManualLon(e.target.value)}
                className="rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-[11px] text-slate-100"
              />
              <input
                type="number"
                step="any"
                placeholder="Cota (m)"
                value={manualElev}
                onChange={(e) => setManualElev(e.target.value)}
                className="rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-[11px] text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={saving || !manualLat || !manualLon || !manualElev}
              className="w-full rounded bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-40 py-1 text-[11px] font-medium text-sky-300"
            >
              {saving ? "Guardando..." : "Agregar Punto Manual"}
            </button>
          </form>
        </div>
      )}

      {openSection === "agro" && (
        <form
          onSubmit={handleSaveAgro}
          className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 space-y-2"
        >
          <input
            type="text"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            placeholder="Periodo agrícola"
            className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px]"
          />
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              value={soilName}
              onChange={(e) => setSoilName(e.target.value)}
              placeholder="Tipo de suelo"
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px]"
            />
            <select
              value={hsg}
              onChange={(e) => setHsg(e.target.value as "A" | "B" | "C" | "D")}
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px]"
            >
              <option value="A">HSG A (Alta inf.)</option>
              <option value="B">HSG B (Moderada)</option>
              <option value="C">HSG C (Baja)</option>
              <option value="D">HSG D (Muy baja)</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={landUse}
              onChange={(e) => setLandUse(e.target.value)}
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px]"
            >
              <option value="CULTIVO_HILERA">Cultivo en hilera</option>
              <option value="GRANOS_PEQUENOS">Granos pequeños</option>
              <option value="PASTIZAL">Pastizal / Pradera</option>
              <option value="SUELO_DESNUDO">Suelo desnudo</option>
              <option value="RASTROJO">Rastrojo</option>
              <option value="VEGETACION_ARBOREA">Vegetación arbórea</option>
            </select>
            <select
              value={practice}
              onChange={(e) => setPractice(e.target.value)}
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px]"
            >
              <option value="SURCO_RECTO">Surco recto</option>
              <option value="CONTORNO">En contorno</option>
              <option value="TERRAZAS">Terrazas</option>
              <option value="LABRANZA_CONSERVACION">Labranza cons.</option>
              <option value="SIN_LABRANZA">Sin labranza</option>
              <option value="NATURAL">Natural</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              value={cropName}
              onChange={(e) => setCropName(e.target.value)}
              placeholder="Cultivo (ej. Maíz)"
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px]"
            />
            <input
              type="number"
              step="0.05"
              min={0.05}
              max={0.95}
              value={rationalC}
              onChange={(e) => setRationalC(Number(e.target.value))}
              title="Coeficiente Racional C"
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px]"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded bg-emerald-500 hover:bg-emerald-400 py-1.5 font-semibold text-slate-950 transition"
          >
            {saving ? "Guardando..." : "Guardar Suelo y Crear Snapshot"}
          </button>

          {snapshots.length > 0 && (
            <div className="pt-1 border-t border-slate-800 space-y-1 text-[10px] text-slate-400">
              <div className="flex items-center gap-1 text-slate-300">
                <History className="w-3 h-3" /> Historial Inmutable:
              </div>
              {snapshots.slice(0, 3).map((s) => (
                <div key={s.id}>
                  v{s.version_number} — {s.agricultural_period}
                </div>
              ))}
            </div>
          )}
        </form>
      )}

      {statusMsg && (
        <p className="text-[11px] text-sky-300 bg-sky-500/10 border border-sky-500/30 rounded px-2 py-1">
          {statusMsg}
        </p>
      )}
    </div>
  );
}
