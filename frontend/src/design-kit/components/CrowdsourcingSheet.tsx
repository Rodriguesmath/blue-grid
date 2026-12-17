import { useState } from "react";
import { Camera, Check, MapPin, ShieldAlert, Trophy, X } from "lucide-react";
import { GAMIFICATION_RULES, OBSTACLE_TYPES, SEVERITY_SPECS } from "../tokens";
import type { ObstacleTypeKey } from "../tokens";
import type { Obstacle } from "../../types";

export interface CrowdsourcingSheetProps {
  coords: { lat: number; lon: number };
  onClose?: () => void;
  onSubmit?: (payload: {
    title: string;
    type: ObstacleTypeKey;
    severity: Obstacle["severity"];
    lat: number;
    lon: number;
    description: string;
  }) => void;
}

/**
 * Bottom sheet / modal de Missão Blue Grid (Modo Pokémon GO +25 XP),
 * unindo a estética limpa dos cards brancos (imagem3.png) com o CTA pill escuro (imagem2.png).
 */
export function CrowdsourcingSheet({ coords, onClose, onSubmit }: CrowdsourcingSheetProps) {
  const [selectedType, setSelectedType] = useState<ObstacleTypeKey>("bloqueio");
  const [severity, setSeverity] = useState<Obstacle["severity"]>("bloqueio");
  const [title, setTitle] = useState("Obra bloqueando calçada");
  const [description, setDescription] = useState("Reportado via missão colaborativa Blue Grid.");

  const handleSelectType = (typeKey: ObstacleTypeKey) => {
    setSelectedType(typeKey);
    setSeverity(OBSTACLE_TYPES[typeKey].defaultSeverity);
    setTitle(OBSTACLE_TYPES[typeKey].label);
  };

  return (
    <div className="rounded-[28px] border border-[#DCE7EF] bg-white p-5 text-[#0F1F2B] shadow-[0_18px_40px_-10px_rgba(12,51,68,0.22)]">
      {/* Header + XP badge */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F3FF] px-3 py-1 text-xs font-extrabold text-[#7C3AED]">
            <Trophy className="h-3.5 w-3.5" />
            Missão Blue Grid · +{GAMIFICATION_RULES.reportObstacleXp} XP
          </div>
          <h3 className="mt-2 text-lg font-extrabold tracking-tight text-[#0F1F2B]">
            Reportar Obstáculo
          </h3>
          <p className="bg-tabular mt-0.5 flex items-center gap-1 text-xs font-medium text-[#526777]">
            <MapPin className="h-3.5 w-3.5 text-[#0B6E8E]" />
            {coords.lat.toFixed(5)}, {coords.lon.toFixed(5)} · Raio de impacto {GAMIFICATION_RULES.obstacleGraphRadiusM}m
          </p>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F0F5F8] text-[#526777] hover:bg-[#DCE7EF]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Banner pré-análise CV Street View */}
      <div className="mt-3.5 flex items-start gap-2.5 rounded-[16px] border border-[#FCD34D] bg-[#FFFBEB] p-3 text-xs text-[#78350F]">
        <Camera className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
        <div>
          <div className="font-bold">Pré-análise por Visão Computacional</div>
          <p className="mt-0.5 text-[11px] leading-relaxed text-[#92400E]">
            Valida degrau, tapume ou piso irregular e recalcula automaticamente as 3 rotas acessíveis.
          </p>
        </div>
      </div>

      {/* Seleção visual dos 5 tipos de obstáculo */}
      <div className="mt-4">
        <label className="mb-1.5 block text-xs font-bold text-[#526777]">
          Tipo de obstáculo
        </label>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(OBSTACLE_TYPES) as ObstacleTypeKey[]).map((key) => {
            const spec = OBSTACLE_TYPES[key];
            const active = selectedType === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleSelectType(key)}
                className={`inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition ${
                  active
                    ? "bg-[#181A1E] text-white"
                    : "border border-[#DCE7EF] bg-[#F7FAFC] text-[#526777] hover:border-[#B0DDF0]"
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: spec.color }}
                />
                {spec.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Severidade (3 níveis) */}
      <div className="mt-3.5">
        <label className="mb-1.5 block text-xs font-bold text-[#526777]">
          Impacto no roteamento
        </label>
        <div className="grid grid-cols-3 gap-2">
          {(["media", "alta", "bloqueio"] as const).map((sev) => {
            const spec = SEVERITY_SPECS[sev];
            const active = severity === sev;
            return (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverity(sev)}
                className="rounded-[14px] border p-2.5 text-center text-xs font-bold transition"
                style={{
                  backgroundColor: active ? spec.softBg : "#F7FAFC",
                  borderColor: active ? spec.color : "#DCE7EF",
                  color: active ? spec.color : "#526777",
                }}
              >
                {spec.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Título + descrição */}
      <div className="mt-3.5 space-y-2.5">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Título do obstáculo"
          className="h-12 w-full rounded-[14px] border border-[#DCE7EF] bg-[#F7FAFC] px-3.5 text-sm font-medium text-[#0F1F2B] focus:border-[#0B6E8E] focus:bg-white focus:outline-none"
        />
        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full rounded-[14px] border border-[#DCE7EF] bg-[#F7FAFC] px-3.5 py-2.5 text-xs font-medium text-[#0F1F2B] focus:border-[#0B6E8E] focus:bg-white focus:outline-none"
        />
      </div>

      {/* CTA Pill escuro de alta acessibilidade (48px+) */}
      <button
        type="button"
        onClick={() =>
          onSubmit?.({
            title,
            type: selectedType,
            severity,
            lat: coords.lat,
            lon: coords.lon,
            description,
          })
        }
        className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#181A1E] px-5 text-sm font-bold text-white shadow-md transition hover:bg-[#0C3344]"
      >
        Publicar & Recalcular Rotas (+{GAMIFICATION_RULES.reportObstacleXp} XP)
      </button>
    </div>
  );
}

/**
 * Card de validação colaborativa de obstáculo (+10 XP Confirmar / Resolvido)
 */
export function ObstacleVerifyCard({
  obstacle,
  onConfirm,
  onResolve,
}: {
  obstacle: Pick<Obstacle, "id" | "title" | "type" | "severity" | "source" | "verified_count" | "description">;
  onConfirm?: () => void;
  onResolve?: () => void;
}) {
  const typeSpec = OBSTACLE_TYPES[(obstacle.type as ObstacleTypeKey) || "bloqueio"] ?? OBSTACLE_TYPES.bloqueio;
  const sevSpec = SEVERITY_SPECS[obstacle.severity];

  return (
    <div className="rounded-[22px] border border-[#DCE7EF] bg-white p-4 shadow-[0_12px_28px_-8px_rgba(12,51,68,0.16)]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
            style={{ backgroundColor: typeSpec.color }}
          >
            <ShieldAlert className="h-5 w-5" />
          </span>
          <div>
            <div className="text-sm font-extrabold text-[#0F1F2B]">{obstacle.title}</div>
            <div className="text-[11px] font-medium text-[#526777]">
              Fonte: <strong className="text-[#0F1F2B]">{obstacle.source}</strong> ·{" "}
              <strong className="bg-tabular text-[#0F1F2B]">{obstacle.verified_count}</strong> validações
            </div>
          </div>
        </div>
        <span
          className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
          style={{ backgroundColor: sevSpec.softBg, color: sevSpec.color }}
        >
          {sevSpec.label}
        </span>
      </div>

      <p className="mt-2.5 text-xs leading-relaxed text-[#526777]">{obstacle.description}</p>

      <div className="mt-3.5 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onConfirm}
          className="flex h-12 items-center justify-center gap-1.5 rounded-full bg-[#0C3344] px-4 text-xs font-bold text-white transition hover:bg-[#0B6E8E]"
        >
          <Check className="h-4 w-4" />
          Confirmar (+{GAMIFICATION_RULES.confirmObstacleXp} XP)
        </button>
        <button
          type="button"
          onClick={onResolve}
          className="flex h-12 items-center justify-center gap-1.5 rounded-full border border-[#16A34A] bg-[#DCFCE7] px-4 text-xs font-bold text-[#14532D] transition hover:bg-[#BBF7D0]"
        >
          Resolvido (+{GAMIFICATION_RULES.resolveObstacleXp} XP)
        </button>
      </div>
    </div>
  );
}
