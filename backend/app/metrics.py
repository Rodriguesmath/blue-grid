"""Métricas de acessibilidade por rota do Blue Grid.

Tudo é derivado dos atributos das arestas (largura, rampa, piso, obstáculo,
distância e desnível). Nenhum número é fixo por objetivo de roteamento.
A seção do README em português espelha estas fórmulas para a banca.
"""
from __future__ import annotations

# Massa corporal padrão do usuário de cadeira manual. Troque esta constante
# para recalcular o gasto calórico com outro perfil.
DEFAULT_USER_MASS_KG = 70.0
# Cadeira manual convencional, somada à massa corporal no trabalho mecânico.
WHEELCHAIR_MASS_KG = 15.0

# Eficiência mecânica bruta da propulsão em aro.
# van der Woude et al., Eur J Appl Physiol 1989;58:625-632: cerca de 8,5% a 10,4%.
GROSS_MECHANICAL_EFFICIENCY = 0.10

# Coeficiente de resistência ao rolamento c em F = c·N.
# Piso duro fica na ordem de 0,01; carpete alto chegou a 0,029
# (van der Woude, Geurts, Winkelman, Veeger. J Med Eng Technol. 2003).
# surface_quality do grafo: 1 (péssimo) a 5 (bom).
CRR_BY_SURFACE_QUALITY = {
    5: 0.012,
    4: 0.016,
    3: 0.021,
    2: 0.028,
    1: 0.035,
}

# Meio-fio típico sem rebaixamento. O fator dinâmico cobre a manobra
# (parar, girar, transpor), que custa mais que o levantamento quase-estático.
CURB_HEIGHT_M = 0.15
CURB_DYNAMIC_FACTOR = 6.0

# Em descida a gravidade ajuda, mas não há recuperação de energia: a
# resistência não fica negativa e não cai abaixo desta fração do rolamento
# (frenagem e pequenos ajustes).
DOWNHILL_RESISTANCE_FLOOR = 0.35

G = 9.81
J_PER_KCAL = 4184.0

# Referências do índice de esforço para um deslocamento no centro da cidade.
DISTANCE_REF_M = 1600.0
CLIMB_REF_M = 35.0
SLOPE_REF_PCT = 8.33  # limite de rampa da NBR 9050 (1:12)
SURFACE_SPAN = 3.0  # qualidade 5 → 0; qualidade 2 → 1
RAMP_REF_COUNT = 12.0

EFFORT_WEIGHTS = {
    "distance": 0.32,
    "climb": 0.30,
    "slope": 0.16,
    "surface": 0.12,
    "ramps": 0.10,
}

EFFORT_LABELS = {
    1: "muito baixo",
    2: "baixo",
    3: "moderado",
    4: "alto",
    5: "muito alto",
}


def _clamp01(value: float) -> float:
    return max(0.0, min(1.0, value))


def street_share_fraction(edge: dict) -> float:
    """Fração (0–1) do comprimento da aresta percorrida na pista.

    A fração da aresta é o máximo entre as causas, não a soma: o motivo mais
    grave já coloca o cadeirante na rua naquele trecho.

    - width_m: NBR 9050, faixa livre mínima 1,20 m e recomendada 1,50 m.
      Abaixo de 1,20 m a calçada é intransitável (100% na pista). Entre 1,20 m
      e 1,50 m a fração cai linearmente até zero — no mínimo legal, um poste
      ou um pedestre empurra a cadeira para a pista. O grafo sintético parte
      de 1,20 m, então esta faixa é o que diferencia calçada estreita.
    - has_ramp falso: 70% do trecho na pista para transpor o meio-fio.
    - surface_quality ≤ 2: 80% (piso inutilizável, desvio pela pista);
      qualidade 3: 20%; 4 ou 5: 0%.
    - Obstáculo ativo (obstacle_penalty do roteador): bloqueio ou severidade
      alta (penalidade ≥ 8) → 70%; média (≥ 2,5) → 35%. Aresta bloqueada → 100%.
    """
    width = float(edge.get("width_m", 1.5))
    if width < 1.20:
        width_share = 1.0
    elif width < 1.50:
        width_share = (1.50 - width) / 0.30
    else:
        width_share = 0.0

    ramp_share = 0.0 if bool(edge.get("has_ramp", True)) else 0.70

    quality = float(edge.get("surface_quality", 3))
    if quality <= 2:
        surface_share = 0.80
    elif quality <= 3:
        surface_share = 0.20
    else:
        surface_share = 0.0

    if bool(edge.get("hard_blocked", False)):
        obstacle_share = 1.0
    else:
        penalty = float(edge.get("obstacle_penalty", 1.0))
        if penalty >= 8.0:
            obstacle_share = 0.70
        elif penalty >= 2.5:
            obstacle_share = 0.35
        else:
            obstacle_share = 0.0

    return _clamp01(max(width_share, ramp_share, surface_share, obstacle_share))


def crr_for_quality(surface_quality: float) -> float:
    quality = int(round(surface_quality))
    quality = min(5, max(1, quality))
    return CRR_BY_SURFACE_QUALITY[quality]


def segment_propulsion_joules(
    distance_m: float,
    elevation_delta_m: float,
    surface_quality: float,
    has_ramp: bool,
    total_mass_kg: float,
) -> float:
    """Trabalho mecânico (J) de rolamento, rampa e meio-fio sem rebaixamento.

    F = m·g·(c + grade), grade = Δh / distância (positivo na subida).
    """
    if distance_m <= 0 or total_mass_kg <= 0:
        return 0.0
    crr = crr_for_quality(surface_quality)
    grade = elevation_delta_m / distance_m
    resist = max(crr + grade, DOWNHILL_RESISTANCE_FLOOR * crr)
    work = total_mass_kg * G * distance_m * resist
    if not has_ramp:
        work += total_mass_kg * G * CURB_HEIGHT_M * CURB_DYNAMIC_FACTOR
    return work


def effort_from_score(score: float) -> tuple[int, str]:
    """Mapeia o escore contínuo (0–1, pode passar um pouco de 1) para 1–5."""
    if score < 0.20:
        index = 1
    elif score < 0.34:
        index = 2
    elif score < 0.48:
        index = 3
    elif score < 0.62:
        index = 4
    else:
        index = 5
    return index, EFFORT_LABELS[index]


def summarize_accessibility(
    samples: list[dict],
    user_mass_kg: float = DEFAULT_USER_MASS_KG,
) -> dict:
    """Agrega as arestas da rota na ficha mostrada no cartão."""
    total_mass = float(user_mass_kg) + WHEELCHAIR_MASS_KG
    distance = 0.0
    street_distance = 0.0
    climb = 0.0
    slope_acc = 0.0
    quality_acc = 0.0
    missing_ramps = 0
    work_j = 0.0

    for sample in samples:
        length = float(sample["distance_m"])
        if length <= 0:
            continue
        distance += length
        street_distance += street_share_fraction(sample) * length
        delta_h = float(sample.get("elevation_delta_m", 0.0))
        if delta_h > 0:
            climb += delta_h
        slope_acc += float(sample.get("slope_pct", 0.0)) * length
        quality_acc += float(sample.get("surface_quality", 3)) * length
        has_ramp = bool(sample.get("has_ramp", True))
        if not has_ramp:
            missing_ramps += 1
        work_j += segment_propulsion_joules(
            length,
            delta_h,
            float(sample.get("surface_quality", 3)),
            has_ramp,
            total_mass,
        )

    assumed_mass = round(float(user_mass_kg), 1)
    if distance <= 0:
        return {
            "street_share_pct": 0.0,
            "effort_index": 1,
            "effort_label": EFFORT_LABELS[1],
            "effort_score": 0.0,
            "calories_kcal": 0,
            "calories_is_estimate": True,
            "climb_m": 0.0,
            "missing_ramp_crossings": 0,
            "assumed_user_mass_kg": assumed_mass,
        }

    avg_slope = slope_acc / distance
    avg_quality = quality_acc / distance
    score = (
        EFFORT_WEIGHTS["distance"] * _clamp01(distance / DISTANCE_REF_M)
        + EFFORT_WEIGHTS["climb"] * _clamp01(climb / CLIMB_REF_M)
        + EFFORT_WEIGHTS["slope"] * _clamp01(avg_slope / SLOPE_REF_PCT)
        + EFFORT_WEIGHTS["surface"] * _clamp01((5.0 - avg_quality) / SURFACE_SPAN)
        + EFFORT_WEIGHTS["ramps"] * _clamp01(missing_ramps / RAMP_REF_COUNT)
    )
    index, label = effort_from_score(score)
    # kcal metabólicos ≈ trabalho mecânico / eficiência / 4184.
    # Não inclui metabolismo basal. A ordem de grandeza das rotas do centro
    # cabe na faixa de Conger & Bassett (2011): 0,8 a 12,5 kcal·kg⁻¹·h⁻¹.
    kcal = work_j / GROSS_MECHANICAL_EFFICIENCY / J_PER_KCAL

    return {
        "street_share_pct": round(100.0 * street_distance / distance, 1),
        "effort_index": index,
        "effort_label": label,
        "effort_score": round(score, 3),
        "calories_kcal": int(round(kcal)),
        "calories_is_estimate": True,
        "climb_m": round(climb, 1),
        "missing_ramp_crossings": missing_ramps,
        "assumed_user_mass_kg": assumed_mass,
    }


# Velocidade média urbana em cadeira manual no plano com piso bom (~3,6 km/h).
BASE_WHEELCHAIR_SPEED_MS = 1.00
SURFACE_SPEED_FACTOR = {
    5: 1.00,
    4: 0.96,
    3: 0.86,
    2: 0.70,
    1: 0.55,
}


def estimate_eta_minutes(segments: list[dict]) -> int:
    """Estima o tempo real (min) considerando subida/descida, piso, largura, rampas e obstáculos."""
    total_seconds = 0.0
    for seg in segments:
        dist = float(seg.get("distance_m", 0.0))
        if dist <= 0:
            continue
        delta_h = float(seg.get("elevation_delta_m", 0.0))
        grade = delta_h / dist

        if grade > 0:
            # Subida reduz bastante a velocidade em cadeira manual
            slope_factor = max(0.38, 1.0 - grade * 5.0)
        elif grade > -0.04:
            # Descida leve ajuda ligeiramente
            slope_factor = 1.05
        else:
            # Descida acentuada exige frenagem/controle
            slope_factor = max(0.68, 1.0 + grade * 3.0)

        quality = max(1, min(5, int(round(float(seg.get("surface_quality", 3))))))
        surface_factor = SURFACE_SPEED_FACTOR.get(quality, 0.86)
        width_factor = 0.88 if float(seg.get("width_m", 1.5)) < 1.35 else 1.0

        speed_ms = max(0.28, BASE_WHEELCHAIR_SPEED_MS * slope_factor * surface_factor * width_factor)
        total_seconds += dist / speed_ms

        # Penalidades reais de manobra urbana
        if not bool(seg.get("has_ramp", True)):
            total_seconds += 10.0
        penalty = float(seg.get("obstacle_penalty", 1.0))
        if penalty >= 8.0:
            total_seconds += 16.0
        elif penalty >= 2.5:
            total_seconds += 8.0

    return max(1, int(round(total_seconds / 60.0)))
