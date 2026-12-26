import { createFileRoute } from "@tanstack/react-router";

import { CircuitDesigner } from "@/circuit/designer";

export const Route = createFileRoute("/")({
  component: CircuitDesigner,
});
