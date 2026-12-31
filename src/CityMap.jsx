import React, { memo, useCallback, useEffect, useId, useRef, useState } from "react";
import { palette } from "./config.js";
import { loadDestinationAudio, prefetchDestinationAudio } from "./audio/engine.js";
import { TRAIN_STATIONS } from "./world/loopTrain.js";
import { cityRides } from "./world/rides.js";
import { LOOP_PATH } from "./world/cityLayout.js";
import { buildingAABBs, spaceExtents } from "./world/city.js";
import { SCENERY_COLLIDERS } from "./world/cityLayout.js";
import { handleModalKey, input, registerCommand, registerEscape, resetInput, worldState } from "./world/input.js";
import { ESCAPE_PRIORITY } from "./world/keys.js";
import {
  MAP_BLOCKS,
  MAP_COURT,
  MAP_FOUNTAINS,
  MAP_PARKS,
  MAP_RADIUS,
  MAP_RESERVED,
  MAP_STREETS,
  MAP_WATER,
  RECORD_RADIUS,
  ROAD_RING,
  ROAD_RING_WIDTH,
  currentTargetId,
  facingDegrees,
  mapPercent,
  mapTargets,
  resolveMapLabels,
  towerFootprints,
} from "./mapData.js";

// Fountain basins, the court fence and backstage gear are scenery, not buildings.
const towers = towerFootprints(buildingAABBs.filter((b) => !SCENERY_COLLIDERS.has(b)), Object.values(spaceExtents).flat());
const spaceTargets = mapTargets.filter((t) => t.kind === "space");
const stageTargets = mapTargets.filter((t) => t.kind === "stage");
const spaceFootprints = spaceTargets.flatMap((t) => (spaceExtents[t.id] ?? [t.box]).map((box) => ({ id: t.id, color: t.color, box })));

/** Minimal flat instrument glyphs for the four stages only (no logos). */
function StageGlyph({ id, box }) {
  const cx = (box.minX + box.maxX) / 2;
  const cy = (box.minZ + box.maxZ) / 2;
  const s = Math.min(box.maxX - box.minX, box.maxZ - box.minZ) * 0.36;
  return (
    <g transform={`translate(${cx} ${cy}) scale(${s / 10})`} fill={palette.cream} stroke={palette.night} strokeWidth={0.9} strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      {id === "guitar" && (
        <>
          <circle cx={-3} cy={3.5} r={4.2} />
          <circle cx={-0.6} cy={0.8} r={2.8} />
          <line x1={1.2} y1={-1.2} x2={7.5} y2={-7.5} stroke={palette.cream} strokeWidth={2.2} />
          <rect x={6.4} y={-9.2} width={3.0} height={2.2} rx={0.6} transform="rotate(-45 7.9 -8.1)" />
        </>
      )}
      {id === "drums" && (
        <>
          <circle cx={0} cy={1.8} r={4.6} />
          <circle cx={-4.8} cy={-2.6} r={2.3} />
          <circle cx={4.8} cy={-2.6} r={2.3} />
          <line x1={-6} y1={-7.5} x2={2.5} y2={-1.5} stroke={palette.cream} strokeWidth={1.6} />
          <line x1={6} y1={-7.5} x2={-2.5} y2={-1.5} stroke={palette.cream} strokeWidth={1.6} />
        </>
      )}
      {id === "keys" && (
        <>
          <rect x={-7.5} y={-4.5} width={15} height={9} rx={1.2} />
          <rect x={-5.2} y={-4.5} width={2.1} height={5.2} fill={palette.night} stroke="none" />
          <rect x={-1.0} y={-4.5} width={2.1} height={5.2} fill={palette.night} stroke="none" />
          <rect x={3.2} y={-4.5} width={2.1} height={5.2} fill={palette.night} stroke="none" />
        </>
      )}
      {id === "bass" && (
        <>
          <ellipse cx={-3.2} cy={3.4} rx={4.0} ry={3.2} transform="rotate(-35 -3.2 3.4)" />
          <line x1={-0.6} y1={0.6} x2={8.2} y2={-8.2} stroke={palette.cream} strokeWidth={2.0} />
          <rect x={7.0} y={-9.6} width={3.2} height={1.9} rx={0.5} transform="rotate(-45 8.6 -8.6)" />
        </>
      )}
    </g>
  );
}

const FIGURE_INTERVAL_MS = 90;
const FADE_IN_MS = 160;
// Strokes and the figure marker were sized for a 100-unit map; keep them the same on screen.
const INK = MAP_RADIUS / 100;

function rectOf(b) {
  return { x: b.minX, y: b.minZ, width: b.maxX - b.minX, height: b.maxZ - b.minZ };
}

// Static city drawing, rendered once per map (mini or detailed) and never re-rendered.
const CitySketch = memo(function CitySketch({ detail, zoomed = false, figureRef, clipId }) {
  const pad = detail ? 0 : 4 * INK;
  const view = `${-MAP_RADIUS - pad} ${-MAP_RADIUS - pad} ${2 * (MAP_RADIUS + pad)} ${2 * (MAP_RADIUS + pad)}`;
  const figureScale = (detail ? 1.25 : 2.4) * INK;
  return (
    <svg className="map-sketch" viewBox={view} aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={clipId}>
          <circle r={MAP_RADIUS} />
        </clipPath>
        <radialGradient id={`${clipId}-fade`} cx="50%" cy="50%" r="50%">
          <stop offset="93%" stopColor="#ffffff" stopOpacity="1" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.45" />
        </radialGradient>
        <mask id={`${clipId}-mask`}>
          <circle r={MAP_RADIUS} fill={`url(#${clipId}-fade)`} />
        </mask>
      </defs>
      {/* Monochrome Tesla-style minimap with soft faded edges (!detail) and minimalist full map (detail) */}
      <g clipPath={detail ? undefined : `url(#${clipId})`} mask={!detail ? `url(#${clipId}-mask)` : undefined}>
        {detail ? <rect x={-MAP_RADIUS} y={-MAP_RADIUS} width={2 * MAP_RADIUS} height={2 * MAP_RADIUS} fill="#111216" /> : <circle r={MAP_RADIUS} fill="#0a0b0d" />}
        <g fill="#ffffff" opacity={detail ? 0.045 : 0.07}>
          {MAP_BLOCKS.map((b) => (
            <rect key={b.id} {...rectOf(b)} />
          ))}
        </g>
        {detail && (
          <g fill="#ffffff" opacity={0.03}>
            {MAP_RESERVED.map((b) => (
              <rect key={b.id} {...rectOf(b)} />
            ))}
          </g>
        )}
        <g fill={detail ? "#252b29" : "#ffffff"} opacity={detail ? 0.7 : 1} fillOpacity={detail ? undefined : 0.16} stroke={detail ? "none" : "#ffffff"} strokeOpacity={0.42} strokeWidth={detail ? 0 : 1.1 * INK}>
          {MAP_PARKS.map((b) => (
            <rect key={b.id} {...rectOf(b)} />
          ))}
        </g>
        {detail && <rect {...rectOf(MAP_COURT)} fill="#ffffff" opacity={0.1} />}
        <g fill="#ffffff" opacity={detail ? 0.1 : 0.12}>
          {MAP_FOUNTAINS.filter((f) => f.plaza).map((f) => (
            <circle key={f.id} cx={f.x} cy={f.z} r={f.plaza} />
          ))}
        </g>
        <g fill={detail ? "#1e2730" : "#ffffff"} fillOpacity={detail ? 0.8 : 0.62} stroke={detail ? "none" : "#ffffff"} strokeOpacity={0.9} strokeWidth={detail ? 0 : 1.4 * INK}>
          {MAP_WATER.map((b, i) => (
            <rect key={i} {...rectOf(b)} />
          ))}
        </g>
        <g fill="#ffffff" opacity={detail ? 0.12 : 0.2}>
          {towers.map((b, i) => (
            <rect key={i} {...rectOf(b)} />
          ))}
        </g>
        <g fill="#ffffff" opacity={detail ? 0.16 : 0.36}>
          {MAP_STREETS.map((b, i) => (
            <rect key={i} {...rectOf(b)} />
          ))}
        </g>
        <circle r={ROAD_RING} stroke="#ffffff" strokeOpacity={detail ? 0.2 : 0.34} strokeWidth={ROAD_RING_WIDTH} fill="none" />
        <g fill="#ffffff" opacity={detail ? 0.35 : 0.28}>
          {MAP_FOUNTAINS.map((f) => (
            <circle key={f.id} cx={f.x} cy={f.z} r={Math.max(f.radius, (detail ? 1.8 : 2.6) * INK)} />
          ))}
        </g>
        {detail &&
          spaceFootprints.map((fp, i) => (
            <rect
              key={`${fp.id}-${i}`}
              {...rectOf(fp.box)}
              fill="#ffffff"
              fillOpacity={zoomed ? 0.18 : 0.11}
              stroke="#ffffff"
              strokeOpacity={zoomed ? 0.65 : 0.38}
              strokeWidth={(zoomed ? 1.1 : 0.8) * INK}
              rx={1.2}
            />
          ))}
        <circle r={RECORD_RADIUS} fill="#18191e" stroke="#ffffff" strokeOpacity={detail ? 0.55 : 0.8} strokeWidth={(detail ? 1 : 1.8) * INK} />
        <circle r={2.2 * INK} fill="#ffffff" opacity={0.85} />
        {stageTargets.map((t) => (
          <g key={t.id}>
            <rect {...rectOf(t.box)} fill="#ffffff" opacity={detail ? 0.28 : 0.62} rx={1.5} />
            {detail && <StageGlyph id={t.id} box={t.box} />}
          </g>
        ))}
        {!detail &&
          spaceFootprints.map((fp, i) => (
            <rect
              key={fp.id + "-" + i}
              {...rectOf(fp.box)}
              fill="#ffffff"
              fillOpacity={0.5}
              stroke="#ffffff"
              strokeOpacity={0.85}
              strokeWidth={1.3 * INK}
              rx={1.6}
            />
          ))}
        <g className="map-train-loop">
          <polygon points={LOOP_PATH.map(([x, z]) => `${x},${z}`).join(" ")} fill="none" stroke="rgba(255,255,255,0.32)" strokeWidth="1.3" strokeDasharray="5 4" />
          {TRAIN_STATIONS.map((st) => (
            <circle key={st.id} cx={st.x} cy={st.z} r="2.6" fill="#ffffff" opacity={0.65} />
          ))}
        </g>
      </g>
      {detail ? (
        <rect x={-MAP_RADIUS} y={-MAP_RADIUS} width={2 * MAP_RADIUS} height={2 * MAP_RADIUS} fill="none" stroke="#ffffff" strokeOpacity={0.18} strokeWidth={1 * INK} />
      ) : (
        <circle r={MAP_RADIUS - 0.8 * INK} fill="none" stroke="#ffffff" strokeOpacity={0.34} strokeWidth={1.6 * INK} />
      )}
      <g ref={figureRef}>
        <g transform={`scale(${figureScale})`}>
          <path d="M0 7 L-4.6 -3.2 L0 -1.2 L4.6 -3.2 Z" fill="#ffffff" stroke="#0c0d10" strokeWidth={1.3} strokeLinejoin="round" />
        </g>
      </g>
    </svg>
  );
});

function PlaceButton({ target, current, layout, onPick }) {
  const [left, top] = mapPercent(target.at[0], target.at[1]);
  const prefetchTimer = useRef(null);
  const cancelPrefetch = () => {
    clearTimeout(prefetchTimer.current);
    prefetchTimer.current = null;
  };
  useEffect(() => () => clearTimeout(prefetchTimer.current), []);
  const schedulePrefetch = () => {
    cancelPrefetch();
    // Wait briefly so sweeping across the map does not download every song.
    prefetchTimer.current = setTimeout(() => {
      prefetchDestinationAudio({ place: target.place, x: target.land[0], z: target.land[1] });
    }, 150);
  };
  const rawSide = layout?.side ?? target.side;
  const side = rawSide === "top" ? "above" : rawSide === "bottom" ? "below" : rawSide;
  const hidden = Boolean(layout?.hidden);
  const style = { left: `${left}%`, top: `${top}%` };
  if (target.kind === "stage") {
    const b = target.box;
    style.width = `${((b.maxX - b.minX) / (2 * MAP_RADIUS)) * 100}%`;
    style.height = `${((b.maxZ - b.minZ) / (2 * MAP_RADIUS)) * 100}%`;
  } else if (target.kind === "record") {
    style.width = style.height = `${(RECORD_RADIUS / MAP_RADIUS) * 100}%`;
  }
  return (
    <li>
      <button
        type="button"
        className={`map-place map-place--${target.kind} map-place--${side}${hidden ? " map-place--label-hidden" : ""}`}
        style={style}
        aria-label={`Go to ${target.name}`}
        aria-current={current ? "location" : undefined}
        onClick={() => {
          cancelPrefetch();
          onPick(target);
        }}
        onPointerEnter={(e) => {
          if (e.pointerType !== "touch") schedulePrefetch();
        }}
        onPointerLeave={cancelPrefetch}
        onFocus={schedulePrefetch}
        onBlur={cancelPrefetch}
      >
        {(target.kind === "space" || target.kind === "landmark") && <span className="map-place-dot" style={{ background: current ? "#ffffff" : "#cfd3dc" }} aria-hidden="true" />}
        <span className="map-place-label" aria-hidden="true">
          {target.label ?? target.name}
        </span>
      </button>
    </li>
  );
}

/**
 * Top-left mini-map button and the detailed map dialog it opens. The figure marker is
 * moved by writing an SVG transform a few times a second; React never re-renders for it.
 */
export function CityMap({ rigRef, reducedMotion, onJump }) {
  const [open, setOpen] = useState(false);
  const [mapZoom, setMapZoom] = useState(1);
  const [currentId, setCurrentId] = useState(null);
  const [fading, setFading] = useState(false);
  const buttonRef = useRef(null);
  const dialogRef = useRef(null);
  const miniFigure = useRef(null);
  const bigFigure = useRef(null);
  const downOnBackdrop = useRef(false);
  const timers = useRef([]);
  const uid = useId().replace(/[^\w-]/g, "");
  const titleId = `map-title-${uid}`;

  useEffect(() => {
    let raf = 0;
    let last = -Infinity;
    let prev = "";
    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      if (now - last < FIGURE_INTERVAL_MS) return;
      last = now;
      const s = rigRef.current?.state;
      if (!s) return;
      const tf = `translate(${s.pos.x.toFixed(1)} ${s.pos.z.toFixed(1)}) rotate(${facingDegrees(s.facing).toFixed(0)})`;
      if (tf === prev) return;
      prev = tf;
      miniFigure.current?.setAttribute("transform", tf);
      bigFigure.current?.setAttribute("transform", tf);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [rigRef]);

  useEffect(() => {
    const list = timers.current;
    return () => list.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const openMap = useCallback(() => {
    // Opening the map stops any walk in progress; nothing moves while it is open.
    resetInput();
    const s = rigRef.current?.state;
    setCurrentId(s ? currentTargetId(s.pos.x, s.pos.z, worldState.place) : null);
    setMapZoom(1);
    setOpen(true);
  }, [rigRef]);

  const closeMap = useCallback(() => {
    setOpen(false);
    buttonRef.current?.focus({ preventScroll: true });
  }, []);

  // M opens and closes the map; Esc closes it before anything else (e.g. play mode).
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    const offMap = registerCommand("map", () => (openRef.current ? closeMap() : openMap()));
    const offEsc = registerEscape({ id: "map", priority: ESCAPE_PRIORITY.map, available: () => openRef.current, run: closeMap });
    return () => {
      offMap();
      offEsc();
    };
  }, [openMap, closeMap]);

  const pick = useCallback(
    (target) => {
      closeMap();
      if (!input.enabled) return;
      // Start loading during the map's fade, before the figure and camera move.
      loadDestinationAudio({ place: target.place, x: target.land[0], z: target.land[1] });
      if (reducedMotion) {
        onJump(target);
        return;
      }
      setFading(true);
      timers.current.push(
        setTimeout(() => {
          onJump(target);
          requestAnimationFrame(() => requestAnimationFrame(() => setFading(false)));
        }, FADE_IN_MS),
      );
    },
    [closeMap, onJump, reducedMotion],
  );

  const onKeyDown = (e) => {
    // Keys pressed in the map never reach the world's window listeners.
    e.stopPropagation();
    handleModalKey(e, dialogRef.current);
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="map-mini"
        aria-label="Open city map"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={openMap}
      >
        <CitySketch detail={false} figureRef={miniFigure} clipId={`map-mini-clip-${uid}`} />
      </button>

      <dialog
        ref={dialogRef}
        className="map-dialog"
        aria-labelledby={titleId}
        onCancel={(e) => {
          e.preventDefault();
          closeMap();
        }}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => {
          downOnBackdrop.current = e.target === e.currentTarget;
        }}
        onClick={(e) => {
          if (downOnBackdrop.current && e.target === e.currentTarget) closeMap();
          downOnBackdrop.current = false;
        }}
      >
        <div className="map-panel">
          <header className="map-header">
            <button type="button" className="map-close" aria-label="close map" onClick={closeMap}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
            <h2 id={titleId} className="map-title">
              map
            </h2>
          </header>
          <div
            className="map-board"
            onWheel={(e) => {
              e.preventDefault();
              setMapZoom((z) => Math.max(1, Math.min(2.6, Number((z + (e.deltaY < 0 ? 0.25 : -0.25)).toFixed(2)))));
            }}
          >
            <div className="map-board__zoom" style={{ transform: `scale(${mapZoom})` }}>
              <CitySketch detail zoomed={mapZoom >= 1.5} figureRef={bigFigure} clipId={`map-big-clip-${uid}`} />
              <ul className="map-places" aria-label="Places">
                {(() => {
                  const layouts = resolveMapLabels(mapTargets, { zoom: mapZoom, currentId, mapPx: typeof window !== "undefined" ? Math.min(620, Math.max(280, window.innerWidth - 64)) : 560 });
                  return (
                    <>
                      {mapTargets.map((t) => (
                        <PlaceButton key={t.id} target={t} current={currentId === t.id} layout={layouts[t.id]} onPick={pick} />
                      ))}
                {cityRides.vehicles
                  .filter((v) => v.kind === "ebike" || v.kind === "scooter")
                  .map((v) => {
                    const [vl, vt] = mapPercent(v.x, v.z);
                    const label = v.kind === "ebike" ? "e-bike" : "scooter";
                    return (
                      <li key={v.id} className="map-vehicle-item">
                        <button
                          type="button"
                          className="map-vehicle"
                          style={{ left: `${vl}%`, top: `${vt}%` }}
                          aria-label={`jump to ${label}`}
                          title={label}
                          onClick={() =>
                            pick({
                              id: v.id,
                              name: label,
                              kind: "vehicle",
                              at: [v.x, v.z],
                              landing: { x: v.x - 1.6, z: v.z - 1.6, y: 0, facing: v.yaw ?? 0 },
                            })
                          }
                        >
                          {v.kind === "ebike" ? (
                            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
                              <circle cx="6" cy="17" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
                              <circle cx="18" cy="17" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
                              <path d="M6 17L10.5 9.5H15L18 17M10.5 9.5L13.5 17M9 7.5h3.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          ) : (
                            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
                              <circle cx="6.5" cy="17.5" r="2.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
                              <circle cx="17.5" cy="17.5" r="2.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
                              <path d="M6.5 17.5H15L17 7.5H14.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </button>
                      </li>
                    );
                  })}

                    </>
                  );
                })()}
              </ul>
            </div>
          </div>
        </div>
      </dialog>

      {!reducedMotion && <div className={`map-fade${fading ? " is-on" : ""}`} aria-hidden="true" />}
    </>
  );
}
