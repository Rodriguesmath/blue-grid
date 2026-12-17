"""Integração real com a API pública Valhalla (FOSSGIS OpenStreetMap) para ETA acessível."""
from __future__ import annotations

import json
import urllib.request
from typing import Literal

Objective = Literal["menor_inclinacao", "mais_segura", "mais_rapida"]

VALHALLA_URL = "https://valhalla1.openstreetmap.de/route"
_cache: dict[tuple, dict] = {}


def fetch_valhalla_eta(
    coords: list[list[float]],
    objective: Objective,
    timeout_s: float = 4.5,
) -> dict | None:
    """
    Consulta o motor real Valhalla (OSM) usando perfil pedestre/cadeirante:
    - walking_speed: 3.6 km/h (ritmo médio urbano de cadeira manual)
    - step_penalty: 300 (evita escadas)
    - use_hills: ajustado conforme o objetivo (0.05 para menor inclinação)
    Retorna {"eta_minutes": int, "distance_m": float, "source": "Valhalla OSM"} ou None se offline.
    """
    if len(coords) < 2:
        return None

    # Usa origem, ponto médio (para respeitar o corredor escolhido) e destino
    start = coords[0]
    end = coords[-1]
    mid = coords[len(coords) // 2] if len(coords) >= 4 else None

    locs = [{"lat": start[0], "lon": start[1], "type": "break"}]
    if mid:
        locs.append({"lat": mid[0], "lon": mid[1], "type": "through"})
    locs.append({"lat": end[0], "lon": end[1], "type": "break"})

    cache_key = (
        round(start[0], 5),
        round(start[1], 5),
        round(mid[0], 5) if mid else None,
        round(mid[1], 5) if mid else None,
        round(end[0], 5),
        round(end[1], 5),
        objective,
    )
    if cache_key in _cache:
        return _cache[cache_key]

    use_hills = 0.05 if objective == "menor_inclinacao" else (0.25 if objective == "mais_segura" else 0.55)

    payload = {
        "locations": locs,
        "costing": "pedestrian",
        "costing_options": {
            "pedestrian": {
                "walking_speed": 3.6,
                "use_hills": use_hills,
                "step_penalty": 300,
                "walkway_factor": 0.85,
            }
        },
        "language": "pt-BR",
        "units": "kilometers",
    }

    try:
        req = urllib.request.Request(
            VALHALLA_URL,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json", "User-Agent": "BlueGrid/1.0"},
        )
        with urllib.request.urlopen(req, timeout=timeout_s) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        summary = data["trip"]["summary"]
        time_s = max(1.0, float(summary["time"]))
        dist_m = max(1.0, float(summary["length"]) * 1000.0)
        result = {
            "eta_minutes": max(1, int(round(time_s / 60.0))),
            "time_s": round(time_s, 1),
            "distance_m": round(dist_m, 1),
            "speed_ms": round(dist_m / time_s, 3),
            "source": "Valhalla OSM",
        }
        if len(_cache) < 200:
            _cache[cache_key] = result
        return result
    except Exception:
        return None
