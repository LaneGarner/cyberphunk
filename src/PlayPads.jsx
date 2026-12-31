import React, { useState } from "react";

export default function PlayPads({ playState, onTrigger, onRelease, onOctave, onExit }) {
  const [activeIds, setActiveIds] = useState(() => new Set());
  if (!playState) return null;
  const { stageName, pads, octave = 0, octaveMin = 0, octaveMax = 0, octaveSeq = 0 } = playState;
  const hasOctave = octaveMax > octaveMin;
  const octaveLabel = octave > 0 ? `+${octave}` : String(octave);

  const down = (e, group, idx) => {
    e.preventDefault();
    const id = `${group}-${idx}`;
    setActiveIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    onTrigger?.(group, idx);
  };

  const up = (group, idx) => {
    const id = `${group}-${idx}`;
    setActiveIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    onRelease?.(group, idx);
  };

  return (
    <div
      className="play-pads"
      role="region"
      aria-label={`Play ${stageName}`}
      style={{
        position: "fixed",
        left: "50%",
        bottom: "calc(16px + var(--dev-bottom-inset, 0px))",
        transform: "translateX(-50%)",
        zIndex: 30,
        width: "min(94vw, 660px)",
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
          playing: {stageName} · notes a s d f j k l ; · chords q w e r u i o p
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          {hasOctave && (
            <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
              <button
                type="button"
                aria-label="octave down"
                disabled={octave <= octaveMin}
                onClick={() => onOctave?.(-1)}
                style={{
                  padding: "3px 8px",
                  borderRadius: "999px",
                  border: "1px solid rgba(255, 224, 196, 0.35)",
                  background: "rgba(255, 255, 255, 0.08)",
                  color: "#fff5e8",
                  fontSize: "12px",
                  cursor: octave <= octaveMin ? "default" : "pointer",
                  opacity: octave <= octaveMin ? 0.45 : 1,
                }}
              >
                z −
              </button>
              <span style={{ fontSize: "12px", minWidth: "46px", textAlign: "center", opacity: 0.9 }}>
                oct {octaveLabel}
              </span>
              <button
                type="button"
                aria-label="octave up"
                disabled={octave >= octaveMax}
                onClick={() => onOctave?.(1)}
                style={{
                  padding: "3px 8px",
                  borderRadius: "999px",
                  border: "1px solid rgba(255, 224, 196, 0.35)",
                  background: "rgba(255, 255, 255, 0.08)",
                  color: "#fff5e8",
                  fontSize: "12px",
                  cursor: octave >= octaveMax ? "default" : "pointer",
                  opacity: octave >= octaveMax ? 0.45 : 1,
                }}
              >
                x +
              </button>
              <span key={octaveSeq} role="status" aria-live="polite" className="sr-only">
                {octaveSeq > 0 ? `octave ${octaveLabel}` : ""}
              </span>
            </div>
          )}
          <span style={{ fontSize: "12px", opacity: 0.78 }}>esc to exit</span>
          <button
            type="button"
            onClick={onExit}
            style={{
              padding: "4px 10px",
              borderRadius: "999px",
              border: "1px solid rgba(255, 224, 196, 0.38)",
              background: "rgba(255, 255, 255, 0.1)",
              color: "#fff5e8",
              fontSize: "12px",
              cursor: "pointer",
            }}
          >
            done (esc)
          </button>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(8, minmax(0, 1fr))", gap: "6px" }}>
        {pads.chords.map((p, i) => {
          const active = activeIds.has(`chords-${i}`);
          return (
            <button
              key={`c-${p.key}`}
              type="button"
              onPointerDown={(e) => down(e, "chords", i)}
              onPointerUp={() => up("chords", i)}
              onPointerCancel={() => up("chords", i)}
              style={{
                padding: "7px 4px",
                borderRadius: "9px",
                border: "1px solid rgba(242, 184, 128, 0.35)",
                background: active ? "rgba(232, 148, 92, 0.85)" : "rgba(255, 255, 255, 0.08)",
                color: "#fff5e8",
                fontSize: "11px",
                cursor: "pointer",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "2px",
              }}
            >
              <span style={{ opacity: 0.7, fontSize: "10px" }}>{p.key}</span>
              <span style={{ fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{p.label}</span>
            </button>
          );
        })}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(8, minmax(0, 1fr))", gap: "6px" }}>
        {pads.notes.map((p, i) => {
          const active = activeIds.has(`notes-${i}`);
          return (
            <button
              key={`n-${p.key}`}
              type="button"
              onPointerDown={(e) => down(e, "notes", i)}
              onPointerUp={() => up("notes", i)}
              onPointerCancel={() => up("notes", i)}
              style={{
                padding: "9px 4px",
                borderRadius: "9px",
                border: "1px solid rgba(155, 215, 200, 0.35)",
                background: active ? "rgba(118, 210, 188, 0.85)" : "rgba(255, 255, 255, 0.12)",
                color: "#fff5e8",
                fontSize: "12px",
                cursor: "pointer",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "2px",
              }}
            >
              <span style={{ opacity: 0.7, fontSize: "10px" }}>{p.key}</span>
              <span style={{ fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{p.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
