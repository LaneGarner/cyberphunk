import React, { useState } from "react";

const pillStyle = (disabled) => ({
  padding: "3px 8px",
  borderRadius: "999px",
  border: "1px solid rgba(255, 224, 196, 0.35)",
  background: "rgba(255, 255, 255, 0.08)",
  color: "#fff5e8",
  fontSize: "12px",
  cursor: disabled ? "default" : "pointer",
  opacity: disabled ? 0.45 : 1,
});

function Stepper({ label, value, downKey, upKey, canDown, canUp, onStep, announceKey }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
      <button type="button" aria-label={`${label} down`} disabled={!canDown} onClick={() => onStep?.(-1)} style={pillStyle(!canDown)}>
        {downKey} −
      </button>
      <span style={{ fontSize: "12px", minWidth: "46px", textAlign: "center", opacity: 0.9 }}>
        {label === "octave" ? "oct" : "vel"} {value}
      </span>
      <button type="button" aria-label={`${label} up`} disabled={!canUp} onClick={() => onStep?.(1)} style={pillStyle(!canUp)}>
        {upKey} +
      </button>
      <span key={announceKey} role="status" aria-live="polite" className="sr-only">
        {announceKey ? `${label} ${value}` : ""}
      </span>
    </div>
  );
}

export default function PlayPads({ playState, onTrigger, onRelease, onOctave, onVelocity, onToggleChords, onExit }) {
  const [activeIds, setActiveIds] = useState(() => new Set());
  if (!playState) return null;
  const {
    stageName,
    pads,
    mode = "notes",
    octave = 0,
    octaveMin = 0,
    octaveMax = 0,
    octaveSeq = 0,
    velocity = 100,
    velocityMin = 1,
    velocityMax = 127,
  } = playState;
  const hasOctave = octaveMax > octaveMin;
  const octaveLabel = octave > 0 ? `+${octave}` : String(octave);
  const whites = pads.filter((p) => !p.black);
  const whiteWidth = 100 / whites.length;

  const down = (e, idx) => {
    e.preventDefault();
    setActiveIds((prev) => {
      if (prev.has(idx)) return prev;
      const next = new Set(prev);
      next.add(idx);
      return next;
    });
    onTrigger?.(idx);
  };

  const up = (idx) => {
    setActiveIds((prev) => {
      if (!prev.has(idx)) return prev;
      const next = new Set(prev);
      next.delete(idx);
      return next;
    });
    onRelease?.(idx);
  };

  const keyHandlers = (p) => ({
    onPointerDown: (e) => down(e, p.index),
    onPointerUp: () => up(p.index),
    onPointerCancel: () => up(p.index),
    onPointerLeave: () => up(p.index),
  });

  let whitesBefore = 0;
  const blackKeys = [];
  for (const p of pads) {
    if (p.black) blackKeys.push({ pad: p, left: whitesBefore * whiteWidth });
    else whitesBefore += 1;
  }

  return (
    <div
      className="play-pads"
      role="region"
      aria-label={`play ${stageName}`}
      style={{
        position: "fixed",
        left: "50%",
        bottom: "calc(16px + var(--dev-bottom-inset, 0px))",
        transform: "translateX(-50%)",
        zIndex: 30,
        width: "min(94vw, 720px)",
        padding: "12px 14px",
        borderRadius: "14px",
        background: "rgba(18, 12, 24, 0.86)",
        border: "1px solid rgba(255, 224, 196, 0.28)",
        backdropFilter: "blur(10px)",
        color: "#fff5e8",
        display: "flex",
        flexDirection: "column",
        gap: "8px",
        userSelect: "none",
        touchAction: "none",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
        <div style={{ fontSize: "13px", fontWeight: 600, letterSpacing: "0.02em" }}>
          playing: {stageName} · {mode}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
          <button
            type="button"
            aria-pressed={mode === "chords"}
            onClick={() => onToggleChords?.()}
            style={{ ...pillStyle(false), background: mode === "chords" ? "rgba(232, 148, 92, 0.85)" : "rgba(255, 255, 255, 0.08)" }}
          >
            q chords
          </button>
          {hasOctave && (
            <Stepper
              label="octave"
              value={octaveLabel}
              downKey="z"
              upKey="x"
              canDown={octave > octaveMin}
              canUp={octave < octaveMax}
              onStep={onOctave}
              announceKey={octaveSeq}
            />
          )}
          <Stepper
            label="velocity"
            value={velocity}
            downKey="c"
            upKey="v"
            canDown={velocity > velocityMin}
            canUp={velocity < velocityMax}
            onStep={onVelocity}
          />
          <span style={{ fontSize: "12px", opacity: 0.78 }}>esc to exit</span>
          <button
            type="button"
            onClick={onExit}
            style={{ ...pillStyle(false), padding: "4px 10px", background: "rgba(255, 255, 255, 0.1)" }}
          >
            done (esc)
          </button>
        </div>
      </div>
      <div style={{ position: "relative", height: "96px", display: "flex", gap: "2px" }}>
        {whites.map((p) => {
          const active = activeIds.has(p.index);
          return (
            <button
              key={p.code}
              type="button"
              aria-label={`${p.label} (${p.key})`}
              {...keyHandlers(p)}
              style={{
                flex: "1 1 0",
                minWidth: 0,
                borderRadius: "0 0 8px 8px",
                border: "1px solid rgba(155, 215, 200, 0.35)",
                background: active ? "rgba(118, 210, 188, 0.9)" : "rgba(255, 245, 232, 0.9)",
                color: "#1c1420",
                cursor: "pointer",
                display: "flex",
                flexDirection: "column",
                justifyContent: "flex-end",
                alignItems: "center",
                gap: "2px",
                padding: "0 2px 6px",
                fontSize: "11px",
              }}
            >
              <span style={{ fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{p.label}</span>
              <span style={{ opacity: 0.6, fontSize: "10px" }}>{p.key}</span>
            </button>
          );
        })}
        {blackKeys.map(({ pad: p, left }) => {
          const active = activeIds.has(p.index);
          return (
            <button
              key={p.code}
              type="button"
              aria-label={`${p.label} (${p.key})`}
              {...keyHandlers(p)}
              style={{
                position: "absolute",
                top: 0,
                left: `calc(${left}% - ${whiteWidth * 0.32}%)`,
                width: `${whiteWidth * 0.64}%`,
                height: "58%",
                borderRadius: "0 0 6px 6px",
                border: "1px solid rgba(242, 184, 128, 0.45)",
                background: active ? "rgba(232, 148, 92, 0.95)" : "rgba(28, 20, 34, 0.96)",
                color: "#fff5e8",
                cursor: "pointer",
                display: "flex",
                flexDirection: "column",
                justifyContent: "flex-end",
                alignItems: "center",
                gap: "1px",
                padding: "0 1px 4px",
                fontSize: "9px",
                zIndex: 1,
              }}
            >
              <span style={{ fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{p.label}</span>
              <span style={{ opacity: 0.7 }}>{p.key}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
