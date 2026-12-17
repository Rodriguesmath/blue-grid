import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertOctagon,
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  Layers,
  Navigation,
  PlusCircle,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import { buildSimPoints } from "./utils/navigation";
import { calculateRoutes, fetchMapFeatures, reportObstacle, verifyObstacle } from "./api";
import { CrowdsourcingModal } from "./components/CrowdsourcingModal";
import { MapView } from "./components/MapView";
import { RoutePlanner } from "./components/RoutePlanner";
import { SmartChairHUD } from "./components/SmartChairHUD";
import { useMultimodalAlerts } from "./hooks/useMultimodalAlerts";
import type { ChairTelemetry, DataSource, MapFeatures, Objective, RouteOption } from "./types";

function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 6371000;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function nowTime(): string {
  return new Date().toLocaleTimeString("pt-BR", { hour12: false });
}

export function App() {
  const [features, setFeatures] = useState<MapFeatures | null>(null);
  const [originId, setOriginId] = useState("");
  const [destinationId, setDestinationId] = useState("");
  const [selectedObjective, setSelectedObjective] = useState<Objective>("menor_inclinacao");
  const [routes, setRoutes] = useState<Record<Objective, RouteOption> | null>(null);
  const [loadingRoute, setLoadingRoute] = useState(false);

  // Gamificação ("Pokémon GO")
  const [xp, setXp] = useState(120);
  const [reportMode, setReportMode] = useState(false);
  const [pendingReportCoords, setPendingReportCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Camadas do Ecossistema
  const [activeSources, setActiveSources] = useState<Record<DataSource, boolean>>({
    curated: true,
    crowdsourcing: true,
    cv_streetview: true,
    robot: true,
  });

  // Simulação da Cadeira Inteligente & Alertas Multimodais
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simSpeed, setSimSpeed] = useState<1 | 2>(1);
  const [simStep, setSimStep] = useState(0);
  const [telemetry, setTelemetry] = useState<ChairTelemetry>({
    speedKmh: 0,
    slopePct: 0,
    batteryPct: 88,
    mode: "Parada",
    logs: [],
  });

  const { activeAlert, triggerAlert, clearAlert, resetSpoken, speak } = useMultimodalAlerts(voiceEnabled);
  const lastLogKeyRef = useRef<string>("");
  const spokenTurnIdxRef = useRef<Set<number>>(new Set());

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadFeatures = useCallback(async () => {
    const data = await fetchMapFeatures();
    setFeatures(data);
    if (!originId && data.landmarks.length >= 2) {
      const byId = Object.fromEntries(data.landmarks.map((lm) => [lm.id, lm.node_id]));
      // Par em que as três rotas divergem de verdade (subida até Maciel Pinheiro):
      // a mais rápida fica mais tempo na pista; a mais segura desvia e custa mais esforço.
      setOriginId(byId.acude_velho ?? data.landmarks[0].node_id);
      setDestinationId(byId.maciel_pinheiro ?? data.landmarks[data.landmarks.length - 1].node_id);
    }
  }, [originId]);

  useEffect(() => {
    loadFeatures().catch(() => showToast("Erro ao conectar na API do Blue Grid."));
  }, [loadFeatures]);

  const refreshRoutes = useCallback(async () => {
    if (!originId || !destinationId || originId === destinationId) return;
    setLoadingRoute(true);
    try {
      const res = await calculateRoutes(originId, destinationId, selectedObjective);
      setRoutes(res.routes);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Erro ao calcular rota");
    } finally {
      setLoadingRoute(false);
    }
  }, [originId, destinationId, selectedObjective]);

  useEffect(() => {
    refreshRoutes();
  }, [refreshRoutes]);

  const activeRoute = routes?.[selectedObjective] || null;

  // Interpola pontos suaves com cálculo de manobras e distância até a próxima curva
  const simPoints = useMemo(() => buildSimPoints(activeRoute), [activeRoute]);

  const resetSim = useCallback(() => {
    setIsSimulating(false);
    setSimStep(0);
    lastLogKeyRef.current = "";
    spokenTurnIdxRef.current.clear();
    resetSpoken();
    setTelemetry({
      speedKmh: 0,
      slopePct: 0,
      batteryPct: 88,
      mode: "Parada",
      logs: [],
    });
  }, [resetSpoken]);

  // Reinicia simulação se mudar origem/destino/objetivo
  useEffect(() => {
    resetSim();
  }, [originId, destinationId, selectedObjective, resetSim]);

  // Loop da simulação + automação da cadeira + alertas multimodais
  useEffect(() => {
    if (!isSimulating || simPoints.length === 0) return;

    const interval = setInterval(() => {
      setSimStep((prev) => {
        const next = prev + 1;
        if (next >= simPoints.length) {
          setIsSimulating(false);
          clearAlert();
          speak("Você chegou ao seu destino com segurança pelo Blue Grid.");
          setTelemetry((t) => ({
            ...t,
            speedKmh: 0,
            mode: "Parada",
            logs: [
              { time: nowTime(), text: "Destino alcançado. Freio estacionário ativado.", type: "info" },
              ...t.logs.slice(0, 14),
            ],
          }));
          return simPoints.length - 1;
        }
        return next;
      });
    }, simSpeed === 2 ? 180 : 340);

    return () => clearInterval(interval);
  }, [isSimulating, simPoints.length, simSpeed, clearAlert, speak]);

  // Avalia telemetria e alertas a cada passo da simulação
  useEffect(() => {
    if (!isSimulating || simPoints.length === 0 || !features) return;
    const pt = simPoints[simStep];
    if (!pt) return;

    // Verifica obstáculo próximo (< 55m)
    let closestObs: { title: string; dist: number; severity: string; id: string; source: string } | null = null;
    for (const obs of features.obstacles) {
      const d = haversineM(pt.lat, pt.lon, obs.lat, obs.lon);
      if (d <= 55 && (!closestObs || d < closestObs.dist)) {
        closestObs = { id: obs.id, title: obs.title, dist: d, severity: obs.severity, source: obs.source };
      }
    }

    let mode: ChairTelemetry["mode"] = "Cruzeiro";
    let speedKmh = 5.2;
    let newLog: { key: string; text: string; type: "auto" | "alert" } | null = null;

    if (closestObs) {
      mode = "Frenagem Preventiva";
      speedKmh = 2.4;
      const distRound = Math.max(5, Math.round(closestObs.dist));
      triggerAlert(
        {
          id: `obs-${closestObs.id}`,
          title: closestObs.title,
          message: `A ${distRound}m • Velocidade reduzida para 2.4 km/h`,
          severity: closestObs.severity === "bloqueio" ? "critical" : "warning",
          distanceM: distRound,
          source: closestObs.source,
        },
        `Atenção: ${closestObs.title} a ${distRound} metros. Reduzindo velocidade da cadeira.`
      );
      newLog = {
        key: `obs-${closestObs.id}`,
        text: `[AUTO] Obstáculo (${closestObs.title}) -> Velocidade limitada a 2.4 km/h`,
        type: "alert",
      };
    } else if (pt.slopePct >= 4.5) {
      mode = "Modo Rampa";
      speedKmh = 3.2;
      const slopeKey = `slope-${Math.round(pt.slopePct)}`;
      triggerAlert(
        {
          id: slopeKey,
          title: `Rampa / Declive de ${pt.slopePct.toFixed(1)}%`,
          message: "Controle de torque e descida assistida ativados",
          severity: "info",
          distanceM: 0,
        },
        `Atenção: inclinação de ${pt.slopePct.toFixed(0)} por cento. Modo rampa ativado.`
      );
      newLog = {
        key: slopeKey,
        text: `[AUTO] Inclinação ${pt.slopePct.toFixed(1)}% -> Modo Rampa e controle de torque ativos`,
        type: "auto",
      };
    } else {
      clearAlert();
      // Anuncia a próxima curva quando faltar <= 45m
      if (
        pt.nextTurn !== "arrive" &&
        pt.distToNextTurnM > 5 &&
        pt.distToNextTurnM <= 45 &&
        !spokenTurnIdxRef.current.has(pt.maneuverIdx)
      ) {
        spokenTurnIdxRef.current.add(pt.maneuverIdx);
        void speak(`Em ${pt.distToNextTurnM} metros, ${pt.nextInstruction}.`);
      }
    }

    setTelemetry((prev) => {
      const logs =
        newLog && lastLogKeyRef.current !== newLog.key
          ? [{ time: nowTime(), text: newLog.text, type: newLog.type }, ...prev.logs.slice(0, 14)]
          : prev.logs;
      if (newLog) lastLogKeyRef.current = newLog.key;
      return {
        speedKmh,
        slopePct: pt.slopePct,
        batteryPct: prev.batteryPct,
        mode,
        logs,
      };
    });
  }, [simStep, isSimulating, simPoints, features, triggerAlert, clearAlert]);

  const handleReportSubmit = async (payload: {
    title: string;
    type: string;
    severity: "media" | "alta" | "bloqueio";
    lat: number;
    lon: number;
    description: string;
  }) => {
    const res = await reportObstacle(payload);
    setXp((x) => x + res.xp_awarded);
    setReportMode(false);
    showToast(`+${res.xp_awarded} XP! ${res.message}`);
    await loadFeatures();
    await refreshRoutes();
  };

  const handleVerifyObstacle = async (obsId: string, action: "confirm" | "resolve") => {
    const res = await verifyObstacle(obsId, action);
    setXp((x) => x + res.xp_awarded);
    showToast(action === "confirm" ? "+10 XP por validar obstáculo!" : "+10 XP! Obstáculo marcado como resolvido.");
    await loadFeatures();
    await refreshRoutes();
  };

  const chairPosition: [number, number] | null =
    simPoints.length > 0 && (isSimulating || simStep > 0)
      ? [simPoints[simStep].lat, simPoints[simStep].lon]
      : null;

  const progressPct = simPoints.length > 1 ? (simStep / (simPoints.length - 1)) * 100 : 0;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100 md:flex-row">
      {/* Sidebar Esquerda */}
      <aside className="z-10 flex max-h-[58vh] w-full flex-col gap-4 overflow-y-auto border-b border-slate-800 bg-slate-950/95 p-4 md:h-full md:max-h-full md:w-[390px] md:border-r md:border-b-0">
        {/* Header Blue Grid */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500 text-slate-950 shadow-lg shadow-sky-500/30">
              <Navigation className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-white">Blue Grid</h1>
              <p className="text-[11px] text-sky-400">Centro de Campina Grande • PB</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-full border border-purple-500/40 bg-purple-500/15 px-3 py-1 text-xs font-bold text-purple-300">
            <Trophy className="h-3.5 w-3.5 text-purple-400" />
            {xp} XP
          </div>
        </div>

        {/* Planejador de Rotas & Navegação (Estilo Google Maps) */}
        {features && (
          <RoutePlanner
            landmarks={features.landmarks}
            originId={originId}
            destinationId={destinationId}
            onChangeOrigin={setOriginId}
            onChangeDestination={setDestinationId}
            selectedObjective={selectedObjective}
            onSelectObjective={setSelectedObjective}
            routes={routes}
            loading={loadingRoute}
            isNavigating={isSimulating}
            progressPct={progressPct}
            simSpeed={simSpeed}
            voiceEnabled={voiceEnabled}
            onToggleNav={() => {
              const starting = !isSimulating;
              setIsSimulating(starting);
              if (starting && simStep === 0 && simPoints.length > 0) {
                void speak(`Navegação iniciada. Siga pela ${simPoints[0].street}.`, "critical");
              }
            }}
            onResetNav={resetSim}
            onToggleSpeed={() => setSimSpeed((s) => (s === 1 ? 2 : 1))}
            onToggleVoice={() => setVoiceEnabled((v) => !v)}
          />
        )}

        {/* Ação Pokémon GO */}
        <button
          onClick={() => setReportMode((v) => !v)}
          className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition ${
            reportMode
              ? "border-purple-400 bg-purple-600 text-white shadow-lg shadow-purple-500/30"
              : "border-purple-500/40 bg-purple-500/10 text-purple-300 hover:bg-purple-500/20"
          }`}
        >
          <PlusCircle className="h-4 w-4" />
          {reportMode ? "Clique no mapa para marcar obstáculo" : "Reportar Obstáculo (Pokémon GO +25 XP)"}
        </button>

        {/* Telemetria da Cadeira (Secundário / Recolhível) */}
        <SmartChairHUD telemetry={telemetry} />

        {/* Camadas do Ecossistema */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <Layers className="h-3.5 w-3.5 text-sky-400" />
            Fontes de Dados do Ecossistema
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            {(
              [
                { key: "curated", label: "Curadoria", dot: "bg-sky-400" },
                { key: "crowdsourcing", label: "Crowdsourcing", dot: "bg-purple-400" },
                { key: "cv_streetview", label: "CV Street View", dot: "bg-amber-400" },
                { key: "robot", label: "Robô / Topo", dot: "bg-emerald-400" },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                onClick={() =>
                  setActiveSources((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                }
                className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition ${
                  activeSources[item.key]
                    ? "border-slate-700 bg-slate-800/80 text-slate-200"
                    : "border-slate-800/60 bg-slate-950/40 text-slate-500"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${item.dot}`} />
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Área do Mapa */}
      <main className="relative min-h-[42vh] flex-1 overflow-hidden md:min-h-0">
        {features ? (
          <MapView
            center={features.center}
            edges={features.edges}
            landmarks={features.landmarks}
            obstacles={features.obstacles}
            routes={routes}
            selectedObjective={selectedObjective}
            chairPosition={chairPosition}
            reportMode={reportMode}
            activeSources={activeSources}
            onMapClickForReport={(lat, lon) => setPendingReportCoords({ lat, lon })}
            onVerifyObstacle={handleVerifyObstacle}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
            Carregando mapa acessível de Campina Grande...
          </div>
        )}

        {/* Banner de Navegação Turn-by-Turn (Estilo Google Maps) */}
        {(isSimulating || simStep > 0) && simPoints[simStep] && activeRoute && (
          <div className="absolute top-4 left-1/2 z-[1500] flex w-[92%] max-w-xl -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-emerald-400/50 bg-emerald-950/95 px-4 py-3 text-white shadow-2xl backdrop-blur-md">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
                {simPoints[simStep].nextTurn === "left" ? (
                  <CornerUpLeft className="h-6 w-6" />
                ) : simPoints[simStep].nextTurn === "right" ? (
                  <CornerUpRight className="h-6 w-6" />
                ) : simPoints[simStep].nextTurn === "arrive" ? (
                  <Flag className="h-5 w-5" />
                ) : (
                  <ArrowUp className="h-6 w-6" />
                )}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold">
                  {simPoints[simStep].nextTurn === "arrive"
                    ? simPoints[simStep].nextInstruction
                    : `Em ${simPoints[simStep].distToNextTurnM} m • ${simPoints[simStep].nextInstruction}`}
                </div>
                <div className="truncate text-xs text-emerald-200">
                  Na {simPoints[simStep].street} • Inclinação {simPoints[simStep].slopePct.toFixed(1)}% • Restante:{" "}
                  {Math.max(0, Math.round(activeRoute.distance_m * (1 - progressPct / 100)))} m
                </div>
              </div>
            </div>
            <button
              onClick={resetSim}
              title="Encerrar navegação"
              className="rounded-lg bg-emerald-900/80 p-1.5 text-emerald-200 hover:bg-emerald-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Alerta Multimodal Visual */}
        {activeAlert && (
          <div
            className={`absolute bottom-6 left-1/2 z-[1500] flex w-[92%] max-w-lg -translate-x-1/2 items-center gap-3 rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-md ${
              activeAlert.severity === "critical"
                ? "border-red-400 bg-red-950/90 text-red-100"
                : activeAlert.severity === "warning"
                  ? "border-amber-400 bg-amber-950/90 text-amber-100"
                  : "border-sky-400 bg-sky-950/90 text-sky-100"
            }`}
          >
            <AlertOctagon className="h-6 w-6 shrink-0 animate-pulse" />
            <div className="flex-1">
              <div className="text-sm font-bold">{activeAlert.title}</div>
              <div className="text-xs opacity-90">{activeAlert.message}</div>
            </div>
          </div>
        )}

        {/* Toast XP / Feedback */}
        {toast && (
          <div className="absolute top-4 right-4 z-[1500] flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/90 px-4 py-2.5 text-xs font-semibold text-emerald-200 shadow-xl">
            <Sparkles className="h-4 w-4 text-emerald-400" />
            {toast}
          </div>
        )}
      </main>

      <CrowdsourcingModal
        coords={pendingReportCoords}
        onClose={() => setPendingReportCoords(null)}
        onSubmit={handleReportSubmit}
      />
    </div>
  );
}

export default App;
