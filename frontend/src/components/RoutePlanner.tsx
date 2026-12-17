import { ShieldCheck, TrendingDown, Zap, AlertTriangle, Navigation, Volume2, VolumeX, Pause, RotateCcw } from "lucide-react";
import type { Landmark, Objective, RouteOption } from "../types";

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
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Rotas Acessíveis
          </span>
          {loading && <span className="text-xs text-sky-400">Calculando...</span>}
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
                {route ? (
                  <div className="mt-1 flex items-center gap-2.5 text-[11px] text-slate-300">
                    <span>{route.distance_m} m</span>
                    <span>•</span>
                    <span>Incl. máx {route.max_slope_pct}%</span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3 text-amber-400" />
                      {route.obstacles_count} alertas
                    </span>
                  </div>
                ) : (
                  <p className="mt-0.5 text-[11px] text-slate-400">{meta.desc}</p>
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
