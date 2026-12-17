import { useState } from "react";
import { ChevronDown, ChevronUp, Cpu } from "lucide-react";
import type { ChairTelemetry } from "../types";

interface SmartChairHUDProps {
  telemetry: ChairTelemetry;
}

const MODE_BADGE: Record<ChairTelemetry["mode"], string> = {
  Cruzeiro: "bg-sky-500/20 text-sky-300",
  "Modo Rampa": "bg-amber-500/20 text-amber-300",
  "Frenagem Preventiva": "bg-red-500/20 text-red-300",
  Parada: "bg-slate-800 text-slate-400",
};

export function SmartChairHUD({ telemetry }: SmartChairHUDProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
      <button
        onClick={() => setExpanded((e) => !e)}
        className="flex w-full items-center justify-between text-left"
      >
        <div className="flex items-center gap-2">
          <Cpu className="h-3.5 w-3.5 text-sky-400" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Telemetria da Cadeira
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${MODE_BADGE[telemetry.mode]}`}>
            {telemetry.mode}
          </span>
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          )}
        </div>
      </button>

      {/* Resumo compacto em 1 linha */}
      <div className="mt-2 flex items-center justify-between rounded-lg bg-slate-950/70 px-3 py-1.5 text-xs text-slate-300">
        <span>
          Vel: <b className="text-slate-100">{telemetry.speedKmh.toFixed(1)}</b> km/h
        </span>
        <span>
          Incl: <b className="text-amber-300">{telemetry.slopePct.toFixed(1)}%</b>
        </span>
        <span>
          Bat: <b className="text-emerald-400">{telemetry.batteryPct}%</b>
        </span>
      </div>

      {expanded && (
        <div className="mt-2 max-h-24 space-y-1 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950 p-2 text-[11px]">
          {telemetry.logs.length === 0 ? (
            <div className="text-slate-500">Sem eventos de telemetria no momento.</div>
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
      )}
    </div>
  );
}
