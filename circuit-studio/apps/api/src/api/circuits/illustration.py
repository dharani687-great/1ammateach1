import base64
from typing import Any

from utils.mistral import (
    MistralNotConfiguredError,
    mistral_client,
    mistral_credential_configured,
)

from api.circuits.catalog import get_component
from api.circuits.models import Circuit, IllustrationResponse


def circuit_prompt(circuit: Circuit) -> str:
    names = []
    for placement in circuit.placements:
        component = get_component(placement.component_id)
        names.append(component.name if component else placement.component_id)
    connections = [
        f"{connection.from_terminal.instance_id}.{connection.from_terminal.terminal} to {connection.to_terminal.instance_id}.{connection.to_terminal.terminal}"
        for connection in circuit.connections
    ]
    return (
        f"Create a professional photorealistic technical illustration of an electronics circuit named {circuit.name}. "
        f"Components: {', '.join(names) or 'none'}. Connections: {', '.join(connections) or 'none'}. "
        "Use clean studio lighting, realistic materials, accurate component shapes, organized wiring, and a professional engineering aesthetic. "
        "Do not use a childish style, cartoon shapes, or decorative text."
    )


def _value(item: Any, key: str) -> Any:
    if isinstance(item, dict):
        return item.get(key)
    return getattr(item, key, None)


def _generated_file_id(response: Any) -> str | None:
    outputs = _value(response, "outputs") or []
    for output in outputs:
        content = _value(output, "content") or []
        if not isinstance(content, list):
            continue
        for chunk in content:
            file_id = _value(chunk, "file_id") or _value(chunk, "fileId")
            if file_id:
                return str(file_id)
    return None


def generate_illustration(circuit: Circuit) -> IllustrationResponse:
    if not mistral_credential_configured():
        raise MistralNotConfiguredError(
            "Mistral credentials are not configured for illustration generation."
        )
    prompt = circuit_prompt(circuit)
    client = mistral_client()
    agent = client.beta.agents.create(
        model="mistral-medium-latest",
        name="Circuit Studio Illustration",
        description="Professional realistic electronics circuit illustrations.",
        instructions="Generate accurate, professional, photorealistic technical illustrations for electronics circuits.",
        tools=[{"type": "image_generation"}],
        completion_args={"temperature": 0.3, "top_p": 0.95},
    )
    response = client.beta.conversations.start(agent_id=agent.id, inputs=prompt)
    file_id = _generated_file_id(response)
    if not file_id:
        raise RuntimeError(
            "The image generation response did not contain an image file."
        )
    payload = client.files.download(file_id=file_id)
    data = payload.read() if hasattr(payload, "read") else bytes(payload)
    return IllustrationResponse(
        image_base64=base64.b64encode(data).decode("ascii"), prompt=prompt
    )
