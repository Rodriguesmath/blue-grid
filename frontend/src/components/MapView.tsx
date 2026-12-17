import { useEffect, useRef } from "react";
import L from "leaflet";
import type { DataSource, Landmark, MapEdge, Objective, Obstacle, RouteOption } from "../types";

interface MapViewProps {
  center: { lat: number; lon: number };
  edges: MapEdge[];
  landmarks: Landmark[];
  obstacles: Obstacle[];
  routes: Record<Objective, RouteOption> | null;
  selectedObjective: Objective;
  chairPosition: [number, number] | null;
  reportMode: boolean;
  activeSources: Record<DataSource, boolean>;
  onMapClickForReport: (lat: number, lon: number) => void;
  onVerifyObstacle: (obsId: string, action: "confirm" | "resolve") => void;
}

const SOURCE_COLORS: Record<DataSource, string> = {
  curated: "#38bdf8",
  crowdsourcing: "#a855f7",
  cv_streetview: "#f59e0b",
  robot: "#10b981",
};

const SEVERITY_COLORS: Record<string, string> = {
  bloqueio: "#ef4444",
  alta: "#f97316",
  media: "#eab308",
};

export function MapView({
  center,
  edges,
  landmarks,
  obstacles,
  routes,
  selectedObjective,
  chairPosition,
  reportMode,
  activeSources,
  onMapClickForReport,
  onVerifyObstacle,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<{
    edges: L.LayerGroup;
    routes: L.LayerGroup;
    landmarks: L.LayerGroup;
    obstacles: L.LayerGroup;
    chair: L.LayerGroup;
  } | null>(null);

  const reportModeRef = useRef(reportMode);
  reportModeRef.current = reportMode;
  const onMapClickRef = useRef(onMapClickForReport);
  onMapClickRef.current = onMapClickForReport;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [center.lat, center.lon],
      zoom: 16,
      zoomControl: false,
    });

    L.control.zoom({ position: "bottomright" }).addTo(map);

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    layersRef.current = {
      edges: L.layerGroup().addTo(map),
      routes: L.layerGroup().addTo(map),
      landmarks: L.layerGroup().addTo(map),
      obstacles: L.layerGroup().addTo(map),
      chair: L.layerGroup().addTo(map),
    };

    map.on("click", (e: L.LeafletMouseEvent) => {
      if (reportModeRef.current) {
        onMapClickRef.current(e.latlng.lat, e.latlng.lng);
      }
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [center.lat, center.lon]);

  // Camada de arestas (fontes do ecossistema)
  useEffect(() => {
    const group = layersRef.current?.edges;
    if (!group) return;
    group.clearLayers();

    edges.forEach((edge) => {
      if (!activeSources[edge.source]) return;
      L.polyline(edge.coords, {
        color: SOURCE_COLORS[edge.source] || "#38bdf8",
        weight: 2.5,
        opacity: 0.35,
      })
        .bindTooltip(`${edge.street} • Inclinação ${edge.slope_pct}% • Fonte: ${edge.source}`, {
          sticky: true,
        })
        .addTo(group);
    });
  }, [edges, activeSources]);

  // Camada de rotas calculadas
  useEffect(() => {
    const group = layersRef.current?.routes;
    if (!group) return;
    group.clearLayers();
    if (!routes) return;

    const objectives: Objective[] = ["mais_rapida", "mais_segura", "menor_inclinacao"];
    objectives.forEach((obj) => {
      const r = routes[obj];
      if (!r || r.coordinates.length < 2) return;
      const isSelected = obj === selectedObjective;
      L.polyline(r.coordinates, {
        color: isSelected ? "#38bdf8" : "#94a3b8",
        weight: isSelected ? 7 : 3,
        opacity: isSelected ? 0.95 : 0.45,
        dashArray: isSelected ? undefined : "6 8",
      }).addTo(group);
    });
  }, [routes, selectedObjective]);

  // Landmarks de Campina Grande
  useEffect(() => {
    const group = layersRef.current?.landmarks;
    if (!group) return;
    group.clearLayers();

    landmarks.forEach((lm) => {
      const icon = L.divIcon({
        className: "",
        html: `<div style="background:#0f172a;border:2px solid #38bdf8;color:#e2e8f0;padding:2px 7px;border-radius:999px;font-size:11px;font-weight:600;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.5);">${lm.name}</div>`,
        iconSize: [0, 0],
        iconAnchor: [40, 12],
      });
      L.marker([lm.lat, lm.lon], { icon }).addTo(group);
    });
  }, [landmarks]);

  // Obstáculos
  useEffect(() => {
    const group = layersRef.current?.obstacles;
    if (!group) return;
    group.clearLayers();

    obstacles.forEach((obs) => {
      const color = SEVERITY_COLORS[obs.severity] || "#eab308";
      const marker = L.circleMarker([obs.lat, obs.lon], {
        radius: obs.severity === "bloqueio" ? 10 : 8,
        color: "#0f172a",
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      });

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
      confirmBtn.onclick = () => onVerifyObstacle(obs.id, "confirm");

      const resolveBtn = document.createElement("button");
      resolveBtn.textContent = "Resolvido";
      resolveBtn.style.cssText =
        "background:#10b981;color:white;border:none;padding:4px 8px;border-radius:6px;font-size:11px;cursor:pointer;";
      resolveBtn.onclick = () => onVerifyObstacle(obs.id, "resolve");

      btnRow.appendChild(confirmBtn);
      btnRow.appendChild(resolveBtn);
      container.appendChild(btnRow);

      marker.bindPopup(container);
      marker.addTo(group);
    });
  }, [obstacles, onVerifyObstacle]);

  // Avatar da Cadeira Inteligente durante simulação
  useEffect(() => {
    const group = layersRef.current?.chair;
    if (!group) return;
    group.clearLayers();
    if (!chairPosition) return;

    const icon = L.divIcon({
      className: "",
      html: `<div style="width:28px;height:28px;border-radius:999px;background:#0ea5e9;border:3px solid #ffffff;box-shadow:0 0 16px #38bdf8;display:flex;align-items:center;justify-content:center;font-size:14px;">♿</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });
    L.marker(chairPosition, { icon, zIndexOffset: 1000 }).addTo(group);
  }, [chairPosition]);

  return (
    <div className={`relative h-full w-full ${reportMode ? "cursor-crosshair" : ""}`}>
      <div ref={containerRef} className="h-full w-full" />
      {reportMode && (
        <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-[1000] rounded-full bg-purple-600/95 px-4 py-2 text-xs font-semibold text-white shadow-lg ring-2 ring-purple-300">
          Modo Pokémon GO ativo: clique no mapa para reportar um obstáculo (+25 XP)
        </div>
      )}
    </div>
  );
}
