"use client";

import { useId, useState, type ReactNode } from "react";
import { CheckIcon } from "lucide-react";
import { COMPLEX_SPOTS, type SpotId } from "./content";
import {
  ClassesMockup,
  ClosureMockup,
  CourtGridMockup,
  PacksMockup,
  QuickSaleMockup,
  SignageMockup,
  SponsorsMockup,
  TournamentMockup,
  cx,
} from "./mockups";

const DEMOS: Record<SpotId, ReactNode> = {
  courts: <CourtGridMockup />,
  classes: <ClassesMockup />,
  tournaments: <TournamentMockup />,
  buffet: <QuickSaleMockup />,
  screens: <SignageMockup />,
  ads: <SponsorsMockup />,
  packs: <PacksMockup />,
  admin: <ClosureMockup />,
};

/* Proyección isométrica: x hacia abajo a la derecha, y hacia abajo a la izquierda, z hacia arriba. */
const VIEW_W = 1000;
const VIEW_H = 600;
const UNIT = 10;
const COS = 0.866;
const ORIGIN_X = 456;
const ORIGIN_Y = 50;

function project(x: number, y: number, z = 0): [number, number] {
  return [ORIGIN_X + (x - y) * COS * UNIT, ORIGIN_Y + (x + y) * 0.5 * UNIT - z * UNIT];
}

function points(...coords: Array<[number, number, number?]>) {
  return coords
    .map(([x, y, z]) => project(x, y, z ?? 0))
    .map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`)
    .join(" ");
}

function percent(x: number, y: number, z = 0) {
  const [px, py] = project(x, y, z);
  return { left: `${(px / VIEW_W) * 100}%`, top: `${(py / VIEW_H) * 100}%` };
}

const HOTSPOTS: Record<SpotId, { left: string; top: string }> = {
  admin: percent(7.5, 32, 9),
  packs: percent(8, 42, 2.2),
  buffet: percent(20, 35, 5),
  screens: percent(27, 33, 3),
  classes: percent(8, 12),
  courts: percent(21, 12),
  tournaments: percent(34, 12),
  ads: percent(47, 22, 1.3),
};

const LIME = "#B9F64A";

function Box({
  x0,
  y0,
  x1,
  y1,
  z0 = 0,
  z1,
  top,
  front,
  side,
  stroke = "rgba(245,247,250,0.08)",
}: {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  z0?: number;
  z1: number;
  top: string;
  front: string;
  side: string;
  stroke?: string;
}) {
  return (
    <g stroke={stroke} strokeWidth={1} strokeLinejoin="round">
      <polygon points={points([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1])} fill={front} />
      <polygon points={points([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1])} fill={side} />
      <polygon points={points([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1])} fill={top} />
    </g>
  );
}

function Court({ x0, active, banners }: { x0: number; active: boolean; banners?: string[] }) {
  const x1 = x0 + 10;
  const y0 = 2;
  const y1 = 22;
  const mid = x0 + 5;
  const glass = active ? "rgba(185,246,74,0.10)" : "rgba(170,205,255,0.06)";
  const glassStroke = active ? "rgba(185,246,74,0.75)" : "rgba(245,247,250,0.22)";
  const line = active ? "rgba(185,246,74,0.95)" : "rgba(245,247,250,0.55)";
  return (
    <g className="transition-opacity duration-300">
      {/* Pared del fondo y lateral izquierda */}
      <polygon points={points([x0, y0, 0], [x1, y0, 0], [x1, y0, 3], [x0, y0, 3])} fill={glass} stroke={glassStroke} />
      <polygon points={points([x0, y0, 0], [x0, y1, 0], [x0, y1, 3], [x0, y0, 3])} fill={glass} stroke={glassStroke} />
      {/* Piso y líneas */}
      <polygon points={points([x0, y0], [x1, y0], [x1, y1], [x0, y1])} fill={active ? "#24507d" : "#1d3f66"} stroke={line} strokeWidth={1.2} />
      <polyline points={points([x0, 5], [x1, 5])} fill="none" stroke={line} strokeWidth={0.9} />
      <polyline points={points([x0, 19], [x1, 19])} fill="none" stroke={line} strokeWidth={0.9} />
      <polyline points={points([mid, 5], [mid, 19])} fill="none" stroke={line} strokeWidth={0.9} />
      {/* Red */}
      <polygon points={points([x0, 12, 0], [x1, 12, 0], [x1, 12, 0.9], [x0, 12, 0.9])} fill="rgba(245,247,250,0.18)" stroke="rgba(245,247,250,0.6)" strokeWidth={0.8} />
      {/* Pared del frente y lateral derecha */}
      <polygon points={points([x1, y0, 0], [x1, y1, 0], [x1, y1, 3], [x1, y0, 3])} fill={glass} stroke={glassStroke} />
      <polygon points={points([x0, y1, 0], [x1, y1, 0], [x1, y1, 3], [x0, y1, 3])} fill={glass} stroke={glassStroke} />
      {banners?.map((color, index) => {
        const bx = x0 + 0.6 + index * 3.1;
        return <polygon key={index} points={points([bx, y1, 0.3], [bx + 2.7, y1, 0.3], [bx + 2.7, y1, 1.5], [bx, y1, 1.5])} fill={color} stroke="rgba(11,16,24,0.35)" strokeWidth={0.6} />;
      })}
    </g>
  );
}

function Table({ x, y }: { x: number; y: number }) {
  const [cx0, cy0] = project(x, y, 1);
  const [baseX, baseY] = project(x, y, 0);
  return (
    <g>
      <ellipse cx={baseX} cy={baseY} rx={11} ry={6} fill="rgba(0,0,0,0.25)" />
      <line x1={baseX} y1={baseY} x2={cx0} y2={cy0} stroke="rgba(245,247,250,0.35)" strokeWidth={1.5} />
      <ellipse cx={cx0} cy={cy0} rx={13} ry={7} fill="#2c3d55" stroke="rgba(245,247,250,0.25)" />
    </g>
  );
}

function Tree({ x, y }: { x: number; y: number }) {
  const [px, py] = project(x, y, 0);
  return (
    <g>
      <ellipse cx={px} cy={py} rx={10} ry={5} fill="rgba(0,0,0,0.3)" />
      <circle cx={px} cy={py - 14} r={11} fill="#22432f" />
      <circle cx={px - 3} cy={py - 17} r={6} fill="#2f5a3d" />
    </g>
  );
}

function ComplexIllustration({ selected }: { selected: SpotId }) {
  const on = (id: SpotId) => selected === id;
  const tv = project(27, 33, 3);
  const deckOn = on("buffet");
  return (
    <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="h-full w-full" aria-hidden="true">
      <defs>
        <radialGradient id="cc-map-glow" cx="50%" cy="45%" r="60%">
          <stop offset="0%" stopColor="rgba(185,246,74,0.10)" />
          <stop offset="100%" stopColor="rgba(185,246,74,0)" />
        </radialGradient>
      </defs>
      <rect width={VIEW_W} height={VIEW_H} fill="url(#cc-map-glow)" />

      {/* Terreno */}
      <Box x0={0} y0={0} x1={56} y1={46} z0={-1.6} z1={0} top="#172332" front="#0f1826" side="#131e2e" stroke="rgba(245,247,250,0.06)" />
      <polyline points={points([0, 25], [56, 25])} fill="none" stroke="rgba(245,247,250,0.07)" strokeDasharray="6 6" />

      {/* Canchas */}
      <Court x0={3} active={on("classes")} />
      <Court x0={16} active={on("courts")} />
      <Court x0={29} active={on("tournaments")} />
      <Court
        x0={42}
        active={on("ads")}
        banners={on("ads") ? [LIME, "#fcd34d", "#7dd3fc"] : ["#5b6b2f", "#6b5a2a", "#2f5466"]}
      />
      {/* Conos de la clase */}
      {[
        [5, 7],
        [8, 8.5],
        [11, 7],
      ].map(([x, y]) => {
        const [px, py] = project(x, y, 0);
        return <polygon key={`${x}-${y}`} points={`${px - 3},${py} ${px + 3},${py} ${px},${py - 8}`} fill={on("classes") ? LIME : "#f59e0b"} />;
      })}
      {/* Tablero del torneo */}
      <Box x0={39.5} y0={5} x1={40.3} y1={10} z0={0} z1={4} top="#2c3d55" front="#1f2e41" side={on("tournaments") ? LIME : "#33465f"} />

      {/* Deck de la cantina */}
      <polygon points={points([27, 28, 0.2], [45, 28, 0.2], [45, 42, 0.2], [27, 42, 0.2])} fill={deckOn ? "#2d3b2a" : "#202d3f"} stroke={deckOn ? "rgba(185,246,74,0.6)" : "rgba(245,247,250,0.1)"} />
      {[30, 33, 36, 39, 42].map((x) => (
        <polyline key={x} points={points([x, 28, 0.2], [x, 42, 0.2])} fill="none" stroke="rgba(245,247,250,0.05)" />
      ))}

      {/* Edificio: recepción y cantina */}
      <Box
        x0={3}
        y0={28}
        x1={27}
        y1={42}
        z1={5}
        top={on("buffet") ? "#33452a" : "#26364b"}
        front="#1c2a3d"
        side="#16233a"
        stroke={on("buffet") || on("packs") ? "rgba(185,246,74,0.45)" : "rgba(245,247,250,0.08)"}
      />
      {/* Ventanales del frente */}
      {[14.5, 18.5, 22.5].map((x) => (
        <polygon key={x} points={points([x, 42, 1], [x + 3, 42, 1], [x + 3, 42, 3.8], [x, 42, 3.8])} fill={on("buffet") ? "rgba(185,246,74,0.35)" : "rgba(185,246,74,0.12)"} />
      ))}
      {/* Mostrador de recepción */}
      <polygon points={points([5, 42, 0.6], [12, 42, 0.6], [12, 42, 3.4], [5, 42, 3.4])} fill={on("packs") ? "rgba(185,246,74,0.45)" : "rgba(245,247,250,0.10)"} stroke={on("packs") ? LIME : "rgba(245,247,250,0.15)"} />
      {/* Oficina en planta alta */}
      <Box
        x0={3}
        y0={28}
        x1={12}
        y1={36}
        z0={5}
        z1={9}
        top={on("admin") ? "#3c5130" : "#2e4058"}
        front="#22324a"
        side="#1b2a40"
        stroke={on("admin") ? "rgba(185,246,74,0.7)" : "rgba(245,247,250,0.08)"}
      />
      <polygon points={points([5, 36, 6], [10, 36, 6], [10, 36, 8], [5, 36, 8])} fill={on("admin") ? "rgba(185,246,74,0.45)" : "rgba(185,246,74,0.12)"} />
      {/* Pantalla sobre la pared lateral */}
      <polygon
        points={points([27, 31, 1.6], [27, 35.5, 1.6], [27, 35.5, 4.2], [27, 31, 4.2])}
        fill={on("screens") ? LIME : "#0b1018"}
        stroke={on("screens") ? LIME : "rgba(245,247,250,0.4)"}
        strokeWidth={1.5}
      />
      {on("screens") && <circle cx={tv[0]} cy={tv[1]} r={34} fill="rgba(185,246,74,0.12)" />}

      {/* Mesas y árboles */}
      <Table x={31} y={31} />
      <Table x={37} y={31} />
      <Table x={31} y={37} />
      <Table x={37} y={37} />
      <Table x={42} y={34} />
      <Tree x={50} y={30} />
      <Tree x={53} y={37} />
      <Tree x={49} y={43} />
      <Tree x={1.5} y={44} />
    </svg>
  );
}

export function ComplexMap() {
  const [selected, setSelected] = useState<SpotId>("courts");
  const panelId = useId();
  const spot = COMPLEX_SPOTS.find((item) => item.id === selected)!;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr] lg:gap-8">
      <div className="relative flex flex-col justify-between gap-6 overflow-hidden rounded-[2rem] border border-white/[0.06] bg-cc-ink p-3 sm:p-6">
        <div className="cc-grid pointer-events-none absolute inset-0 opacity-60" />
        <div className="relative mx-auto aspect-[5/3] w-full lg:my-auto">
          <ComplexIllustration selected={selected} />
          {COMPLEX_SPOTS.map((item, index) => {
            const active = item.id === selected;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelected(item.id)}
                aria-pressed={active}
                aria-controls={panelId}
                aria-label={item.label}
                style={HOTSPOTS[item.id]}
                className="group absolute -translate-x-1/2 -translate-y-1/2 rounded-full focus-visible:outline-none"
              >
                {active && <span className="cc-pulse absolute inset-0 rounded-full bg-cc-lime" aria-hidden />}
                <span
                  className={cx(
                    "relative flex h-7 w-7 items-center justify-center rounded-full border text-[11px] font-bold shadow-lg transition sm:h-8 sm:w-8",
                    "group-focus-visible:ring-4 group-focus-visible:ring-cc-lime/60",
                    active ? "border-cc-lime bg-cc-lime text-cc-ink" : "border-white/30 bg-cc-surface/90 text-cc-text group-hover:border-cc-lime"
                  )}
                >
                  {index + 1}
                </span>
                <span
                  className={cx(
                    "pointer-events-none absolute left-1/2 top-full z-10 mt-1.5 hidden -translate-x-1/2 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold",
                    active ? "bg-cc-lime text-cc-ink md:block" : "bg-cc-ink/90 text-cc-text md:group-hover:block md:group-focus-visible:block"
                  )}
                  aria-hidden
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
        <div className="relative grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Áreas del complejo">
          {COMPLEX_SPOTS.map((item, index) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelected(item.id)}
              aria-pressed={item.id === selected}
              aria-controls={panelId}
              className={cx(
                "flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cc-lime/50",
                item.id === selected ? "border-cc-lime bg-cc-lime text-cc-ink" : "border-white/10 text-cc-text hover:border-white/30"
              )}
            >
              <span className="tabular-nums opacity-70">{index + 1}</span>
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div id={panelId} aria-live="polite" className="flex flex-col rounded-[2rem] border border-cc-ink/10 bg-white p-6 shadow-[0_30px_80px_-50px_rgba(11,16,24,0.5)] sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-cc-lime-deep">{spot.label}</p>
        <h3 className="font-display mt-2 text-2xl font-bold leading-tight tracking-tight text-cc-ink sm:text-3xl">{spot.title}</h3>
        <p className="mt-3 leading-relaxed text-cc-slate">{spot.body}</p>
        <ul className="mt-4 flex flex-wrap gap-2">
          {spot.points.map((point) => (
            <li key={point} className="flex items-center gap-1.5 rounded-full bg-cc-mist px-3 py-1 text-xs font-semibold text-cc-ink">
              <CheckIcon className="h-3.5 w-3.5 text-cc-lime-deep" />
              {point}
            </li>
          ))}
        </ul>
        <div key={spot.id} className="mt-6 rounded-2xl bg-cc-ink p-3 animate-in fade-in duration-500 motion-reduce:animate-none sm:p-4">
          {DEMOS[spot.id]}
        </div>
      </div>
    </div>
  );
}
