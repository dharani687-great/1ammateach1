from collections import defaultdict, deque

from api.circuits.catalog import get_component
from api.circuits.models import Circuit, Issue, ValidationResponse


def _node(instance_id: str, terminal: str) -> str:
    return f"{instance_id}:{terminal}"


def _reachable(adjacency: dict[str, list[str]], start: str, end: str) -> bool:
    queue = deque([start])
    seen = {start}
    while queue:
        node = queue.popleft()
        if node == end:
            return True
        for neighbor in adjacency.get(node, []):
            if neighbor not in seen:
                seen.add(neighbor)
                queue.append(neighbor)
    return False


def _reachable_with_load(
    adjacency: dict[str, list[tuple[str, str | None]]], start: str, end: str
) -> bool:
    queue = deque([(start, False)])
    seen = {(start, False)}
    while queue:
        node, used_load = queue.popleft()
        if node == end and used_load:
            return True
        for neighbor, load_instance in adjacency.get(node, []):
            next_used_load = used_load or load_instance is not None
            state = (neighbor, next_used_load)
            if state not in seen:
                seen.add(state)
                queue.append(state)
    return False


def validate_circuit(circuit: Circuit) -> ValidationResponse:
    issues: list[Issue] = []
    placements = {}
    for placement in circuit.placements:
        if placement.instance_id in placements:
            issues.append(
                Issue(
                    code="duplicate_instance",
                    severity="error",
                    message=f"Instance {placement.instance_id} is duplicated.",
                    instance_id=placement.instance_id,
                )
            )
            continue
        component = get_component(placement.component_id)
        if component is None:
            issues.append(
                Issue(
                    code="unknown_component",
                    severity="error",
                    message=f"Unknown component {placement.component_id}.",
                    instance_id=placement.instance_id,
                )
            )
            continue
        if not component.placeable:
            issues.append(
                Issue(
                    code="component_not_placeable",
                    severity="error",
                    message=f"{component.name} cannot be placed as a component.",
                    instance_id=placement.instance_id,
                )
            )
            continue
        placements[placement.instance_id] = (placement, component)

    if not placements:
        issues.append(
            Issue(
                code="empty_circuit",
                severity="error",
                message="Add components before validating.",
            )
        )

    sources = [
        (placement, component)
        for placement, component in placements.values()
        if component.source
    ]
    loads = [
        (placement, component)
        for placement, component in placements.values()
        if component.load
    ]
    if not sources:
        issues.append(
            Issue(code="missing_power", severity="error", message="Add a power source.")
        )
    if not loads:
        issues.append(
            Issue(
                code="missing_load",
                severity="error",
                message="Add at least one load such as an LED, buzzer, or motor.",
            )
        )

    wire_adjacency: dict[str, list[str]] = defaultdict(list)
    adjacency: dict[str, list[tuple[str, str | None]]] = defaultdict(list)

    def add_edge(
        from_node: str, to_node: str, wire: bool, load_instance: str | None = None
    ) -> None:
        adjacency[from_node].append((to_node, load_instance))
        adjacency[to_node].append((from_node, load_instance))
        if wire:
            wire_adjacency[from_node].append(to_node)
            wire_adjacency[to_node].append(from_node)

    for connection in circuit.connections:
        refs = (connection.from_terminal, connection.to_terminal)
        valid = True
        for ref in refs:
            placed = placements.get(ref.instance_id)
            if placed is None:
                issues.append(
                    Issue(
                        code="unknown_instance",
                        severity="error",
                        message=f"Unknown instance {ref.instance_id}.",
                        instance_id=ref.instance_id,
                    )
                )
                valid = False
                continue
            component = placed[1]
            if ref.terminal not in component.terminals:
                issues.append(
                    Issue(
                        code="unknown_terminal",
                        severity="error",
                        message=f"{component.name} has no terminal {ref.terminal}.",
                        instance_id=ref.instance_id,
                    )
                )
                valid = False
        if valid:
            add_edge(
                _node(refs[0].instance_id, refs[0].terminal),
                _node(refs[1].instance_id, refs[1].terminal),
                True,
            )

    for placement, component in placements.values():
        if component.source or len(component.terminals) < 2:
            continue
        if component.id == "switch" and not placement.closed:
            continue
        first = _node(placement.instance_id, component.terminals[0])
        load_instance = placement.instance_id if component.load else None
        for terminal in component.terminals[1:]:
            add_edge(
                first, _node(placement.instance_id, terminal), False, load_instance
            )

    for source_placement, source_component in sources:
        positive = _node(source_placement.instance_id, source_component.terminals[0])
        negative = _node(source_placement.instance_id, source_component.terminals[1])
        if _reachable(wire_adjacency, positive, negative):
            issues.append(
                Issue(
                    code="short_circuit",
                    severity="error",
                    message=f"{source_component.name} positive and negative are connected by wire only.",
                    instance_id=source_placement.instance_id,
                )
            )
        if not _reachable_with_load(adjacency, positive, negative):
            if _reachable(
                {
                    node: [neighbor for neighbor, _ in edges]
                    for node, edges in adjacency.items()
                },
                positive,
                negative,
            ):
                issues.append(
                    Issue(
                        code="no_load_in_path",
                        severity="error",
                        message="The power path does not pass through a load.",
                        instance_id=source_placement.instance_id,
                    )
                )
            else:
                issues.append(
                    Issue(
                        code="open_circuit",
                        severity="error",
                        message="The circuit is open; complete a path from positive to negative through a load.",
                        instance_id=source_placement.instance_id,
                    )
                )
        for load_placement, load_component in loads:
            if (
                load_component.compatible_voltages
                and source_component.voltage not in load_component.compatible_voltages
            ):
                issues.append(
                    Issue(
                        code="wrong_voltage",
                        severity="error",
                        message=f"{source_component.name} provides {source_component.voltage} V, but {load_component.name} requires {load_component.compatible_voltages} V.",
                        instance_id=load_placement.instance_id,
                    )
                )

    if any(issue.severity == "error" for issue in issues):
        status = "error"
        message = "The circuit needs attention before use."
    elif issues:
        status = "warning"
        message = "The circuit has warnings."
    else:
        status = "ok"
        message = "The circuit is connected and ready for review."
    return ValidationResponse(status=status, message=message, issues=issues)
