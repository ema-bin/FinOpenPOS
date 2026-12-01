"use client";

import { useId, useState, type ReactNode } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { COMPLEX_SPOTS, type SpotId } from "./content";
import {
  ClassesMockup,
  DashboardMockup,
  FreeSlotsMockup,
  InvitationsMockup,
  PacksMockup,
  QuickSaleMockup,
  SignageMockup,
  SponsorsMockup,
  cx,
} from "./mockups";

const DEMOS: Record<SpotId, ReactNode> = {
  courts: <FreeSlotsMockup />,
  classes: <ClassesMockup />,
  tournaments: <InvitationsMockup />,
  buffet: <QuickSaleMockup />,
  screens: <SignageMockup />,
  ads: <SponsorsMockup />,
  packs: <PacksMockup />,
  admin: <DashboardMockup />,
};

/* Proyección isométrica: x hacia abajo a la derecha, y hacia abajo a la izquierda, z hacia arriba. */
const VIEW = { x: 40, y: 0, w: 920, h: 590 };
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
  return { left: `${((px - VIEW.x) / VIEW.w) * 100}%`, top: `${((py - VIEW.y) / VIEW.h) * 100}%` };
}

const HOTSPOTS: Record<SpotId, { left: string; top: string }> = {
  courts: percent(21, 12, 1),
  classes: percent(8, 12, 1),
  tournaments: percent(34, 12, 1),
  ads: percent(47, 22, 1.5),
  buffet: percent(20, 35, 5),
  screens: percent(27, 33, 3),
  packs: percent(8, 42, 2.2),
  admin: percent(7.5, 32, 9),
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

function Player({ x, y, color }: { x: number; y: number; color: string }) {
  const [px, py] = project(x, y, 0);
  return (
    <g>
      <ellipse cx={px} cy={py} rx={4.5} ry={2.2} fill="rgba(0,0,0,0.35)" />
      <rect x={px - 2.2} y={py - 11} width={4.4} height={9} rx={2} fill={color} />
      <circle cx={px} cy={py - 13.5} r={2.6} fill="#f2d3b3" />
    </g>
  );
}

function LightPole({ x, y, on }: { x: number; y: number; on: boolean }) {
  const [bx, by] = project(x, y, 0);
  const [tx, ty] = project(x, y, 6.5);
  return (
    <g>
      <line x1={bx} y1={by} x2={tx} y2={ty} stroke="rgba(245,247,250,0.28)" strokeWidth={1.4} />
      {on && <circle cx={tx} cy={ty} r={12} fill="rgba(185,246,74,0.18)" />}
      <circle cx={tx} cy={ty} r={2.6} fill={on ? LIME : "rgba(245,247,250,0.7)"} />
    </g>
  );
}

function Court({ x0, active, banners, players }: { x0: number; active: boolean; banners?: string[]; players: Array<[number, number, string]> }) {
  const x1 = x0 + 10;
  const y0 = 2;
  const y1 = 22;
  const mid = x0 + 5;
  const glass = active ? "rgba(185,246,74,0.12)" : "rgba(170,205,255,0.06)";
  const glassStroke = active ? "rgba(185,246,74,0.8)" : "rgba(245,247,250,0.22)";
  const line = active ? "rgba(185,246,74,0.95)" : "rgba(245,247,250,0.55)";
  const backPlayers = players.filter(([, y]) => y < 12);
  const frontPlayers = players.filter(([, y]) => y >= 12);
  return (
    <g>
      <polygon points={points([x0, y0, 0], [x1, y0, 0], [x1, y0, 3], [x0, y0, 3])} fill={glass} stroke={glassStroke} />
      <polygon points={points([x0, y0, 0], [x0, y1, 0], [x0, y1, 3], [x0, y0, 3])} fill={glass} stroke={glassStroke} />
      <polygon points={points([x0, y0], [x1, y0], [x1, y1], [x0, y1])} fill={active ? "#275a8c" : "#1d3f66"} stroke={line} strokeWidth={1.2} />
      <polyline points={points([x0, 5], [x1, 5])} fill="none" stroke={line} strokeWidth={0.9} />
      <polyline points={points([x0, 19], [x1, 19])} fill="none" stroke={line} strokeWidth={0.9} />
      <polyline points={points([mid, 5], [mid, 19])} fill="none" stroke={line} strokeWidth={0.9} />
      {backPlayers.map(([x, y, color]) => (
        <Player key={`${x}-${y}`} x={x} y={y} color={color} />
      ))}
      <polygon points={points([x0, 12, 0], [x1, 12, 0], [x1, 12, 0.9], [x0, 12, 0.9])} fill="rgba(245,247,250,0.18)" stroke="rgba(245,247,250,0.6)" strokeWidth={0.8} />
      {frontPlayers.map(([x, y, color]) => (
        <Player key={`${x}-${y}`} x={x} y={y} color={color} />
      ))}
      <polygon points={points([x1, y0, 0], [x1, y1, 0], [x1, y1, 3], [x1, y0, 3])} fill={glass} stroke={glassStroke} />
      <polygon points={points([x0, y1, 0], [x1, y1, 0], [x1, y1, 3], [x0, y1, 3])} fill={glass} stroke={glassStroke} />
      {banners?.map((color, index) => {
        const bx = x0 + 0.6 + index * 3.1;
        return <polygon key={index} points={points([bx, y1, 0.3], [bx + 2.7, y1, 0.3], [bx + 2.7, y1, 1.5], [bx, y1, 1.5])} fill={color} stroke="rgba(11,16,24,0.35)" strokeWidth={0.6} />;
      })}
      <LightPole x={x0} y={y0} on={active} />
      <LightPole x={x1} y={y0} on={active} />
    </g>
  );
}

function Table({ x, y }: { x: number; y: number }) {
  const [topX, topY] = project(x, y, 1);
  const [baseX, baseY] = project(x, y, 0);
  return (
    <g>
      <ellipse cx={baseX} cy={baseY} rx={11} ry={6} fill="rgba(0,0,0,0.25)" />
      <line x1={baseX} y1={baseY} x2={topX} y2={topY} stroke="rgba(245,247,250,0.35)" strokeWidth={1.5} />
      <ellipse cx={topX} cy={topY} rx={13} ry={7} fill="#2c3d55" stroke="rgba(245,247,250,0.25)" />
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

const TEAM_A = "#7dd3fc";
const TEAM_B = "#fda4af";
const COACH = LIME;

function ComplexIllustration({ selected }: { selected: SpotId }) {
  const on = (id: SpotId) => selected === id;
  const tv = project(27, 33.25, 2.9);
  const deckOn = on("buffet");
  return (
    <svg viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} className="h-full w-full" aria-hidden="true">
      <defs>
        <radialGradient id="cc-map-glow" cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor="rgba(185,246,74,0.13)" />
          <stop offset="100%" stopColor="rgba(185,246,74,0)" />
        </radialGradient>
      </defs>
      <rect x={VIEW.x} y={VIEW.y} width={VIEW.w} height={VIEW.h} fill="url(#cc-map-glow)" />
      <ellipse cx={500} cy={330} rx={420} ry={215} fill="rgba(0,0,0,0.35)" />

      {/* Terreno, acceso y separación entre canchas y club */}
      <Box x0={0} y0={0} x1={56} y1={46} z0={-1.6} z1={0} top="#172332" front="#0f1826" side="#131e2e" stroke="rgba(245,247,250,0.06)" />
      <polygon points={points([12, 42], [15, 42], [15, 46], [12, 46])} fill="#24344a" />
      <polygon points={points([0, 24], [56, 24], [56, 26], [0, 26])} fill="#1b293b" />
      <polyline points={points([0, 25], [56, 25])} fill="none" stroke="rgba(245,247,250,0.08)" strokeDasharray="6 6" />

      {/* Canchas: academia, reservas, torneo y la de los carteles de sponsors */}
      <Court
        x0={3}
        active={on("classes")}
        players={[
          [8, 4, COACH],
          [6, 16, TEAM_A],
          [10, 16.5, TEAM_A],
        ]}
      />
      <Court
        x0={16}
        active={on("courts")}
        players={[
          [18.5, 7, TEAM_A],
          [23.5, 8, TEAM_A],
          [18.5, 16, TEAM_B],
          [23.5, 17, TEAM_B],
        ]}
      />
      <Court
        x0={29}
        active={on("tournaments")}
        players={[
          [31.5, 7.5, TEAM_A],
          [36.5, 6.5, TEAM_A],
          [31.5, 17, TEAM_B],
          [36.5, 16, TEAM_B],
        ]}
      />
      <Court x0={42} active={on("ads")} banners={on("ads") ? [LIME, "#fcd34d", "#7dd3fc"] : ["#5b6b2f", "#6b5a2a", "#2f5466"]} players={[]} />
      {[
        [5, 9],
        [8, 10],
        [11, 9],
      ].map(([x, y]) => {
        const [px, py] = project(x, y, 0);
        return <polygon key={`${x}-${y}`} points={`${px - 3},${py} ${px + 3},${py} ${px},${py - 8}`} fill={on("classes") ? LIME : "#f59e0b"} />;
      })}
      {/* Tablero del torneo */}
      <Box x0={39.5} y0={5} x1={40.3} y1={10} z0={0} z1={4} top="#2c3d55" front="#1f2e41" side={on("tournaments") ? LIME : "#33465f"} />

      {/* Deck de la cantina */}
      <polygon
        points={points([27, 28, 0.2], [45, 28, 0.2], [45, 42, 0.2], [27, 42, 0.2])}
        fill={deckOn ? "#2d3b2a" : "#202d3f"}
        stroke={deckOn ? "rgba(185,246,74,0.6)" : "rgba(245,247,250,0.1)"}
      />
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
      {[14.5, 18.5, 22.5].map((x) => (
        <polygon key={x} points={points([x, 42, 1], [x + 3, 42, 1], [x + 3, 42, 3.8], [x, 42, 3.8])} fill={on("buffet") ? "rgba(185,246,74,0.38)" : "rgba(185,246,74,0.12)"} />
      ))}
      <polygon
        points={points([5, 42, 0.6], [11.5, 42, 0.6], [11.5, 42, 3.4], [5, 42, 3.4])}
        fill={on("packs") ? "rgba(185,246,74,0.45)" : "rgba(245,247,250,0.10)"}
        stroke={on("packs") ? LIME : "rgba(245,247,250,0.15)"}
      />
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
      {on("screens") && <circle cx={tv[0]} cy={tv[1]} r={36} fill="rgba(185,246,74,0.14)" />}
      <polygon
        points={points([27, 31, 1.6], [27, 35.5, 1.6], [27, 35.5, 4.2], [27, 31, 4.2])}
        fill={on("screens") ? LIME : "#0b1018"}
        stroke={on("screens") ? LIME : "rgba(245,247,250,0.4)"}
        strokeWidth={1.5}
      />

      <Table x={31} y={31} />
      <Table x={37} y={31} />
      <Table x={31} y={37} />
      <Table x={37} y={37} />
      <Table x={42} y={34} />
      <Player x={33} y={33} color={TEAM_B} />
      <Player x={39} y={38.5} color={TEAM_A} />
      <Player x={13.5} y={44.5} color={TEAM_A} />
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
  const index = COMPLEX_SPOTS.findIndex((item) => item.id === selected);
  const spot = COMPLEX_SPOTS[index];
  const step = (delta: number) => setSelected(COMPLEX_SPOTS[(index + delta + COMPLEX_SPOTS.length) % COMPLEX_SPOTS.length].id);

  return (
    <div className="grid items-start gap-8 xl:grid-cols-[1.4fr_1fr] xl:gap-10">
      <div>
        <div className="relative aspect-[920/590] w-full">
          <ComplexIllustration selected={selected} />
          {COMPLEX_SPOTS.map((item, itemIndex) => {
            const active = item.id === selected;
            return (
              <button
                key={item.id}
                type="button"
                tabIndex={-1}
                aria-hidden
                onClick={() => setSelected(item.id)}
                style={HOTSPOTS[item.id]}
                className="group absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
              >
                {active ? (
                  <span className="cc-pulse absolute inset-0 rounded-full bg-cc-lime" />
                ) : (
                  <span className="absolute -inset-1.5 rounded-full border border-cc-lime/35" />
                )}
                <span
                  className={cx(
                    "relative flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-bold shadow-lg shadow-black/40 transition sm:h-10 sm:w-10 sm:text-sm",
                    active ? "border-cc-lime bg-cc-lime text-cc-ink" : "border-white/70 bg-cc-ink text-cc-text group-hover:border-cc-lime group-hover:text-cc-lime"
                  )}
                >
                  {itemIndex + 1}
                </span>
                <span
                  className={cx(
                    "pointer-events-none absolute left-full top-1/2 ml-2 hidden -translate-y-1/2 whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold shadow-lg xl:block",
                    active ? "bg-cc-lime text-cc-ink" : "bg-cc-ink/90 text-cc-text ring-1 ring-white/10"
                  )}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Espacios del complejo">
          {COMPLEX_SPOTS.map((item, itemIndex) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelected(item.id)}
              aria-pressed={item.id === selected}
              aria-controls={panelId}
              className={cx(
                "flex min-h-11 items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cc-lime/50",
                item.id === selected ? "border-cc-lime bg-cc-lime text-cc-ink" : "border-white/10 text-cc-text hover:border-white/30"
              )}
            >
              <span className="text-xs tabular-nums opacity-60">{String(itemIndex + 1).padStart(2, "0")}</span>
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div id={panelId} aria-live="polite" className="rounded-[2rem] bg-white p-5 text-cc-ink shadow-[0_40px_100px_-40px_rgba(185,246,74,0.25)] sm:p-7 xl:sticky xl:top-24">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-cc-lime-deep">
            <span className="tabular-nums text-cc-slate">{String(index + 1).padStart(2, "0")} / {String(COMPLEX_SPOTS.length).padStart(2, "0")}</span>
            <span className="mx-2 text-cc-ink/20">·</span>
            {spot.label}
          </p>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => step(-1)}
              aria-label="Espacio anterior"
              aria-controls={panelId}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-cc-ink/15 transition hover:border-cc-ink/40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cc-lime-deep/30"
            >
              <ChevronLeftIcon className="h-4 w-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => step(1)}
              aria-label="Espacio siguiente"
              aria-controls={panelId}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-cc-ink text-cc-lime transition hover:bg-cc-surface focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cc-lime-deep/30"
            >
              <ChevronRightIcon className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
        <h3 className="font-display mt-4 text-balance text-2xl font-bold leading-tight tracking-tight sm:text-[1.75rem]">{spot.title}</h3>
        <dl className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
          <div className="rounded-2xl bg-cc-lime/25 p-4">
            <dt className="text-[11px] font-bold uppercase tracking-[0.18em] text-cc-lime-deep">La oportunidad</dt>
            <dd className="mt-1.5 text-[15px] leading-relaxed text-cc-ink">{spot.opportunity}</dd>
          </div>
          <div className="rounded-2xl bg-cc-mist p-4">
            <dt className="text-[11px] font-bold uppercase tracking-[0.18em] text-cc-slate">El problema que resuelve</dt>
            <dd className="mt-1.5 text-[15px] leading-relaxed text-cc-slate">{spot.problem}</dd>
          </div>
        </dl>
        <div key={spot.id} className="mt-5 flex min-h-[300px] items-center rounded-2xl bg-cc-ink p-3 sm:p-4">
          <div className="w-full">{DEMOS[spot.id]}</div>
        </div>
      </div>
    </div>
  );
}
