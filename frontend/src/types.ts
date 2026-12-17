export type Objective = "menor_inclinacao" | "mais_segura" | "mais_rapida";
export type DataSource = "curated" | "crowdsourcing" | "cv_streetview" | "robot";

export interface Landmark {
  id: string;
  name: string;
  node_id: string;
  lat: number;
  lon: number;
}

export interface Obstacle {
  id: string;
  title: string;
  type: string;
  severity: "media" | "alta" | "bloqueio";
  source: DataSource | string;
  lat: number;
  lon: number;
  verified_count: number;
  description: string;
}

export interface MapEdge {
  u: string;
  v: string;
  street: string;
  slope_pct: number;
  surface: string;
  surface_from_osm: boolean;
  surface_quality: number;
  width_m: number;
  has_ramp: boolean;
  sidewalk_left: "yes" | "no" | "nao_mapeado";
  sidewalk_right: "yes" | "no" | "nao_mapeado";
  tactile_paving: string | null;
  osm_tagged: boolean;
  source: DataSource;
  coords: [[number, number], [number, number]];
}

export interface SidewalkFeature {
  id: string;
  kind: "sidewalk" | "pedestrian" | "crossing" | "steps" | "no_sidewalk";
  name: string;
  surface: string;
  tactile_paving: string | null;
  coords: [number, number][];
}

export interface MapFeatures {
  city: string;
  center: { lat: number; lon: number };
  landmarks: Landmark[];
  obstacles: Obstacle[];
  edges: MapEdge[];
  sidewalks: SidewalkFeature[];
}

export interface RouteAccessibility {
  street_share_pct: number;
  effort_index: number;
  effort_label: string;
  effort_score: number;
  calories_kcal: number;
  calories_is_estimate: boolean;
  climb_m: number;
  missing_ramp_crossings: number;
  assumed_user_mass_kg: number;
}

export interface RouteOption {
  objective: Objective;
  node_ids: string[];
  coordinates: [number, number][];
  distance_m: number;
  max_slope_pct: number;
  avg_slope_pct: number;
  eta_minutes: number;
  obstacles_count: number;
  obstacles_on_route: Obstacle[];
  elevation_profile: { distance_m: number; elevation_m: number }[];
  segments: {
    street: string;
    distance_m: number;
    slope_pct: number;
    source: DataSource;
    has_ramp: boolean;
    on_street_fraction: number;
  }[];
  accessibility: RouteAccessibility;
}

export interface MultimodalAlert {
  id: string;
  title: string;
  message: string;
  severity: "info" | "warning" | "critical";
  distanceM: number;
  source?: string;
}

export interface ChairTelemetry {
  speedKmh: number;
  slopePct: number;
  batteryPct: number;
  mode: "Cruzeiro" | "Modo Rampa" | "Frenagem Preventiva" | "Parada";
  logs: { time: string; text: string; type: "info" | "auto" | "alert" }[];
}
