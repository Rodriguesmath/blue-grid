import {
  AlertTriangle,
  BatteryCharging,
  Flag,
  Gauge,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Square,
  TrendingDown,
} from "lucide-react";
import { CHAIR_MODE_SPECS, getSlopeBand } from "../tokens";
import type { ChairTelemetry, MultimodalAlert } from "../../types";

export interface TelemetryDockProps {
  /**
   * "glass" = dock translúcido 3-cards + scrubber (referência imagem2.png)
   * "sheet" = bottom sheet de navegação ativa + alerta âmbar embutido (referência imagem3.png)
   */
  variant?: "glass" | "sheet";
  telemetry: ChairTelemetry;
  etaLabel?: string;
  remainingDistanceM?: number;
  progressPct: number;
  isSimulating: boolean;
  simSpeed: 1 | 2;
  activeAlert?: MultimodalAlert | null;
  onToggleSim: () => void;
  onResetSim: () => void;
  onToggleSpeed: () => void;
}

export function TelemetryDock({
  variant = "glass",
  telemetry,
  etaLabel = "11:48",
  remainingDistanceM = 420,
  progressPct,
  isSimulating,
  simSpeed,
  activeAlert,
  onToggleSim,
  onResetSim,
  onToggleSpeed,
}: TelemetryDockProps) {
  const modeSpec = CHAIR_MODE_SPECS[telemetry.mode];
  const slopeBand = getSlopeBand(telemetry.slopePct);

  if (variant === "sheet") {
    return (
      <div className="rounded-[28px] border border-[#DCE7EF] bg-white p-4 shadow-[0_-10px_36px_-8px_rgba(12,51,68,0.18)]">
        {/* Grab handle */}
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#CBD5E1]" />

        {/* Cabeçalho de chegada + controles Pause / Stop (referência imagem3.png) */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="bg-tabular text-[30px] font-extrabold leading-none tracking-tight text-[#0F1F2B]">
                {etaLabel}
              </span>
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                style={{ backgroundColor: modeSpec.softBg, color: modeSpec.color }}
              >
                {modeSpec.label}
              </span>
            </div>
            <div className="bg-tabular mt-1 text-xs font-medium text-[#526777]">
              Chegada · {remainingDistanceM} m restantes · {telemetry.speedKmh.toFixed(1)} km/h ·{" "}
              {telemetry.batteryPct}% bat.
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleSpeed}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F0F5F8] text-xs font-extrabold text-[#0F1F2B] transition hover:bg-[#DCE7EF]"
              title="Velocidade da simulação"
            >
              {simSpeed}x
            </button>
            <button
              type="button"
              onClick={onToggleSim}
              aria-label={isSimulating ? "Pausar simulação" : "Iniciar simulação"}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F0F5F8] text-[#0F1F2B] transition hover:bg-[#DCE7EF]"
            >
              {isSimulating ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={onResetSim}
              aria-label="Parar e reiniciar"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EA4C23] text-white shadow-sm transition hover:bg-[#DC2626]"
            >
              <Square className="h-4 w-4 fill-current" />
            </button>
          </div>
        </div>

        {/* Barra de progresso fina */}
        <div className="mt-3.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E6EFF5]">
          <div
            className="h-full rounded-full bg-[#0B6E8E] transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
          />
        </div>

        {/* Alerta multimodal embutido estilo "Strong current ahead" (imagem3.png) */}
        {activeAlert && (
          <div
            className="mt-3.5 flex items-center justify-between gap-3 rounded-[16px] border px-3.5 py-2.5"
            style={{
              backgroundColor:
                activeAlert.severity === "critical"
                  ? "#FEF2F2"
                  : activeAlert.severity === "warning"
                    ? "#FFF7ED"
                    : "#EEF8FC",
              borderColor:
                activeAlert.severity === "critical"
                  ? "#FCA5A5"
                  : activeAlert.severity === "warning"
                    ? "#FCD34D"
                    : "#B0DDF0",
            }}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <AlertTriangle
                className="h-5 w-5 shrink-0"
                style={{
                  color:
                    activeAlert.severity === "critical"
                      ? "#DC2626"
                      : activeAlert.severity === "warning"
                        ? "#D97706"
                        : "#0B6E8E",
                }}
              />
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#526777]">
                  {activeAlert.distanceM > 0
                    ? `À frente · em ${activeAlert.distanceM} m`
                    : "Automação embarcada ativa"}
                </div>
                <div className="truncate text-sm font-bold text-[#0F1F2B]">
                  {activeAlert.title}
                </div>
              </div>
            </div>
            <span
              className="bg-tabular shrink-0 rounded-full bg-white/80 px-2.5 py-1 text-xs font-extrabold"
              style={{
                color:
                  activeAlert.severity === "critical"
                    ? "#DC2626"
                    : activeAlert.severity === "warning"
                      ? "#B45309"
                      : "#0B6E8E",
              }}
            >
              {telemetry.speedKmh.toFixed(1)} km/h
            </span>
          </div>
        )}
      </div>
    );
  }

  // Variante "glass": Dock translúcido com 3 sub-cards + scrubber (referência imagem2.png)
  return (
    <div className="bg-glass-dock rounded-[28px] p-4 text-white">
      {/* Cabeçalho compacto de modo + controles */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold"
          style={{ backgroundColor: modeSpec.darkPillBg, color: modeSpec.darkPillText }}
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: modeSpec.color }}
          />
          {modeSpec.label}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleSpeed}
            className="flex h-10 min-w-[40px] items-center justify-center rounded-full bg-white/12 px-2.5 text-xs font-bold text-white transition hover:bg-white/20"
          >
            {simSpeed}x
          </button>
          <button
            type="button"
            onClick={onToggleSim}
            aria-label={isSimulating ? "Pausar" : "Iniciar"}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0EA5E9] text-[#082032] transition hover:bg-[#38BDF8]"
          >
            {isSimulating ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onResetSim}
            aria-label="Reiniciar"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white transition hover:bg-white/20"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 3 Sub-cards translúcidos de telemetria (referência imagem2.png) */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-[18px] border border-white/15 bg-white/10 p-3 text-center">
          <Gauge className="mx-auto h-4 w-4 text-sky-300" />
          <div className="bg-tabular mt-1 text-2xl font-extrabold leading-none">
            {telemetry.speedKmh.toFixed(1)}
          </div>
          <div className="mt-1 text-[11px] font-medium text-white/75">km/h</div>
        </div>

        <div className="rounded-[18px] border border-white/15 bg-white/10 p-3 text-center">
          <TrendingDown className="mx-auto h-4 w-4" style={{ color: slopeBand.color }} />
          <div className="bg-tabular mt-1 text-2xl font-extrabold leading-none">
            {telemetry.slopePct.toFixed(1)}%
          </div>
          <div className="mt-1 text-[11px] font-medium text-white/75">Inclinação</div>
        </div>

        <div className="rounded-[18px] border border-white/15 bg-white/10 p-3 text-center">
          <BatteryCharging className="mx-auto h-4 w-4 text-emerald-300" />
          <div className="bg-tabular mt-1 text-2xl font-extrabold leading-none">
            {telemetry.batteryPct}%
          </div>
          <div className="mt-1 text-[11px] font-medium text-white/75">Bateria</div>
        </div>
      </div>

      {/* Scrubber de progresso origem → destino (referência imagem2.png) */}
      <div className="mt-3.5 flex items-center gap-2.5">
        <MapPin className="h-4 w-4 shrink-0 text-white/80" />
        <div className="relative h-2 flex-1 rounded-full bg-white/25">
          <div
            className="h-full rounded-full bg-white transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
          />
          <div
            className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#EA4C23] shadow-md transition-all duration-300"
            style={{ left: `${Math.min(100, Math.max(0, progressPct))}%` }}
          />
        </div>
        <Flag className="h-4 w-4 shrink-0 text-white/80" />
      </div>
    </div>
  );
}
