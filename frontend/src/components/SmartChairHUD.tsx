import { Activity, BatteryCharging, Cpu, Gauge, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import type { ChairTelemetry } from "../types";

interface SmartChairHUDProps {
  telemetry: ChairTelemetry;
  isSimulating: boolean;
  simSpeed: 1 | 2;
  voiceEnabled: boolean;
  hasRoute: boolean;
  progressPct: number;
  onToggleSim: () => void;
  onResetSim: () => void;
  onToggleSpeed: () => void;
  onToggleVoice: () => void;
}

const MODE_BADGE: Record<ChairTelemetry["mode"], string> = {
  Cruzeiro: "bg-sky-500/20 text-sky-300 border-sky-500/40",
  "Modo Rampa": "bg-amber-500/20 text-amber-300 border-amber-500/40",
  "Frenagem Preventiva": "bg-red-500/20 text-red-300 border-red-500/40",
  Parada: "bg-slate-800 text-slate-300 border-slate-700",
};

export function SmartChairHUD({
  telemetry,
  isSimulating,
  simSpeed,
  voiceEnabled,
  hasRoute,
  progressPct,
  onToggleSim,
  onResetSim,
  onToggleSpeed,
  onToggleVoice,
}: SmartChairHUDProps) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 shadow-xl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-sky-400" />
          <h3 className="text-sm font-bold text-slate-100">Cadeira Inteligente (Embarcado)</h3>
        </div>
        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${MODE_BADGE[telemetry.mode]}`}>
          {telemetry.mode}
        </span>
      </div>

      {/* Controles de Simulação */}
      <div className="mt-3 flex items-center gap-2">
        <button
          disabled={!hasRoute}
          onClick={onToggleSim}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isSimulating ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {isSimulating ? "Pausar" : progressPct > 0 && progressPct < 100 ? "Retomar" : "Simular Trajeto"}
        </button>

        <button
          onClick={onResetSim}
          title="Reiniciar simulação"
          className="rounded-lg border border-slate-700 bg-slate-800 p-2 text-slate-300 hover:bg-slate-700"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <button
          onClick={onToggleSpeed}
          title="Velocidade da simulação"
          className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
        >
          {simSpeed}x
        </button>

        <button
          onClick={onToggleVoice}
          title={voiceEnabled ? "Áudio TTS ativo" : "Áudio TTS mudo"}
          className={`rounded-lg border p-2 transition ${
            voiceEnabled
              ? "border-sky-500/50 bg-sky-500/15 text-sky-300"
              : "border-slate-700 bg-slate-800 text-slate-400"
          }`}
        >
          {voiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Barra de Progresso */}
      <div className="mt-3">
        <div className="mb-1 flex justify-between text-[11px] text-slate-400">
          <span>Progresso na rota</span>
          <span>{Math.round(progressPct)}%</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-sky-400 transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Telemetria */}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-center">
          <Gauge className="mx-auto h-3.5 w-3.5 text-sky-400" />
          <div className="mt-1 text-base font-bold text-slate-100">{telemetry.speedKmh.toFixed(1)}</div>
          <div className="text-[10px] text-slate-400">km/h</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-center">
          <Activity className="mx-auto h-3.5 w-3.5 text-amber-400" />
          <div className="mt-1 text-base font-bold text-slate-100">{telemetry.slopePct.toFixed(1)}%</div>
          <div className="text-[10px] text-slate-400">Inclinação</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-center">
          <BatteryCharging className="mx-auto h-3.5 w-3.5 text-emerald-400" />
          <div className="mt-1 text-base font-bold text-slate-100">{telemetry.batteryPct}%</div>
          <div className="text-[10px] text-slate-400">Bateria</div>
        </div>
      </div>

      {/* Log de Automações */}
      <div className="mt-3">
        <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Automações Executadas
        </div>
        <div className="max-h-28 space-y-1 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950 p-2 text-[11px]">
          {telemetry.logs.length === 0 ? (
            <div className="text-slate-500">Inicie a simulação para acompanhar as automações embarcadas.</div>
          ) : (
            telemetry.logs.map((log, idx) => (
              <div
                key={idx}
                className={
                  log.type === "alert"
                    ? "text-amber-300"
                    : log.type === "auto"
                      ? "text-sky-300"
                      : "text-slate-400"
                }
              >
                <span className="text-slate-500">[{log.time}]</span> {log.text}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
