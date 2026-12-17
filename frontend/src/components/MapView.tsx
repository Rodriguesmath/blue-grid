import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import L from "leaflet";
import { Box, Footprints } from "lucide-react";
import type { DataSource, Landmark, MapEdge, Objective, Obstacle, RouteOption } from "../types";

export interface MapViewHandle {
  updateUserPose: (lat: number, lon: number, headingDeg: number) => void;
  clearUserPose: () => void;
}

interface MapViewProps {
  center: { lat: number; lon: number };
  edges: MapEdge[];
  landmarks: Landmark[];
  obstacles: Obstacle[];
  routes: Record<Objective, RouteOption> | null;
  selectedObjective: Objective;
  originCoords: [number, number] | null;
  destinationCoords: [number, number] | null;
  pickMode: "none" | "origin" | "destination" | "report";
  activeSources: Record<DataSource, boolean>;
  onMapClick: (lat: number, lon: number) => void;
  onVerifyObstacle: (obsId: string, action: "confirm" | "resolve") => void;
}

function slopeColor(slopePct: number): string {
  if (slopePct <= 3.0) return "#22c55e"; // Plano
  if (slopePct <= 5.0) return "#38bdf8"; // Acessível NBR 9050
  if (slopePct <= 8.33) return "#f59e0b"; // Rampa moderada
  return "#ef4444"; // Inclinação crítica
}

const OBSTACLE_ICONS: Record<string, { bg: string; label: string; svg: string }> = {
  bloqueio: {
    bg: "#dc2626",
    label: "Bloqueio",
    svg: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/></svg>`,
  },
  sem_rampa: {
    bg: "#ea580c",
    label: "Sem rampa / Degrau",
    svg: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18h4v-4h4v-4h4V6h4"/></svg>`,
  },
  piso_irregular: {
    bg: "#ca8a04",
    label: "Piso irregular",
    svg: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 15c2-3 4-3 6 0s4 3 6 0 4-3 6 0"/><path d="M2 9c2-3 4-3 6 0s4 3 6 0 4-3 6 0"/></svg>`,
  },
  rampa_ingreme: {
    bg: "#d97706",
    label: "Rampa íngreme",
    svg: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 19h18L15 7Z"/></svg>`,
  },
  calcada_estreita: {
    bg: "#9333ea",
    label: "Calçada estreita",
    svg: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 8 4 4-4 4"/><path d="m18 8-4 4 4 4"/></svg>`,
  },
};

function offsetSegment(
  coords: [[number, number], [number, number]],
  offsetDeg: number
): [[number, number], [number, number]] {
  const [[lat1, lon1], [lat2, lon2]] = coords;
  const dLat = lat2 - lat1;
  const dLon = lon2 - lon1;
  const len = Math.hypot(dLat, dLon) || 1;
  // Vetor normal perpendicular
  const nLat = (-dLon / len) * offsetDeg;
  const nLon = (dLat / len) * offsetDeg;
  return [
    [lat1 + nLat, lon1 + nLon],
    [lat2 + nLat, lon2 + nLon],
  ];
}

function sidewalkStyle(
  edge: MapEdge,
  sideStatus: "yes" | "no" | "nao_mapeado"
): { color: string; dashArray?: string; opacity: number; label: string } {
  if (sideStatus === "no") {
    return { color: "#ef4444", dashArray: "3 5", opacity: 0.75, label: "Sem calçada (OSM)" };
  }
  if (edge.surface_quality <= 2) {
    return { color: "#f59e0b", dashArray: "6 3", opacity: 0.8, label: `Piso ${edge.surface}` };
  }
  if (!edge.has_ramp) {
    return {
      color: "#f97316",
      dashArray: "4 4",
      opacity: sideStatus === "yes" ? 0.8 : 0.45,
      label: "Sem rampa confirmada",
    };
  }
  return {
    color: "#22d3ee",
    opacity: sideStatus === "yes" ? 0.88 : 0.4,
    label: sideStatus === "yes" ? "Calçada mapeada (OSM)" : "Calçada estimada",
  };
}
export const MapView = forwardRef<MapViewHandle, MapViewProps>(function MapView(
  {
    center,
    edges,
    landmarks,
    obstacles,
    routes,
    selectedObjective,
    originCoords,
    destinationCoords,
    pickMode,
    activeSources,
    onMapClick,
    onVerifyObstacle,
  },
  ref
) {
  const [isometric, setIsometric] = useState(false);
  const [showSidewalks, setShowSidewalks] = useState(true);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<{
    edges: L.LayerGroup;
    sidewalks: L.LayerGroup;
    routes: L.LayerGroup;
    landmarks: L.LayerGroup;
    endpoints: L.LayerGroup;
    obstacles: L.LayerGroup;
    chair: L.LayerGroup;
  } | null>(null);

  const pickModeRef = useRef(pickMode);
  pickModeRef.current = pickMode;
  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;
  const onVerifyRef = useRef(onVerifyObstacle);
  onVerifyRef.current = onVerifyObstacle;
  const isometricRef = useRef(isometric);
  isometricRef.current = isometric;
  const chairMarkerRef = useRef<L.Marker | null>(null);
  const arrowRotatorRef = useRef<HTMLDivElement | null>(null);
  const lastPanAtRef = useRef<number>(0);

  useImperativeHandle(ref, () => ({
    updateUserPose(lat: number, lon: number, headingDeg: number) {
      const group = layersRef.current?.chair;
      if (!group) return;

      if (!chairMarkerRef.current) {
        const wrapper = document.createElement("div");
        wrapper.style.cssText =
          "position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center;";

        const pulse = document.createElement("span");
        pulse.className = "bg-chair-radar";
        pulse.style.cssText =
          "position:absolute;inset:4px;border-radius:999px;background:rgba(14,165,233,0.32);pointer-events:none;";

        const rotator = document.createElement("div");
        rotator.style.cssText = `position:relative;width:38px;height:38px;display:flex;align-items:center;justify-content:center;transform:rotate(${headingDeg}deg);will-change:transform;filter:drop-shadow(0 4px 8px rgba(12,51,68,0.45));`;
        // Seta direcional limpa estilo Google / Apple Maps (sem círculo ao redor)
        rotator.innerHTML = `<svg width="36" height="36" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M18 3L31 31L18 24.5L5 31L18 3Z" fill="#0B6E8E" stroke="#FFFFFF" stroke-width="3" stroke-linejoin="round"/>
        </svg>`;

        wrapper.appendChild(pulse);
        wrapper.appendChild(rotator);
        arrowRotatorRef.current = rotator;

        const icon = L.divIcon({
          className: "",
          html: wrapper,
          iconSize: [44, 44],
          iconAnchor: [22, 22],
        });
        chairMarkerRef.current = L.marker([lat, lon], { icon, zIndexOffset: 1000 }).addTo(group);
      } else {
        chairMarkerRef.current.setLatLng([lat, lon]);
        if (arrowRotatorRef.current) {
          arrowRotatorRef.current.style.transform = `rotate(${headingDeg}deg)`;
        }
      }

      if (isometricRef.current) {
        const now = performance.now();
        if (now - lastPanAtRef.current > 450) {
          lastPanAtRef.current = now;
          mapRef.current?.panTo([lat, lon], { animate: true, duration: 0.42 });
        }
      }
    },
    clearUserPose() {
      const group = layersRef.current?.chair;
      if (group && chairMarkerRef.current) {
        group.removeLayer(chairMarkerRef.current);
      }
      chairMarkerRef.current = null;
      arrowRotatorRef.current = null;
    },
  }));

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [center.lat, center.lon],
      zoom: 16,
      zoomControl: false,
      preferCanvas: true,
    });

    L.control.zoom({ position: "bottomright" }).addTo(map);

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    layersRef.current = {
      edges: L.layerGroup().addTo(map),
      sidewalks: L.layerGroup().addTo(map),
      routes: L.layerGroup().addTo(map),
      landmarks: L.layerGroup().addTo(map),
      endpoints: L.layerGroup().addTo(map),
      obstacles: L.layerGroup().addTo(map),
      chair: L.layerGroup().addTo(map),
    };

    map.on("click", (e: L.LeafletMouseEvent) => {
      if (pickModeRef.current !== "none") {
        onMapClickRef.current(e.latlng.lat, e.latlng.lng);
      }
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [center.lat, center.lon]);

  // Camada de Mapeamento de Calçadas (dados reais do OSM onde mapeados + estimativa)
  useEffect(() => {
    const group = layersRef.current?.sidewalks;
    if (!group) return;
    group.clearLayers();
    if (!showSidewalks) return;

    const offsetDeg = 0.000038; // ~4m do eixo da via
    edges.forEach((edge) => {
      const enabled = activeSources[edge.source];
      if (!enabled) return;

      const sides: { offset: number; status: "yes" | "no" | "nao_mapeado" }[] = [
        { offset: offsetDeg, status: edge.sidewalk_left },
        { offset: -offsetDeg, status: edge.sidewalk_right },
      ];

      for (const s of sides) {
        const style = sidewalkStyle(edge, s.status);
        const tactileTxt =
          edge.tactile_paving === "yes"
            ? "Sim (OSM)"
            : edge.tactile_paving === "no"
              ? "Não (OSM)"
              : "Não informado";
        const originTxt = edge.osm_tagged ? "Dados reais OSM" : "Estimado (sem tag OSM)";
        const tooltip = `Calçada: ${edge.street} • ${style.label} • Piso: ${edge.surface} • Piso tátil: ${tactileTxt} • [${originTxt}]`;

        L.polyline(offsetSegment(edge.coords, s.offset), {
          color: style.color,
          weight: s.status === "yes" ? 2.5 : 1.8,
          opacity: style.opacity,
          dashArray: style.dashArray,
        })
          .bindTooltip(tooltip, { sticky: true })
          .addTo(group);
      }
    });
  }, [edges, activeSources, showSidewalks]);

  // Camada de arestas colorida pela inclinação real (NBR 9050)
  useEffect(() => {
    const group = layersRef.current?.edges;
    if (!group) return;
    group.clearLayers();

    edges.forEach((edge) => {
      const enabled = activeSources[edge.source];
      L.polyline(edge.coords, {
        color: slopeColor(edge.slope_pct),
        weight: enabled ? 2.5 : 1.5,
        opacity: enabled ? 0.45 : 0.12,
      })
        .bindTooltip(`${edge.street} • Inclinação ${edge.slope_pct}% • Fonte: ${edge.source}`, {
          sticky: true,
        })
        .addTo(group);
    });
  }, [edges, activeSources]);

  // Camada de rotas calculadas (rota ativa colorida segmento a segmento pela inclinação)
  useEffect(() => {
    const group = layersRef.current?.routes;
    if (!group) return;
    group.clearLayers();
    if (!routes) return;

    const objectives: Objective[] = ["mais_rapida", "mais_segura", "menor_inclinacao"];
    objectives.forEach((obj) => {
      const r = routes[obj];
      if (!r || r.coordinates.length < 2) return;
      if (obj !== selectedObjective) {
        L.polyline(r.coordinates, {
          color: "#94a3b8",
          weight: 3,
          opacity: 0.45,
          dashArray: "6 8",
        }).addTo(group);

        // Pill discreta de ETA na rota alternativa (ref. imagem3.png)
        const mid = r.coordinates[Math.floor(r.coordinates.length / 2)];
        const altIcon = L.divIcon({
          className: "",
          html: `<div style="background:#FFFFFF;border:1px solid #DCE7EF;color:#0F1F2B;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 4px 12px rgba(12,51,68,0.14);">${r.eta_minutes} min</div>`,
          iconSize: [0, 0],
          iconAnchor: [24, 12],
        });
        L.marker(mid, { icon: altIcon, interactive: false }).addTo(group);
      }
    });

    const active = routes[selectedObjective];
    if (active && active.coordinates.length >= 2) {
      // Halo escuro por baixo para destaque
      L.polyline(active.coordinates, {
        color: "#020617",
        weight: 10,
        opacity: 0.85,
      }).addTo(group);

      // Segmentos coloridos pela inclinação real
      for (let i = 0; i < active.coordinates.length - 1; i++) {
        const segSlope = active.segments[i]?.slope_pct ?? 0;
        const segStreet = active.segments[i]?.street ?? "Via";
        L.polyline([active.coordinates[i], active.coordinates[i + 1]], {
          color: slopeColor(segSlope),
          weight: 6,
          opacity: 0.98,
        })
          .bindTooltip(`${segStreet} • Inclinação: ${segSlope}%`, { sticky: true })
          .addTo(group);
      }

      // Pill destacada de ETA na rota ativa (ref. imagem3.png)
      const midActive = active.coordinates[Math.floor(active.coordinates.length / 2)];
      const activeIcon = L.divIcon({
        className: "",
        html: `<div style="background:#0C3344;border:2px solid #FFFFFF;color:#FFFFFF;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:800;white-space:nowrap;box-shadow:0 6px 16px rgba(12,51,68,0.32);">${active.eta_minutes} min · ${active.max_slope_pct}%</div>`,
        iconSize: [0, 0],
        iconAnchor: [38, 14],
      });
      L.marker(midActive, { icon: activeIcon, interactive: false }).addTo(group);
    }
  }, [routes, selectedObjective]);

  // Landmarks de Campina Grande
  useEffect(() => {
    const group = layersRef.current?.landmarks;
    if (!group) return;
    group.clearLayers();

    landmarks.forEach((lm) => {
      const icon = L.divIcon({
        className: "",
        html: `<div style="background:#FFFFFF;border:2px solid #0B6E8E;color:#0F1F2B;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 4px 14px rgba(12,51,68,0.18);">${lm.name}</div>`,
        iconSize: [0, 0],
        iconAnchor: [40, 12],
      });
      L.marker([lm.lat, lm.lon], { icon }).addTo(group);
    });
  }, [landmarks]);

  // Pinos A (Origem) e B (Destino) escolhidos pelo usuário
  useEffect(() => {
    const group = layersRef.current?.endpoints;
    if (!group) return;
    group.clearLayers();

    if (originCoords) {
      const iconA = L.divIcon({
        className: "",
        html: `<div style="width:26px;height:26px;border-radius:999px;background:#0B6E8E;border:3px solid #FFFFFF;color:#FFFFFF;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(12,51,68,0.35);">A</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      });
      L.marker(originCoords, { icon: iconA, zIndexOffset: 900 }).addTo(group);
    }

    if (destinationCoords) {
      const iconB = L.divIcon({
        className: "",
        html: `<div style="width:26px;height:26px;border-radius:999px;background:#EA4C23;border:3px solid #FFFFFF;color:#FFFFFF;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(234,76,35,0.4);">B</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      });
      L.marker(destinationCoords, { icon: iconB, zIndexOffset: 900 }).addTo(group);
    }
  }, [originCoords, destinationCoords]);

  // Obstáculos com ícones específicos por tipo
  useEffect(() => {
    const group = layersRef.current?.obstacles;
    if (!group) return;
    group.clearLayers();

    obstacles.forEach((obs) => {
      const src = obs.source as DataSource;
      if (src in activeSources && !activeSources[src]) return;
      const meta = OBSTACLE_ICONS[obs.type] || OBSTACLE_ICONS.bloqueio;
      const borderColor = obs.severity === "bloqueio" ? "#fca5a5" : "#ffffff";
      const icon = L.divIcon({
        className: "",
        html: `<div class="bg-obstacle-badge" title="${obs.title}" style="width:28px;height:28px;border-radius:999px;background:${meta.bg};border:2px solid ${borderColor};display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,0.45);">${meta.svg}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      const marker = L.marker([obs.lat, obs.lon], { icon });

      const container = document.createElement("div");
      container.style.minWidth = "200px";
      container.style.color = "#0f172a";
      container.innerHTML = `
        <div style="font-weight:700;font-size:13px;margin-bottom:4px;">${obs.title}</div>
        <div style="font-size:11px;color:#475569;margin-bottom:6px;">Fonte: <b>${obs.source}</b> • Validações: <b>${obs.verified_count}</b></div>
        <div style="font-size:12px;margin-bottom:8px;">${obs.description}</div>
      `;

      const btnRow = document.createElement("div");
      btnRow.style.display = "flex";
      btnRow.style.gap = "6px";

      const confirmBtn = document.createElement("button");
      confirmBtn.textContent = "Confirmar (+10 XP)";
      confirmBtn.style.cssText =
        "background:#0284c7;color:white;border:none;padding:4px 8px;border-radius:6px;font-size:11px;cursor:pointer;";
      confirmBtn.onclick = () => onVerifyRef.current(obs.id, "confirm");

      const resolveBtn = document.createElement("button");
      resolveBtn.textContent = "Resolvido";
      resolveBtn.style.cssText =
        "background:#10b981;color:white;border:none;padding:4px 8px;border-radius:6px;font-size:11px;cursor:pointer;";
      resolveBtn.onclick = () => onVerifyRef.current(obs.id, "resolve");

      btnRow.appendChild(confirmBtn);
      btnRow.appendChild(resolveBtn);
      container.appendChild(btnRow);

      marker.bindPopup(container);
      marker.addTo(group);
    });
  }, [obstacles, activeSources]);

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${
        isometric ? "isometric-map" : "flat-map"
      } ${pickMode !== "none" ? "cursor-crosshair" : ""}`}
    >
      <div ref={containerRef} className="h-full w-full" />

      {/* Pílula agrupada de controles (ref. imagem3.png & imagem4.png) */}
      <div className="absolute top-20 right-3 z-[1200] flex flex-col divide-y divide-[#DCE7EF] overflow-hidden rounded-[18px] border border-[#DCE7EF] bg-white/95 shadow-[0_8px_24px_-6px_rgba(12,51,68,0.22)] backdrop-blur-md lg:top-4 lg:right-4">
        <button
          onClick={() => setIsometric((v) => !v)}
          title="Alternar vista 3D isométrica"
          className={`flex h-11 items-center justify-center gap-1.5 px-3.5 text-xs font-bold transition ${
            isometric
              ? "bg-[#0B6E8E] text-white"
              : "text-[#0F1F2B] hover:bg-[#EEF8FC]"
          }`}
        >
          <Box className="h-4 w-4" />
          {isometric ? "3D" : "2D"}
        </button>

        <button
          onClick={() => setShowSidewalks((v) => !v)}
          title="Mostrar ou ocultar calçadas"
          className={`flex h-11 items-center justify-center gap-1.5 px-3.5 text-xs font-bold transition ${
            showSidewalks
              ? "bg-[#EEF8FC] text-[#0B6E8E]"
              : "text-[#526777] hover:bg-[#F0F5F8]"
          }`}
        >
          <Footprints className="h-4 w-4" />
          Calçadas
        </button>
      </div>

      {/* Legenda de Inclinação, Calçadas & Ícones de Obstáculos */}
      <div className="bg-glass-sheet pointer-events-auto absolute bottom-4 left-4 z-[1000] hidden max-w-xs rounded-[20px] p-3.5 text-[11px] text-[#0F1F2B] lg:block">
        <div className="mb-1.5 font-bold text-[#0F1F2B]">Inclinação (NBR 9050)</div>
        <div className="mb-2 flex flex-wrap gap-x-3 gap-y-1 font-medium text-[#526777]">
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-3 rounded-sm bg-[#16A34A]" /> ≤3% Plano
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-3 rounded-sm bg-[#0284C7]" /> 3–5% Leve
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-3 rounded-sm bg-[#D97706]" /> 5–8.3% Rampa
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-3 rounded-sm bg-[#DC2626]" /> &gt;8.3% Crítico
          </span>
        </div>

        <div className="mb-1 font-bold text-[#0F1F2B]">Calçadas</div>
        <div className="mb-2 flex flex-wrap gap-x-3 gap-y-1 font-medium text-[#526777]">
          <span className="flex items-center gap-1">
            <span className="h-0.5 w-3.5 bg-[#0284C7]" /> Acessível
          </span>
          <span className="flex items-center gap-1">
            <span className="h-0.5 w-3.5 border-b-2 border-dashed border-[#D97706]" /> Estreita/Piso
          </span>
          <span className="flex items-center gap-1">
            <span className="h-0.5 w-3.5 border-b-2 border-dashed border-[#EA4C23]" /> Sem rampa
          </span>
        </div>

        <div className="mb-1 font-bold text-[#0F1F2B]">Obstáculos</div>
        <div className="grid grid-cols-2 gap-x-2 gap-y-1 font-medium text-[#526777]">
          {Object.entries(OBSTACLE_ICONS).map(([key, item]) => (
            <div key={key} className="flex items-center gap-1.5">
              <span
                className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
                style={{ background: item.bg }}
                dangerouslySetInnerHTML={{ __html: item.svg.replace(/14/g, "10") }}
              />
              <span className="truncate">{item.label}</span>
            </div>
          ))}
        </div>
      </div>

      {pickMode !== "none" && (
        <div
          className={`pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-[1000] rounded-full px-4 py-2 text-xs font-bold text-white shadow-lg ${
            pickMode === "report"
              ? "bg-[#7C3AED] ring-2 ring-purple-200"
              : pickMode === "origin"
                ? "bg-[#0B6E8E] ring-2 ring-sky-200"
                : "bg-[#EA4C23] ring-2 ring-orange-200"
          }`}
        >
          {pickMode === "report"
            ? "Toque no mapa para marcar o obstáculo"
            : pickMode === "origin"
              ? "Toque em qualquer rua no mapa para definir a origem (A)"
              : "Toque em qualquer rua no mapa para definir o destino (B)"}
        </div>
      )}
    </div>
  );
});
