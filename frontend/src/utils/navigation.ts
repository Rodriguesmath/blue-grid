import type { RouteOption } from "../types";

export type TurnDirection = "left" | "right" | "straight" | "arrive";

export interface ManeuverStep {
  street: string;
  distanceM: number;
  maxSlope: number;
  turnAtEnd: TurnDirection;
  nextStreet: string | null;
  instructionAtStart: string;
  startCoordIdx: number;
  endCoordIdx: number;
}

export interface TimelineSegment {
  startDistM: number;
  endDistM: number;
  lengthM: number;
  lat1: number;
  lon1: number;
  lat2: number;
  lon2: number;
  bearingDeg: number;
  nextBearingDeg: number;
  slopePct: number;
  street: string;
  maneuverIdx: number;
  maneuverEndDistM: number;
  nextTurn: TurnDirection;
  nextInstruction: string;
}

export interface RouteTimeline {
  totalDistM: number;
  segments: TimelineSegment[];
  maneuvers: ManeuverStep[];
}

export interface SampledNavPose {
  lat: number;
  lon: number;
  headingDeg: number;
  slopePct: number;
  street: string;
  distToNextTurnM: number;
  remainingTotalM: number;
  progressPct: number;
  nextTurn: TurnDirection;
  nextInstruction: string;
  maneuverIdx: number;
  finished: boolean;
}

export function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function lerpAngleDeg(fromDeg: number, toDeg: number, t: number): number {
  const delta = ((toDeg - fromDeg + 540) % 360) - 180;
  return (fromDeg + delta * t + 360) % 360;
}

function classifyTurn(
  prevStart: [number, number],
  vertex: [number, number],
  nextEnd: [number, number]
): TurnDirection {
  const b1 = bearingDeg(prevStart[0], prevStart[1], vertex[0], vertex[1]);
  const b2 = bearingDeg(vertex[0], vertex[1], nextEnd[0], nextEnd[1]);
  const delta = ((b2 - b1 + 540) % 360) - 180;
  if (delta < -25) return "left";
  if (delta > 25) return "right";
  return "straight";
}

export function turnText(turn: TurnDirection, nextStreet: string | null): string {
  if (turn === "arrive" || !nextStreet) return "Chegada ao destino";
  if (turn === "left") return `Vire à esquerda na ${nextStreet}`;
  if (turn === "right") return `Vire à direita na ${nextStreet}`;
  return `Siga em frente na ${nextStreet}`;
}

export function buildManeuvers(route: RouteOption | null | undefined): ManeuverStep[] {
  if (!route || route.segments.length === 0 || route.coordinates.length < 2) return [];

  const grouped: {
    street: string;
    distanceM: number;
    maxSlope: number;
    startCoordIdx: number;
    endCoordIdx: number;
  }[] = [];

  route.segments.forEach((seg, idx) => {
    const last = grouped[grouped.length - 1];
    if (last && last.street === seg.street) {
      last.distanceM += seg.distance_m;
      last.maxSlope = Math.max(last.maxSlope, seg.slope_pct);
      last.endCoordIdx = idx + 1;
    } else {
      grouped.push({
        street: seg.street,
        distanceM: seg.distance_m,
        maxSlope: seg.slope_pct,
        startCoordIdx: idx,
        endCoordIdx: idx + 1,
      });
    }
  });

  return grouped.map((g, i) => {
    const next = grouped[i + 1] ?? null;
    let turnAtEnd: TurnDirection = "arrive";
    if (next) {
      const vIdx = g.endCoordIdx;
      const pPrev = route.coordinates[Math.max(0, vIdx - 1)];
      const pVertex = route.coordinates[vIdx];
      const pNext = route.coordinates[Math.min(route.coordinates.length - 1, vIdx + 1)];
      turnAtEnd = classifyTurn(pPrev, pVertex, pNext);
    }

    let instructionAtStart = `Siga pela ${g.street}`;
    if (i > 0) {
      const prevStep = grouped[i - 1];
      const vIdx = prevStep.endCoordIdx;
      const pPrev = route.coordinates[Math.max(0, vIdx - 1)];
      const pVertex = route.coordinates[vIdx];
      const pNext = route.coordinates[Math.min(route.coordinates.length - 1, vIdx + 1)];
      const enteredTurn = classifyTurn(pPrev, pVertex, pNext);
      instructionAtStart = turnText(enteredTurn, g.street);
    }

    return {
      street: g.street,
      distanceM: g.distanceM,
      maxSlope: g.maxSlope,
      turnAtEnd,
      nextStreet: next ? next.street : null,
      instructionAtStart,
      startCoordIdx: g.startCoordIdx,
      endCoordIdx: g.endCoordIdx,
    };
  });
}

export function buildRouteTimeline(route: RouteOption | null | undefined): RouteTimeline | null {
  if (!route || route.coordinates.length < 2 || route.segments.length === 0) return null;
  const maneuvers = buildManeuvers(route);
  const rawSegs: TimelineSegment[] = [];
  let cursorM = 0;

  for (let mIdx = 0; mIdx < maneuvers.length; mIdx++) {
    const m = maneuvers[mIdx];
    const maneuverStartM = cursorM;
    const maneuverEndDistM = maneuverStartM + m.distanceM;
    const nextInstr = turnText(m.turnAtEnd, m.nextStreet);

    for (let segIdx = m.startCoordIdx; segIdx < m.endCoordIdx; segIdx++) {
      const [lat1, lon1] = route.coordinates[segIdx];
      const [lat2, lon2] = route.coordinates[segIdx + 1];
      const seg = route.segments[segIdx];
      const lengthM = Math.max(0.5, seg?.distance_m ?? 10);
      const b = bearingDeg(lat1, lon1, lat2, lon2);

      rawSegs.push({
        startDistM: cursorM,
        endDistM: cursorM + lengthM,
        lengthM,
        lat1,
        lon1,
        lat2,
        lon2,
        bearingDeg: b,
        nextBearingDeg: b,
        slopePct: seg?.slope_pct ?? 0,
        street: m.street,
        maneuverIdx: mIdx,
        maneuverEndDistM,
        nextTurn: m.turnAtEnd,
        nextInstruction: nextInstr,
      });
      cursorM += lengthM;
    }
  }

  for (let i = 0; i < rawSegs.length - 1; i++) {
    rawSegs[i].nextBearingDeg = rawSegs[i + 1].bearingDeg;
  }

  return {
    totalDistM: cursorM,
    segments: rawSegs,
    maneuvers,
  };
}

export function sampleRouteAtDistance(timeline: RouteTimeline, distM: number): SampledNavPose {
  const clamped = Math.max(0, Math.min(timeline.totalDistM, distM));
  const finished = clamped >= timeline.totalDistM - 0.01;
  const segs = timeline.segments;

  // Busca binária pelo segmento correspondente à distância atual
  let lo = 0;
  let hi = segs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (segs[mid].endDistM < clamped) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }

  const seg = segs[lo];
  const localDist = clamped - seg.startDistM;
  const t = seg.lengthM > 0 ? Math.max(0, Math.min(1, localDist / seg.lengthM)) : 0;

  const lat = seg.lat1 + (seg.lat2 - seg.lat1) * t;
  const lon = seg.lon1 + (seg.lon2 - seg.lon1) * t;

  // Suaviza a rotação da seta nos últimos 5m do segmento para virar de forma orgânica na esquina
  const blendWindowM = Math.min(5.0, seg.lengthM * 0.45);
  const distToSegEnd = seg.lengthM - localDist;
  let headingDeg = seg.bearingDeg;
  if (blendWindowM > 0 && distToSegEnd < blendWindowM) {
    const turnT = 1 - distToSegEnd / blendWindowM;
    headingDeg = lerpAngleDeg(seg.bearingDeg, seg.nextBearingDeg, turnT * 0.5);
  }

  return {
    lat,
    lon,
    headingDeg,
    slopePct: seg.slopePct,
    street: seg.street,
    distToNextTurnM: Math.max(0, Math.round(seg.maneuverEndDistM - clamped)),
    remainingTotalM: Math.max(0, Math.round(timeline.totalDistM - clamped)),
    progressPct: timeline.totalDistM > 0 ? (clamped / timeline.totalDistM) * 100 : 0,
    nextTurn: finished ? "arrive" : seg.nextTurn,
    nextInstruction: finished ? "Você chegou ao destino" : seg.nextInstruction,
    maneuverIdx: seg.maneuverIdx,
    finished,
  };
}
