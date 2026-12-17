import type { RouteOption } from "../types";

interface ElevationProfileProps {
  route: RouteOption;
  progressPct: number;
}

function slopeHex(slopePct: number): string {
  if (slopePct <= 3.0) return "#16A34A";
  if (slopePct <= 5.0) return "#0284C7";
  if (slopePct <= 8.33) return "#D97706";
  return "#DC2626";
}

export function ElevationProfile({ route, progressPct }: ElevationProfileProps) {
  const pts = route.elevation_profile;
  if (!pts || pts.length < 2) return null;

  const width = 320;
  const height = 74;
  const padX = 4;
  const padTop = 8;
  const padBottom = 8;

  const totalDist = Math.max(1, pts[pts.length - 1].distance_m || route.distance_m);
  const elevs = pts.map((p) => p.elevation_m);
  const minElev = Math.min(...elevs);
  const maxElev = Math.max(...elevs);
  const spanElev = Math.max(4, maxElev - minElev);

  const toX = (d: number) => padX + (d / totalDist) * (width - padX * 2);
  const toY = (e: number) =>
    padTop + (1 - (e - minElev) / spanElev) * (height - padTop - padBottom);

  const baselineY = height - padBottom;

  // Segmentos individuais coloridos por inclinação (padrão Strava / Komoot / Google Maps)
  const segPolygons = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const x1 = toX(p1.distance_m);
    const y1 = toY(p1.elevation_m);
    const x2 = toX(p2.distance_m);
    const y2 = toY(p2.elevation_m);
    const segSlope = route.segments[i]?.slope_pct ?? 0;
    const color = slopeHex(segSlope);
    segPolygons.push({ i, x1, y1, x2, y2, color });
  }

  // Posição atual durante a navegação
  const clampedPct = Math.max(0, Math.min(100, progressPct));
  const cursorDist = (clampedPct / 100) * totalDist;
  const cursorX = toX(cursorDist);
  let cursorElev = pts[0].elevation_m;
  for (let i = 0; i < pts.length - 1; i++) {
    if (cursorDist >= pts[i].distance_m && cursorDist <= pts[i + 1].distance_m) {
      const segLen = Math.max(0.1, pts[i + 1].distance_m - pts[i].distance_m);
      const t = (cursorDist - pts[i].distance_m) / segLen;
      cursorElev = pts[i].elevation_m + (pts[i + 1].elevation_m - pts[i].elevation_m) * t;
      break;
    }
  }
  const cursorY = toY(cursorElev);

  return (
    <div className="rounded-[18px] border border-[#DCE7EF] bg-white p-3">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#526777]">
          Perfil de inclinação
        </span>
        <span className="bg-tabular text-[11px] font-semibold text-[#526777]">
          {Math.round(minElev)}m – {Math.round(maxElev)}m
          {route.accessibility.climb_m > 0 && (
            <span className="ml-1.5 font-bold text-[#0F1F2B]">
              (+{route.accessibility.climb_m.toFixed(1).replace(".", ",")} m)
            </span>
          )}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[74px] w-full overflow-visible"
        role="img"
        aria-label="Perfil altimétrico e inclinação da rota"
      >
        {/* Linhas de grade horizontais sutis */}
        <line x1={padX} y1={padTop} x2={width - padX} y2={padTop} stroke="#E2E8F0" strokeDasharray="3 3" strokeWidth="1" />
        <line x1={padX} y1={baselineY} x2={width - padX} y2={baselineY} stroke="#CBD5E1" strokeWidth="1" />

        {/* Área preenchida por trecho com cor NBR 9050 */}
        {segPolygons.map((s) => (
          <g key={s.i}>
            <polygon
              points={`${s.x1},${baselineY} ${s.x1},${s.y1} ${s.x2},${s.y2} ${s.x2},${baselineY}`}
              fill={s.color}
              fillOpacity={0.22}
            />
            <line
              x1={s.x1}
              y1={s.y1}
              x2={s.x2}
              y2={s.y2}
              stroke={s.color}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </g>
        ))}

        {/* Cursor ao vivo durante a navegação */}
        {clampedPct > 0 && (
          <g>
            <line
              x1={cursorX}
              y1={padTop}
              x2={cursorX}
              y2={baselineY}
              stroke="#0B6E8E"
              strokeWidth="1.5"
              strokeDasharray="2 2"
            />
            <circle cx={cursorX} cy={cursorY} r="4.5" fill="#0B6E8E" stroke="#FFFFFF" strokeWidth="2" />
          </g>
        )}
      </svg>

      {/* Escala compacta padrão NBR 9050 */}
      <div className="mt-1.5 flex items-center justify-between text-[10px] font-semibold text-[#526777]">
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#16A34A]" /> ≤3%
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#0284C7]" /> 3–5%
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#D97706]" /> 5–8,3%
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#DC2626]" /> &gt;8,3%
        </span>
      </div>
    </div>
  );
}
