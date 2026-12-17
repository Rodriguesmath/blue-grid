from fastapi.testclient import TestClient

from app.main import app, router_engine
from app.metrics import EFFORT_LABELS, street_share_fraction, summarize_accessibility

client = TestClient(app)


def test_health_and_features():
    res = client.get("/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ok"
    assert data["nodes"] > 0

    feat = client.get("/map/features")
    assert feat.status_code == 200
    fdata = feat.json()
    assert len(fdata["landmarks"]) >= 5
    assert len(fdata["obstacles"]) >= 1


def test_multi_objective_routes_and_obstacle_reroute():
    router_engine.reload()
    landmarks = {lm["id"]: lm["node_id"] for lm in router_engine.raw_graph["landmarks"]}
    origin = landmarks["praca_bandeira"]
    dest = landmarks["acude_velho"]

    res = client.post(
        "/routes/calculate",
        json={"origin_id": origin, "destination_id": dest, "objective": "menor_inclinacao"},
    )
    assert res.status_code == 200
    routes = res.json()["routes"]

    assert routes["menor_inclinacao"]["max_slope_pct"] <= routes["mais_rapida"]["max_slope_pct"]
    assert routes["mais_rapida"]["distance_m"] <= routes["menor_inclinacao"]["distance_m"] + 1e-6

    # Simula usuário reportando um bloqueio no meio da rota mais rápida
    fast_nodes = routes["mais_rapida"]["node_ids"]
    mid_node = router_engine.raw_graph["nodes"][fast_nodes[len(fast_nodes) // 2]]

    obs_res = client.post(
        "/obstacles",
        json={
            "title": "Bloqueio de teste na via",
            "type": "bloqueio",
            "severity": "bloqueio",
            "lat": mid_node["lat"],
            "lon": mid_node["lon"],
        },
    )
    assert obs_res.status_code == 200
    assert obs_res.json()["xp_awarded"] == 25

    res_after = client.post(
        "/routes/calculate",
        json={"origin_id": origin, "destination_id": dest, "objective": "mais_rapida"},
    )
    assert res_after.status_code == 200
    new_fast_nodes = res_after.json()["routes"]["mais_rapida"]["node_ids"]
    assert new_fast_nodes != fast_nodes


def _flat_sample(**overrides) -> dict:
    sample = {
        "distance_m": 1000.0,
        "elevation_delta_m": 0.0,
        "slope_pct": 0.0,
        "surface_quality": 5,
        "width_m": 2.0,
        "has_ramp": True,
        "obstacle_penalty": 1.0,
        "hard_blocked": False,
    }
    sample.update(overrides)
    return sample


def test_street_share_uses_sidewalk_attributes():
    good = _flat_sample()
    assert street_share_fraction(good) == 0.0

    # NBR 9050: abaixo de 1,20 m a calçada é intransitável.
    assert street_share_fraction(_flat_sample(width_m=1.0)) == 1.0
    # Entre 1,20 m e 1,50 m a fração cai linearmente.
    assert abs(street_share_fraction(_flat_sample(width_m=1.20)) - 1.0) < 1e-9
    assert abs(street_share_fraction(_flat_sample(width_m=1.35)) - 0.5) < 1e-9

    assert street_share_fraction(_flat_sample(has_ramp=False)) == 0.70
    assert street_share_fraction(_flat_sample(surface_quality=2)) == 0.80
    assert street_share_fraction(_flat_sample(surface_quality=3)) == 0.20
    # O motivo mais grave prevalece: piso ruim (0,80) e sem rampa (0,70) → 0,80.
    assert street_share_fraction(_flat_sample(has_ramp=False, surface_quality=2)) == 0.80
    assert street_share_fraction(_flat_sample(obstacle_penalty=8.0)) == 0.70
    assert street_share_fraction(_flat_sample(obstacle_penalty=2.8)) == 0.35
    assert street_share_fraction(_flat_sample(hard_blocked=True)) == 1.0


def test_calories_and_effort_follow_mass_climb_surface_and_ramps():
    flat = [_flat_sample()]
    base = summarize_accessibility(flat, user_mass_kg=70)
    light = summarize_accessibility(flat, user_mass_kg=50)
    heavy = summarize_accessibility(flat, user_mass_kg=90)
    climbed = summarize_accessibility(
        [_flat_sample(elevation_delta_m=20.0, slope_pct=2.0)],
        user_mass_kg=70,
    )
    rough = summarize_accessibility([_flat_sample(surface_quality=2)], user_mass_kg=70)
    no_ramp = summarize_accessibility([_flat_sample(has_ramp=False)], user_mass_kg=70)

    assert heavy["calories_kcal"] > base["calories_kcal"] > light["calories_kcal"] > 0
    assert climbed["calories_kcal"] > base["calories_kcal"]
    assert rough["calories_kcal"] > base["calories_kcal"]
    assert no_ramp["calories_kcal"] > base["calories_kcal"]
    assert climbed["effort_index"] >= base["effort_index"]
    assert base["calories_is_estimate"] is True
    assert base["assumed_user_mass_kg"] == 70.0
    assert base["street_share_pct"] == 0.0
    assert no_ramp["street_share_pct"] == 70.0
    assert rough["street_share_pct"] == 80.0
    assert base["effort_label"] == EFFORT_LABELS[base["effort_index"]]
    assert 1 <= base["effort_index"] <= 5


def test_three_routes_expose_comparable_accessibility_metrics():
    """Açude Velho → Maciel Pinheiro: o trade-off sai das fórmulas, não de números fixos."""
    router_engine.reload()
    landmarks = {lm["id"]: lm["node_id"] for lm in router_engine.raw_graph["landmarks"]}
    origin = landmarks["acude_velho"]
    dest = landmarks["maciel_pinheiro"]

    res = client.post(
        "/routes/calculate",
        json={"origin_id": origin, "destination_id": dest, "objective": "menor_inclinacao"},
    )
    assert res.status_code == 200
    routes = res.json()["routes"]

    assert set(routes) == {"menor_inclinacao", "mais_segura", "mais_rapida"}
    node_sets = {tuple(routes[obj]["node_ids"]) for obj in routes}
    assert len(node_sets) == 3

    for route in routes.values():
        metrics = route["accessibility"]
        assert 0.0 <= metrics["street_share_pct"] <= 100.0
        assert metrics["effort_index"] in EFFORT_LABELS
        assert metrics["effort_label"] == EFFORT_LABELS[metrics["effort_index"]]
        assert metrics["calories_kcal"] > 0
        assert metrics["calories_is_estimate"] is True
        assert metrics["climb_m"] >= 0
        assert metrics["missing_ramp_crossings"] >= 0
        assert metrics["assumed_user_mass_kg"] == 70.0
        assert route["eta_minutes"] >= 1
        assert route["obstacles_count"] >= 0
        assert route["segments"]
        assert "on_street_fraction" in route["segments"][0]

    menor = routes["menor_inclinacao"]
    segura = routes["mais_segura"]
    rapida = routes["mais_rapida"]

    # Mais rápida passa mais tempo na pista do que a mais segura, e gasta menos.
    assert segura["accessibility"]["street_share_pct"] < rapida["accessibility"]["street_share_pct"] - 5
    assert segura["accessibility"]["calories_kcal"] > rapida["accessibility"]["calories_kcal"]
    # Menor inclinação desvia por trechos piores de calçada e custa mais energia.
    assert menor["accessibility"]["street_share_pct"] > rapida["accessibility"]["street_share_pct"]
    assert menor["accessibility"]["calories_kcal"] > segura["accessibility"]["calories_kcal"]
    assert (
        rapida["accessibility"]["effort_index"]
        <= segura["accessibility"]["effort_index"]
        <= menor["accessibility"]["effort_index"]
    )
    assert rapida["eta_minutes"] <= segura["eta_minutes"] <= menor["eta_minutes"]
    assert menor["max_slope_pct"] <= rapida["max_slope_pct"]
