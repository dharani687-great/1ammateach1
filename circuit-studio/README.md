# Circuit Studio

A Mistral Studio app for realistic electronics circuit design.

## Features

- Component catalog with purposes, materials, applications, arrangement, and usage details
- Draggable components and terminal-to-terminal wire connections
- Rule-based validation for open circuits, short circuits, missing power or loads, unknown terminals, and voltage mismatches
- Optional professional circuit illustrations through the Mistral image-generation agent

## Develop

```bash
bun run install-all
mistral dev
```

Run checks:

```bash
bun run check
bash tools/uv.sh run --all-packages --with pytest pytest apps/api/tests/test_circuits.py -q
```

## Deploy

The app deploys from a pushed Git commit with `mistral deploy`. The organization plan must include Apps, GitHub must be connected to Mistral, and the Mistral GitHub App must be installed on the repository. Configure `MISTRAL_API_KEY` in the Studio app secrets before using AI illustration generation.
