from api.circuits.models import Circuit, Connection, Placement, TerminalRef
from api.circuits.validation import validate_circuit
from fastapi.testclient import TestClient

AUTH_HEADERS = {"x-apps-token": "test"}


def _placement(instance_id: str, component_id: str) -> Placement:
    return Placement(instance_id=instance_id, component_id=component_id)


def _connection(
    from_instance: str, from_terminal: str, to_instance: str, to_terminal: str
) -> Connection:
    return Connection(
        from_terminal=TerminalRef(instance_id=from_instance, terminal=from_terminal),
        to_terminal=TerminalRef(instance_id=to_instance, terminal=to_terminal),
    )


def _valid_circuit() -> Circuit:
    return Circuit(
        placements=[
            _placement("ps", "power_supply"),
            _placement("sw", "switch"),
            _placement("res", "resistor"),
            _placement("led", "led"),
        ],
        connections=[
            _connection("ps", "positive", "sw", "input"),
            _connection("sw", "output", "res", "left"),
            _connection("res", "right", "led", "anode"),
            _connection("led", "cathode", "ps", "negative"),
        ],
    )


def test_component_catalog_is_available(client: TestClient) -> None:
    response = client.get("/api/circuits/components", headers=AUTH_HEADERS)
    assert response.status_code == 200
    assert {component["id"] for component in response.json()} >= {
        "power_supply",
        "led",
        "resistor",
        "wire",
    }


def test_component_details_and_not_found(client: TestClient) -> None:
    assert (
        client.get("/api/circuits/components/led", headers=AUTH_HEADERS).status_code
        == 200
    )
    assert (
        client.get("/api/circuits/components/missing", headers=AUTH_HEADERS).status_code
        == 404
    )


def test_valid_circuit_passes_validation() -> None:
    result = validate_circuit(_valid_circuit())
    assert result.status == "ok", result.model_dump()


def test_short_circuit_is_rejected() -> None:
    circuit = Circuit(
        placements=[_placement("ps", "power_supply"), _placement("led", "led")],
        connections=[_connection("ps", "positive", "ps", "negative")],
    )
    result = validate_circuit(circuit)
    assert result.status == "error"
    assert "short_circuit" in {issue.code for issue in result.issues}


def test_open_circuit_is_rejected() -> None:
    circuit = Circuit(
        placements=[_placement("ps", "power_supply"), _placement("led", "led")]
    )
    result = validate_circuit(circuit)
    assert result.status == "error"
    assert "open_circuit" in {issue.code for issue in result.issues}


def test_missing_power_is_rejected() -> None:
    result = validate_circuit(Circuit(placements=[_placement("led", "led")]))
    assert "missing_power" in {issue.code for issue in result.issues}


def test_wrong_voltage_is_rejected() -> None:
    circuit = _valid_circuit()
    circuit.placements[0] = _placement("ps", "battery")
    result = validate_circuit(circuit)
    assert "wrong_voltage" in {issue.code for issue in result.issues}


def test_unknown_terminal_is_rejected() -> None:
    circuit = _valid_circuit()
    circuit.connections[0] = _connection("ps", "positive", "sw", "missing")
    result = validate_circuit(circuit)
    assert "unknown_terminal" in {issue.code for issue in result.issues}


def test_validate_endpoint(client: TestClient) -> None:
    response = client.post(
        "/api/circuits/validate",
        json=_valid_circuit().model_dump(),
        headers=AUTH_HEADERS,
    )
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
