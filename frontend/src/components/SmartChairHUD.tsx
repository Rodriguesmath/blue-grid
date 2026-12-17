import { useState } from "react";
import { ChevronDown, ChevronUp, Cpu } from "lucide-react";
import type { ChairTelemetry } from "../types";
import { CHAIR_MODE_SPECS } from "../design-kit/tokens";

interface SmartChairHUDProps {
  telemetry: ChairTelemetry;
}

export function SmartChairHUD({ telemetry }: SmartChairHUDProps) {
  const [expanded, setExpanded] = useState(false);
  const modeSpec = CHAIR_MODE_SPECS[telemetry.mode];

  return (
    <div className="rounded-[18px] border border-[#DCE7EF] bg-white p-3">
      <button
        onClick={() => setExpanded((e) => !e)}
        className="flex w-full items-center justify-between text-left"
      >
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-[#0B6E8E]" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#526777]">
            Telemetria da Cadeira
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span
            className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
            style={{ backgroundColor: modeSpec.softBg, color: modeSpec.color }}
          >
            {modeSpec.label}
          </span>
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-[#526777]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#526777]" />
          )}
        </div>
      </button>

      {/* Resumo compacto em 1 linha */}
      <div className="bg-tabular mt-2 flex items-center justify-between rounded-[12px] bg-[#F0F5F8] px-3 py-1.5 text-xs text-[#526777]">
        <span>
          Vel: <b className="text-[#0F1F2B]">{telemetry.speedKmh.toFixed(1)}</b> km/h
        </span>
        <span>
          Incl: <b className="text-[#D97706]">{telemetry.slopePct.toFixed(1)}%</b>
        </span>
        <span>
          Bat: <b className="text-[#16A34A]">{telemetry.batteryPct}%</b>
        </span>
      </div>

      {expanded && (
        <div className="mt-2 max-h-24 space-y-1 overflow-y-auto rounded-[12px] border border-[#DCE7EF] bg-[#F4F8FB] p-2 text-[11px]">
          {telemetry.logs.length === 0 ? (
            <div className="text-[#526777]">Sem eventos de telemetria no momento.</div>
          ) : (
            telemetry.logs.map((log, idx) => (
              <div
                key={idx}
                className={
                  log.type === "alert"
                    ? "font-medium text-[#EA4C23]"
                    : log.type === "auto"
                      ? "font-medium text-[#0B6E8E]"
                      : "text-[#526777]"
                }
              >
                <span className="text-[#526777]">[{log.time}]</span> {log.text}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
