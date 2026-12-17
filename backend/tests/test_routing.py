from fastapi.testclient import TestClient

from app.main import app, router_engine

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
