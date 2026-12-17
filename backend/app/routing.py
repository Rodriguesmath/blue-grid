"""Motor de roteamento acessível multi-objetivo do Blue Grid."""
from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Literal

import networkx as nx

from app.metrics import street_share_fraction, summarize_accessibility, estimate_eta_minutes
from app.valhalla import fetch_valhalla_eta

Objective = Literal["menor_inclinacao", "mais_segura", "mais_rapida"]

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
GRAPH_PATH = DATA_DIR / "campina_grande_graph.json"
OBSTACLES_PATH = DATA_DIR / "obstacles.json"


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


class BlueGridRouter:
    def __init__(self, graph_path: Path = GRAPH_PATH, obstacles_path: Path = OBSTACLES_PATH):
        self.graph_path = graph_path
        self.obstacles_path = obstacles_path
        self.raw_graph: dict = {}
        self.obstacles: list[dict] = []
        self.nx_graph: nx.Graph = nx.Graph()
        self.reload()

    def reload(self) -> None:
        self.raw_graph = json.loads(self.graph_path.read_text(encoding="utf-8"))
        self.obstacles = json.loads(self.obstacles_path.read_text(encoding="utf-8"))
        self._build_nx_graph()

    def _build_nx_graph(self) -> None:
        g = nx.Graph()
        for nid, ndata in self.raw_graph["nodes"].items():
            g.add_node(nid, **ndata)

        for edge in self.raw_graph["edges"]:
            u, v = edge["u"], edge["v"]
            if not g.has_edge(u, v):
                g.add_edge(u, v, **edge, obstacle_penalty=1.0, hard_blocked=bool(edge.get("blocked", False)))

        # Aplica penalidades dos obstáculos ativos nas arestas próximas
        for obs in self.obstacles:
            self._apply_obstacle_to_graph(g, obs)

        self.nx_graph = g

    def _apply_obstacle_to_graph(self, g: nx.Graph, obs: dict) -> None:
        if obs.get("resolved"):
            return
        lat, lon = obs["lat"], obs["lon"]
        severity = obs.get("severity", "media")
        for u, v, data in g.edges(data=True):
            nu, nv = g.nodes[u], g.nodes[v]
            mid_lat = (nu["lat"] + nv["lat"]) / 2
            mid_lon = (nu["lon"] + nv["lon"]) / 2
            d = min(
                haversine_m(lat, lon, nu["lat"], nu["lon"]),
                haversine_m(lat, lon, nv["lat"], nv["lon"]),
                haversine_m(lat, lon, mid_lat, mid_lon),
            )
            if d <= 45.0:
                if severity == "bloqueio":
                    data["hard_blocked"] = True
                    data["obstacle_penalty"] = max(data["obstacle_penalty"], 500.0)
                elif severity == "alta":
                    data["obstacle_penalty"] = max(data["obstacle_penalty"], 8.0)
                else:
                    data["obstacle_penalty"] = max(data["obstacle_penalty"], 2.8)

    def _edge_weight(self, objective: Objective):
        def weight_fn(u: str, v: str, data: dict) -> float:
            dist = float(data["distance_m"])
            if data.get("hard_blocked"):
                return 1e9  # Evita bloqueios totais em qualquer objetivo

            slope = float(data.get("slope_pct", 0.0))
            penalty = float(data.get("obstacle_penalty", 1.0))
            quality = float(data.get("surface_quality", 3))
            width = float(data.get("width_m", 1.5))
            has_ramp = bool(data.get("has_ramp", True))

            if objective == "menor_inclinacao":
                # Penaliza fortemente inclinações acima de 3%
                slope_factor = 1.0 + (slope ** 2.2) * 0.9
                return dist * slope_factor * (1.2 if penalty > 1 else 1.0)

            if objective == "mais_segura":
                width_pen = 2.2 if width < 1.2 else 1.0
                ramp_pen = 1.8 if not has_ramp else 1.0
                surface_pen = max(1.0, (6.0 - quality) * 0.7)
                return dist * penalty * width_pen * ramp_pen * surface_pen

            # mais_rapida: menor distância acessível
            return dist * (1.0 + (penalty - 1.0) * 0.15)

        return weight_fn

    def compute_route(self, origin_id: str, destination_id: str, objective: Objective) -> dict:
        if origin_id not in self.nx_graph or destination_id not in self.nx_graph:
            raise ValueError("Nó de origem ou destino inválido")

        path = nx.shortest_path(
            self.nx_graph,
            source=origin_id,
            target=destination_id,
            weight=self._edge_weight(objective),
        )

        coords = []
        elevation_profile = []
        total_dist = 0.0
        max_slope = 0.0
        avg_slope_acc = 0.0
        segments = []
        samples: list[dict] = []

        for idx, nid in enumerate(path):
            nd = self.nx_graph.nodes[nid]
            coords.append([nd["lat"], nd["lon"]])
            elevation_profile.append({
                "distance_m": round(total_dist, 1),
                "elevation_m": nd["elevation_m"],
            })
            if idx < len(path) - 1:
                edata = self.nx_graph[nid][path[idx + 1]]
                next_nd = self.nx_graph.nodes[path[idx + 1]]
                d = float(edata["distance_m"])
                s = float(edata["slope_pct"])
                total_dist += d
                max_slope = max(max_slope, s)
                avg_slope_acc += s * d
                sample = {
                    "distance_m": d,
                    "elevation_delta_m": float(next_nd["elevation_m"]) - float(nd["elevation_m"]),
                    "slope_pct": s,
                    "surface_quality": float(edata.get("surface_quality", 3)),
                    "width_m": float(edata.get("width_m", 1.5)),
                    "has_ramp": bool(edata.get("has_ramp", True)),
                    "obstacle_penalty": float(edata.get("obstacle_penalty", 1.0)),
                    "hard_blocked": bool(edata.get("hard_blocked", False)),
                }
                samples.append(sample)
                segments.append({
                    "street": edata.get("street", "Via"),
                    "distance_m": d,
                    "slope_pct": s,
                    "source": edata.get("source", "curated"),
                    "has_ramp": sample["has_ramp"],
                    "on_street_fraction": round(street_share_fraction(sample), 3),
                })

        # Atualiza último ponto do perfil altimétrico com distância final
        if elevation_profile:
            elevation_profile[-1]["distance_m"] = round(total_dist, 1)

        avg_slope = round(avg_slope_acc / total_dist, 2) if total_dist > 0 else 0.0
        local_eta = estimate_eta_minutes(samples)
        valhalla_res = fetch_valhalla_eta(coords, objective)
        if valhalla_res and valhalla_res.get("speed_ms", 0) > 0:
            # Usa a velocidade urbana real retornada pelo Valhalla sobre a distância exata da rota
            valhalla_seconds = total_dist / float(valhalla_res["speed_ms"])
            eta_min = max(1, int(round(valhalla_seconds / 60.0)))
            eta_source = valhalla_res["source"]
        else:
            eta_min = local_eta
            eta_source = "Estimativa local (SRTM)"

        nearby_obstacles = self._obstacles_near_path(coords)
        accessibility = summarize_accessibility(samples)

        return {
            "objective": objective,
            "node_ids": path,
            "coordinates": coords,
            "distance_m": round(total_dist, 1),
            "max_slope_pct": round(max_slope, 2),
            "avg_slope_pct": avg_slope,
            "eta_minutes": eta_min,
            "eta_source": eta_source,
            "obstacles_count": len(nearby_obstacles),
            "obstacles_on_route": nearby_obstacles,
            "elevation_profile": elevation_profile,
            "segments": segments,
            "accessibility": accessibility,
        }

    def _obstacles_near_path(self, coords: list[list[float]], radius_m: float = 40.0) -> list[dict]:
        found = []
        for obs in self.obstacles:
            if obs.get("resolved"):
                continue
            for lat, lon in coords:
                if haversine_m(obs["lat"], obs["lon"], lat, lon) <= radius_m:
                    found.append(obs)
                    break
        return found

    def add_obstacle(self, payload: dict) -> dict:
        nearest_id = min(
            self.raw_graph["nodes"].keys(),
            key=lambda nid: haversine_m(
                payload["lat"],
                payload["lon"],
                self.raw_graph["nodes"][nid]["lat"],
                self.raw_graph["nodes"][nid]["lon"],
            ),
        )
        new_obs = {
            "id": f"obs-{len(self.obstacles) + 1}",
            "title": payload["title"],
            "type": payload["type"],
            "severity": payload["severity"],
            "source": payload.get("source", "crowdsourcing"),
            "lat": payload["lat"],
            "lon": payload["lon"],
            "verified_count": 1,
            "description": payload.get("description", "Reportado via aplicativo Blue Grid."),
            "nearest_node_id": nearest_id,
            "resolved": False,
        }
        self.obstacles.append(new_obs)
        self._apply_obstacle_to_graph(self.nx_graph, new_obs)
        return new_obs

    def list_places(self, query: str = "") -> list[dict]:
        """Retorna marcos e todas as ruas reais do Centro de Campina Grande para busca livre."""
        q = query.strip().lower()
        places: list[dict] = []
        seen_names: set[str] = set()

        for lm in self.raw_graph.get("landmarks", []):
            places.append({
                "id": lm["id"],
                "name": lm["name"],
                "node_id": lm["node_id"],
                "lat": lm["lat"],
                "lon": lm["lon"],
                "kind": "landmark",
            })
            seen_names.add(lm["name"].lower())

        # Agrupa arestas por nome de rua e escolhe o nó central de cada rua
        street_nodes: dict[str, list[str]] = {}
        for edge in self.raw_graph.get("edges", []):
            street = edge.get("street")
            if not street or street.lower() in seen_names:
                continue
            street_nodes.setdefault(street, []).append(edge["u"])

        nodes = self.raw_graph["nodes"]
        for street, nids in sorted(street_nodes.items()):
            mid_nid = nids[len(nids) // 2]
            nd = nodes[mid_nid]
            places.append({
                "id": f"street-{mid_nid}",
                "name": street,
                "node_id": mid_nid,
                "lat": nd["lat"],
                "lon": nd["lon"],
                "kind": "street",
            })

        if q:
            places = [p for p in places if q in p["name"].lower()]
        return places[:40]

    def nearest_place(self, lat: float, lon: float) -> dict:
        """Encontra o nó e a rua real mais próxima de qualquer clique no mapa."""
        nodes = self.raw_graph["nodes"]
        nearest_id = min(
            nodes.keys(),
            key=lambda nid: haversine_m(lat, lon, nodes[nid]["lat"], nodes[nid]["lon"]),
        )
        nd = nodes[nearest_id]
        nbrs = list(self.nx_graph.neighbors(nearest_id))
        street = self.nx_graph[nearest_id][nbrs[0]].get("street", "Via do Centro") if nbrs else "Via do Centro"
        return {
            "id": f"pin-{nearest_id}",
            "name": street,
            "node_id": nearest_id,
            "lat": nd["lat"],
            "lon": nd["lon"],
            "kind": "pin",
        }

    def verify_obstacle(self, obs_id: str, action: Literal["confirm", "resolve"]) -> dict | None:
        for obs in self.obstacles:
            if obs["id"] == obs_id:
                if action == "confirm":
                    obs["verified_count"] = obs.get("verified_count", 1) + 1
                elif action == "resolve":
                    obs["resolved"] = True
                    self._build_nx_graph()
                return obs
        return None
