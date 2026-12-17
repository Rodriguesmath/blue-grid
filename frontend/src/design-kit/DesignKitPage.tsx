import { useState } from "react";
import { ArrowLeft, Compass, Cpu, Layers, Navigation, Sparkles, Trophy } from "lucide-react";
import {
  BRAND_TOKENS,
  CAMPINA_GRANDE_LANDMARKS,
  CHAIR_MODE_SPECS,
  ECOSYSTEM_SOURCES,
  GAMIFICATION_RULES,
  NBR9050_SLOPE_BANDS,
  OBSTACLE_TYPES,
  ROUTE_OBJECTIVES,
  SEVERITY_SPECS,
} from "./tokens";
import { ManeuverHudCard } from "./components/ManeuverHudCard";
import { ConditionMetricsGrid, RouteOptionCard } from "./components/RouteOptionCard";
import { TelemetryDock } from "./components/TelemetryDock";
import {
  MapActionCluster,
  MapSearchAndChips,
  SlopeMapCallout,
  SpeedometerBubble,
} from "./components/MapFloatingControls";
import { CrowdsourcingSheet, ObstacleVerifyCard } from "./components/CrowdsourcingSheet";
import type { ChairTelemetry, DataSource, MultimodalAlert, Objective } from "../types";

const DEMO_ROUTES: Record<
  Objective,
  { eta: number; dist: number; maxSlope: number; avgSlope: number; obstacles: number; arrival: string }
> = {
  menor_inclinacao: { eta: 9, dist: 690, maxSlope: 3.8, avgSlope: 2.1, obstacles: 0, arrival: "Chegada 11:47" },
  mais_segura: { eta: 10, dist: 740, maxSlope: 4.4, avgSlope: 2.6, obstacles: 0, arrival: "Chegada 11:48" },
  mais_rapida: { eta: 7, dist: 560, maxSlope: 8.9, avgSlope: 4.9, obstacles: 2, arrival: "Chegada 11:45" },
};

export function DesignKitPage() {
  const [selectedObjective, setSelectedObjective] = useState<Objective>("menor_inclinacao");
  const [chairMode, setChairMode] = useState<ChairTelemetry["mode"]>("Modo Rampa");
  const [hudVariant, setHudVariant] = useState<"obsidian" | "light">("obsidian");
  const [dockVariant, setDockVariant] = useState<"glass" | "sheet">("glass");
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [reportMode, setReportMode] = useState(false);
  const [isSimulating, setIsSimulating] = useState(true);
  const [simSpeed, setSimSpeed] = useState<1 | 2>(1);
  const [searchQuery, setSearchQuery] = useState("Açude Velho");
  const [xp, setXp] = useState(145);
  const [activeSources, setActiveSources] = useState<Record<DataSource, boolean>>({
    curated: true,
    crowdsourcing: true,
    cv_streetview: true,
    robot: true,
  });

  const modeSpec = CHAIR_MODE_SPECS[chairMode];
  const simulatedSlope =
    chairMode === "Modo Rampa" ? 6.4 : chairMode === "Frenagem Preventiva" ? 7.5 : chairMode === "Cruzeiro" ? 2.1 : 0;

  const telemetry: ChairTelemetry = {
    speedKmh: modeSpec.targetSpeedKmh,
    slopePct: simulatedSlope,
    batteryPct: 86,
    mode: chairMode,
    logs: [],
  };

  const activeAlert: MultimodalAlert | null =
    chairMode === "Frenagem Preventiva"
      ? {
          id: "demo-obs-2",
          title: "Obra bloqueando calçada",
          message: "A 32m • Velocidade reduzida para 2,4 km/h",
          severity: "critical",
          distanceM: 32,
          source: "crowdsourcing",
        }
      : chairMode === "Modo Rampa"
        ? {
            id: "demo-slope",
            title: "Rampa / Declive de 6,4%",
            message: "Controle de torque e descida assistida ativados",
            severity: "warning",
            distanceM: 0,
          }
        : null;

  return (
    <div className="min-h-screen bg-[#F4F8FB] text-[#0F1F2B]">
      {/* Header do Design Kit */}
      <header className="sticky top-0 z-30 border-b border-[#DCE7EF] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[#0B6E8E] text-white shadow-md">
              <Navigation className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-[#0F1F2B]">
                  Blue Grid — Design Kit
                </h1>
                <span className="rounded-full bg-[#EEF8FC] px-2.5 py-0.5 text-[11px] font-bold text-[#0B6E8E]">
                  v1.0 · Campina Grande (PB)
                </span>
              </div>
              <p className="text-xs text-[#526777]">
                Baseado nas referências visuais (referencia/*.png) + Regras de Negócio NBR 9050
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="bg-tabular inline-flex items-center gap-1.5 rounded-full bg-[#F5F3FF] px-3 py-1.5 text-xs font-extrabold text-[#7C3AED]">
              <Trophy className="h-3.5 w-3.5" />
              {xp} XP
            </span>
            <a
              href="/"
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#DCE7EF] bg-white px-4 text-xs font-bold text-[#0F1F2B] transition hover:bg-[#F0F5F8]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar ao Mapa
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-12 px-6 py-10">
        {/* 1. Princípios & Tradução das Referências */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0B6E8E]">
            <Sparkles className="h-4 w-4" />
            01 · Fundações & Direção Visual
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-[22px] border border-[#DCE7EF] bg-white p-5">
              <div className="text-xs font-bold text-[#0B6E8E]">Referência imagem3.png</div>
              <h2 className="mt-1 text-base font-extrabold">Mapa Diurno & Comparação</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#526777]">
                Superfícies claras para legibilidade sob sol forte na Paraíba, carrossel de rotas com borda ocean-teal, CTA circular <strong>IR</strong> e card “Condições no trajeto” (NBR 9050).
              </p>
            </div>
            <div className="rounded-[22px] border border-[#DCE7EF] bg-white p-5">
              <div className="text-xs font-bold text-[#EA4C23]">Referência imagem2.png</div>
              <h2 className="mt-1 text-base font-extrabold">HUD Escuro & Dock Translúcido</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#526777]">
                Pílula obsidian no topo para leitura instantânea em movimento, dock glassmorphism com 3 telemetrias tabulares (km/h, inclinação, bateria) e barra scrubber de progresso.
              </p>
            </div>
            <div className="rounded-[22px] border border-[#DCE7EF] bg-white p-5">
              <div className="text-xs font-bold text-[#181A1E]">Referência imagem4.png</div>
              <h2 className="mt-1 text-base font-extrabold">Descoberta, Chips & Altimetria</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#526777]">
                Busca pill flutuante + chips de camadas do ecossistema (Curadoria, Crowdsourcing, CV Street View, Robô) e tags escuras de elevação (<code>▲ 6,4%</code>) sobre a rota.
              </p>
            </div>
          </div>
        </section>

        {/* 2. Sistema de Cores & NBR 9050 */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0B6E8E]">
            <Layers className="h-4 w-4" />
            02 · Tokens de Cor, NBR 9050 & Ecossistema
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Escala NBR 9050 */}
            <div className="rounded-[24px] border border-[#DCE7EF] bg-white p-5">
              <h3 className="text-sm font-extrabold">Escala de Inclinação Real (NBR 9050 · SRTM 30m)</h3>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {NBR9050_SLOPE_BANDS.map((band) => (
                  <div
                    key={band.id}
                    className="rounded-[16px] border border-[#E6EFF5] p-3"
                    style={{ backgroundColor: band.softBg }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold" style={{ color: band.textColor }}>
                        {band.label}
                      </span>
                      <span
                        className="bg-tabular rounded-full px-2 py-0.5 text-[11px] font-bold text-white"
                        style={{ backgroundColor: band.color }}
                      >
                        {band.rangeLabel}
                      </span>
                    </div>
                    <div className="mt-1.5 text-[11px] font-medium" style={{ color: band.textColor }}>
                      {band.chairAction}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Fontes de dados + Obstáculos */}
            <div className="rounded-[24px] border border-[#DCE7EF] bg-white p-5">
              <h3 className="text-sm font-extrabold">4 Fontes de Dados & 5 Tipos de Obstáculos</h3>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {(Object.keys(ECOSYSTEM_SOURCES) as DataSource[]).map((key) => {
                  const src = ECOSYSTEM_SOURCES[key];
                  return (
                    <div
                      key={key}
                      className="rounded-[14px] border border-[#E6EFF5] bg-[#F7FAFC] p-2.5"
                    >
                      <div className="flex items-center gap-2 text-xs font-bold">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: src.color }}
                        />
                        {src.label}
                      </div>
                      <p className="mt-1 text-[11px] text-[#526777]">{src.description}</p>
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#F0F5F8] pt-3">
                {Object.values(OBSTACLE_TYPES).map((obs) => (
                  <span
                    key={obs.id}
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold"
                    style={{ backgroundColor: obs.softBg, color: obs.color }}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: obs.color }}
                    />
                    {obs.label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 3. Playground Interativo de Componentes */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0B6E8E]">
              <Cpu className="h-4 w-4" />
              03 · Componentes Interativos (Regras de Negócio ao Vivo)
            </div>

            {/* Controles de estado da Cadeira Inteligente */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(["Parada", "Cruzeiro", "Modo Rampa", "Frenagem Preventiva"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setChairMode(m)}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                    chairMode === m
                      ? "bg-[#0C3344] text-white"
                      : "border border-[#DCE7EF] bg-white text-[#526777] hover:text-[#0F1F2B]"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Coluna A: HUD + Controles de Mapa + Dock */}
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#526777]">ManeuverHudCard (HUD Topo)</span>
                  <div className="flex gap-1">
                    {(["obsidian", "light"] as const).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setHudVariant(v)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                          hudVariant === v ? "bg-[#0B6E8E] text-white" : "bg-white text-[#526777]"
                        }`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>

                <ManeuverHudCard
                  variant={hudVariant}
                  distanceM={chairMode === "Frenagem Preventiva" ? 32 : 60}
                  instruction={
                    chairMode === "Frenagem Preventiva"
                      ? "Obra bloqueando calçada — velocidade limitada"
                      : chairMode === "Modo Rampa"
                        ? "Rampa moderada — controle de torque ativo"
                        : "Vire suavemente à esquerda"
                  }
                  streetName="Av. Marechal Floriano Peixoto"
                  slopePct={simulatedSlope}
                  chairMode={chairMode}
                  direction={chairMode === "Frenagem Preventiva" ? "alert" : "left"}
                  voiceEnabled={voiceEnabled}
                  onToggleVoice={() => setVoiceEnabled((v) => !v)}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#526777]">TelemetryDock (Cadeira Embarcada)</span>
                  <div className="flex gap-1">
                    {(["glass", "sheet"] as const).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setDockVariant(v)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                          dockVariant === v ? "bg-[#0B6E8E] text-white" : "bg-white text-[#526777]"
                        }`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>

                <TelemetryDock
                  variant={dockVariant}
                  telemetry={telemetry}
                  progressPct={58}
                  isSimulating={isSimulating}
                  simSpeed={simSpeed}
                  activeAlert={activeAlert}
                  onToggleSim={() => setIsSimulating((s) => !s)}
                  onResetSim={() => setChairMode("Parada")}
                  onToggleSpeed={() => setSimSpeed((s) => (s === 1 ? 2 : 1))}
                />
              </div>

              <div className="rounded-[24px] border border-[#DCE7EF] bg-[#E8F4FA] p-4">
                <MapSearchAndChips
                  query={searchQuery}
                  onChangeQuery={setSearchQuery}
                  activeSources={activeSources}
                  onToggleSource={(src) =>
                    setActiveSources((prev) => ({ ...prev, [src]: !prev[src] }))
                  }
                  xp={xp}
                />
                <div className="mt-4 flex items-end justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <SlopeMapCallout slopePct={2.1} direction="down" />
                      <SlopeMapCallout slopePct={6.4} direction="up" />
                      <SlopeMapCallout slopePct={12.25} direction="up" />
                    </div>
                    <SpeedometerBubble speedKmh={telemetry.speedKmh} />
                  </div>
                  <MapActionCluster
                    voiceEnabled={voiceEnabled}
                    reportMode={reportMode}
                    onToggleVoice={() => setVoiceEnabled((v) => !v)}
                    onToggleReportMode={() => setReportMode((r) => !r)}
                  />
                </div>
              </div>
            </div>

            {/* Coluna B: Comparação Multi-Objetivo + Condições + Crowdsourcing */}
            <div className="space-y-5">
              <div className="space-y-2.5">
                <div className="text-xs font-bold text-[#526777]">
                  Comparação Simultânea (3 Objetivos · Praça da Bandeira → Açude Velho)
                </div>
                <div className="grid gap-3">
                  {(Object.keys(ROUTE_OBJECTIVES) as Objective[]).map((obj) => {
                    const data = DEMO_ROUTES[obj];
                    return (
                      <RouteOptionCard
                        key={obj}
                        objective={obj}
                        etaMinutes={data.eta}
                        arrivalTimeLabel={data.arrival}
                        distanceM={data.dist}
                        maxSlopePct={data.maxSlope}
                        avgSlopePct={data.avgSlope}
                        obstaclesCount={data.obstacles}
                        selected={selectedObjective === obj}
                        onSelect={() => setSelectedObjective(obj)}
                        onStartRoute={() => setChairMode("Cruzeiro")}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="rounded-[24px] border border-[#DCE7EF] bg-white p-4">
                <ConditionMetricsGrid
                  items={[
                    { label: "Inclinação Máxima", value: "3,8%", statusLabel: "Acessível NBR 9050", statusColor: "#0284C7" },
                    { label: "Qualidade do Piso", value: "4,6 / 5", statusLabel: "Liso · Robô IMU", statusColor: "#16A34A" },
                    { label: "Largura Mínima", value: "1,65 m", statusLabel: "Acima de 1,20 m", statusColor: "#16A34A" },
                    { label: "Rebaixamento", value: "100%", statusLabel: "Guias com rampa", statusColor: "#0B6E8E" },
                  ]}
                />
              </div>
            </div>
          </div>
        </section>

        {/* 4. Crowdsourcing & Validação */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#7C3AED]">
            <Trophy className="h-4 w-4" />
            04 · Missão Colaborativa (Modo Pokémon GO) & Validação de Obstáculos
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <CrowdsourcingSheet
              coords={{ lat: -7.22029, lon: -35.88548 }}
              onSubmit={() => setXp((v) => v + GAMIFICATION_RULES.reportObstacleXp)}
            />
            <div className="space-y-4">
              <ObstacleVerifyCard
                obstacle={{
                  id: "obs-2",
                  title: "Obra bloqueando calçada",
                  type: "bloqueio",
                  severity: "bloqueio",
                  source: "crowdsourcing",
                  verified_count: 7,
                  description:
                    "Reportado por usuário (Modo Pokémon GO) na Avenida Marechal Floriano Peixoto. Rotas recalculadas automaticamente.",
                }}
                onConfirm={() => setXp((v) => v + GAMIFICATION_RULES.confirmObstacleXp)}
                onResolve={() => setXp((v) => v + GAMIFICATION_RULES.resolveObstacleXp)}
              />

              {/* Regras de Severidade & Landmarks */}
              <div className="rounded-[22px] border border-[#DCE7EF] bg-white p-4">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0F1F2B]">
                  <Compass className="h-4 w-4 text-[#0B6E8E]" />
                  Severidades no Grafo & Landmarks ({BRAND_TOKENS.city})
                </div>
                <div className="mt-2.5 space-y-1.5">
                  {(["bloqueio", "alta", "media"] as const).map((sev) => (
                    <div
                      key={sev}
                      className="flex items-center justify-between rounded-[12px] px-3 py-2 text-xs"
                      style={{ backgroundColor: SEVERITY_SPECS[sev].softBg }}
                    >
                      <strong style={{ color: SEVERITY_SPECS[sev].color }}>
                        {SEVERITY_SPECS[sev].label}
                      </strong>
                      <span className="text-[11px] text-[#526777]">
                        {SEVERITY_SPECS[sev].graphEffect}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#F0F5F8] pt-3">
                  {CAMPINA_GRANDE_LANDMARKS.map((lm) => (
                    <span
                      key={lm.id}
                      className="bg-tabular rounded-full border border-[#DCE7EF] bg-[#F7FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#0F1F2B]"
                    >
                      {lm.name} · {lm.elevationM}m
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
