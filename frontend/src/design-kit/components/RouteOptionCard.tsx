import {
  AlertTriangle,
  ChevronRight,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  Zap,
} from "lucide-react";
import { getSlopeBand, ROUTE_OBJECTIVES } from "../tokens";
import type { Objective } from "../../types";

export interface RouteOptionCardProps {
  objective: Objective;
  etaMinutes: number;
  arrivalTimeLabel?: string;
  distanceM: number;
  maxSlopePct: number;
  avgSlopePct: number;
  obstaclesCount: number;
  selected: boolean;
  onSelect: () => void;
  onStartRoute?: () => void;
  onInspectWhy?: () => void;
}

const OBJECTIVE_ICON: Record<Objective, typeof TrendingDown> = {
  menor_inclinacao: TrendingDown,
  mais_segura: ShieldCheck,
  mais_rapida: Zap,
};

/**
 * Card de comparação de rota inspirado na tela "To Vieste" (imagem3.png),
 * adaptado aos 3 objetivos simultâneos de roteamento acessível do Blue Grid.
 */
export function RouteOptionCard({
  objective,
  etaMinutes,
  arrivalTimeLabel = "Chegada 11:48",
  distanceM,
  maxSlopePct,
  avgSlopePct,
  obstaclesCount,
  selected,
  onSelect,
  onStartRoute,
  onInspectWhy,
}: RouteOptionCardProps) {
  const spec = ROUTE_OBJECTIVES[objective];
  const Icon = OBJECTIVE_ICON[objective];
  const slopeBand = getSlopeBand(maxSlopePct);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`cursor-pointer rounded-[22px] bg-white p-4 text-left transition ${
        selected
          ? "border-2 border-[#0B6E8E] shadow-[0_12px_28px_-8px_rgba(11,110,142,0.24)]"
          : "border border-[#DCE7EF] hover:border-[#B0DDF0]"
      }`}
    >
      {/* Badge superior do objetivo */}
      <div className="flex items-center justify-between gap-2">
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold"
          style={{ backgroundColor: spec.softBg, color: spec.accentColor }}
        >
          <Icon className="h-3.5 w-3.5" />
          {spec.label}
        </span>

        <span
          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
          style={{ backgroundColor: slopeBand.softBg, color: slopeBand.textColor }}
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: slopeBand.color }}
          />
          Máx {maxSlopePct.toFixed(1)}%
        </span>
      </div>

      {/* Linha principal: ETA grande + botão IR estilo imagem3.png */}
      <div className="mt-3 flex items-center justify-between gap-3">
        <div>
          <div className="bg-tabular text-[28px] font-extrabold leading-none tracking-tight text-[#0F1F2B]">
            {etaMinutes} min
          </div>
          <div className="mt-1 text-xs font-medium text-[#526777]">
            {arrivalTimeLabel} · Média {avgSlopePct.toFixed(1)}%
          </div>
        </div>

        {onStartRoute && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onStartRoute();
            }}
            className="flex h-12 min-w-[68px] items-center justify-center rounded-full bg-[#0C3344] px-5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0B6E8E]"
          >
            IR
          </button>
        )}
      </div>

      {/* Métricas inline */}
      <div className="bg-tabular mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#F0F5F8] pt-2.5 text-xs font-medium text-[#526777]">
        <span>{Math.round(distanceM)} m</span>
        <span className="text-[#CBD5E1]">•</span>
        <span>{slopeBand.label}</span>
        <span className="text-[#CBD5E1]">•</span>
        <span className="inline-flex items-center gap-1 font-semibold text-[#0F1F2B]">
          <AlertTriangle
            className="h-3.5 w-3.5"
            style={{ color: obstaclesCount > 0 ? "#D97706" : "#16A34A" }}
          />
          {obstaclesCount === 0
            ? "Sem alertas"
            : `${obstaclesCount} alerta${obstaclesCount > 1 ? "s" : ""}`}
        </span>
      </div>

      {/* Link "Por que esta rota?" (referência imagem3.png) */}
      {onInspectWhy && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onInspectWhy();
          }}
          className="mt-2.5 inline-flex items-center gap-1 text-xs font-bold text-[#0B6E8E] hover:text-[#095873]"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Por que esta rota?
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export interface ConditionMetricItem {
  label: string;
  value: string;
  statusLabel: string;
  statusColor: string;
}

/**
 * Grade "Condições no trajeto" inspirada na tela de detalhes da imagem3.png,
 * exibindo atributos reais das arestas do grafo (NBR 9050, largura, piso, rampa).
 */
export function ConditionMetricsGrid({
  title = "Condições no trajeto",
  items,
}: {
  title?: string;
  items: ConditionMetricItem[];
}) {
  return (
    <div className="space-y-2.5">
      <div className="text-xs font-bold tracking-wide text-[#0B6E8E]">{title}</div>
      <div className="grid grid-cols-2 gap-2.5">
        {items.map((item) => (
          <div
            key={item.label}
            className="rounded-[16px] border border-[#DCE7EF] bg-[#F7FAFC] p-3"
          >
            <div className="text-[11px] font-medium text-[#526777]">{item.label}</div>
            <div className="bg-tabular mt-1 text-base font-extrabold text-[#0F1F2B]">
              {item.value}
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-[#526777]">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: item.statusColor }}
              />
              {item.statusLabel}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
