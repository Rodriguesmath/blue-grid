import { useState } from "react";
import { Camera, MapPin, Trophy, X } from "lucide-react";

interface CrowdsourcingModalProps {
  coords: { lat: number; lon: number } | null;
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    type: string;
    severity: "media" | "alta" | "bloqueio";
    lat: number;
    lon: number;
    description: string;
  }) => Promise<void>;
}

export function CrowdsourcingModal({ coords, onClose, onSubmit }: CrowdsourcingModalProps) {
  const [title, setTitle] = useState("Calçada bloqueada / obstáculo");
  const [type, setType] = useState("bloqueio");
  const [severity, setSeverity] = useState<"media" | "alta" | "bloqueio">("bloqueio");
  const [description, setDescription] = useState("Reportado via missão colaborativa Blue Grid.");
  const [submitting, setSubmitting] = useState(false);

  if (!coords) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSubmit({
        title,
        type,
        severity,
        lat: coords.lat,
        lon: coords.lon,
        description,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-[#0C3344]/45 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-[26px] border border-[#DCE7EF] bg-white p-5 shadow-[0_18px_40px_-10px_rgba(12,51,68,0.28)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F3E8FF] text-[#7C3AED]">
              <Trophy className="h-4 w-4" />
            </span>
            <h2 className="text-base font-bold text-[#0F1F2B]">Missão Blue Grid (+25 XP)</h2>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#526777] hover:bg-[#F0F5F8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 flex items-center gap-1 text-xs font-medium text-[#526777]">
          <MapPin className="h-3.5 w-3.5 text-[#0B6E8E]" />
          Coordenada: {coords.lat.toFixed(5)}, {coords.lon.toFixed(5)}
        </p>

        {/* Simulação de Visão Computacional integrada */}
        <div className="mt-3 rounded-[16px] border border-[#FDE68A] bg-[#FEF3C7] p-3 text-xs text-[#92400E]">
          <div className="flex items-center gap-1.5 font-bold">
            <Camera className="h-3.5 w-3.5" />
            Pré-análise por Visão Computacional (Street View)
          </div>
          <p className="mt-1 text-[11px] leading-relaxed">
            Ao enviar, a rede valida automaticamente o padrão visual (degrau, tapume ou piso irregular) e
            recalcula as rotas acessíveis em tempo real.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F1F2B]">O que você encontrou?</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="w-full rounded-[12px] border border-[#DCE7EF] bg-[#F4F8FB] px-3 py-2 text-sm text-[#0F1F2B] focus:border-[#7C3AED] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0F1F2B]">Tipo</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full rounded-[12px] border border-[#DCE7EF] bg-[#F4F8FB] px-3 py-2 text-sm text-[#0F1F2B]"
              >
                <option value="bloqueio">Bloqueio na calçada</option>
                <option value="sem_rampa">Sem rampa / Degrau</option>
                <option value="piso_irregular">Piso irregular</option>
                <option value="rampa_ingreme">Rampa íngreme</option>
                <option value="calcada_estreita">Calçada estreita</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0F1F2B]">Severidade</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as "media" | "alta" | "bloqueio")}
                className="w-full rounded-[12px] border border-[#DCE7EF] bg-[#F4F8FB] px-3 py-2 text-sm text-[#0F1F2B]"
              >
                <option value="bloqueio">Bloqueio Total (Desviar)</option>
                <option value="alta">Alta (Alerta crítico)</option>
                <option value="media">Média (Atenção)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F1F2B]">Detalhes</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-[12px] border border-[#DCE7EF] bg-[#F4F8FB] px-3 py-2 text-sm text-[#0F1F2B]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-[#DCE7EF] px-4 py-2 text-xs font-bold text-[#526777] hover:bg-[#F0F5F8]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-full bg-[#7C3AED] px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#6D28D9] disabled:opacity-50"
            >
              {submitting ? "Enviando..." : "Publicar & Recalcular"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
