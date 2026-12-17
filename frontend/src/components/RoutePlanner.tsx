import { ShieldCheck, TrendingDown, Zap, AlertTriangle } from "lucide-react";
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
}: RoutePlannerProps) {
  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-400">Origem (Campina Grande)</label>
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
          <label className="mb-1 block text-xs font-medium text-slate-400">Destino</label>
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

      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Objetivo da Rota
          </span>
          {loading && <span className="text-xs text-sky-400">Calculando...</span>}
        </div>

        <div className="space-y-2">
          {(Object.keys(OBJECTIVE_META) as Objective[]).map((obj) => {
            const meta = OBJECTIVE_META[obj];
            const Icon = meta.icon;
            const route = routes?.[obj];
            const active = selectedObjective === obj;

            return (
              <button
                key={obj}
                onClick={() => onSelectObjective(obj)}
                className={`w-full rounded-xl border p-3 text-left transition ${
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
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs font-medium text-sky-300">
                      {route.eta_minutes} min
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-400">{meta.desc}</p>

                {route && (
                  <div className="mt-2 flex items-center gap-3 text-xs text-slate-300">
                    <span>{route.distance_m} m</span>
                    <span>•</span>
                    <span>Incl. máx: {route.max_slope_pct}%</span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3 text-amber-400" />
                      {route.obstacles_count}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
