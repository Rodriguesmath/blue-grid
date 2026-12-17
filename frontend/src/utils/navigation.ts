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

export interface NavSimPoint {
  lat: number;
  lon: number;
  slopePct: number;
  street: string;
  distToNextTurnM: number;
  nextTurn: TurnDirection;
  nextInstruction: string;
  maneuverIdx: number;
}

function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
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

export function buildSimPoints(route: RouteOption | null | undefined): NavSimPoint[] {
  if (!route || route.coordinates.length < 2 || route.segments.length === 0) return [];
  const maneuvers = buildManeuvers(route);
  const pts: NavSimPoint[] = [];

  for (let mIdx = 0; mIdx < maneuvers.length; mIdx++) {
    const m = maneuvers[mIdx];
    let remainingInManeuver = m.distanceM;
    const nextInstr = turnText(m.turnAtEnd, m.nextStreet);

    for (let segIdx = m.startCoordIdx; segIdx < m.endCoordIdx; segIdx++) {
      const [lat1, lon1] = route.coordinates[segIdx];
      const [lat2, lon2] = route.coordinates[segIdx + 1];
      const seg = route.segments[segIdx];
      const segDist = seg?.distance_m ?? 10;
      const slopePct = seg?.slope_pct ?? 0;
      const steps = 10;

      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        pts.push({
          lat: lat1 + (lat2 - lat1) * t,
          lon: lon1 + (lon2 - lon1) * t,
          slopePct,
          street: m.street,
          distToNextTurnM: Math.max(0, Math.round(remainingInManeuver - segDist * t)),
          nextTurn: m.turnAtEnd,
          nextInstruction: nextInstr,
          maneuverIdx: mIdx,
        });
      }
      remainingInManeuver -= segDist;
    }
  }

  const last = route.coordinates[route.coordinates.length - 1];
  const lastM = maneuvers[maneuvers.length - 1];
  pts.push({
    lat: last[0],
    lon: last[1],
    slopePct: 0,
    street: lastM?.street ?? "Destino",
    distToNextTurnM: 0,
    nextTurn: "arrive",
    nextInstruction: "Você chegou ao destino",
    maneuverIdx: Math.max(0, maneuvers.length - 1),
  });

  return pts;
}
