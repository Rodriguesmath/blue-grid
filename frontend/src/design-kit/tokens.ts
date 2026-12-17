/**
 * Blue Grid Design Kit — Tokens Programáticos & Regras de Negócio
 * Espelha fielmente as regras do backend (routing.py, main.py, seed_campina_grande.py)
 * e sintetiza a direção visual da pasta /referencia.
 */
import type { ChairTelemetry, DataSource, Objective, Obstacle } from "../types";

export const BRAND_TOKENS = {
  name: "Blue Grid",
  tagline: "Sua rota. Sua autonomia.",
  city: "Centro de Campina Grande • PB",
  elevationSource: "NASA SRTM 30m DEM + Interpolação Bilinear",
  ttsVoice: "pt-BR-FranciscaNeural",
  colors: {
    oceanPrimary: "#0B6E8E",
    oceanVivid: "#0EA5E9",
    oceanDeep: "#0C3344",
    oceanTint: "#EEF8FC",
    canvasLight: "#F4F8FB",
    surfaceWhite: "#FFFFFF",
    surfaceMuted: "#F0F5F8",
    borderSubtle: "#DCE7EF",
    inkPrimary: "#0F1F2B",
    inkMuted: "#526777",
    hudDark: "#181A1E",
    hudTile: "#252830",
    coralAlert: "#EA4C23",
    amberWarn: "#D97706",
    amberSurface: "#FFF7ED",
    xpPurple: "#7C3AED",
    xpSurface: "#F5F3FF",
  },
  radii: {
    sheet: "28px",
    card: "22px",
    subcard: "16px",
    badge: "14px",
    pill: "9999px",
  },
  touchTargetMinPx: 48,
} as const;

export interface SlopeBandSpec {
  id: "plano" | "leve" | "rampa" | "critico";
  label: string;
  rangeLabel: string;
  nbrClass: "acessivel" | "rampa_moderada" | "critico";
  maxPct: number;
  color: string;
  softBg: string;
  textColor: string;
  chairAction: string;
}

export const NBR9050_SLOPE_BANDS: SlopeBandSpec[] = [
  {
    id: "plano",
    label: "Plano",
    rangeLabel: "≤ 3,0%",
    nbrClass: "acessivel",
    maxPct: 3.0,
    color: "#16A34A",
    softBg: "#DCFCE7",
    textColor: "#14532D",
    chairAction: "Cruzeiro (5,2 km/h)",
  },
  {
    id: "leve",
    label: "Acessível Leve",
    rangeLabel: "3,1% – 5,0%",
    nbrClass: "acessivel",
    maxPct: 5.0,
    color: "#0284C7",
    softBg: "#E0F2FE",
    textColor: "#0C4A6E",
    chairAction: "Cruzeiro / Modo Rampa ≥ 4,5%",
  },
  {
    id: "rampa",
    label: "Rampa Moderada",
    rangeLabel: "5,1% – 8,33%",
    nbrClass: "rampa_moderada",
    maxPct: 8.33,
    color: "#D97706",
    softBg: "#FEF3C7",
    textColor: "#78350F",
    chairAction: "Modo Rampa (3,2 km/h + torque)",
  },
  {
    id: "critico",
    label: "Crítico / Íngreme",
    rangeLabel: "> 8,33%",
    nbrClass: "critico",
    maxPct: 100,
    color: "#DC2626",
    softBg: "#FEE2E2",
    textColor: "#7F1D1D",
    chairAction: "Alerta vocal + descida assistida",
  },
];

export function getSlopeBand(slopePct: number): SlopeBandSpec {
  if (slopePct <= 3.0) return NBR9050_SLOPE_BANDS[0];
  if (slopePct <= 5.0) return NBR9050_SLOPE_BANDS[1];
  if (slopePct <= 8.33) return NBR9050_SLOPE_BANDS[2];
  return NBR9050_SLOPE_BANDS[3];
}

export interface RouteObjectiveSpec {
  id: Objective;
  label: string;
  badge: string;
  shortDesc: string;
  whyTemplate: string;
  accentColor: string;
  softBg: string;
  ruleSummary: string;
}

export const ROUTE_OBJECTIVES: Record<Objective, RouteObjectiveSpec> = {
  menor_inclinacao: {
    id: "menor_inclinacao",
    label: "Menor Inclinação",
    badge: "Menor esforço",
    shortDesc: "Evita ladeiras acentuadas e economiza bateria",
    whyTemplate:
      "Prioriza trechos abaixo de 3% segundo a NBR 9050, reduzindo o consumo energético da cadeira motorizada e evitando rampas críticas.",
    accentColor: "#0B6E8E",
    softBg: "#EEF8FC",
    ruleSummary: "dist × (1 + slope^2.2 × 0.9) × penalidade",
  },
  mais_segura: {
    id: "mais_segura",
    label: "Mais Segura",
    badge: "Mais confortável",
    shortDesc: "Desvia de obstáculos, calçadas estreitas e piso ruim",
    whyTemplate:
      "Seleciona calçadas com largura ≥ 1,2m, rebaixamento de guia confirmado, melhor qualidade de piso e menor incidência de alertas.",
    accentColor: "#059669",
    softBg: "#ECFDF5",
    ruleSummary: "Penaliza largura <1.2m (2.2×), sem rampa (1.8×) e piso",
  },
  mais_rapida: {
    id: "mais_rapida",
    label: "Mais Rápida",
    badge: "Menor distância",
    shortDesc: "Trajeto mais curto mantendo desvio de bloqueios totais",
    whyTemplate:
      "Minimiza a distância total percorrida preservando a regra de segurança que impede rotas por calçadas totalmente bloqueadas.",
    accentColor: "#D97706",
    softBg: "#FFFBEB",
    ruleSummary: "dist × (1 + (penalidade - 1) × 0.15); bloqueio = 1e9",
  },
};

export interface DataSourceSpec {
  id: DataSource;
  label: string;
  shortLabel: string;
  description: string;
  color: string;
  softBg: string;
}

export const ECOSYSTEM_SOURCES: Record<DataSource, DataSourceSpec> = {
  curated: {
    id: "curated",
    label: "Curadoria Técnica",
    shortLabel: "Curadoria",
    description: "Auditoria topográfica SRTM 30m e classificação NBR 9050.",
    color: "#0284C7",
    softBg: "#E0F2FE",
  },
  crowdsourcing: {
    id: "crowdsourcing",
    label: "Crowdsourcing",
    shortLabel: "Comunidade",
    description: "Missões colaborativas no mapa (+25 XP reporte, +10 XP validação).",
    color: "#7C3AED",
    softBg: "#F5F3FF",
  },
  cv_streetview: {
    id: "cv_streetview",
    label: "CV Street View",
    shortLabel: "Visão IA",
    description: "Detecção automática de degraus, obstáculos e largura por imagem.",
    color: "#D97706",
    softBg: "#FEF3C7",
  },
  robot: {
    id: "robot",
    label: "Robô / Sensor IMU",
    shortLabel: "Robô Topo",
    description: "Mapeamento de trepidação de piso e micro-topografia embarcada.",
    color: "#059669",
    softBg: "#D1FAE5",
  },
};

export type ObstacleTypeKey =
  | "bloqueio"
  | "sem_rampa"
  | "piso_irregular"
  | "rampa_ingreme"
  | "calcada_estreita";

export interface ObstacleTypeSpec {
  id: ObstacleTypeKey;
  label: string;
  shortLabel: string;
  color: string;
  softBg: string;
  defaultSeverity: Obstacle["severity"];
}

export const OBSTACLE_TYPES: Record<ObstacleTypeKey, ObstacleTypeSpec> = {
  bloqueio: {
    id: "bloqueio",
    label: "Bloqueio na calçada",
    shortLabel: "Bloqueio",
    color: "#DC2626",
    softBg: "#FEE2E2",
    defaultSeverity: "bloqueio",
  },
  sem_rampa: {
    id: "sem_rampa",
    label: "Sem rampa / Degrau",
    shortLabel: "Sem rampa",
    color: "#EA580C",
    softBg: "#FFEDD5",
    defaultSeverity: "alta",
  },
  piso_irregular: {
    id: "piso_irregular",
    label: "Piso irregular",
    shortLabel: "Piso ruim",
    color: "#CA8A04",
    softBg: "#FEF9C3",
    defaultSeverity: "media",
  },
  rampa_ingreme: {
    id: "rampa_ingreme",
    label: "Rampa íngreme",
    shortLabel: "Rampa",
    color: "#D97706",
    softBg: "#FEF3C7",
    defaultSeverity: "media",
  },
  calcada_estreita: {
    id: "calcada_estreita",
    label: "Calçada estreita (< 90cm)",
    shortLabel: "Estreita",
    color: "#9333EA",
    softBg: "#F3E8FF",
    defaultSeverity: "alta",
  },
};

export const SEVERITY_SPECS: Record<
  Obstacle["severity"],
  {
    label: string;
    graphEffect: string;
    color: string;
    softBg: string;
    borderColor: string;
  }
> = {
  bloqueio: {
    label: "Bloqueio Total",
    graphEffect: "hard_blocked = true (peso 1e9, desvio obrigatório em 45m)",
    color: "#DC2626",
    softBg: "#FEF2F2",
    borderColor: "#FCA5A5",
  },
  alta: {
    label: "Alta",
    graphEffect: "Penalidade 8,0× no grafo + alerta crítico/warning",
    color: "#EA580C",
    softBg: "#FFF7ED",
    borderColor: "#FDBA74",
  },
  media: {
    label: "Média",
    graphEffect: "Penalidade 2,8× no grafo + aviso preventivo",
    color: "#D97706",
    softBg: "#FFFBEB",
    borderColor: "#FCD34D",
  },
};

export const CHAIR_MODE_SPECS: Record<
  ChairTelemetry["mode"],
  {
    label: string;
    targetSpeedKmh: number;
    triggerRule: string;
    color: string;
    softBg: string;
    darkPillBg: string;
    darkPillText: string;
  }
> = {
  Parada: {
    label: "Parada",
    targetSpeedKmh: 0,
    triggerRule: "Aguardando trajeto ou destino alcançado (freio estacionário)",
    color: "#475569",
    softBg: "#F1F5F9",
    darkPillBg: "rgba(148, 163, 184, 0.22)",
    darkPillText: "#E2E8F0",
  },
  Cruzeiro: {
    label: "Cruzeiro",
    targetSpeedKmh: 5.2,
    triggerRule: "Via livre de obstáculos (> 55m) e inclinação < 4,5%",
    color: "#0B6E8E",
    softBg: "#EEF8FC",
    darkPillBg: "rgba(14, 165, 233, 0.25)",
    darkPillText: "#BAE6FD",
  },
  "Modo Rampa": {
    label: "Modo Rampa",
    targetSpeedKmh: 3.2,
    triggerRule: "Inclinação ≥ 4,5% -> controle de torque e descida assistida",
    color: "#D97706",
    softBg: "#FEF3C7",
    darkPillBg: "rgba(245, 158, 11, 0.26)",
    darkPillText: "#FDE68A",
  },
  "Frenagem Preventiva": {
    label: "Frenagem Preventiva",
    targetSpeedKmh: 2.4,
    triggerRule: "Obstáculo ativo a ≤ 55m -> limitação automática + TTS",
    color: "#EA4C23",
    softBg: "#FEE2E2",
    darkPillBg: "rgba(234, 76, 35, 0.28)",
    darkPillText: "#FECACA",
  },
};

export const GAMIFICATION_RULES = {
  reportObstacleXp: 25,
  confirmObstacleXp: 10,
  resolveObstacleXp: 10,
  obstacleGraphRadiusM: 45,
  routeAlertRadiusM: 40,
  liveChairBrakeRadiusM: 55,
  rampModeThresholdPct: 4.5,
} as const;

export const SIDEWALK_LAYER_SPECS = {
  accessible: {
    label: "Calçada mapeada (OSM)",
    color: "#0B6E8E",
    dashArray: undefined,
    opacityMapped: 0.88,
    opacityEstimated: 0.42,
  },
  poorSurface: {
    label: "Piso irregular / baixa qualidade (≤ 2)",
    color: "#D97706",
    dashArray: "6 3",
    opacity: 0.85,
  },
  noRamp: {
    label: "Sem rampa confirmada",
    color: "#EA580C",
    dashArray: "4 4",
    opacity: 0.85,
  },
  noSidewalk: {
    label: "Sem calçada (OSM)",
    color: "#DC2626",
    dashArray: "3 5",
    opacity: 0.85,
  },
} as const;

export const ISOMETRIC_3D_SPEC = {
  perspectivePx: 1050,
  rotateXDeg: 46,
  rotateZDeg: -12,
  scale: 1.26,
  transition: "transform 0.6s cubic-bezier(0.22, 1, 0.36, 1)",
} as const;

export const CAMPINA_GRANDE_LANDMARKS = [
  { id: "praca_bandeira", name: "Praça da Bandeira", elevationM: 552.4 },
  { id: "parque_povo", name: "Parque do Povo (R. Sebastião Donato)", elevationM: 541.8 },
  { id: "acude_velho", name: "Acesso Açude Velho (R. Cel. Salvino)", elevationM: 534.2 },
  { id: "maciel_pinheiro", name: "Rua Maciel Pinheiro", elevationM: 556.1 },
  { id: "terminal_integracao", name: "Terminal de Integração (Centro)", elevationM: 548.9 },
] as const;
