import { queryOptions, useQuery } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

import {
  generateCircuitIllustration,
  listCircuitComponents,
  validateElectricalCircuit,
} from "@/api/generated/sdk.gen";
import type {
  Component,
  Connection,
  IllustrationResponse,
  Placement,
  TerminalRef,
  ValidationResponse,
} from "@/api/generated/types.gen";

import { ComponentShape } from "./component-shape";

interface DragState {
  instanceId: string;
  pointerId: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
}

const componentsQuery = queryOptions({
  queryKey: ["circuit-components"],
  queryFn: async () => {
    const { data, error } = await listCircuitComponents();
    if (error) {
      throw new Error("Could not load the component catalog.");
    }
    return data ?? [];
  },
});

export function CircuitDesigner() {
  const { data: components = [], isLoading, error: catalogError } = useQuery(componentsQuery);
  const [placements, setPlacements] = useState<Placement[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [wireMode, setWireMode] = useState(false);
  const [wireStart, setWireStart] = useState<TerminalRef | null>(null);
  const [validation, setValidation] = useState<ValidationResponse | null>(null);
  const [illustration, setIllustration] = useState<IllustrationResponse | null>(null);
  const [busy, setBusy] = useState<"validate" | "illustrate" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const counterRef = useRef(0);
  const zRef = useRef(1);

  const componentById = useMemo(
    () => new Map(components.map((component) => [component.id, component])),
    [components],
  );
  const selectedPlacement = placements.find((placement) => placement.instance_id === selectedId);
  const selectedComponent = selectedPlacement ? componentById.get(selectedPlacement.component_id) : undefined;
  const circuit = useMemo(
    () => ({ name: "Circuit Studio design", placements, connections }),
    [placements, connections],
  );

  const addComponent = (component: Component) => {
    counterRef.current += 1;
    const instanceId = `${component.id}-${counterRef.current}`;
    const placement: Placement = {
      instance_id: instanceId,
      component_id: component.id,
      x: 50 + ((counterRef.current - 1) % 4) * 170,
      y: 50 + (Math.floor((counterRef.current - 1) / 4) % 3) * 140,
      z: zRef.current++,
    };
    setPlacements((current) => [...current, placement]);
    setSelectedId(instanceId);
    setValidation(null);
    setIllustration(null);
  };

  const loadExample = () => {
    counterRef.current = 4;
    zRef.current = 5;
    setPlacements([
      { instance_id: "ps", component_id: "power_supply", x: 40, y: 180, z: 1 },
      { instance_id: "sw", component_id: "switch", x: 240, y: 60, z: 2 },
      { instance_id: "res", component_id: "resistor", x: 450, y: 60, z: 3 },
      { instance_id: "led", component_id: "led", x: 660, y: 180, z: 4 },
    ]);
    setConnections([
      { from_terminal: { instance_id: "ps", terminal: "positive" }, to_terminal: { instance_id: "sw", terminal: "input" } },
      { from_terminal: { instance_id: "sw", terminal: "output" }, to_terminal: { instance_id: "res", terminal: "left" } },
      { from_terminal: { instance_id: "res", terminal: "right" }, to_terminal: { instance_id: "led", terminal: "anode" } },
      { from_terminal: { instance_id: "led", terminal: "cathode" }, to_terminal: { instance_id: "ps", terminal: "negative" } },
    ]);
    setSelectedId("led");
    setValidation(null);
    setIllustration(null);
  };

  const clearCircuit = () => {
    setPlacements([]);
    setConnections([]);
    setSelectedId(null);
    setWireStart(null);
    setValidation(null);
    setIllustration(null);
  };

  const startDrag = (event: ReactPointerEvent<HTMLDivElement>, placement: Placement) => {
    if (wireMode) {
      return;
    }
    event.preventDefault();
    setSelectedId(placement.instance_id);
    setPlacements((current) => current.map((item) =>
      item.instance_id === placement.instance_id ? { ...item, z: zRef.current++ } : item,
    ));
    dragRef.current = {
      instanceId: placement.instance_id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: placement.x ?? 0,
      originY: placement.y ?? 0,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    const x = drag.originX + event.clientX - drag.startX;
    const y = drag.originY + event.clientY - drag.startY;
    setPlacements((current) => current.map((item) =>
      item.instance_id === drag.instanceId ? { ...item, x, y } : item,
    ));
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
    }
  };

  const handleTerminal = (instanceId: string, terminal: string) => {
    setSelectedId(instanceId);
    if (!wireMode) {
      return;
    }
    const reference: TerminalRef = { instance_id: instanceId, terminal };
    if (!wireStart) {
      setWireStart(reference);
      return;
    }
    if (wireStart.instance_id === reference.instance_id && wireStart.terminal === reference.terminal) {
      setWireStart(null);
      return;
    }
    setConnections((current) => [
      ...current,
      { from_terminal: wireStart, to_terminal: reference },
    ]);
    setWireStart(null);
    setValidation(null);
    setIllustration(null);
  };

  const terminalPoint = (placement: Placement, terminal: string) => {
    const component = componentById.get(placement.component_id);
    const index = component?.terminals.indexOf(terminal) ?? 0;
    const count = component?.terminals.length ?? 2;
    const x = placement.x ?? 0;
    const y = placement.y ?? 0;
    if (count <= 2) {
      return { x: x + (index === 0 ? 0 : 140), y: y + 50 };
    }
    return { x: x + ((index + 1) * 140) / (count + 1), y: y + 100 };
  };

  const runValidation = async () => {
    setBusy("validate");
    setError(null);
    try {
      const { data, error: requestError } = await validateElectricalCircuit({ body: circuit });
      if (requestError) {
        throw new Error("Validation request failed.");
      }
      setValidation(data ?? null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Validation request failed.");
    } finally {
      setBusy(null);
    }
  };

  const runIllustration = async () => {
    setBusy("illustrate");
    setError(null);
    try {
      const { data, error: requestError } = await generateCircuitIllustration({ body: { circuit } });
      if (requestError) {
        throw new Error("Illustration request failed. Configure Mistral credentials in Studio.");
      }
      setIllustration(data ?? null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Illustration request failed.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="flex h-screen min-h-[720px] flex-col bg-slate-950 text-slate-100">
      <header className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-6 py-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Circuit Studio</h1>
          <p className="text-sm text-slate-400">Professional electronics design, wiring, validation, and realistic illustrations.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="rounded-md border border-slate-700 px-3 py-2 text-sm hover:bg-slate-800" onClick={loadExample}>
            Load example
          </button>
          <button type="button" className="rounded-md border border-slate-700 px-3 py-2 text-sm hover:bg-slate-800" onClick={clearCircuit}>
            Clear
          </button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <aside className="w-64 overflow-y-auto border-r border-slate-800 bg-slate-900 p-4">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">Components</h2>
          <div className="space-y-2">
            {components.filter((component) => component.placeable).map((component) => (
              <button
                key={component.id}
                type="button"
                className="flex w-full items-center gap-3 rounded-lg border border-slate-700 bg-slate-800 p-3 text-left transition hover:border-sky-500 hover:bg-slate-700"
                onClick={() => addComponent(component)}
              >
                <span className="h-8 w-8 rounded-md shadow-inner" style={{ background: `linear-gradient(135deg, ${component.color}, #0f172a)` }} />
                <span>
                  <span className="block text-sm font-medium">{component.name}</span>
                  <span className="block text-xs text-slate-400">{component.category}</span>
                </span>
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`mt-4 w-full rounded-lg border px-3 py-2 text-sm ${wireMode ? "border-sky-400 bg-sky-950 text-sky-200" : "border-slate-700 bg-slate-800 hover:bg-slate-700"}`}
            onClick={() => {
              setWireMode((current) => !current);
              setWireStart(null);
            }}
          >
            {wireMode ? "Wire tool active" : "Wire tool"}
          </button>
          {wireMode && (
            <p className="mt-2 text-xs text-sky-300">
              {wireStart ? "Now select the second terminal." : "Select the first terminal, then the second terminal."}
            </p>
          )}
        </aside>
        <section
          className="relative min-w-0 flex-1 overflow-auto bg-slate-950"
          style={{
            backgroundImage: "radial-gradient(circle, #334155 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        >
          <div className="relative h-full min-h-[620px] w-full min-w-[900px]">
            <svg className="pointer-events-none absolute inset-0 h-full w-full">
              {connections.map((connection, index) => {
                const fromPlacement = placements.find((placement) => placement.instance_id === connection.from_terminal.instance_id);
                const toPlacement = placements.find((placement) => placement.instance_id === connection.to_terminal.instance_id);
                if (!fromPlacement || !toPlacement) {
                  return null;
                }
                const from = terminalPoint(fromPlacement, connection.from_terminal.terminal);
                const to = terminalPoint(toPlacement, connection.to_terminal.terminal);
                const path = `M ${from.x} ${from.y} C ${from.x + 70} ${from.y}, ${to.x - 70} ${to.y}, ${to.x} ${to.y}`;
                return (
                  <g key={`${connection.from_terminal.instance_id}-${connection.from_terminal.terminal}-${index}`}>
                    <path d={path} fill="none" stroke="#020617" strokeWidth="8" strokeLinecap="round" opacity="0.45" />
                    <path d={path} fill="none" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
                    <circle cx={from.x} cy={from.y} r="5" fill="#cbd5e1" />
                    <circle cx={to.x} cy={to.y} r="5" fill="#cbd5e1" />
                  </g>
                );
              })}
            </svg>
            {placements.map((placement) => {
              const component = componentById.get(placement.component_id);
              if (!component) {
                return null;
              }
              return (
                <div
                  key={placement.instance_id}
                  className={`absolute cursor-grab rounded-xl p-1 active:cursor-grabbing ${selectedId === placement.instance_id ? "ring-2 ring-sky-400" : ""}`}
                  style={{ left: placement.x, top: placement.y, zIndex: placement.z }}
                  onPointerDown={(event) => startDrag(event, placement)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                >
                  <ComponentShape component={component} placement={placement} onTerminal={handleTerminal} />
                </div>
              );
            })}
            {placements.length === 0 && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-center text-slate-500">
                <div>
                  <p className="text-lg font-medium">Start with a component</p>
                  <p className="mt-1 text-sm">Choose from the catalog or load the example circuit.</p>
                </div>
              </div>
            )}
          </div>
        </section>
        <aside className="w-80 overflow-y-auto border-l border-slate-800 bg-slate-900 p-4">
          <div className="flex gap-2">
            <button
              type="button"
              className="flex-1 rounded-md bg-sky-600 px-3 py-2 text-sm font-medium hover:bg-sky-500 disabled:opacity-50"
              disabled={busy !== null}
              onClick={runValidation}
            >
              {busy === "validate" ? "Validating..." : "Validate circuit"}
            </button>
            <button
              type="button"
              className="flex-1 rounded-md bg-violet-600 px-3 py-2 text-sm font-medium hover:bg-violet-500 disabled:opacity-50"
              disabled={busy !== null}
              onClick={runIllustration}
            >
              {busy === "illustrate" ? "Generating..." : "AI illustration"}
            </button>
          </div>
          {error && <p className="mt-3 rounded-md bg-red-950 p-3 text-sm text-red-200">{error}</p>}
          {catalogError && <p className="mt-3 rounded-md bg-red-950 p-3 text-sm text-red-200">{catalogError.message}</p>}
          {isLoading && <p className="mt-3 text-sm text-slate-400">Loading components...</p>}
          {validation && (
            <section className="mt-4 rounded-lg border border-slate-700 bg-slate-800 p-3">
              <h2 className="text-sm font-semibold">Validation: {validation.status}</h2>
              <p className="mt-1 text-xs text-slate-300">{validation.message}</p>
              <ul className="mt-2 space-y-2">
                {validation.issues.map((issue, index) => (
                  <li key={`${issue.code}-${index}`} className={`rounded-md p-2 text-xs ${issue.severity === "error" ? "bg-red-950 text-red-200" : "bg-amber-950 text-amber-200"}`}>
                    <span className="font-mono">{issue.code}</span>: {issue.message}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {illustration && (
            <section className="mt-4 rounded-lg border border-slate-700 bg-slate-800 p-3">
              <h2 className="text-sm font-semibold">Realistic illustration</h2>
              <img
                className="mt-2 w-full rounded-md border border-slate-700"
                src={`data:${illustration.mime_type};base64,${illustration.image_base64}`}
                alt="AI generated circuit illustration"
              />
            </section>
          )}
          {selectedComponent && selectedPlacement ? (
            <section className="mt-4 space-y-3 rounded-lg border border-slate-700 bg-slate-800 p-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-400">{selectedComponent.category}</p>
                <h2 className="text-lg font-semibold">{selectedComponent.name}</h2>
                <p className="mt-1 text-xs text-slate-300">{selectedComponent.description}</p>
              </div>
              <div>
                <h3 className="text-xs font-semibold uppercase text-slate-400">Purpose</h3>
                <p className="mt-1 text-xs text-slate-300">{selectedComponent.purpose}</p>
              </div>
              <div>
                <h3 className="text-xs font-semibold uppercase text-slate-400">Materials</h3>
                <ul className="mt-1 list-disc pl-4 text-xs text-slate-300">
                  {selectedComponent.materials.map((material) => <li key={material}>{material}</li>)}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold uppercase text-slate-400">Applications</h3>
                <p className="mt-1 text-xs text-slate-300">{selectedComponent.applications.join(", ")}</p>
              </div>
              <div>
                <h3 className="text-xs font-semibold uppercase text-slate-400">Usage</h3>
                <ol className="mt-1 list-decimal pl-4 text-xs text-slate-300">
                  {selectedComponent.usage_steps.map((step) => <li key={step}>{step}</li>)}
                </ol>
              </div>
              <div>
                <h3 className="text-xs font-semibold uppercase text-slate-400">Arrangement</h3>
                <p className="mt-1 text-xs text-slate-300">{selectedComponent.arrangement}</p>
              </div>
              <div>
                <h3 className="text-xs font-semibold uppercase text-slate-400">Compatible with</h3>
                <p className="mt-1 text-xs text-slate-300">{selectedComponent.compatible_with.join(", ")}</p>
              </div>
              <p className="font-mono text-[10px] text-slate-500">Instance: {selectedPlacement.instance_id}</p>
            </section>
          ) : (
            <section className="mt-4 rounded-lg border border-slate-700 bg-slate-800 p-3 text-xs text-slate-400">
              Select a component to see its purpose, materials, applications, arrangement, and usage details.
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}
