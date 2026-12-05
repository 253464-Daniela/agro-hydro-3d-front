"use client";

import { useMemo, useState } from "react";
import { BookOpen, Search, X } from "lucide-react";

interface GlossaryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface GlossaryEntry {
  term: string;
  fullName: string;
  category:
    | "Topografía y SIG"
    | "Suelo y Agronomía"
    | "Hidrología"
    | "Riesgo y Trazabilidad"
    | "Unidades y Formatos";
  description: string;
}

const GLOSSARY_TERMS: GlossaryEntry[] = [
  {
    term: "DEM",
    fullName: "Modelo Digital de Elevación",
    category: "Topografía y SIG",
    description:
      "Matriz raster continua de elevación del terreno en metros sobre el nivel del mar (m.s.n.m.). Puede generarse desde puntos GPS o importarse como GeoTIFF.",
  },
  {
    term: "COG",
    fullName: "Cloud-Optimized GeoTIFF",
    category: "Topografía y SIG",
    description:
      "Formato GeoTIFF con pirámides internas que permite servir teselas raster rápidas en la web mediante TiTiler.",
  },
  {
    term: "UTM / EPSG",
    fullName: "Proyección Universal Transversa de Mercator",
    category: "Topografía y SIG",
    description:
      "Sistema de coordenadas métricas (metros y hectáreas). La plataforma detecta la zona UTM local (ej. EPSG:32614) para evitar cálculos en grados.",
  },
  {
    term: "IDW / TIN",
    fullName: "Interpolación Inversa a la Distancia / Red Irregular de Triángulos",
    category: "Topografía y SIG",
    description:
      "Métodos matemáticos para construir una superficie continua de elevación (DEM) a partir de puntos topográficos dispersos (lat, lon, m.s.n.m.).",
  },
  {
    term: "D8",
    fullName: "Dirección de Flujo en 8 Direcciones",
    category: "Topografía y SIG",
    description:
      "Algoritmo que determina hacia cuál de las 8 celdas vecinas desciende el agua por mayor pendiente para trazar cauces y acumulación de flujo.",
  },
  {
    term: "Pour Point",
    fullName: "Punto de Concentración o Desagüe",
    category: "Topografía y SIG",
    description:
      "Nodo donde confluyen múltiples rutas de escurrimiento y se concentra el mayor flujo acumulado de la parcela.",
  },
  {
    term: "HSG (A, B, C, D)",
    fullName: "Grupo Hidrológico de Suelo",
    category: "Suelo y Agronomía",
    description:
      "Clasificación USDA-NRCS según infiltración: A (muy permeable, arenoso), B (moderada, franco), C (baja) y D (muy baja, arcilloso).",
  },
  {
    term: "TR-55",
    fullName: "Technical Release 55 (USDA)",
    category: "Suelo y Agronomía",
    description:
      "Catálogo de referencia utilizado para asignar el Número de Curva base según uso de suelo, cultivo, práctica de conservación y grupo hidrológico.",
  },
  {
    term: "Snapshot",
    fullName: "Instantánea Agronómica de Parcela",
    category: "Suelo y Agronomía",
    description:
      "Versión histórica inmutable del suelo, cultivo y prácticas en un periodo agrícola para reproducir simulaciones pasadas.",
  },
  {
    term: "SCS-CN / CN",
    fullName: "Método del Número de Curva (Soil Conservation Service)",
    category: "Hidrología",
    description:
      "Modelo hidrológico (CN entre 30 y 100) que estima cuánta lluvia se convierte en escurrimiento superficial directo y cuánta se infiltra.",
  },
  {
    term: "AMC (I, II, III)",
    fullName: "Condición de Humedad Antecedente",
    category: "Hidrología",
    description:
      "Estado previo del suelo antes de la tormenta: AMC I (seco), AMC II (normal) y AMC III (húmedo/saturado), que ajusta dinámicamente el CN.",
  },
  {
    term: "P, Q, F, V",
    fullName: "Láminas y Volumen Hídrico",
    category: "Hidrología",
    description:
      "P: precipitación total (mm); Q: lámina de escurrimiento directo (mm); F: infiltración estimada (mm); V: volumen total escurrido (m³).",
  },
  {
    term: "Qp / Tc",
    fullName: "Caudal Pico y Tiempo de Concentración",
    category: "Hidrología",
    description:
      "Qp (m³/s) es el gasto máximo calculado con el Método Racional; Tc (min) es el tiempo que tarda el agua del punto más lejano en llegar a la salida (Kirpich).",
  },
  {
    term: "TWI / ISI",
    fullName: "Índice Topográfico de Humedad / Susceptibilidad a Inundación",
    category: "Riesgo y Trazabilidad",
    description:
      "TWI = ln(a / tan β). Combinado con depresiones, flujo acumulado y HSG produce el índice ISI (0–100) en 5 niveles de riesgo.",
  },
  {
    term: "SPI / IES / RUSLE",
    fullName: "Índice de Potencia de Flujo / Susceptibilidad a Erosión",
    category: "Riesgo y Trazabilidad",
    description:
      "SPI = a · tan β. Integrado con factores LS, K, C y P de RUSLE genera el índice IES (0–100) de riesgo erosivo.",
  },
  {
    term: "RN-TRA-01",
    fullName: "Trazabilidad Medido vs. Estimado",
    category: "Riesgo y Trazabilidad",
    description:
      "Etiqueta obligatoria que distingue mediciones directas de campo (GPS, pluviómetro) de resultados matemáticos estimados por simulación.",
  },
  {
    term: "WGS84",
    fullName: "World Geodetic System 1984 (EPSG:4326)",
    category: "Topografía y SIG",
    description:
      "Sistema geodésico global empleado para capturar y almacenar coordenadas geográficas en grados de latitud y longitud.",
  },
  {
    term: "m.s.n.m.",
    fullName: "Metros sobre el nivel del mar",
    category: "Topografía y SIG",
    description:
      "Unidad vertical estándar de elevación utilizada para cotas topográficas y Modelos Digitales de Elevación.",
  },
  {
    term: "OSM",
    fullName: "OpenStreetMap",
    category: "Topografía y SIG",
    description:
      "Capa base cartográfica abierta utilizada en el Visor 2D junto con las vistas Satelital y Topográfica.",
  },
  {
    term: "Ia / P5",
    fullName: "Abstracción Inicial y Lluvia Antecedente 5 días",
    category: "Hidrología",
    description:
      "Ia es la retención inicial antes del escurrimiento (Ia = λ·S); P5 es la lluvia acumulada de los 5 días previos usada para sugerir AMC.",
  },
  {
    term: "JWT / RBAC",
    fullName: "JSON Web Token / Control de Acceso Basado en Roles",
    category: "Riesgo y Trazabilidad",
    description:
      "Mecanismo de autenticación y permisos por rol (ADMIN, AGRO_TECH, HYDRO_ANALYST, PRODUCER, VIEWER) con aislamiento por parcela.",
  },
  {
    term: "SSE",
    fullName: "Server-Sent Events",
    category: "Topografía y SIG",
    description:
      "Flujo de notificaciones en tiempo real que muestra el porcentaje de avance al procesar archivos DEM GeoTIFF en segundo plano.",
  },
  {
    term: "mm / mm/h",
    fullName: "Milímetros y Milímetros por hora",
    category: "Unidades y Formatos",
    description:
      "mm mide la lámina de lluvia, escurrimiento o infiltración (1 mm equivale a 1 litro por m²); mm/h mide intensidad de lluvia o tasa de infiltración.",
  },
  {
    term: "m / m² / m³",
    fullName: "Metro, Metro cuadrado y Metro cúbico",
    category: "Unidades y Formatos",
    description:
      "Unidades métricas UTM de longitud/cota (m), área (m²) y volumen total de agua escurrida (m³, donde 1 m³ = 1,000 litros).",
  },
  {
    term: "m³/s / L/s",
    fullName: "Metros cúbicos o Litros por segundo",
    category: "Unidades y Formatos",
    description:
      "Unidades de caudal (gasto) usadas para expresar el caudal pico Qp en el hidrograma y Método Racional.",
  },
  {
    term: "ha",
    fullName: "Hectárea (10,000 m²)",
    category: "Unidades y Formatos",
    description:
      "Unidad de superficie agrícola para parcelas y hectáreas afectadas por cada nivel de riesgo.",
  },
  {
    term: "h / min / % / °",
    fullName: "Horas, Minutos, Porcentaje y Grados",
    category: "Unidades y Formatos",
    description:
      "h: duración de tormenta; min: tiempo de concentración Tc; % y °: inclinación o pendiente del terreno.",
  },
  {
    term: "lat / lon",
    fullName: "Latitud y Longitud (WGS84)",
    category: "Unidades y Formatos",
    description:
      "Coordenadas geográficas en grados decimales: latitud [-90, 90] (Norte/Sur) y longitud [-180, 180] (Este/Oeste).",
  },
  {
    term: "CSV / XLSX / GeoJSON / TIF",
    fullName: "Formatos de Datos e Insumos",
    category: "Unidades y Formatos",
    description:
      "CSV/XLSX: tablas de puntos GPS o lluvias; GeoJSON: vectores geográficos; TIF (GeoTIFF): modelos digitales de elevación raster; PDF/PNG: reportes y láminas.",
  },
];

export default function GlossaryModal({ isOpen, onClose }: GlossaryModalProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("TODAS");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GLOSSARY_TERMS.filter((item) => {
      if (category !== "TODAS" && item.category !== category) return false;
      if (!q) return true;
      return (
        item.term.toLowerCase().includes(q) ||
        item.fullName.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  if (!isOpen) return null;

  const categories = [
    "TODAS",
    "Topografía y SIG",
    "Suelo y Agronomía",
    "Hidrología",
    "Riesgo y Trazabilidad",
    "Unidades y Formatos",
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-3xl rounded-xl border border-slate-800 bg-[#111921] text-slate-100 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <BookOpen className="w-4 h-4 text-sky-400" />
            <span>Glosario de Abreviaciones y Términos Técnicos</span>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 border-b border-slate-800 bg-slate-950/60 space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
            <input
              type="text"
              placeholder="Buscar término o sigla (ej. SCS-CN, TWI, AMC, DEM, Qp)..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full rounded border border-slate-700 bg-slate-900 pl-8 pr-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-0.5 rounded border transition ${
                  category === cat
                    ? "border-sky-500/50 bg-sky-500/20 text-sky-300"
                    : "border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200"
                }`}
              >
                {cat === "TODAS" ? "Todas" : cat}
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {filtered.map((entry) => (
            <div
              key={entry.term}
              className="rounded-lg border border-slate-800 bg-slate-950/80 p-3 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-sky-300">{entry.term}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                  {entry.category}
                </span>
              </div>
              <div className="font-medium text-slate-200 text-[11px]">{entry.fullName}</div>
              <p className="text-[11px] text-slate-400 leading-relaxed">{entry.description}</p>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="col-span-full text-center text-slate-500 py-6">
              No se encontraron términos para "{query}".
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
