import React, { memo, useCallback, useEffect, useId, useRef, useState } from "react";
import { palette } from "./config.js";
import { buildingAABBs, spaceExtents } from "./world/city.js";
import { handleModalKey, input, registerCommand, registerEscape, resetInput, worldState } from "./world/input.js";
import { ESCAPE_PRIORITY } from "./world/keys.js";
import {
  MAP_RADIUS,
  RECORD_RADIUS,
  ROAD_ARMS,
  ROAD_RING,
  ROAD_WIDTH,
  WATER_START_Z,
  currentTargetId,
  facingDegrees,
  mapPercent,
  mapTargets,
  towerFootprints,
} from "./mapData.js";

const towers = towerFootprints(buildingAABBs, Object.values(spaceExtents).flat());
const spaceBuildings = Object.values(spaceExtents).flat();
const spaceTargets = mapTargets.filter((t) => t.kind === "space");
const stageTargets = mapTargets.filter((t) => t.kind === "stage");

const FIGURE_INTERVAL_MS = 90;
const FADE_IN_MS = 160;

function rectOf(b) {
  return { x: b.minX, y: b.minZ, width: b.maxX - b.minX, height: b.maxZ - b.minZ };
}

// Static city drawing, rendered once per map (mini or detailed) and never re-rendered.
const CitySketch = memo(function CitySketch({ detail, figureRef, clipId }) {
  const pad = detail ? 0 : 4;
  const view = `${-MAP_RADIUS - pad} ${-MAP_RADIUS - pad} ${2 * (MAP_RADIUS + pad)} ${2 * (MAP_RADIUS + pad)}`;
  const figureScale = detail ? 1.25 : 2.4;
  return (
    <svg className="map-sketch" viewBox={view} aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={clipId}>
          <circle r={MAP_RADIUS} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <circle r={MAP_RADIUS} fill={palette.night} />
        <rect x={-MAP_RADIUS} y={WATER_START_Z} width={2 * MAP_RADIUS} height={MAP_RADIUS} fill={palette.originTeal} opacity={detail ? 0.28 : 0.35} />
        <g fill={palette.duskPlum} opacity={detail ? 0.55 : 0.4}>
          {towers.map((b, i) => (
            <rect key={i} {...rectOf(b)} />
          ))}
        </g>
        <g stroke={palette.cream} strokeOpacity={detail ? 0.14 : 0.2} strokeWidth={ROAD_WIDTH} fill="none" strokeLinecap="butt">
          <circle r={ROAD_RING} />
          {ROAD_ARMS.map(([x1, z1, x2, z2], i) => (
            <line key={i} x1={x1} y1={z1} x2={x2} y2={z2} />
          ))}
        </g>
        {detail &&
          spaceBuildings.map((b, i) => <rect key={i} {...rectOf(b)} fill={palette.night} stroke={palette.dustyRose} strokeOpacity={0.55} strokeWidth={0.8} />)}
        <circle r={RECORD_RADIUS} fill="#2a1c22" stroke={palette.cream} strokeOpacity={0.7} strokeWidth={detail ? 1 : 2} />
        <circle r={2.5} fill={palette.coral} />
        {stageTargets.map((t) => (
          <rect key={t.id} {...rectOf(t.box)} fill={t.color} opacity={0.85} rx={1.5} />
        ))}
        {!detail &&
          spaceTargets.map((t) => (
            <rect key={t.id} {...rectOf(t.box)} fill={t.color} stroke={palette.cream} strokeWidth={1.6} strokeOpacity={0.75} rx={2} />
          ))}
      </g>
      <circle r={MAP_RADIUS} fill="none" stroke={palette.cream} strokeOpacity={detail ? 0.3 : 0.5} strokeWidth={detail ? 1 : 3} />
      <g ref={figureRef}>
        <g transform={`scale(${figureScale})`}>
          <path d="M0 7 L-4.6 -3.2 L0 -1.2 L4.6 -3.2 Z" fill={palette.cream} stroke={palette.night} strokeWidth={1.2} strokeLinejoin="round" />
        </g>
      </g>
    </svg>
  );
});

function PlaceButton({ target, current, onPick }) {
  const [left, top] = mapPercent(target.at[0], target.at[1]);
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
        className={`map-place map-place--${target.kind} map-place--${target.side}`}
        style={style}
        aria-label={`Go to ${target.name}`}
        aria-current={current ? "location" : undefined}
        onClick={() => onPick(target)}
      >
        {target.kind === "space" && <span className="map-place-dot" style={{ background: target.color }} aria-hidden="true" />}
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
            <h2 id={titleId} className="map-title">
              City map
            </h2>
            <button type="button" className="map-close" aria-label="Close map" onClick={closeMap}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          </header>
          <div className="map-board">
            <CitySketch detail figureRef={bigFigure} clipId={`map-big-clip-${uid}`} />
            <ul className="map-places" aria-label="Places">
              {mapTargets.map((t) => (
                <PlaceButton key={t.id} target={t} current={currentId === t.id} onPick={pick} />
              ))}
            </ul>
          </div>
        </div>
      </dialog>

      {!reducedMotion && <div className={`map-fade${fading ? " is-on" : ""}`} aria-hidden="true" />}
    </>
  );
}
