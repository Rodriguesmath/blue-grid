import { ShieldCheck, TrendingDown, Zap, AlertTriangle, Navigation, Volume2, VolumeX, Pause, RotateCcw } from "lucide-react";
import type { Landmark, Objective, RouteAccessibility, RouteOption } from "../types";

interface RoutePlannerProps {
  landmarks: Landmark[];
  originId: string;
  destinationId: string;
  onChangeOrigin: (id: string) => void;
  onChangeDestination: (id: string) => void;
  selectedObjective: Objective;
  onSelectObjective: (obj: Objective) => void;
  routes: Record<Objective, RouteOption> | null;
  loading: boolean;
  isNavigating: boolean;
  progressPct: number;
  simSpeed: 1 | 2;
  voiceEnabled: boolean;
  onToggleNav: () => void;
  onResetNav: () => void;
  onToggleSpeed: () => void;
  onToggleVoice: () => void;
}

function formatPt(value: number, digits = 1): string {
  return value.toFixed(digits).replace(".", ",");
}

function streetTone(pct: number): { text: string; bar: string } {
  if (pct < 45) return { text: "text-emerald-300", bar: "bg-emerald-400" };
  if (pct < 55) return { text: "text-amber-300", bar: "bg-amber-400" };
  return { text: "text-orange-300", bar: "bg-orange-400" };
}

function effortTone(index: number): string {
  if (index <= 2) return "text-emerald-300";
  if (index === 3) return "text-amber-300";
  return "text-orange-300";
}

function obstacleLabel(count: number): string {
  if (count === 0) return "Nenhum obstáculo próximo";
  if (count === 1) return "1 obstáculo próximo";
  return `${count} obstáculos próximos`;
}

function RouteMetrics({ metrics, obstacles }: { metrics: RouteAccessibility; obstacles: number }) {
  const street = streetTone(metrics.street_share_pct);
  const climb =
    metrics.climb_m > 0 ? `+${formatPt(metrics.climb_m)} m de subida` : "sem subida";

  return (
    <div className="mt-2 space-y-2">
      <div className="grid grid-cols-3 gap-1.5">
        <div
          className="rounded-lg border border-slate-800 bg-slate-950/70 px-2 py-1.5"
          title="% do trajeto na pista: trechos sem calçada utilizável (estreita, sem rampa, piso ruim ou obstáculo)"
        >
          <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Na pista</div>
          <div className={`text-sm font-bold leading-tight ${street.text}`}>
            {formatPt(metrics.street_share_pct)}%
          </div>
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full ${street.bar}`}
              style={{ width: `${Math.min(100, Math.max(0, metrics.street_share_pct))}%` }}
            />
          </div>
        </div>

        <div
          className="rounded-lg border border-slate-800 bg-slate-950/70 px-2 py-1.5"
          title={`Índice de esforço 1 a 5, a partir de distância, subida, inclinação, piso e trechos sem rampa. ${climb}.`}
        >
          <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Esforço</div>
          <div className={`text-sm font-bold leading-none ${effortTone(metrics.effort_index)}`}>
            {metrics.effort_index}
          </div>
          <div className={`text-[11px] font-semibold leading-tight ${effortTone(metrics.effort_index)}`}>
            {metrics.effort_label}
          </div>
          <div className="text-[10px] text-slate-500">{climb}</div>
        </div>

        <div
          className="rounded-lg border border-slate-800 bg-slate-950/70 px-2 py-1.5"
          title={`Estimativa de gasto calórico da propulsão manual para ${metrics.assumed_user_mass_kg} kg. Não inclui metabolismo basal.`}
        >
          <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Calorias</div>
          <div className="text-sm font-bold leading-tight text-slate-100">~{metrics.calories_kcal}</div>
          <div className="mt-0.5 text-[10px] text-slate-500">
            estimativa · {metrics.assumed_user_mass_kg} kg
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 text-[11px] text-slate-400">
        <AlertTriangle className="h-3 w-3 text-amber-400" />
        {obstacleLabel(obstacles)}
      </div>
    </div>
  );
}

const OBJECTIVE_META: Record<
  Objective,
  { label: string; desc: string; icon: typeof TrendingDown; color: string }
> = {
  menor_inclinacao: {
    label: "Menor Inclinação",
    desc: "Evita ladeiras acentuadas",
    icon: TrendingDown,
    color: "text-sky-400",
  },
  mais_segura: {
    label: "Mais Segura",
    desc: "Desvia de obstáculos e piso ruim",
    icon: ShieldCheck,
    color: "text-emerald-400",
  },
  mais_rapida: {
    label: "Mais Rápida",
    desc: "Menor distância acessível",
    icon: Zap,
    color: "text-amber-400",
  },
};

export function RoutePlanner({
  landmarks,
  originId,
  destinationId,
  onChangeOrigin,
  onChangeDestination,
  selectedObjective,
  onSelectObjective,
  routes,
  loading,
  isNavigating,
  progressPct,
  simSpeed,
  voiceEnabled,
  onToggleNav,
  onResetNav,
  onToggleSpeed,
  onToggleVoice,
}: RoutePlannerProps) {
  const activeRoute = routes?.[selectedObjective];

  // Agrupa segmentos consecutivos da mesma rua para estilo Google Maps
  const streetSteps = activeRoute
    ? activeRoute.segments.reduce<
        { street: string; distanceM: number; maxSlope: number }[]
      >((acc, seg) => {
        const last = acc[acc.length - 1];
        if (last && last.street === seg.street) {
          last.distanceM += seg.distance_m;
          last.maxSlope = Math.max(last.maxSlope, seg.slope_pct);
        } else {
          acc.push({ street: seg.street, distanceM: seg.distance_m, maxSlope: seg.slope_pct });
        }
        return acc;
      }, [])
    : [];

  return (
    <div className="space-y-3.5">
      <div className="space-y-2">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-400">Origem</label>
          <select
            value={originId}
            onChange={(e) => onChangeOrigin(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
          >
            {landmarks.map((lm) => (
              <option key={lm.node_id} value={lm.node_id}>
                {lm.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-400">Destino</label>
          <select
            value={destinationId}
            onChange={(e) => onChangeDestination(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
          >
            {landmarks.map((lm) => (
              <option key={lm.node_id} value={lm.node_id}>
                {lm.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Opções de Rota (Estilo Google Maps) */}
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Compare as rotas
            </span>
            <p className="text-[11px] text-slate-500">Tempo, % na pista, esforço e calorias</p>
          </div>
          {loading && <span className="shrink-0 text-xs text-sky-400">Calculando...</span>}
        </div>

        <div className="space-y-1.5">
          {(Object.keys(OBJECTIVE_META) as Objective[]).map((obj) => {
            const meta = OBJECTIVE_META[obj];
            const Icon = meta.icon;
            const route = routes?.[obj];
            const active = selectedObjective === obj;

            return (
              <button
                key={obj}
                onClick={() => onSelectObjective(obj)}
                className={`w-full rounded-xl border p-2.5 text-left transition ${
                  active
                    ? "border-sky-500 bg-sky-500/10 shadow-sm shadow-sky-500/20"
                    : "border-slate-800 bg-slate-900/70 hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Icon className={`h-4 w-4 ${meta.color}`} />
                    <span className="text-sm font-semibold text-slate-100">{meta.label}</span>
                  </div>
                  {route && (
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs font-bold text-sky-300">
                      {route.eta_minutes} min
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">{meta.desc}</p>

                {route && (
                  <>
                    <div className="mt-1.5 flex items-center gap-3 text-xs text-slate-300">
                      <span>{route.distance_m} m</span>
                      <span>•</span>
                      <span>Incl. máx: {formatPt(route.max_slope_pct)}%</span>
                    </div>
                    <RouteMetrics metrics={route.accessibility} obstacles={route.obstacles_count} />
                  </>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Botão Principal de Navegação (Estilo Google Maps) */}
      <div className="flex items-center gap-2">
        <button
          disabled={!activeRoute}
          onClick={onToggleNav}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-sky-500/25 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isNavigating ? <Pause className="h-4 w-4" /> : <Navigation className="h-4 w-4" />}
          {isNavigating
            ? "Pausar Navegação"
            : progressPct > 0 && progressPct < 100
              ? "Retomar Navegação"
              : "Iniciar Navegação"}
        </button>

        <button
          onClick={onResetNav}
          title="Reiniciar rota"
          className="rounded-xl border border-slate-700 bg-slate-900 p-2.5 text-slate-300 hover:bg-slate-800"
        >
          <RotateCcw className="h-4 w-4" />
        </button>

        <button
          onClick={onToggleSpeed}
          title="Velocidade da demonstração"
          className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-800"
        >
          {simSpeed}x
        </button>

        <button
          onClick={onToggleVoice}
          title={voiceEnabled ? "Voz ativa" : "Voz silenciada"}
          className={`rounded-xl border p-2.5 transition ${
            voiceEnabled
              ? "border-sky-500/50 bg-sky-500/15 text-sky-300"
              : "border-slate-700 bg-slate-900 text-slate-400"
          }`}
        >
          {voiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        </button>
      </div>

      {/* Itinerário Turn-by-Turn */}
      {streetSteps.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
          <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Passo a passo ({streetSteps.length} vias)</span>
            {progressPct > 0 && <span className="text-sky-400">{Math.round(progressPct)}%</span>}
          </div>
          <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1 text-xs">
            {streetSteps.map((st, idx) => (
              <div key={idx} className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/70 px-2.5 py-1.5">
                <div className="truncate text-slate-200">
                  <span className="mr-1.5 font-bold text-sky-400">{idx + 1}.</span>
                  {st.street}
                </div>
                <div className="shrink-0 text-[11px] text-slate-400">
                  {Math.round(st.distanceM)}m •{" "}
                  <span
                    className={
                      st.maxSlope > 8.33
                        ? "text-red-400"
                        : st.maxSlope > 5
                          ? "text-amber-400"
                          : "text-emerald-400"
                    }
                  >
                    {st.maxSlope}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
