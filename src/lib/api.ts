const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
}

export interface ParcelItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  utm_epsg: number;
  area_m2: number;
  area_ha: number;
  perimeter_m: number;
  boundary_geojson: GeoJSON.Polygon;
  created_at: string;
  updated_at: string;
}

export interface TerrainModelItem {
  id: string;
  parcel_id: string;
  source_type: string;
  resolution_m: number;
  min_elevation_msnm: number;
  max_elevation_msnm: number;
  mean_slope_pct: number;
  status: string;
  is_active: boolean;
  warnings: string[];
  created_at: string;
}

export interface TerrainHeightmapData {
  terrain_model_id: string;
  parcel_id: string;
  rows: number;
  cols: number;
  cell_size_m: number;
  min_elevation_msnm: number;
  max_elevation_msnm: number;
  mean_slope_pct: number;
  elevations: number[][];
  slopes_pct: number[][];
  flow_acc: number[][];
  sink_depth_m: number[][];
}

export interface RiskSummaryItem {
  risk_type: "INUNDACION" | "EROSION";
  level: "MUY_BAJA" | "BAJA" | "MEDIA" | "ALTA" | "MUY_ALTA";
  affected_area_ha: number;
  affected_area_pct: number;
}

export interface SimulationGrids {
  runoff_mm: number[][];
  flood_isi: number[][];
  erosion_ies: number[][];
}

export interface SimulationItem {
  id: string;
  parcel_id: string;
  terrain_model_id: string;
  rainfall_event_id: string;
  name: string;
  hydro_method: string;
  amc_condition: string;
  ia_lambda_ratio: number;
  weighted_cn: number;
  estimated_infiltration_mm: number;
  estimated_runoff_depth_mm: number;
  estimated_runoff_volume_m3: number;
  estimated_peak_flow_m3_s: number | null;
  time_of_concentration_min: number | null;
  origin_tag: string;
  model_warnings: string[];
  status: string;
  executed_at: string;
  risk_summaries: RiskSummaryItem[];
  grids?: SimulationGrids | null;
}

export interface RainfallEventItem {
  id: string;
  event_name: string;
  total_depth_mm: number;
  duration_hours: number;
  mean_intensity_mm_h: number;
  suggested_amc: string | null;
}

export interface ElevationPointItem {
  id: string;
  lat: number;
  lon: number;
  elevation_msnm: number;
  source: string;
}

export interface LandUnitZoneItem {
  id: string;
  soil_type_name: string;
  texture: string;
  hydrologic_group: "A" | "B" | "C" | "D";
  infiltration_rate_mm_h: number;
  permeability_class: string;
  land_use_type: string;
  crop_name: string | null;
  vegetal_cover_pct: number;
  practice: string;
  hydrologic_condition: "BUENA" | "MALA";
  base_cn_ii: number;
  rational_c_coeff: number;
}

export interface ParcelSnapshotItem {
  id: string;
  parcel_id: string;
  version_number: number;
  agricultural_period: string;
  change_reason: string | null;
  created_at: string;
}

export interface WeatherStationItem {
  id: string;
  code: string;
  name: string;
  lat: number;
  lon: number;
  elevation_msnm: number | null;
}

export interface ComparisonRowItem {
  simulation_id: string;
  name: string;
  amc_condition: string;
  weighted_cn: number;
  runoff_depth_mm: number;
  infiltration_mm: number;
  runoff_volume_m3: number;
  peak_flow_m3_s: number | null;
  delta_runoff_mm: number;
  delta_volume_m3: number;
  delta_peak_flow_m3_s: number | null;
  high_flood_area_pct: number;
  high_erosion_area_pct: number;
}

const TOKEN_STORAGE_KEY = "agrohydro_access_token";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    credentials: "include",
  });

  if (!res.ok) {
    let detail = `Error HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      detail = errJson.detail || detail;
    } catch {
      // ignore json parse error
    }
    throw new Error(detail);
  }

  return res.json() as Promise<T>;
}

export async function login(email: string, password: string): Promise<string> {
  const data = await apiFetch<{ access_token: string }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  setStoredToken(data.access_token);
  return data.access_token;
}

export async function fetchMe(): Promise<UserProfile> {
  return apiFetch<UserProfile>("/auth/me");
}

export async function fetchParcels(q?: string): Promise<ParcelItem[]> {
  const qs = q && q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
  return apiFetch<ParcelItem[]>(`/parcels${qs}`);
}

export async function deleteParcel(parcelId: string): Promise<void> {
  const token = getStoredToken();
  const res = await fetch(`${API_URL}/parcels/${parcelId}`, {
    method: "DELETE",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(`Error eliminando parcela (${res.status})`);
  }
}

export async function fetchElevationPoints(parcelId: string): Promise<ElevationPointItem[]> {
  return apiFetch<ElevationPointItem[]>(`/parcels/${parcelId}/points`);
}

export async function importElevationPointsFile(
  parcelId: string,
  file: File
): Promise<{ imported_points: number; rejected_rows: number; errors: string[] }> {
  const form = new FormData();
  form.append("file", file);
  return apiFetch(`/parcels/${parcelId}/points/import-file`, {
    method: "POST",
    body: form,
  });
}

export async function importManualElevationPoints(
  parcelId: string,
  points: Array<{ lat: number; lon: number; elevation_msnm: number; source?: string }>
): Promise<{ parcel_id: string; imported_points: number }> {
  return apiFetch(`/parcels/${parcelId}/points/import`, {
    method: "POST",
    body: JSON.stringify({
      points: points.map((p) => ({
        ...p,
        source: p.source ?? "GPS_MANUAL",
      })),
    }),
  });
}

export async function fetchLandUnits(parcelId: string): Promise<LandUnitZoneItem[]> {
  return apiFetch<LandUnitZoneItem[]>(`/parcels/${parcelId}/land-units`);
}

export async function updateLandUnits(
  parcelId: string,
  payload: {
    agricultural_period: string;
    change_reason?: string;
    zones: Array<{
      soil_type_name: string;
      texture: string;
      hydrologic_group: "A" | "B" | "C" | "D";
      infiltration_rate_mm_h: number;
      permeability_class: string;
      land_use_type: string;
      crop_name?: string;
      vegetal_cover_pct: number;
      practice: string;
      hydrologic_condition: "BUENA" | "MALA";
      rational_c_coeff: number;
    }>;
  }
): Promise<ParcelSnapshotItem> {
  return apiFetch<ParcelSnapshotItem>(`/parcels/${parcelId}/land-units`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function fetchParcelSnapshots(parcelId: string): Promise<ParcelSnapshotItem[]> {
  return apiFetch<ParcelSnapshotItem[]>(`/parcels/${parcelId}/snapshots`);
}

export async function fetchWeatherStations(): Promise<WeatherStationItem[]> {
  return apiFetch<WeatherStationItem[]>("/rainfall/stations");
}

export async function createWeatherStation(payload: {
  code: string;
  name: string;
  lat: number;
  lon: number;
  elevation_msnm?: number;
}): Promise<WeatherStationItem> {
  return apiFetch<WeatherStationItem>("/rainfall/stations", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function importRainfallFile(
  file: File,
  parcelId?: string
): Promise<{ imported_events: number; skipped_duplicates: number; rejected_rows: number }> {
  const form = new FormData();
  form.append("file", file);
  if (parcelId) form.append("parcel_id", parcelId);
  return apiFetch("/rainfall/import", {
    method: "POST",
    body: form,
  });
}

export async function uploadGeotiffDem(
  parcelId: string,
  file: File
): Promise<{ job_id: string; terrain_model_id: string; status: string }> {
  const form = new FormData();
  form.append("file", file);
  return apiFetch(`/parcels/${parcelId}/terrain-models/geotiff`, {
    method: "POST",
    body: form,
  });
}

export async function fetchDrainageNetwork(
  parcelId: string
): Promise<GeoJSON.FeatureCollection> {
  return apiFetch<GeoJSON.FeatureCollection>(`/parcels/${parcelId}/drainage-network`);
}

export function subscribeJobEvents(
  jobId: string,
  onProgress: (data: {
    status: string;
    progress: number;
    message: string;
    result?: { terrain_model_id?: string };
    error?: string;
  }) => void
): () => void {
  const es = new EventSource(`${API_URL}/jobs/${jobId}/events`);
  es.onmessage = (evt) => {
    try {
      const parsed = JSON.parse(evt.data);
      onProgress(parsed);
      if (parsed.status === "SUCCESS" || parsed.status === "FAILURE") {
        es.close();
      }
    } catch {
      // ignore parse errors
    }
  };
  es.onerror = () => {
    es.close();
  };
  return () => es.close();
}

export async function createParcel(payload: {
  code: string;
  name: string;
  description?: string;
  boundary_geojson: GeoJSON.Polygon;
}): Promise<ParcelItem> {
  return apiFetch<ParcelItem>("/parcels", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchTerrainModels(parcelId: string): Promise<TerrainModelItem[]> {
  return apiFetch<TerrainModelItem[]>(`/parcels/${parcelId}/terrain-models`);
}

export async function generateTerrainModel(
  parcelId: string,
  payload: {
    interpolation_method: "IDW" | "TIN";
    resolution_m: number;
    generate_synthetic_if_empty?: boolean;
  }
): Promise<TerrainModelItem> {
  return apiFetch<TerrainModelItem>(`/parcels/${parcelId}/terrain-models`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchTerrainHeightmap(
  terrainModelId: string
): Promise<TerrainHeightmapData> {
  return apiFetch<TerrainHeightmapData>(`/terrain-models/${terrainModelId}/heightmap`);
}

export async function createRainfallEvent(payload: {
  parcel_id: string;
  event_name: string;
  total_depth_mm: number;
  duration_hours: number;
  antecedent_5d_rain_mm: number;
  started_at?: string;
}): Promise<RainfallEventItem> {
  return apiFetch<RainfallEventItem>("/rainfall/events", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchRainfallEvents(filters?: {
  parcel_id?: string;
  year?: number;
  month?: number;
  day?: number;
}): Promise<RainfallEventItem[]> {
  const params = new URLSearchParams();
  if (filters?.parcel_id) params.set("parcel_id", filters.parcel_id);
  if (filters?.year) params.set("year", String(filters.year));
  if (filters?.month) params.set("month", String(filters.month));
  if (filters?.day) params.set("day", String(filters.day));
  const qs = params.toString() ? `?${params.toString()}` : "";
  return apiFetch<RainfallEventItem[]>(`/rainfall/events${qs}`);
}

export async function createSimulation(payload: {
  parcel_id: string;
  rainfall_event_id: string;
  name: string;
  amc_condition: "AMC_I" | "AMC_II" | "AMC_III";
  risk_thresholds?: number[];
}): Promise<SimulationItem> {
  return apiFetch<SimulationItem>("/simulations", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchParcelSimulations(parcelId: string): Promise<SimulationItem[]> {
  return apiFetch<SimulationItem[]>(`/parcels/${parcelId}/simulations`);
}

export async function fetchSimulationDetail(simulationId: string): Promise<SimulationItem> {
  return apiFetch<SimulationItem>(`/simulations/${simulationId}`);
}

export async function compareSimulations(
  simulationIds: string[]
): Promise<ComparisonRowItem[]> {
  return apiFetch<ComparisonRowItem[]>("/simulations/compare", {
    method: "POST",
    body: JSON.stringify({ simulation_ids: simulationIds }),
  });
}

export async function downloadSimulationReport(
  simulationId: string,
  format: "xlsx" | "pdf"
): Promise<void> {
  const token = getStoredToken();
  const res = await fetch(`${API_URL}/simulations/${simulationId}/reports?format=${format}`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(`Error generando reporte (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `AgroHydro_${simulationId.slice(0, 8)}.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export interface AdminUserItem {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  created_at: string;
}

export interface AuditLogItem {
  id: string;
  user_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface BackupStatusResponse {
  status: string;
  bucket: string;
  error?: string;
  recent_backups: Array<{ key: string; size_bytes: number; last_modified: string }>;
}

export async function changePassword(
  current_password: string,
  new_password: string
): Promise<{ status: string }> {
  return apiFetch("/auth/change-password", {
    method: "POST",
    body: JSON.stringify({ current_password, new_password }),
  });
}

export async function fetchUsers(): Promise<AdminUserItem[]> {
  return apiFetch<AdminUserItem[]>("/users");
}

export async function createUserAdmin(payload: {
  email: string;
  full_name: string;
  password: string;
  role: string;
}): Promise<AdminUserItem> {
  return apiFetch<AdminUserItem>("/users", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateUserAdmin(
  userId: string,
  payload: { full_name?: string; role?: string; is_active?: boolean }
): Promise<AdminUserItem> {
  return apiFetch<AdminUserItem>(`/users/${userId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function assignUserParcels(
  userId: string,
  parcelIds: string[]
): Promise<{ user_id: string; newly_assigned: number }> {
  return apiFetch(`/users/${userId}/parcels`, {
    method: "PATCH",
    body: JSON.stringify({ parcel_ids: parcelIds }),
  });
}

export async function fetchAuditLogs(action?: string): Promise<AuditLogItem[]> {
  const qs = action ? `?action=${encodeURIComponent(action)}&limit=60` : "?limit=60";
  return apiFetch<AuditLogItem[]>(`/audit-logs${qs}`);
}

export async function fetchBackupsStatus(): Promise<BackupStatusResponse> {
  return apiFetch<BackupStatusResponse>("/admin/backups/status");
}

export async function triggerManualBackup(): Promise<{
  backup_key: string;
  storage_uri: string;
  users_count: number;
  parcels_count: number;
  simulations_count: number;
}> {
  return apiFetch("/admin/backups/trigger", { method: "POST" });
}
