import { useState } from "react";

// Touch & click pad strip shown ONLY while play mode is active.
export default function PlayPads({ playState, onTrigger, onRelease, onExit }) {
  const [activeIds, setActiveIds] = useState(() => new Set());
  if (!playState) return null;

  const { stageName, pads } = playState;
  const down = (e, group, idx) => {
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    const id = `${group}-${idx}`;
    setActiveIds((prev) => { const next = new Set(prev); next.add(id); return next; });
    onTrigger(group, idx);
  };
  const up = (group, idx) => {
    const id = `${group}-${idx}`;
    setActiveIds((prev) => { if (!prev.has(id)) return prev; const next = new Set(prev); next.delete(id); return next; });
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
        bottom: "calc(18px + var(--dev-bottom-inset, 0px))",
        transform: "translateX(-50%)",
        zIndex: 30,
        width: "min(680px, calc(100vw - 24px))",
        padding: "10px 12px",
        borderRadius: "16px",
        border: "1px solid rgba(255, 224, 188, 0.35)",
        background: "rgba(18, 13, 24, 0.88)",
        backdropFilter: "blur(10px)",
        color: "#fff5e8",
        display: "flex",
        flexDirection: "column",
        gap: "8px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "13px" }}>
        <strong style={{ letterSpacing: "0.04em" }}>{stageName} · Play mode (A–K / 1–8)</strong>
        <button
          type="button"
          onClick={onExit}
          style={{
            padding: "4px 12px",
            borderRadius: "999px",
            border: "1px solid rgba(255, 224, 188, 0.4)",
            background: "rgba(255, 224, 188, 0.14)",
            color: "#fff5e8",
            fontSize: "12px",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Exit (E / Esc)
        </button>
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
                border: "1px solid rgba(255, 210, 160, 0.32)",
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

