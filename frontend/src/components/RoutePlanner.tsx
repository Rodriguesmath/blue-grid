import { useEffect, useState } from "react";
import {
  ShieldCheck,
  TrendingDown,
  Zap,
  AlertTriangle,
  Navigation,
  Volume2,
  VolumeX,
  Pause,
  RotateCcw,
  Crosshair,
  Search,
} from "lucide-react";
import type { Objective, RouteAccessibility, RouteOption } from "../types";
import type { PlaceOption } from "../api";
import { searchPlaces } from "../api";
import { buildManeuvers } from "../utils/navigation";
import { getSlopeBand, ROUTE_OBJECTIVES } from "../design-kit/tokens";
import { ElevationProfile } from "./ElevationProfile";

interface RoutePlannerProps {
  originPlace: PlaceOption | null;
  destinationPlace: PlaceOption | null;
  pickMode: "none" | "origin" | "destination" | "report";
  onSelectOriginPlace: (place: PlaceOption) => void;
  onSelectDestinationPlace: (place: PlaceOption) => void;
  onRequestPickMode: (mode: "origin" | "destination") => void;
  selectedObjective: Objective;
  onSelectObjective: (obj: Objective) => void;
  routes: Record<Objective, RouteOption> | null;
  loading: boolean;
  isNavigating: boolean;
  progressPct: number;
  simSpeed: 1 | 2;
  voiceEnabled: boolean;
  onToggleNav: () => void;
  onStartObjective?: (obj: Objective) => void;
  onResetNav: () => void;
  onToggleSpeed: () => void;
  onToggleVoice: () => void;
}

function formatPt(value: number, digits = 1): string {
  return value.toFixed(digits).replace(".", ",");
}

function streetTone(pct: number): { text: string; bar: string } {
  if (pct < 45) return { text: "text-[#16A34A]", bar: "bg-[#16A34A]" };
  if (pct < 55) return { text: "text-[#D97706]", bar: "bg-[#D97706]" };
  return { text: "text-[#EA4C23]", bar: "bg-[#EA4C23]" };
}

function effortTone(index: number): string {
  if (index <= 2) return "text-[#16A34A]";
  if (index === 3) return "text-[#D97706]";
  return "text-[#EA4C23]";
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
    <div className="mt-2.5 space-y-2">
      <div className="grid grid-cols-3 gap-1.5">
        <div
          className="rounded-[14px] border border-[#DCE7EF] bg-[#F0F5F8] px-2.5 py-2"
          title="% do trajeto na pista: trechos sem calçada utilizável (estreita, sem rampa, piso ruim ou obstáculo)"
        >
          <div className="text-[10px] font-semibold uppercase tracking-wide text-[#526777]">Na pista</div>
          <div className={`bg-tabular text-sm font-extrabold leading-tight ${street.text}`}>
            {formatPt(metrics.street_share_pct)}%
          </div>
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-[#DCE7EF]">
            <div
              className={`h-full rounded-full ${street.bar}`}
              style={{ width: `${Math.min(100, Math.max(0, metrics.street_share_pct))}%` }}
            />
          </div>
        </div>

        <div
          className="rounded-[14px] border border-[#DCE7EF] bg-[#F0F5F8] px-2.5 py-2"
          title={`Índice de esforço 1 a 5, a partir de distância, subida, inclinação, piso e trechos sem rampa. ${climb}.`}
        >
          <div className="text-[10px] font-semibold uppercase tracking-wide text-[#526777]">Esforço</div>
          <div className={`bg-tabular text-sm font-extrabold leading-none ${effortTone(metrics.effort_index)}`}>
            {metrics.effort_index}/5
          </div>
          <div className={`text-[11px] font-bold leading-tight ${effortTone(metrics.effort_index)}`}>
            {metrics.effort_label}
          </div>
          <div className="text-[10px] text-[#526777]">{climb}</div>
        </div>

        <div
          className="rounded-[14px] border border-[#DCE7EF] bg-[#F0F5F8] px-2.5 py-2"
          title={`Estimativa de gasto calórico da propulsão manual para ${metrics.assumed_user_mass_kg} kg. Não inclui metabolismo basal.`}
        >
          <div className="text-[10px] font-semibold uppercase tracking-wide text-[#526777]">Calorias</div>
          <div className="bg-tabular text-sm font-extrabold leading-tight text-[#0F1F2B]">
            ~{metrics.calories_kcal}
          </div>
          <div className="mt-0.5 text-[10px] text-[#526777]">
            kcal · {metrics.assumed_user_mass_kg} kg
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 text-[11px] font-medium text-[#526777]">
        <AlertTriangle className="h-3.5 w-3.5 text-[#D97706]" />
        {obstacleLabel(obstacles)}
      </div>
    </div>
  );
}

const OBJECTIVE_ICON: Record<Objective, typeof TrendingDown> = {
  menor_inclinacao: TrendingDown,
  mais_segura: ShieldCheck,
  mais_rapida: Zap,
};

function PlaceSearchInput({
  label,
  value,
  picking,
  onSelect,
  onPickOnMap,
}: {
  label: string;
  value: PlaceOption | null;
  picking: boolean;
  onSelect: (p: PlaceOption) => void;
  onPickOnMap: () => void;
}) {
  const [query, setQuery] = useState(value?.name ?? "");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<PlaceOption[]>([]);

  useEffect(() => {
    setQuery(value?.name ?? "");
  }, [value?.node_id, value?.name]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    searchPlaces(query === value?.name ? "" : query).then((list) => {
      if (active) setResults(list);
    });
    return () => {
      active = false;
    };
  }, [query, open, value?.name]);

  return (
    <div className="relative">
      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#526777]">
        {label}
      </label>
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#526777]" />
          <input
            type="text"
            value={query}
            placeholder="Digite qualquer rua ou local..."
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 160)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            className="w-full rounded-[12px] border border-[#DCE7EF] bg-white py-2 pr-3 pl-8 text-sm font-medium text-[#0F1F2B] focus:border-[#0B6E8E] focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={onPickOnMap}
          title={`Escolher ${label.toLowerCase()} no mapa`}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border transition ${
            picking
              ? "border-[#0B6E8E] bg-[#0B6E8E] text-white shadow-sm"
              : "border-[#DCE7EF] bg-white text-[#526777] hover:border-[#0B6E8E] hover:text-[#0B6E8E]"
          }`}
        >
          <Crosshair className="h-4 w-4" />
        </button>
      </div>

      {open && results.length > 0 && (
        <div className="absolute right-0 left-0 z-[1400] mt-1 max-h-48 overflow-y-auto rounded-[14px] border border-[#DCE7EF] bg-white p-1 shadow-[0_12px_28px_-6px_rgba(12,51,68,0.22)]">
          {results.map((item) => (
            <button
              key={`${item.kind}-${item.node_id}`}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(item);
                setQuery(item.name);
                setOpen(false);
              }}
              className="flex w-full items-center justify-between gap-2 rounded-[10px] px-2.5 py-2 text-left text-xs font-medium text-[#0F1F2B] hover:bg-[#EEF8FC]"
            >
              <span className="truncate">{item.name}</span>
              <span className="shrink-0 rounded-full bg-[#F0F5F8] px-2 py-0.5 text-[10px] font-semibold text-[#526777]">
                {item.kind === "landmark" ? "Marco" : "Rua"}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function RoutePlanner({
  originPlace,
  destinationPlace,
  pickMode,
  onSelectOriginPlace,
  onSelectDestinationPlace,
  onRequestPickMode,
  selectedObjective,
  onSelectObjective,
  routes,
  loading,
  isNavigating,
  progressPct,
  simSpeed,
  voiceEnabled,
  onToggleNav,
  onStartObjective,
  onResetNav,
  onToggleSpeed,
  onToggleVoice,
}: RoutePlannerProps) {
  const activeRoute = routes?.[selectedObjective];
  const streetSteps = buildManeuvers(activeRoute);

  return (
    <div className="space-y-3.5">
      {/* Origem & Destino livres (Busca por rua + Escolher no mapa) */}
      <div className="space-y-2 rounded-[20px] border border-[#DCE7EF] bg-[#F0F5F8] p-3">
        <PlaceSearchInput
          label="Origem"
          value={originPlace}
          picking={pickMode === "origin"}
          onSelect={onSelectOriginPlace}
          onPickOnMap={() => onRequestPickMode("origin")}
        />
        <PlaceSearchInput
          label="Destino"
          value={destinationPlace}
          picking={pickMode === "destination"}
          onSelect={onSelectDestinationPlace}
          onPickOnMap={() => onRequestPickMode("destination")}
        />
      </div>

      {/* Opções de Rota (Estilo Design Kit "To Vieste") */}
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#526777]">
            Opções de rota
          </span>
          {loading && <span className="shrink-0 text-xs font-semibold text-[#0B6E8E]">Calculando...</span>}
        </div>

        <div className="space-y-2.5">
          {(Object.keys(OBJECTIVE_ICON) as Objective[]).map((obj) => {
            const spec = ROUTE_OBJECTIVES[obj];
            const Icon = OBJECTIVE_ICON[obj];
            const route = routes?.[obj];
            const active = selectedObjective === obj;
            const slopeBand = route ? getSlopeBand(route.max_slope_pct) : null;

            return (
              <div
                key={obj}
                role="button"
                tabIndex={0}
                onClick={() => onSelectObjective(obj)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectObjective(obj);
                  }
                }}
                className={`cursor-pointer rounded-[22px] bg-white p-3.5 text-left transition ${
                  active
                    ? "border-2 border-[#0B6E8E] shadow-[0_12px_28px_-8px_rgba(11,110,142,0.22)]"
                    : "border border-[#DCE7EF] hover:border-[#B0DDF0]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold"
                    style={{ backgroundColor: spec.softBg, color: spec.accentColor }}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {spec.label}
                  </span>

                  {route && slopeBand && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                      style={{ backgroundColor: slopeBand.softBg, color: slopeBand.textColor }}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: slopeBand.color }}
                      />
                      Máx {formatPt(route.max_slope_pct)}%
                    </span>
                  )}
                </div>

                {route ? (
                  <>
                    <div className="mt-2.5 flex items-center justify-between gap-3">
                      <div>
                        <div className="bg-tabular text-[26px] font-extrabold leading-none tracking-tight text-[#0F1F2B]">
                          {route.eta_minutes} min
                        </div>
                        <div className="mt-1 text-xs font-medium text-[#526777]">
                          {route.distance_m} m · Média {formatPt(route.avg_slope_pct)}%
                        </div>
                      </div>

                      {onStartObjective && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onStartObjective(obj);
                          }}
                          className="flex h-11 min-w-[60px] items-center justify-center rounded-full bg-[#0C3344] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#0B6E8E]"
                        >
                          IR
                        </button>
                      )}
                    </div>
                    <RouteMetrics metrics={route.accessibility} obstacles={route.obstacles_count} />
                  </>
                ) : (
                  <p className="mt-2 text-xs text-[#526777]">{spec.shortDesc}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Controles de Navegação (Alvos táteis >= 48px) */}
      <div className="flex items-center gap-2">
        <button
          disabled={!activeRoute}
          onClick={onToggleNav}
          className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[#0B6E8E] px-4 text-sm font-bold text-white shadow-md transition hover:bg-[#095873] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isNavigating ? <Pause className="h-4 w-4" /> : <Navigation className="h-4 w-4" />}
          {isNavigating
            ? "Pausar"
            : progressPct > 0 && progressPct < 100
              ? "Retomar"
              : "Iniciar Navegação"}
        </button>

        <button
          onClick={onResetNav}
          title="Reiniciar rota"
          className="flex h-12 w-12 items-center justify-center rounded-full border border-[#DCE7EF] bg-white text-[#526777] hover:bg-[#F0F5F8]"
        >
          <RotateCcw className="h-4 w-4" />
        </button>

        <button
          onClick={onToggleSpeed}
          title="Velocidade da demonstração"
          className="flex h-12 w-12 items-center justify-center rounded-full border border-[#DCE7EF] bg-white text-xs font-bold text-[#0F1F2B] hover:bg-[#F0F5F8]"
        >
          {simSpeed}x
        </button>

        <button
          onClick={onToggleVoice}
          title={voiceEnabled ? "Voz neural ativa" : "Voz silenciada"}
          className={`flex h-12 w-12 items-center justify-center rounded-full border transition ${
            voiceEnabled
              ? "border-[#B0DDF0] bg-[#EEF8FC] text-[#0B6E8E]"
              : "border-[#DCE7EF] bg-white text-[#526777]"
          }`}
        >
          {voiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        </button>
      </div>

      {/* Perfil Altimétrico & Inclinação (Padrão Google Maps / Strava / Komoot) */}
      {activeRoute && <ElevationProfile route={activeRoute} progressPct={progressPct} />}

      {/* Itinerário Turn-by-Turn */}
      {streetSteps.length > 0 && (
        <div className="rounded-[18px] border border-[#DCE7EF] bg-white p-3">
          <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#526777]">
            <span>Passo a passo ({streetSteps.length} vias)</span>
            {progressPct > 0 && <span className="text-[#0B6E8E]">{Math.round(progressPct)}%</span>}
          </div>
          <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1 text-xs">
            {streetSteps.map((st, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 rounded-[12px] bg-[#F0F5F8] px-2.5 py-1.5"
              >
                <div className="truncate font-medium text-[#0F1F2B]">
                  <span className="mr-1.5 font-bold text-[#0B6E8E]">{idx + 1}.</span>
                  {st.instructionAtStart}
                </div>
                <div className="bg-tabular shrink-0 text-[11px] font-semibold text-[#526777]">
                  {Math.round(st.distanceM)}m ·{" "}
                  <span
                    className={
                      st.maxSlope > 8.33
                        ? "text-[#DC2626]"
                        : st.maxSlope > 5
                          ? "text-[#D97706]"
                          : "text-[#16A34A]"
                    }
                  >
                    {formatPt(st.maxSlope)}%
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
