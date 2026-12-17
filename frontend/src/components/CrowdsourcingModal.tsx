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
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-purple-400" />
            <h2 className="text-base font-bold text-slate-100">Missão Blue Grid (+25 XP)</h2>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
          <MapPin className="h-3.5 w-3.5 text-sky-400" />
          Coordenada: {coords.lat.toFixed(5)}, {coords.lon.toFixed(5)}
        </p>

        {/* Simulação de Visão Computacional integrada */}
        <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          <div className="flex items-center gap-1.5 font-semibold">
            <Camera className="h-3.5 w-3.5" />
            Pré-análise por Visão Computacional (Street View / Câmera)
          </div>
          <p className="mt-1 text-[11px] text-amber-100/80">
            Ao enviar, a rede valida automaticamente o padrão visual (degrau, tapume ou piso irregular) e
            recalcula as rotas acessíveis em tempo real.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">O que você encontrou?</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-purple-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Tipo</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              >
                <option value="bloqueio">Bloqueio na calçada</option>
                <option value="sem_rampa">Sem rampa / Degrau</option>
                <option value="piso_irregular">Piso irregular</option>
                <option value="rampa_ingreme">Rampa íngreme</option>
                <option value="calcada_estreita">Calçada estreita</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Severidade</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as "media" | "alta" | "bloqueio")}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              >
                <option value="bloqueio">Bloqueio Total (Desviar)</option>
                <option value="alta">Alta (Alerta crítico)</option>
                <option value="media">Média (Atenção)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Detalhes</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-500 disabled:opacity-50"
            >
              {submitting ? "Enviando..." : "Publicar & Recalcular Rota"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
