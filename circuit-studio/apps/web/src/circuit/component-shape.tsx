import type { Component, Placement } from "@/api/generated/types.gen";

interface ComponentShapeProps {
  component: Component;
  placement: Placement;
  onTerminal: (instanceId: string, terminal: string) => void;
}

export function ComponentShape({ component, placement, onTerminal }: ComponentShapeProps) {
  const gradientId = `body-${placement.instance_id}`.replace(/[^a-zA-Z0-9_-]/g, "-");
  const metalId = `metal-${placement.instance_id}`.replace(/[^a-zA-Z0-9_-]/g, "-");
  const terminalCount = component.terminals.length;

  return (
    <div className="relative h-[100px] w-[140px] select-none">
      <svg viewBox="0 0 140 100" className="h-full w-full drop-shadow-2xl" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={component.color} stopOpacity="0.98" />
            <stop offset="55%" stopColor={component.color} stopOpacity="0.72" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0.96" />
          </linearGradient>
          <radialGradient id={metalId} cx="35%" cy="30%" r="75%">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="45%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#334155" />
          </radialGradient>
        </defs>
        <ellipse cx="70" cy="89" rx="58" ry="8" fill="#020617" opacity="0.28" />
        {component.id === "led" ? (
          <>
            <circle cx="70" cy="43" r="27" fill={`url(#${gradientId})`} stroke="#fecaca" strokeWidth="2" />
            <circle cx="61" cy="33" r="8" fill="#fff7ed" opacity="0.72" />
            <rect x="48" y="66" width="44" height="18" rx="5" fill="#334155" />
          </>
        ) : component.id === "resistor" ? (
          <>
            <rect x="24" y="30" width="92" height="38" rx="18" fill={`url(#${gradientId})`} stroke="#fbbf24" strokeWidth="2" />
            <path d="M42 32v34M58 32v34M82 32v34M98 32v34" stroke="#78350f" strokeWidth="5" opacity="0.75" />
          </>
        ) : (
          <rect x="20" y="24" width="100" height="52" rx="10" fill={`url(#${gradientId})`} stroke="#cbd5e1" strokeWidth="2" />
        )}
        <rect x="30" y="31" width="80" height="8" rx="4" fill="#ffffff" opacity="0.22" />
        <text x="70" y="58" textAnchor="middle" fill="#f8fafc" fontSize="10" fontWeight="700" fontFamily="Inter, sans-serif">
          {component.name}
        </text>
        {component.terminals.map((terminal, index) => (
          <circle key={terminal} cx={index === 0 ? 20 : 120} cy="50" r="7" fill={`url(#${metalId})`} stroke="#0f172a" strokeWidth="2" />
        ))}
      </svg>
      {component.terminals.map((terminal, index) => {
        const position = terminalCount === 2
          ? index === 0
            ? { left: 0, top: "50%" }
            : { right: 0, top: "50%" }
          : { left: `${((index + 1) * 100) / (terminalCount + 1)}%`, top: "100%" };
        return (
          <button
            key={terminal}
            type="button"
            aria-label={`${component.name} ${terminal} terminal`}
            title={terminal}
            className="absolute z-10 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-slate-700 bg-gradient-to-br from-slate-100 via-slate-400 to-slate-700 shadow-md transition hover:scale-125 focus:outline-none focus:ring-2 focus:ring-sky-400"
            style={position}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              onTerminal(placement.instance_id, terminal);
            }}
          />
        );
      })}
    </div>
  );
}
