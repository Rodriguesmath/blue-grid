import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertOctagon,
  ChevronDown,
  ChevronUp,
  Navigation,
  Pause,
  Play,
  PlusCircle,
  Sparkles,
  Square,
  Trophy,
  X,
} from "lucide-react";
import { ManeuverHudCard } from "./design-kit/components/ManeuverHudCard";
import { buildManeuvers, buildRouteTimeline, sampleRouteAtDistance, turnText } from "./utils/navigation";
import type { SampledNavPose } from "./utils/navigation";
import { calculateRoutes, fetchMapFeatures, fetchNearestPlace, reportObstacle, verifyObstacle } from "./api";
import type { PlaceOption } from "./api";
import { CrowdsourcingModal } from "./components/CrowdsourcingModal";
import { MapView } from "./components/MapView";
import type { MapViewHandle } from "./components/MapView";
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

const ACTIVE_SOURCES: Record<DataSource, boolean> = {
  curated: true,
  crowdsourcing: true,
  cv_streetview: true,
  robot: true,
};

export function App() {
  const [features, setFeatures] = useState<MapFeatures | null>(null);
  const [originPlace, setOriginPlace] = useState<PlaceOption | null>(null);
  const [destinationPlace, setDestinationPlace] = useState<PlaceOption | null>(null);
  const [selectedObjective, setSelectedObjective] = useState<Objective>("menor_inclinacao");
  const [routes, setRoutes] = useState<Record<Objective, RouteOption> | null>(null);
  const [loadingRoute, setLoadingRoute] = useState(false);

  // Bottom sheet mobile (recolhível com 1 toque)
  const [sheetExpanded, setSheetExpanded] = useState(false);

  // Modo de seleção no mapa (origem, destino ou reportar obstáculo)
  const [xp, setXp] = useState(120);
  const [pickMode, setPickMode] = useState<"none" | "origin" | "destination" | "report">("none");
  const [pendingReportCoords, setPendingReportCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const originId = originPlace?.node_id ?? "";
  const destinationId = destinationPlace?.node_id ?? "";
  const reportMode = pickMode === "report";

  const originCoords = useMemo<[number, number] | null>(
    () => (originPlace ? [originPlace.lat, originPlace.lon] : null),
    [originPlace]
  );
  const destinationCoords = useMemo<[number, number] | null>(
    () => (destinationPlace ? [destinationPlace.lat, destinationPlace.lon] : null),
    [destinationPlace]
  );

  // Navegação contínua 60 FPS + telemetria
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simSpeed, setSimSpeed] = useState<1 | 2>(1);
  const [navPose, setNavPose] = useState<SampledNavPose | null>(null);
  const [telemetry, setTelemetry] = useState<ChairTelemetry>({
    speedKmh: 0,
    slopePct: 0,
    batteryPct: 88,
    mode: "Parada",
    logs: [],
  });

  const mapViewRef = useRef<MapViewHandle | null>(null);
  const distTraveledRef = useRef<number>(0);
  const simSpeedRef = useRef<1 | 2>(simSpeed);
  simSpeedRef.current = simSpeed;
  const skipNextResetRef = useRef<boolean>(false);

  const { activeAlert, triggerAlert, clearAlert, resetSpoken, speak, prefetch } =
    useMultimodalAlerts(voiceEnabled);
  const lastLogKeyRef = useRef<string>("");
  const spokenTurnIdxRef = useRef<Set<number>>(new Set());

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadFeatures = useCallback(async () => {
    const data = await fetchMapFeatures();
    setFeatures(data);
    if (!originPlace && data.landmarks.length >= 2) {
      const byId = Object.fromEntries(data.landmarks.map((lm) => [lm.id, lm]));
      const startLm = byId.acude_velho ?? data.landmarks[0];
      const endLm = byId.maciel_pinheiro ?? data.landmarks[data.landmarks.length - 1];
      setOriginPlace({ ...startLm, kind: "landmark" });
      setDestinationPlace({ ...endLm, kind: "landmark" });
    }
  }, [originPlace]);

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

  // Timeline contínua da rota para interpolação 60 FPS + direção da seta
  const timeline = useMemo(() => buildRouteTimeline(activeRoute), [activeRoute]);

  // Pré-carrega em background todos os áudios de curvas e obstáculos da rota ativa (latência 0 ms)
  useEffect(() => {
    if (!activeRoute || !voiceEnabled) return;
    const maneuvers = buildManeuvers(activeRoute);
    const phrases: string[] = [];
    if (maneuvers.length > 0) {
      phrases.push(`Navegação iniciada. Siga pela ${maneuvers[0].street}.`);
    }
    for (const m of maneuvers) {
      if (m.turnAtEnd !== "arrive" && m.nextStreet) {
        phrases.push(`Em 40 metros, ${turnText(m.turnAtEnd, m.nextStreet)}.`);
      }
    }
    for (const obs of activeRoute.obstacles_on_route) {
      phrases.push(`Atenção: ${obs.title} à frente. Reduzindo velocidade da cadeira.`);
    }
    phrases.push("Você chegou ao seu destino com segurança pelo Blue Grid.");
    prefetch(phrases);
  }, [activeRoute, voiceEnabled, prefetch]);

  const resetSim = useCallback(() => {
    setIsSimulating(false);
    distTraveledRef.current = 0;
    setNavPose(null);
    mapViewRef.current?.clearUserPose();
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

  // Reinicia simulação se mudar origem/destino/objetivo (exceto quando acionado pelo botão IR)
  useEffect(() => {
    if (skipNextResetRef.current) {
      skipNextResetRef.current = false;
      return;
    }
    resetSim();
  }, [originId, destinationId, selectedObjective, resetSim]);

  // Avalia obstáculos, rampas e curvas (com prioridade estrita de áudio)
  const evaluateNavigationState = useCallback(
    (pt: SampledNavPose) => {
      if (!features) return;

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
          `Atenção: ${closestObs.title} à frente. Reduzindo velocidade da cadeira.`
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
        if (
          pt.nextTurn !== "arrive" &&
          pt.distToNextTurnM > 5 &&
          pt.distToNextTurnM <= 45 &&
          !spokenTurnIdxRef.current.has(pt.maneuverIdx)
        ) {
          spokenTurnIdxRef.current.add(pt.maneuverIdx);
          speak(`Em 40 metros, ${pt.nextInstruction}.`, "nav");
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
    },
    [features, triggerAlert, clearAlert, speak]
  );

  // Loop 60 FPS via requestAnimationFrame: interpola posição e rotação da seta sem pular frames
  useEffect(() => {
    if (!isSimulating || !timeline) return;

    let rafId = 0;
    let lastTs = performance.now();
    let lastHudUpdate = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      const paceMs = simSpeedRef.current === 2 ? 17.0 : 9.0;
      distTraveledRef.current = Math.min(timeline.totalDistM, distTraveledRef.current + paceMs * dt);

      const pose = sampleRouteAtDistance(timeline, distTraveledRef.current);
      // Atualiza marcador e rotação no DOM a 60 FPS sem re-render React
      mapViewRef.current?.updateUserPose(pose.lat, pose.lon, pose.headingDeg);

      if (pose.finished) {
        setNavPose(pose);
        setIsSimulating(false);
        clearAlert();
        speak("Você chegou ao seu destino com segurança pelo Blue Grid.", "nav");
        setTelemetry((t) => ({
          ...t,
          speedKmh: 0,
          mode: "Parada",
          logs: [
            { time: nowTime(), text: "Destino alcançado. Freio estacionário ativado.", type: "info" },
            ...t.logs.slice(0, 14),
          ],
        }));
        return;
      }

      if (now - lastHudUpdate >= 160) {
        lastHudUpdate = now;
        setNavPose(pose);
        evaluateNavigationState(pose);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isSimulating, timeline, clearAlert, speak, evaluateNavigationState]);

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
    setPickMode("none");
    showToast(`+${res.xp_awarded} XP! ${res.message}`);
    await loadFeatures();
    await refreshRoutes();
  };

  const handleMapClick = async (lat: number, lon: number) => {
    if (pickMode === "report") {
      setPendingReportCoords({ lat, lon });
      return;
    }
    if (pickMode === "origin" || pickMode === "destination") {
      try {
        const place = await fetchNearestPlace(lat, lon);
        if (pickMode === "origin") {
          setOriginPlace(place);
          showToast(`Origem definida: ${place.name}`);
        } else {
          setDestinationPlace(place);
          showToast(`Destino definido: ${place.name}`);
        }
      } catch {
        showToast("Não foi possível localizar a rua clicada.");
      } finally {
        setPickMode("none");
      }
    }
  };

  const handleVerifyObstacle = async (obsId: string, action: "confirm" | "resolve") => {
    const res = await verifyObstacle(obsId, action);
    setXp((x) => x + res.xp_awarded);
    showToast(action === "confirm" ? "+10 XP por validar obstáculo!" : "+10 XP! Obstáculo marcado como resolvido.");
    await loadFeatures();
    await refreshRoutes();
  };

  const progressPct = navPose?.progressPct ?? 0;
  const isNavActive = (isSimulating || Boolean(navPose)) && Boolean(activeRoute);
  const currentStep = navPose;
  const destinationName = destinationPlace?.name ?? "Campina Grande";

  const handleToggleNav = () => {
    const starting = !isSimulating;
    if (starting && timeline) {
      if (distTraveledRef.current >= timeline.totalDistM - 0.1) {
        distTraveledRef.current = 0;
        spokenTurnIdxRef.current.clear();
        resetSpoken();
      }
      if (distTraveledRef.current === 0) {
        const startPose = sampleRouteAtDistance(timeline, 0);
        setNavPose(startPose);
        mapViewRef.current?.updateUserPose(startPose.lat, startPose.lon, startPose.headingDeg);
        mapViewRef.current?.startNavigationCamera(startPose.lat, startPose.lon);
        speak(`Navegação iniciada. Siga pela ${startPose.street}.`, "nav");
      } else {
        const resumePose = sampleRouteAtDistance(timeline, distTraveledRef.current);
        mapViewRef.current?.startNavigationCamera(resumePose.lat, resumePose.lon);
      }
    }
    setIsSimulating(starting);
  };

  const handleStartObjective = (obj: Objective) => {
    if (obj !== selectedObjective) {
      skipNextResetRef.current = true;
      setSelectedObjective(obj);
    }
    setSheetExpanded(false);
    const chosenRoute = routes?.[obj];
    const chosenTimeline = buildRouteTimeline(chosenRoute);
    if (chosenTimeline) {
      distTraveledRef.current = 0;
      spokenTurnIdxRef.current.clear();
      lastLogKeyRef.current = "";
      resetSpoken();
      const startPose = sampleRouteAtDistance(chosenTimeline, 0);
      setNavPose(startPose);
      mapViewRef.current?.updateUserPose(startPose.lat, startPose.lon, startPose.headingDeg);
      mapViewRef.current?.startNavigationCamera(startPose.lat, startPose.lon);
      speak(`Navegação iniciada. Siga pela ${startPose.street}.`, "nav");
    }
    setIsSimulating(true);
  };

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#F4F8FB] text-[#0F1F2B]">
      {/* Camada Base: Mapa 100% full-bleed (mobile-first) */}
      <main className="absolute inset-0">
        {features ? (
          <MapView
            ref={mapViewRef}
            center={features.center}
            edges={features.edges}
            sidewalks={features.sidewalks ?? []}
            landmarks={features.landmarks}
            obstacles={features.obstacles}
            routes={routes}
            selectedObjective={selectedObjective}
            originCoords={originCoords}
            destinationCoords={destinationCoords}
            isNavActive={isNavActive}
            pickMode={pickMode}
            activeSources={ACTIVE_SOURCES}
            onMapClick={handleMapClick}
            onVerifyObstacle={handleVerifyObstacle}
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-[#E8F4FA] text-sm font-semibold text-[#526777]">
            Carregando mapa acessível de Campina Grande...
          </div>
        )}
      </main>

      {/* MOBILE TOP BAR (< lg): Header + Chips de Fontes ou HUD Turn-by-Turn Obsidian */}
      <div className="pointer-events-none absolute top-3 right-3 left-3 z-[1300] space-y-2 lg:hidden">
        {isNavActive && currentStep ? (
          <div className="bg-anim-slide-down pointer-events-auto flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <ManeuverHudCard
                variant="obsidian"
                distanceM={
                  currentStep.nextTurn === "arrive" ? 0 : currentStep.distToNextTurnM
                }
                instruction={currentStep.nextInstruction}
                streetName={currentStep.street}
                slopePct={currentStep.slopePct}
                chairMode={telemetry.mode}
                direction={
                  activeAlert?.severity === "critical"
                    ? "alert"
                    : currentStep.nextTurn === "arrive"
                      ? "straight"
                      : currentStep.nextTurn
                }
                voiceEnabled={voiceEnabled}
                onToggleVoice={() => setVoiceEnabled((v) => !v)}
              />
            </div>
            <button
              type="button"
              onClick={resetSim}
              aria-label="Encerrar navegação"
              className="mt-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#181A1E] text-white shadow-lg"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <>
            <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-full border border-white/80 bg-white/95 px-3 py-2 shadow-[0_8px_24px_rgba(12,51,68,0.14)] backdrop-blur-md">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0B6E8E] text-white shadow-sm">
                  <Navigation className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h1 className="truncate text-sm font-extrabold leading-tight text-[#0F1F2B]">
                    Blue Grid
                  </h1>
                  <p className="truncate text-[11px] font-medium text-[#526777]">
                    Campina Grande • PB
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="bg-tabular inline-flex items-center gap-1 rounded-full bg-[#F5F3FF] px-2.5 py-1 text-[11px] font-extrabold text-[#7C3AED]">
                  <Trophy className="h-3 w-3" />
                  {xp} XP
                </span>
                <button
                  type="button"
                  onClick={() => setPickMode((m) => (m === "report" ? "none" : "report"))}
                  aria-label="Reportar obstáculo"
                  className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                    reportMode
                      ? "bg-[#7C3AED] text-white ring-2 ring-[#DDD6FE]"
                      : "bg-[#181A1E] text-white"
                  }`}
                >
                  <PlusCircle className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* DESKTOP TOP TURN-BY-TURN HUD (lg+): Obsidian Pill flutuante */}
      {isNavActive && currentStep && (
        <div className="bg-anim-slide-down pointer-events-auto absolute top-4 left-[432px] right-48 z-[1300] mx-auto hidden max-w-xl items-start gap-2 lg:flex">
          <div className="min-w-0 flex-1">
            <ManeuverHudCard
              variant="obsidian"
              distanceM={
                currentStep.nextTurn === "arrive" ? 0 : currentStep.distToNextTurnM
              }
              instruction={currentStep.nextInstruction}
              streetName={currentStep.street}
              slopePct={currentStep.slopePct}
              chairMode={telemetry.mode}
              direction={
                activeAlert?.severity === "critical"
                  ? "alert"
                  : currentStep.nextTurn === "arrive"
                    ? "straight"
                    : currentStep.nextTurn
              }
              voiceEnabled={voiceEnabled}
              onToggleVoice={() => setVoiceEnabled((v) => !v)}
            />
          </div>
          <button
            type="button"
            onClick={resetSim}
            title="Encerrar navegação"
            className="mt-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#181A1E] text-slate-300 shadow-lg hover:bg-[#252830] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* DESKTOP FLOATING SIDEBAR (lg+) */}
      <aside className="pointer-events-auto absolute top-4 bottom-4 left-4 z-[1250] hidden w-[396px] flex-col gap-3.5 overflow-y-auto rounded-[28px] border border-white/80 bg-white/95 p-4 shadow-[0_16px_42px_-10px_rgba(12,51,68,0.22)] backdrop-blur-xl lg:flex">
        {/* Header Blue Grid */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-[#0B6E8E] text-white shadow-md">
              <Navigation className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-[#0F1F2B]">Blue Grid</h1>
              <p className="text-[11px] font-semibold text-[#0B6E8E]">Centro de Campina Grande • PB</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-full border border-[#DDD6FE] bg-[#F3E8FF] px-3 py-1 text-xs font-bold text-[#7C3AED]">
            <Trophy className="h-3.5 w-3.5" />
            {xp} XP
          </div>
        </div>

        {/* Planejador de Rotas & Navegação */}
        {features && (
          <RoutePlanner
            originPlace={originPlace}
            destinationPlace={destinationPlace}
            pickMode={pickMode}
            onSelectOriginPlace={setOriginPlace}
            onSelectDestinationPlace={setDestinationPlace}
            onRequestPickMode={(mode) => setPickMode((curr) => (curr === mode ? "none" : mode))}
            selectedObjective={selectedObjective}
            onSelectObjective={setSelectedObjective}
            routes={routes}
            loading={loadingRoute}
            isNavigating={isSimulating}
            progressPct={progressPct}
            simSpeed={simSpeed}
            voiceEnabled={voiceEnabled}
            onToggleNav={handleToggleNav}
            onStartObjective={handleStartObjective}
            onResetNav={resetSim}
            onToggleSpeed={() => setSimSpeed((s) => (s === 1 ? 2 : 1))}
            onToggleVoice={() => setVoiceEnabled((v) => !v)}
          />
        )}

        {/* Ação Reportar */}
        <button
          onClick={() => setPickMode((m) => (m === "report" ? "none" : "report"))}
          className={`flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full border px-4 text-xs font-bold transition ${
            reportMode
              ? "border-[#7C3AED] bg-[#7C3AED] text-white shadow-md"
              : "border-[#DDD6FE] bg-[#F3E8FF] text-[#7C3AED] hover:bg-[#EDE9FE]"
          }`}
        >
          <PlusCircle className="h-4 w-4" />
          {reportMode ? "Toque no mapa para marcar" : "Reportar obstáculo"}
        </button>

        {/* Telemetria da Cadeira (Secundário / Recolhível) */}
        <SmartChairHUD telemetry={telemetry} />
      </aside>

      {/* Pílula circular de velocidade flutuante no mobile durante navegação (ref. imagem3.png) */}
      {isNavActive && !sheetExpanded && (
        <div className="bg-anim-pop pointer-events-none absolute bottom-32 left-3 z-[1280] flex h-14 w-14 flex-col items-center justify-center rounded-full border border-[#DCE7EF] bg-white/95 shadow-[0_8px_24px_rgba(12,51,68,0.18)] backdrop-blur-md lg:hidden">
          <span className="bg-tabular text-sm font-extrabold leading-none text-[#0F1F2B]">
            {telemetry.speedKmh.toFixed(1)}
          </span>
          <span className="text-[9px] font-bold text-[#526777]">km/h</span>
        </div>
      )}

      {/* MOBILE BOTTOM SHEET (< lg): Expansível com 1 toque */}
      <section className="pointer-events-auto absolute right-0 bottom-0 left-0 z-[1300] rounded-t-[28px] border-t border-white/80 bg-white/96 px-4 pt-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-12px_36px_-8px_rgba(12,51,68,0.22)] backdrop-blur-xl lg:hidden">
        <button
          type="button"
          onClick={() => setSheetExpanded((e) => !e)}
          aria-label={sheetExpanded ? "Recolher painel" : "Expandir painel de rotas"}
          className="mx-auto mb-2 flex w-full flex-col items-center py-1"
        >
          <span className="h-1 w-10 rounded-full bg-[#CBD5E1]" />
        </button>

        {/* Barra resumo sempre visível */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSheetExpanded((e) => !e)}
            className="min-w-0 flex-1 text-left"
          >
            <div className="flex items-center gap-2">
              <span className="truncate text-base font-extrabold text-[#0F1F2B]">
                {isNavActive ? `Para ${destinationName}` : destinationName}
              </span>
              {activeRoute && (
                <span className="bg-tabular shrink-0 rounded-full bg-[#EEF8FC] px-2 py-0.5 text-xs font-extrabold text-[#0B6E8E]">
                  {activeRoute.eta_minutes} min
                </span>
              )}
            </div>
            <div className="bg-tabular mt-0.5 flex items-center gap-2 text-xs font-medium text-[#526777]">
              {activeRoute ? (
                <>
                  <span>{Math.round(activeRoute.distance_m)} m</span>
                  <span>•</span>
                  <span>Máx {activeRoute.max_slope_pct}%</span>
                  <span>•</span>
                  <span>{activeRoute.accessibility.street_share_pct.toFixed(0)}% na pista</span>
                </>
              ) : (
                <span>Selecione origem e destino</span>
              )}
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-1.5">
            {!sheetExpanded && isNavActive ? (
              <>
                <button
                  type="button"
                  onClick={handleToggleNav}
                  aria-label={isSimulating ? "Pausar" : "Retomar"}
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F0F5F8] text-[#0F1F2B] transition hover:bg-[#DCE7EF]"
                >
                  {isSimulating ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={resetSim}
                  aria-label="Encerrar"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-[#DC2626] text-white shadow-sm transition hover:bg-[#B91C1C]"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              </>
            ) : !sheetExpanded ? (
              <button
                type="button"
                disabled={!activeRoute}
                onClick={handleToggleNav}
                className="flex h-11 items-center gap-1.5 rounded-full bg-[#0C3344] px-4 text-xs font-extrabold text-white shadow-sm disabled:opacity-40"
              >
                <Play className="h-3.5 w-3.5" />
                IR
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setSheetExpanded((e) => !e)}
              aria-label={sheetExpanded ? "Recolher" : "Expandir"}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F0F5F8] text-[#0F1F2B]"
            >
              {sheetExpanded ? <ChevronDown className="h-5 w-5" /> : <ChevronUp className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Barra de progresso fina durante navegação no sheet recolhido */}
        {isNavActive && !sheetExpanded && (
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E6EFF5]">
            <div
              className="h-full rounded-full bg-[#0B6E8E] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}

        {/* Alerta multimodal embutido no bottom sheet mobile */}
        {activeAlert && !sheetExpanded && (
          <div
            className={`mt-2.5 flex items-center gap-2.5 rounded-[16px] border px-3 py-2.5 ${
              activeAlert.severity === "critical"
                ? "border-[#FCA5A5] bg-[#FEF2F2] text-[#7F1D1D]"
                : activeAlert.severity === "warning"
                  ? "border-[#FCD34D] bg-[#FFF7ED] text-[#78350F]"
                  : "border-[#B0DDF0] bg-[#EEF8FC] text-[#0C4A6E]"
            }`}
          >
            <AlertOctagon className="h-5 w-5 shrink-0 animate-pulse" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-extrabold">{activeAlert.title}</div>
              <div className="truncate text-[11px] opacity-90">{activeAlert.message}</div>
            </div>
          </div>
        )}

        {/* Conteúdo completo expandido no mobile */}
        {sheetExpanded && (
          <div className="bg-anim-slide-up mt-3.5 max-h-[68dvh] space-y-3.5 overflow-y-auto pr-0.5 pb-2">
            {features && (
              <RoutePlanner
                originPlace={originPlace}
                destinationPlace={destinationPlace}
                pickMode={pickMode}
                onSelectOriginPlace={setOriginPlace}
                onSelectDestinationPlace={setDestinationPlace}
                onRequestPickMode={(mode) => {
                  setPickMode((curr) => (curr === mode ? "none" : mode));
                  setSheetExpanded(false);
                }}
                selectedObjective={selectedObjective}
                onSelectObjective={setSelectedObjective}
                routes={routes}
                loading={loadingRoute}
                isNavigating={isSimulating}
                progressPct={progressPct}
                simSpeed={simSpeed}
                voiceEnabled={voiceEnabled}
                onToggleNav={handleToggleNav}
                onStartObjective={handleStartObjective}
                onResetNav={resetSim}
                onToggleSpeed={() => setSimSpeed((s) => (s === 1 ? 2 : 1))}
                onToggleVoice={() => setVoiceEnabled((v) => !v)}
              />
            )}

            <button
              type="button"
              onClick={() => {
                setPickMode((m) => (m === "report" ? "none" : "report"));
                setSheetExpanded(false);
              }}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-4 text-xs font-extrabold text-[#7C3AED]"
            >
              <PlusCircle className="h-4 w-4" />
              {reportMode ? "Cancelar marcação no mapa" : "Reportar obstáculo"}
            </button>

            <SmartChairHUD telemetry={telemetry} />
          </div>
        )}
      </section>

      {/* Alerta Multimodal Visual (Desktop lg+) */}
      {activeAlert && (
        <div
          className={`bg-anim-slide-up pointer-events-auto absolute bottom-6 left-[432px] right-48 z-[1500] mx-auto hidden max-w-lg items-center gap-3 rounded-[20px] border px-4 py-3 text-white shadow-[0_18px_40px_-10px_rgba(15,23,42,0.36)] backdrop-blur-md lg:flex ${
            activeAlert.severity === "critical"
              ? "border-[#FCA5A5] bg-[#EA4C23]"
              : activeAlert.severity === "warning"
                ? "border-[#FCD34D] bg-[#D97706]"
                : "border-[#B0DDF0] bg-[#0B6E8E]"
          }`}
        >
          <AlertOctagon className="h-6 w-6 shrink-0 animate-pulse" />
          <div className="flex-1">
            <div className="text-sm font-bold">{activeAlert.title}</div>
            <div className="text-xs opacity-95">{activeAlert.message}</div>
          </div>
        </div>
      )}

      {/* Toast XP / Feedback */}
      {toast && (
        <div className="bg-anim-pop pointer-events-auto absolute bottom-24 right-4 z-[1500] flex items-center gap-2 rounded-full border border-[#86EFAC] bg-[#16A34A] px-4 py-2 text-xs font-bold text-white shadow-xl">
          <Sparkles className="h-4 w-4" />
          {toast}
        </div>
      )}

      <CrowdsourcingModal
        coords={pendingReportCoords}
        onClose={() => setPendingReportCoords(null)}
        onSubmit={handleReportSubmit}
      />
    </div>
  );
}

export default App;
