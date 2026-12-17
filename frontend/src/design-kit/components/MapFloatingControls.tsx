import {
  Compass,
  Layers,
  LocateFixed,
  PlusCircle,
  Search,
  Trophy,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ECOSYSTEM_SOURCES, getSlopeBand } from "../tokens";
import type { DataSource } from "../../types";

export interface MapSearchAndChipsProps {
  query: string;
  onChangeQuery: (value: string) => void;
  activeSources: Record<DataSource, boolean>;
  onToggleSource: (source: DataSource) => void;
  onRecenter?: () => void;
  xp?: number;
}

/**
 * Barra de busca flutuante + chips de camadas do ecossistema
 * Inspirado diretamente na imagem4.png ("Search places..." + chips pill dark/white).
 */
export function MapSearchAndChips({
  query,
  onChangeQuery,
  activeSources,
  onToggleSource,
  onRecenter,
  xp,
}: MapSearchAndChipsProps) {
  return (
    <div className="space-y-2.5">
      {/* Linha 1: Pill de busca + botão circular localizar */}
      <div className="flex items-center gap-2">
        <div className="flex h-12 flex-1 items-center gap-2.5 rounded-full border border-white/80 bg-white/95 px-4 shadow-[0_8px_24px_rgba(12,51,68,0.12)] backdrop-blur-md">
          <Search className="h-4 w-4 shrink-0 text-[#526777]" />
          <input
            type="text"
            value={query}
            onChange={(e) => onChangeQuery(e.target.value)}
            placeholder="Buscar rua ou marco em Campina Grande..."
            className="w-full bg-transparent text-sm font-medium text-[#0F1F2B] placeholder:text-[#7C93A4] focus:outline-none"
          />
          {typeof xp === "number" && (
            <span className="bg-tabular inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F5F3FF] px-2.5 py-1 text-[11px] font-bold text-[#7C3AED]">
              <Trophy className="h-3 w-3" />
              {xp} XP
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onRecenter}
          aria-label="Centralizar em Campina Grande"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/80 bg-white/95 text-[#0F1F2B] shadow-[0_8px_24px_rgba(12,51,68,0.12)] transition hover:bg-[#EEF8FC] hover:text-[#0B6E8E]"
        >
          <LocateFixed className="h-5 w-5" />
        </button>
      </div>

      {/* Linha 2: Chips horizontais das 4 fontes do ecossistema */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(Object.keys(ECOSYSTEM_SOURCES) as DataSource[]).map((key) => {
          const src = ECOSYSTEM_SOURCES[key];
          const active = activeSources[key];
          return (
            <button
              key={key}
              type="button"
              onClick={() => onToggleSource(key)}
              className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-xs font-bold transition ${
                active
                  ? "bg-[#181A1E] text-white shadow-[0_6px_16px_rgba(24,26,30,0.22)]"
                  : "border border-[#DCE7EF] bg-white/95 text-[#526777] shadow-[0_4px_12px_rgba(12,51,68,0.08)] hover:text-[#0F1F2B]"
              }`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: src.color }}
              />
              {src.shortLabel}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Pilha vertical de controles flutuantes do mapa (referência imagem2.png + imagem3.png)
 */
export function MapActionCluster({
  voiceEnabled,
  reportMode,
  onToggleVoice,
  onToggleReportMode,
  onToggleLayers,
  onRecenter,
}: {
  voiceEnabled: boolean;
  reportMode: boolean;
  onToggleVoice: () => void;
  onToggleReportMode: () => void;
  onToggleLayers?: () => void;
  onRecenter?: () => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col overflow-hidden rounded-full border border-white/80 bg-white/95 shadow-[0_8px_24px_rgba(12,51,68,0.14)] backdrop-blur-md">
        <button
          type="button"
          onClick={onRecenter}
          aria-label="Bússola e centralizar"
          className="flex h-12 w-12 items-center justify-center text-[#0F1F2B] transition hover:bg-[#EEF8FC]"
        >
          <Compass className="h-5 w-5" />
        </button>
        <div className="mx-2.5 h-px bg-[#E6EFF5]" />
        <button
          type="button"
          onClick={onToggleLayers}
          aria-label="Camadas NBR 9050"
          className="flex h-12 w-12 items-center justify-center text-[#0F1F2B] transition hover:bg-[#EEF8FC]"
        >
          <Layers className="h-5 w-5" />
        </button>
        <div className="mx-2.5 h-px bg-[#E6EFF5]" />
        <button
          type="button"
          onClick={onToggleVoice}
          aria-label={voiceEnabled ? "Áudio TTS ativo" : "Áudio TTS mudo"}
          className={`flex h-12 w-12 items-center justify-center transition ${
            voiceEnabled
              ? "text-[#0B6E8E] hover:bg-[#EEF8FC]"
              : "text-[#7C93A4] hover:bg-[#F0F5F8]"
          }`}
        >
          {voiceEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
        </button>
      </div>

      {/* FAB Modo Pokémon GO (+25 XP) */}
      <button
        type="button"
        onClick={onToggleReportMode}
        aria-label="Reportar obstáculo (+25 XP)"
        className={`flex h-12 w-12 items-center justify-center rounded-full shadow-[0_10px_24px_rgba(124,58,237,0.34)] transition ${
          reportMode
            ? "bg-[#7C3AED] text-white ring-4 ring-[#DDD6FE]"
            : "bg-[#181A1E] text-white hover:bg-[#7C3AED]"
        }`}
      >
        <PlusCircle className="h-5 w-5" />
      </button>
    </div>
  );
}

/**
 * Tag flutuante de inclinação/elevação no mapa (referência imagem4.png: ▲ 820 ft / ▼ 287 ft)
 */
export function SlopeMapCallout({
  slopePct,
  direction = "up",
}: {
  slopePct: number;
  direction?: "up" | "down";
}) {
  const band = getSlopeBand(slopePct);
  return (
    <span className="bg-tabular inline-flex items-center gap-1.5 rounded-full bg-[#181A1E] px-2.5 py-1 text-[11px] font-bold text-white shadow-md">
      <span style={{ color: band.color }}>{direction === "up" ? "▲" : "▼"}</span>
      {slopePct.toFixed(1)}% · {band.label}
    </span>
  );
}

/**
 * Bolha circular de velocidade flutuante no mapa (referência imagem3.png: "6.8 kt")
 */
export function SpeedometerBubble({ speedKmh }: { speedKmh: number }) {
  return (
    <div className="flex h-14 w-14 flex-col items-center justify-center rounded-full border border-white/80 bg-white/95 shadow-[0_8px_24px_rgba(12,51,68,0.16)] backdrop-blur-md">
      <span className="bg-tabular text-base font-extrabold leading-none text-[#0F1F2B]">
        {speedKmh.toFixed(1)}
      </span>
      <span className="mt-0.5 text-[10px] font-semibold text-[#526777]">km/h</span>
    </div>
  );
}
