from typing import Literal

from pydantic import BaseModel, Field


class TerminalRef(BaseModel):
    instance_id: str
    terminal: str


class Placement(BaseModel):
    instance_id: str
    component_id: str
    x: float = 0
    y: float = 0
    z: int = 0
    rotation: float = 0
    closed: bool = True


class Connection(BaseModel):
    from_terminal: TerminalRef
    to_terminal: TerminalRef


class Circuit(BaseModel):
    name: str = "Untitled circuit"
    placements: list[Placement] = Field(default_factory=list)
    connections: list[Connection] = Field(default_factory=list)


class Component(BaseModel):
    id: str
    name: str
    category: str
    description: str
    purpose: str
    materials: list[str]
    compatible_with: list[str]
    applications: list[str]
    usage_steps: list[str]
    arrangement: str
    terminals: list[str]
    placeable: bool = True
    source: bool = False
    load: bool = False
    voltage: float | None = None
    compatible_voltages: list[float] = Field(default_factory=list)
    color: str


class Issue(BaseModel):
    code: str
    severity: Literal["error", "warning"]
    message: str
    instance_id: str | None = None


class ValidationResponse(BaseModel):
    status: Literal["ok", "warning", "error"]
    message: str
    issues: list[Issue]


class IllustrationRequest(BaseModel):
    circuit: Circuit


class IllustrationResponse(BaseModel):
    image_base64: str
    mime_type: str = "image/png"
    prompt: str
