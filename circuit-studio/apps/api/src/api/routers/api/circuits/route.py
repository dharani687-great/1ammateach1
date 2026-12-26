from fastapi import APIRouter, HTTPException
from utils.mistral import MistralNotConfiguredError

from api.circuits.catalog import COMPONENTS
from api.circuits.catalog import get_component as find_component
from api.circuits.illustration import generate_illustration
from api.circuits.models import (
    Circuit,
    Component,
    IllustrationRequest,
    IllustrationResponse,
    ValidationResponse,
)
from api.circuits.validation import validate_circuit

router = APIRouter(tags=["circuits"])


@router.get("/components", operation_id="list_circuit_components")
def list_components() -> list[Component]:
    return COMPONENTS


@router.get("/components/{component_id}", operation_id="get_circuit_component")
def get_component(component_id: str) -> Component:
    component = find_component(component_id)
    if component is None:
        raise HTTPException(
            status_code=404, detail=f"Unknown component {component_id}."
        )
    return component


@router.post("/validate", operation_id="validate_electrical_circuit")
def validate(circuit: Circuit) -> ValidationResponse:
    return validate_circuit(circuit)


@router.post("/illustration", operation_id="generate_circuit_illustration")
def illustration(request: IllustrationRequest) -> IllustrationResponse:
    try:
        return generate_illustration(request.circuit)
    except MistralNotConfiguredError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except RuntimeError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error
