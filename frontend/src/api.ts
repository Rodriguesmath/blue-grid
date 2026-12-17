import type { MapFeatures, Objective, Obstacle, RouteOption } from "./types";

const API_BASE = "/api";

export interface PlaceOption {
  id: string;
  name: string;
  node_id: string;
  lat: number;
  lon: number;
  kind: "landmark" | "street" | "pin";
}

export async function fetchMapFeatures(): Promise<MapFeatures> {
  const res = await fetch(`${API_BASE}/map/features`);
  if (!res.ok) throw new Error("Falha ao carregar dados do mapa");
  return res.json();
}

export async function searchPlaces(q = ""): Promise<PlaceOption[]> {
  const res = await fetch(`${API_BASE}/map/places?q=${encodeURIComponent(q)}`);
  if (!res.ok) return [];
  const data = await res.json();
  return data.places ?? [];
}

export async function fetchNearestPlace(lat: number, lon: number): Promise<PlaceOption> {
  const res = await fetch(`${API_BASE}/map/nearest?lat=${lat}&lon=${lon}`);
  if (!res.ok) throw new Error("Falha ao localizar rua mais próxima");
  return res.json();
}

export async function calculateRoutes(
  originId: string,
  destinationId: string,
  objective: Objective
): Promise<{ selected_objective: Objective; routes: Record<Objective, RouteOption> }> {
  const res = await fetch(`${API_BASE}/routes/calculate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      origin_id: originId,
      destination_id: destinationId,
      objective,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Falha ao calcular rotas");
  }
  return res.json();
}

export async function reportObstacle(payload: {
  title: string;
  type: string;
  severity: "media" | "alta" | "bloqueio";
  lat: number;
  lon: number;
  description?: string;
}): Promise<{ obstacle: Obstacle; xp_awarded: number; message: string }> {
  const res = await fetch(`${API_BASE}/obstacles`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Falha ao reportar obstáculo");
  return res.json();
}

export async function verifyObstacle(
  obsId: string,
  action: "confirm" | "resolve"
): Promise<{ obstacle: Obstacle; xp_awarded: number }> {
  const res = await fetch(`${API_BASE}/obstacles/${obsId}/verify`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action }),
  });
  if (!res.ok) throw new Error("Falha ao validar obstáculo");
  return res.json();
}
