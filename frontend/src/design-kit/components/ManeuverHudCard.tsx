import { AlertOctagon, CornerUpLeft, CornerUpRight, Navigation, Volume2, VolumeX } from "lucide-react";
import { CHAIR_MODE_SPECS, getSlopeBand } from "../tokens";
import type { ChairTelemetry } from "../../types";

export interface ManeuverHudCardProps {
  /** "obsidian" = referência imagem2.png | "light" = referência imagem3.png */
  variant?: "obsidian" | "light";
  distanceM: number;
  instruction: string;
  streetName: string;
  slopePct: number;
  chairMode: ChairTelemetry["mode"];
  direction?: "left" | "right" | "straight" | "alert";
  voiceEnabled?: boolean;
  onToggleVoice?: () => void;
}

export function ManeuverHudCard({
  variant = "obsidian",
  distanceM,
  instruction,
  streetName,
  slopePct,
  chairMode,
  direction = "left",
  voiceEnabled = true,
  onToggleVoice,
}: ManeuverHudCardProps) {
  const slopeBand = getSlopeBand(slopePct);
  const modeSpec = CHAIR_MODE_SPECS[chairMode];

  const Icon =
    direction === "alert"
      ? AlertOctagon
      : direction === "right"
        ? CornerUpRight
        : direction === "straight"
          ? Navigation
          : CornerUpLeft;

  const isDark = variant === "obsidian";

  return (
    <div
      className={`flex items-center gap-3.5 rounded-[24px] p-3 transition ${
        isDark
          ? "bg-[#181A1E] text-white shadow-[0_18px_40px_-10px_rgba(15,23,42,0.38)]"
          : "border border-[#DCE7EF] bg-white/95 text-[#0F1F2B] shadow-[0_12px_32px_-6px_rgba(12,51,68,0.16)] backdrop-blur-md"
      }`}
    >
      {/* Badge de manobra/alerta (mínimo 52x52 para alta visibilidade em movimento) */}
      <div
        className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-[16px]"
        style={{
          backgroundColor:
            direction === "alert"
              ? "#EA4C23"
              : isDark
                ? "#2A2D34"
                : "#0B6E8E",
          color: "#FFFFFF",
        }}
      >
        <Icon className="h-6 w-6" />
      </div>

      {/* Distância + instrução */}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="bg-tabular text-2xl font-extrabold leading-none tracking-tight">
            {distanceM} m
          </span>
          <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold"
            style={{
              backgroundColor: isDark ? modeSpec.darkPillBg : slopeBand.softBg,
              color: isDark ? modeSpec.darkPillText : slopeBand.textColor,
            }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: slopeBand.color }}
            />
            {slopePct.toFixed(1)}% · {modeSpec.label}
          </span>
        </div>

        <p
          className={`mt-1 truncate text-sm font-semibold ${
            isDark ? "text-slate-100" : "text-[#0F1F2B]"
          }`}
        >
          {instruction}
        </p>

        <p
          className={`truncate text-xs ${
            isDark ? "text-slate-400" : "text-[#526777]"
          }`}
        >
          {streetName} · NBR 9050 ({slopeBand.label})
        </p>
      </div>

      {/* Botão TTS Neural pt-BR (alvo ≥ 48px) */}
      {onToggleVoice && (
        <button
          type="button"
          onClick={onToggleVoice}
          aria-label={voiceEnabled ? "Silenciar voz neural" : "Ativar voz neural"}
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition ${
            isDark
              ? voiceEnabled
                ? "bg-white/12 text-sky-300 hover:bg-white/20"
                : "bg-white/8 text-slate-400 hover:bg-white/15"
              : voiceEnabled
                ? "bg-[#EEF8FC] text-[#0B6E8E] hover:bg-[#D6EEF7]"
                : "bg-[#F0F5F8] text-[#526777] hover:bg-[#DCE7EF]"
          }`}
        >
          {voiceEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
        </button>
      )}
    </div>
  );
}
