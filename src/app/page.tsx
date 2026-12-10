"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Droplets,
  KeyRound,
  Layers,
  LogIn,
  LogOut,
  MapPin,
  Moon,
  Mountain,
  PlusCircle,
  Search,
  Shield,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import AdminConsoleModal from "@/components/AdminConsoleModal";
import AgronomyAndPointsPanel from "@/components/AgronomyAndPointsPanel";
import AuthModal from "@/components/AuthModal";
import CompareAndReportsPanel from "@/components/CompareAndReportsPanel";
import CreateParcelPanel from "@/components/CreateParcelPanel";
import GlossaryModal from "@/components/GlossaryModal";
import HydroChartsAndSplitView from "@/components/HydroChartsAndSplitView";
import MapViewer2D, { ParcelFeature } from "@/components/MapViewer2D";
import SimulationPanel from "@/components/SimulationPanel";
import Terrain3DViewer from "@/components/Terrain3DViewer";
import {
  deleteParcel,
  ElevationPointItem,
  fetchDrainageNetwork,
  fetchElevationPoints,
  fetchLandUnits,
  fetchMe,
  fetchParcels,
  fetchParcelSnapshots,
  fetchParcelSimulations,
  fetchSimulationDetail,
  fetchTerrainHeightmap,
  fetchTerrainModels,
  generateTerrainModel,
  getStoredToken,
  LandUnitZoneItem,
  ParcelSnapshotItem,
  setStoredToken,
  SimulationItem,
  subscribeJobEvents,
  TerrainHeightmapData,
  uploadGeotiffDem,
  UserProfile,
} from "@/lib/api";

const DEMO_PARCELS: ParcelFeature[] = [
  {
    id: "demo-1",
    code: "PAR-001",
    name: "Parcela Experimental Norte (Demo)",
    area_ha: 1.15,
    utm_epsg: 32614,
    boundary_geojson: {
      type: "Polygon",
      coordinates: [
        [
          [-99.1355, 19.432],
          [-99.1342, 19.432],
          [-99.1342, 19.4331],
          [-99.1355, 19.4331],
          [-99.1355, 19.432],
        ],
      ],
    },
  },
];

export default function HomePage() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminTab, setAdminTab] = useState<"users" | "audit" | "backups" | "password">("users");
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [lightTheme, setLightTheme] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("agrohydro_theme");
    const isLight = saved === "light";
    setLightTheme(isLight);
    document.documentElement.classList.toggle("theme-light", isLight);
  }, []);

  function toggleTheme() {
    setLightTheme((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("theme-light", next);
      localStorage.setItem("agrohydro_theme", next ? "light" : "dark");
      return next;
    });
  }

  const [parcels, setParcels] = useState<ParcelFeature[]>(DEMO_PARCELS);
  const [selectedId, setSelectedId] = useState<string>(DEMO_PARCELS[0].id);
  const [searchQuery, setSearchQuery] = useState("");
  const [elevationPoints, setElevationPoints] = useState<ElevationPointItem[]>([]);
  const [landUnits, setLandUnits] = useState<LandUnitZoneItem[]>([]);
  const [snapshots, setSnapshots] = useState<ParcelSnapshotItem[]>([]);
  const [drainageNetwork, setDrainageNetwork] = useState<GeoJSON.FeatureCollection | null>(null);
  const [jobProgress, setJobProgress] = useState<{ progress: number; message: string } | null>(null);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [draftCoords, setDraftCoords] = useState<[number, number][]>([]);

  const [viewMode, setViewMode] = useState<"2D" | "3D" | "CHARTS">("2D");
  const [heightmap, setHeightmap] = useState<TerrainHeightmapData | null>(null);
  const [simulationsList, setSimulationsList] = useState<SimulationItem[]>([]);
  const [activeSimulation, setActiveSimulation] = useState<SimulationItem | null>(null);
  const [demLoading, setDemLoading] = useState(false);
  const [demError, setDemError] = useState<string | null>(null);

  const loadSessionAndParcels = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setParcels(DEMO_PARCELS);
      return;
    }
    try {
      const me = await fetchMe();
      setUser(me);
      const apiParcels = await fetchParcels();
      if (apiParcels.length > 0) {
        setParcels(apiParcels);
        setSelectedId((prev) =>
          apiParcels.some((p) => p.id === prev) ? prev : apiParcels[0].id
        );
      } else {
        setParcels([]);
      }
    } catch {
      setStoredToken(null);
      setUser(null);
      setParcels(DEMO_PARCELS);
    }
  }, []);

  useEffect(() => {
    loadSessionAndParcels();
  }, [loadSessionAndParcels]);

  const loadParcelDetails = useCallback(async (pid: string, activeUser: UserProfile | null) => {
    setHeightmap(null);
    setSimulationsList([]);
    setActiveSimulation(null);
    setElevationPoints([]);
    setLandUnits([]);
    setSnapshots([]);
    setDrainageNetwork(null);
    setDemError(null);
    if (!activeUser || !pid || pid.startsWith("demo-")) return;
    try {
      const [models, sims, pts, zones, snaps, drainage] = await Promise.all([
        fetchTerrainModels(pid).catch(() => []),
        fetchParcelSimulations(pid).catch(() => []),
        fetchElevationPoints(pid).catch(() => []),
        fetchLandUnits(pid).catch(() => []),
        fetchParcelSnapshots(pid).catch(() => []),
        fetchDrainageNetwork(pid).catch(() => null),
      ]);
      setElevationPoints(pts);
      setLandUnits(zones);
      setSnapshots(snaps);
      setSimulationsList(sims);
      setDrainageNetwork(drainage);

      const active = models.find((m) => m.is_active) || models[0];
      if (active) {
        const hm = await fetchTerrainHeightmap(active.id);
        setHeightmap(hm);
      }
      if (sims.length > 0) {
        const detail = await fetchSimulationDetail(sims[0].id);
        setActiveSimulation(detail);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadParcelDetails(selectedId, user);
  }, [user, selectedId, loadParcelDetails]);

  async function handleGenerateDem() {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    if (!selectedId || selectedId.startsWith("demo-")) {
      setDemError("Crea o selecciona una parcela real para generar su modelo 3D.");
      return;
    }
    setDemLoading(true);
    setDemError(null);
    try {
      const model = await generateTerrainModel(selectedId, {
        interpolation_method: "IDW",
        resolution_m: 5.0,
        generate_synthetic_if_empty: true,
      });
      const hm = await fetchTerrainHeightmap(model.id);
      setHeightmap(hm);
      const drainage = await fetchDrainageNetwork(selectedId).catch(() => null);
      setDrainageNetwork(drainage);
      setViewMode("3D");
    } catch (err) {
      setDemError(err instanceof Error ? err.message : "Error generando modelo 3D");
    } finally {
      setDemLoading(false);
    }
  }

  function handleLogout() {
    setStoredToken(null);
    setUser(null);
    setParcels(DEMO_PARCELS);
    setSelectedId(DEMO_PARCELS[0].id);
    setHeightmap(null);
    setViewMode("2D");
  }

  return (
    <div className="flex flex-col h-screen bg-[#0b1116] text-slate-100">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-3 border-b border-slate-800 bg-[#111921]">
        <div className="flex items-center gap-3">
          <img
            src="/agrohydro-logo.png"
            alt="AgroHydro 3D"
            className="w-9 h-9 rounded-lg object-cover border border-slate-700"
          />
          <div>
            <h1 className="text-base font-semibold tracking-tight">AgroHydro 3D</h1>
            <p className="text-xs text-slate-400">
              Análisis Geoespacial e Hidrológico de Escurrimiento Superficial
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs">
          {/* Toggle 2D / 3D */}
          <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-0.5">
            <button
              onClick={() => setViewMode("2D")}
              className={`px-3 py-1 rounded-md font-medium transition ${
                viewMode === "2D"
                  ? "bg-sky-500 text-slate-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Visor 2D
            </button>
            <button
              onClick={() => setViewMode("3D")}
              disabled={!heightmap}
              className={`px-3 py-1 rounded-md font-medium transition disabled:opacity-40 ${
                viewMode === "3D"
                  ? "bg-sky-500 text-slate-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Visor 3D
            </button>
            <button
              onClick={() => setViewMode("CHARTS")}
              disabled={!activeSimulation && simulationsList.length === 0}
              className={`px-3 py-1 rounded-md font-medium transition disabled:opacity-40 ${
                viewMode === "CHARTS"
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Gráficas & Split
            </button>
          </div>

          <button
            type="button"
            onClick={() => setGlossaryOpen(true)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-200 transition"
            title="Consultar glosario de siglas y términos hidrológicos"
          >
            <BookOpen className="w-3.5 h-3.5 text-sky-400" /> Glosario
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-200 transition"
            title={lightTheme ? "Cambiar a tema oscuro" : "Cambiar a tema claro"}
          >
            {lightTheme ? (
              <Moon className="w-3.5 h-3.5 text-sky-400" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-amber-400" />
            )}
            {lightTheme ? "Oscuro" : "Claro"}
          </button>

          {user ? (
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                {user.full_name} ({user.role})
              </span>
              {user.role === "ADMIN" && (
                <button
                  onClick={() => {
                    setAdminTab("users");
                    setAdminOpen(true);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300"
                >
                  <Shield className="w-3.5 h-3.5" /> Admin
                </button>
              )}
              <button
                onClick={() => {
                  setAdminTab("password");
                  setAdminOpen(true);
                }}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-300"
              >
                <KeyRound className="w-3.5 h-3.5" /> Clave
              </button>
              <button
                onClick={handleLogout}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-300"
              >
                <LogOut className="w-3.5 h-3.5" /> Salir
              </button>
            </div>
          ) : (
            <button
              onClick={() => setAuthOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold transition"
            >
              <LogIn className="w-3.5 h-3.5" /> Iniciar Sesión
            </button>
          )}
        </div>
      </header>

      {/* Workspace Principal */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar izquierdo */}
        <aside className="w-84 border-r border-slate-800 bg-[#111921] p-4 flex flex-col gap-4 overflow-y-auto">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-sky-400" />
              Parcelas ({parcels.length})
            </h2>
            {user && (
              <button
                onClick={() => {
                  setShowCreateForm((v) => !v);
                  setIsDrawing(false);
                }}
                className="flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                {showCreateForm ? "Cerrar" : "Nueva"}
              </button>
            )}
          </div>

          {showCreateForm && user && (
            <CreateParcelPanel
              isDrawing={isDrawing}
              onToggleDraw={(active) => {
                setIsDrawing(active);
                if (active) setViewMode("2D");
              }}
              draftCoords={draftCoords}
              onClearDraft={() => setDraftCoords([])}
              onCreated={(created) => {
                setParcels((prev) => [created, ...prev]);
                setSelectedId(created.id);
                setShowCreateForm(false);
              }}
            />
          )}

          {user && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
              <input
                type="text"
                value={searchQuery}
                onChange={async (e) => {
                  const val = e.target.value;
                  setSearchQuery(val);
                  try {
                    const filtered = await fetchParcels(val);
                    setParcels(filtered);
                  } catch {
                    // ignore
                  }
                }}
                placeholder="Buscar por código o nombre..."
                className="w-full rounded-lg border border-slate-800 bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
              />
            </div>
          )}

          <div className="space-y-2">
            {parcels.length === 0 && (
              <p className="text-xs text-slate-400 bg-slate-900/50 border border-slate-800 rounded-lg p-3">
                No hay parcelas que coincidan. Haz clic en <strong>Nueva</strong> para
                dibujar una sobre el mapa.
              </p>
            )}
            {parcels.map((parcel) => (
              <div
                key={parcel.id}
                onClick={() => setSelectedId(parcel.id)}
                className={`cursor-pointer w-full text-left p-3 rounded-lg border transition ${
                  selectedId === parcel.id
                    ? "bg-sky-500/10 border-sky-500/50 text-slate-100"
                    : "bg-slate-900/50 border-slate-800 text-slate-300 hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-sky-400">{parcel.code}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400">EPSG:{parcel.utm_epsg}</span>
                    {user && !parcel.id.startsWith("demo-") && (
                      <button
                        type="button"
                        title="Eliminar parcela"
                        onClick={async (e) => {
                          e.stopPropagation();
                          await deleteParcel(parcel.id);
                          const rest = parcels.filter((p) => p.id !== parcel.id);
                          setParcels(rest);
                          if (selectedId === parcel.id) {
                            setSelectedId(rest[0]?.id || "");
                          }
                        }}
                        className="text-slate-500 hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-sm font-medium mt-1">{parcel.name}</p>
                <p className="text-xs text-slate-400 mt-1">
                  Superficie: {parcel.area_ha.toFixed(2)} ha
                </p>
              </div>
            ))}
          </div>

          {user && (
            <AgronomyAndPointsPanel
              parcelId={selectedId}
              pointsCount={elevationPoints.length}
              landUnits={landUnits}
              snapshots={snapshots}
              onPointsImported={() => loadParcelDetails(selectedId, user)}
              onLandUnitsSaved={() => loadParcelDetails(selectedId, user)}
            />
          )}

          {/* Acción Fase 2 / Fase 6: Generar DEM o Subir GeoTIFF */}
          <div className="pt-3 border-t border-slate-800 space-y-2">
            <button
              onClick={handleGenerateDem}
              disabled={demLoading}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 py-2 px-3 text-xs font-semibold text-white transition"
            >
              <Mountain className="w-4 h-4" />
              {demLoading ? "Procesando DEM + D8..." : "Generar Modelo 3D (DEM)"}
            </button>

            {user && !selectedId.startsWith("demo-") && (
              <label className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 py-1.5 px-3 text-[11px] text-slate-200 cursor-pointer transition">
                <Upload className="w-3.5 h-3.5 text-indigo-400" />
                Subir DEM GeoTIFF (.tif)
                <input
                  type="file"
                  accept=".tif,.tiff"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setDemError(null);
                    setJobProgress({ progress: 5, message: "Subiendo GeoTIFF a MinIO..." });
                    try {
                      const { job_id } = await uploadGeotiffDem(selectedId, f);
                      subscribeJobEvents(job_id, async (evt) => {
                        setJobProgress({ progress: evt.progress, message: evt.message });
                        if (evt.status === "SUCCESS") {
                          setJobProgress(null);
                          await loadParcelDetails(selectedId, user);
                          setViewMode("3D");
                        } else if (evt.status === "FAILURE") {
                          setJobProgress(null);
                          setDemError(evt.error || "Error procesando GeoTIFF");
                        }
                      });
                    } catch (err) {
                      setJobProgress(null);
                      setDemError(err instanceof Error ? err.message : "Error subiendo GeoTIFF");
                    }
                  }}
                />
              </label>
            )}

            {jobProgress && (
              <div className="space-y-1 text-[11px] text-sky-300">
                <div className="flex justify-between">
                  <span className="truncate">{jobProgress.message}</span>
                  <span className="font-mono">{jobProgress.progress}%</span>
                </div>
                <div className="h-1.5 w-full rounded bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-sky-400 transition-all"
                    style={{ width: `${jobProgress.progress}%` }}
                  />
                </div>
              </div>
            )}

            {demError && (
              <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded px-2.5 py-1.5">
                {demError}
              </p>
            )}
          </div>

          {user && (
            <>
              <SimulationPanel
                parcelId={selectedId}
                hasDem={Boolean(heightmap)}
                activeSimulation={activeSimulation}
                onSimulated={(sim) => {
                  setActiveSimulation(sim);
                  setSimulationsList((prev) => [sim, ...prev]);
                  setViewMode("3D");
                }}
              />
              <CompareAndReportsPanel
                simulations={simulationsList}
                activeSimulation={activeSimulation}
              />
            </>
          )}

          <div className="mt-auto pt-4 border-t border-slate-800 space-y-2 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-400" />
              <span>Visor 2D MapLibre GL activo</span>
            </div>
            <div className="flex items-center gap-2">
              <Mountain className="w-4 h-4 text-sky-400" />
              <span>
                Visor 3D Three.js {heightmap ? "(Listo)" : "(Genera un DEM)"}
              </span>
            </div>
          </div>
        </aside>

        {/* Lienzo Principal 2D / 3D / Gráficas */}
        <main className="flex-1 p-4 flex flex-col overflow-hidden">
          {viewMode === "3D" && heightmap ? (
            <Terrain3DViewer
              heightmap={heightmap}
              simulationGrids={activeSimulation?.grids}
            />
          ) : viewMode === "CHARTS" ? (
            <HydroChartsAndSplitView
              simulations={simulationsList}
              activeSimulation={activeSimulation}
            />
          ) : (
            <MapViewer2D
              parcels={parcels}
              selectedParcelId={selectedId}
              elevationPoints={elevationPoints}
              drainageNetwork={drainageNetwork}
              heightmap={heightmap}
              simulationGrids={activeSimulation?.grids}
              isDrawing={isDrawing}
              draftCoords={draftCoords}
              onAddVertex={(coord) => setDraftCoords((prev) => [...prev, coord])}
            />
          )}
        </main>
      </div>

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={loadSessionAndParcels}
      />
      <AdminConsoleModal
        isOpen={adminOpen}
        isAdmin={user?.role === "ADMIN"}
        initialTab={adminTab}
        parcels={parcels}
        onClose={() => setAdminOpen(false)}
      />
      <GlossaryModal
        isOpen={glossaryOpen}
        onClose={() => setGlossaryOpen(false)}
      />
    </div>
  );
}
