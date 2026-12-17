"""API FastAPI do Blue Grid — Mobilidade Acessível Inteligente."""
from __future__ import annotations

import asyncio
import io
from typing import Literal

import edge_tts
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.routing import BlueGridRouter, Objective

app = FastAPI(title="Blue Grid API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

router_engine = BlueGridRouter()
_tts_cache: dict[str, bytes] = {}


class RouteRequest(BaseModel):
    origin_id: str
    destination_id: str
    objective: Objective = "menor_inclinacao"


class ObstacleCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=120)
    type: str = Field(..., description="bloqueio | sem_rampa | piso_irregular | rampa_ingreme | calcada_estreita")
    severity: Literal["media", "alta", "bloqueio"] = "alta"
    lat: float
    lon: float
    description: str = "Reportado colaborativamente no Blue Grid."
    source: str = "crowdsourcing"


class ObstacleVerify(BaseModel):
    action: Literal["confirm", "resolve"] = "confirm"


@app.get("/health")
def health():
    return {
        "status": "ok",
        "city": router_engine.raw_graph.get("city"),
        "nodes": len(router_engine.raw_graph.get("nodes", {})),
        "edges": len(router_engine.raw_graph.get("edges", [])),
    }


@app.get("/map/features")
def get_map_features():
    """Retorna landmarks, obstáculos ativos e segmentos enriquecidos por fonte de dado."""
    nodes = router_engine.raw_graph["nodes"]
    edges_geo = []
    for e in router_engine.raw_graph["edges"]:
        u, v = nodes[e["u"]], nodes[e["v"]]
        edges_geo.append({
            "u": e["u"],
            "v": e["v"],
            "street": e["street"],
            "slope_pct": e["slope_pct"],
            "surface": e.get("surface", "Não informado no OSM"),
            "surface_from_osm": e.get("surface_from_osm", False),
            "surface_quality": e["surface_quality"],
            "width_m": e["width_m"],
            "has_ramp": e["has_ramp"],
            "sidewalk_left": e.get("sidewalk_left", "nao_mapeado"),
            "sidewalk_right": e.get("sidewalk_right", "nao_mapeado"),
            "tactile_paving": e.get("tactile_paving"),
            "osm_tagged": e.get("osm_tagged", False),
            "source": e["source"],
            "coords": [[u["lat"], u["lon"]], [v["lat"], v["lon"]]],
        })

    return {
        "city": router_engine.raw_graph["city"],
        "center": router_engine.raw_graph["center"],
        "landmarks": router_engine.raw_graph["landmarks"],
        "obstacles": [o for o in router_engine.obstacles if not o.get("resolved")],
        "edges": edges_geo,
        "sidewalks": router_engine.raw_graph.get("sidewalks", []),
    }


@app.get("/map/places")
def search_places(q: str = Query(default="", max_length=80)):
    """Busca livre em marcos e ruas reais do Centro de Campina Grande."""
    return {"places": router_engine.list_places(q)}


@app.get("/map/nearest")
def get_nearest_place(lat: float = Query(...), lon: float = Query(...)):
    """Converte qualquer clique no mapa no nó de rua real mais próximo."""
    return router_engine.nearest_place(lat, lon)


@app.post("/routes/calculate")
def calculate_routes(req: RouteRequest):
    """Calcula as 3 modalidades de rota acessível para comparação imediata."""
    if req.origin_id == req.destination_id:
        raise HTTPException(status_code=400, detail="Origem e destino devem ser diferentes.")
    try:
        routes = {
            obj: router_engine.compute_route(req.origin_id, req.destination_id, obj)
            for obj in ("menor_inclinacao", "mais_segura", "mais_rapida")
        }
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro ao calcular rota: {exc}") from exc

    return {
        "selected_objective": req.objective,
        "routes": routes,
    }


@app.post("/obstacles")
def create_obstacle(payload: ObstacleCreate):
    """Registra um novo obstáculo (Modo Pokémon GO), recalcula o grafo e concede XP."""
    created = router_engine.add_obstacle(payload.model_dump())
    return {
        "obstacle": created,
        "xp_awarded": 25,
        "message": "Obstáculo registrado! Rotas recalculadas automaticamente.",
    }


@app.patch("/obstacles/{obs_id}/verify")
def verify_obstacle(obs_id: str, payload: ObstacleVerify):
    updated = router_engine.verify_obstacle(obs_id, payload.action)
    if not updated:
        raise HTTPException(status_code=404, detail="Obstáculo não encontrado.")
    return {"obstacle": updated, "xp_awarded": 10}


@app.get("/tts")
async def synthesize_speech(text: str = Query(..., min_length=1, max_length=350)):
    """Síntese de voz neural em Português do Brasil (estilo Google Maps) via edge-tts."""
    cache_key = text.strip()
    if cache_key in _tts_cache:
        return Response(content=_tts_cache[cache_key], media_type="audio/mpeg")

    async def _generate() -> bytes:
        communicate = edge_tts.Communicate(
            cache_key,
            voice="pt-BR-FranciscaNeural",
            rate="+6%",
        )
        buf = io.BytesIO()
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                buf.write(chunk["data"])
        return buf.getvalue()

    try:
        audio_bytes = await asyncio.wait_for(_generate(), timeout=4.5)
        if not audio_bytes:
            raise RuntimeError("Áudio vazio gerado pelo TTS")
        if len(_tts_cache) < 300:
            _tts_cache[cache_key] = audio_bytes
        return Response(content=audio_bytes, media_type="audio/mpeg")
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"TTS neural indisponível: {exc}") from exc
