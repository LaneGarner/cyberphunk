import React, { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { handlePopoverKey, registerCommand, registerEscape, registeredCommands } from "./world/input.js";
import { COMMAND_KEYS, ESCAPE_PRIORITY, isMacPlatform, keyLabel, shortcutSections } from "./world/keys.js";
import { getViewSnapshot, setGoofy, subscribeView, toggleFirstPerson, toggleFollowCamera } from "./world/view.js";
import { getEnvSettings, setTimeSetting, setWeatherSetting, subscribeEnvSettings } from "./world/weather.js";

const HOLD_DELAY_MS = 320;

const isTouchDevice = () => window.matchMedia?.("(pointer: coarse)").matches || (navigator.maxTouchPoints ?? 0) > 0;

const useView = () => useSyncExternalStore(subscribeView, getViewSnapshot);
const useEnv = () => useSyncExternalStore(subscribeEnvSettings, getEnvSettings);

function commandHint(name, isMac) {
  const def = COMMAND_KEYS[name];
  const first = def.codes?.[0] ?? def.keys?.[0];
  return first ? keyLabel(first, isMac).text : null;
}

export function PlaybackButton({ paused, onToggle }) {
  return (
    <button type="button" className="hud-button playback-button" aria-label={paused ? "Play" : "Pause"} aria-pressed={paused} onClick={onToggle}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
        {paused ? <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /> : <path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor" />}
      </svg>
    </button>
  );
}

function MixerIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
      <path d="M6 4v16M12 4v16M18 4v16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity="0.55" />
      <rect x="3.25" y="12.5" width="5.5" height="3.2" rx="1.1" fill="currentColor" />
      <rect x="9.25" y="6.5" width="5.5" height="3.2" rx="1.1" fill="currentColor" />
      <rect x="15.25" y="10" width="5.5" height="3.2" rx="1.1" fill="currentColor" />
    </svg>
  );
}

/**
 * One zoom button: a tap is one smooth exponential step, holding keeps zooming until the
 * pointer lifts, is cancelled or captured away, or the window loses focus. Keyboard
 * activation (Enter / Space) steps once per press. At a limit it is aria-disabled, which
 * keeps it focusable.
 */
function ZoomButton({ dir, label, disabled, rigRef, children }) {
  const timer = useRef(0);
  const stop = useCallback(() => {
    clearTimeout(timer.current);
    rigRef.current?.setZoomHold?.(0);
  }, [rigRef]);

  useEffect(() => {
    if (disabled) stop();
  }, [disabled, stop]);

  useEffect(() => {
    window.addEventListener("blur", stop);
    return () => {
      window.removeEventListener("blur", stop);
      stop();
    };
  }, [stop]);

  return (
    <button
      type="button"
      className="hud-button zoom-button"
      aria-label={label}
      aria-disabled={disabled || undefined}
      onPointerDown={(e) => {
        if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        rigRef.current?.zoomStep?.(dir);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => rigRef.current?.setZoomHold?.(dir), HOLD_DELAY_MS);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        // Pointer presses already stepped on pointerdown; detail 0 is a keyboard activation.
        if (e.detail === 0 && !disabled) rigRef.current?.zoomStep?.(dir);
      }}
    >
      {children}
    </button>
  );
}

function ZoomButtons({ rigRef }) {
  const { canZoomIn, canZoomOut } = useView();
  return (
    <div className="hud hud--zoom" role="group" aria-label="Zoom">
      <ZoomButton dir={-1} label="Zoom in" disabled={!canZoomIn} rigRef={rigRef}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
          <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </ZoomButton>
      <ZoomButton dir={1} label="Zoom out" disabled={!canZoomOut} rigRef={rigRef}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
          <path d="M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </ZoomButton>
    </div>
  );
}

function KeyWay({ way }) {
  const spoken = way.keys.map((k) => k.spoken).join(way.join === "+" ? " plus " : ", ");
  return (
    <span className="shortcut-way">
      <span className="sr-only">{spoken}</span>
      <span aria-hidden="true">
        {way.keys.map((k, i) => (
          <React.Fragment key={i}>
            {i > 0 && <span className="shortcut-join">{way.join === "+" ? "+" : " "}</span>}
            {k.gesture ? <span className="shortcut-gesture">{k.text}</span> : <kbd>{k.text}</kbd>}
          </React.Fragment>
        ))}
      </span>
    </span>
  );
}

function ShortcutsList({ isMac, uid }) {
  const sections = useMemo(() => shortcutSections({ isMac, touch: isTouchDevice(), commands: registeredCommands() }), [isMac]);
  return (
    <div className="shortcuts" role="region" aria-label="Shortcut list" tabIndex={0}>
      {sections.map((s, si) => (
        <section key={s.title} aria-labelledby={`${uid}-sec-${si}`}>
          <h3 id={`${uid}-sec-${si}`} className="shortcuts-heading">
            {s.title}
          </h3>
          <table className="shortcuts-table">
            <tbody>
              {s.rows.map((r) => (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th>
                  <td>
                    {r.ways.map((w, wi) => (
                      <React.Fragment key={wi}>
                        {wi > 0 && <span className="shortcut-or"> or </span>}
                        <KeyWay way={w} />
                      </React.Fragment>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}

/**
 * On-screen controls after Launch: play / pause and the Menu button (top right), the zoom
 * pair (bottom right, third person only), and the Menu panel with the first-person toggle
 * and the Keyboard shortcuts sub-view. Esc, a click outside, or the Menu button closes it.
 */
export function ControlsMenu({ paused, onTogglePlayback, rigRef }) {
  const view = useView();
  const env = useEnv();
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState("main");
  const menuButton = useRef(null);
  const panel = useRef(null);
  const toggleItem = useRef(null);
  const shortcutsItem = useRef(null);
  const backButton = useRef(null);
  const cameBack = useRef(false);
  const uid = useId().replace(/[^\w-]/g, "");
  const panelId = `controls-panel-${uid}`;
  const titleId = `controls-title-${uid}`;
  const isMac = useMemo(() => isMacPlatform(navigator), []);

  const openRef = useRef(open);
  openRef.current = open;

  const close = useCallback(({ restoreFocus = true } = {}) => {
    setOpen(false);
    setPage("main");
    if (restoreFocus) menuButton.current?.focus({ preventScroll: true });
  }, []);

  const openAt = useCallback((next) => {
    setPage(next);
    setOpen(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const target = page === "shortcuts" ? backButton.current : cameBack.current ? shortcutsItem.current : toggleItem.current;
    cameBack.current = false;
    target?.focus({ preventScroll: true });
  }, [open, page]);

  useEffect(() => {
    const offs = [
      registerCommand("menu", () => (openRef.current ? close() : openAt("main"))),
      registerCommand("shortcuts", () => openAt("shortcuts")),
      registerCommand("toggleView", toggleFirstPerson),
      registerEscape({ id: "menu", priority: ESCAPE_PRIORITY.menu, available: () => openRef.current, run: () => close() }),
    ];
    return () => offs.forEach((off) => off());
  }, [close, openAt]);

  // A press outside the panel and the Menu button closes it, and so does focus moving
  // elsewhere (Tab past the end, or the map dialog opening on top).
  useEffect(() => {
    if (!open) return undefined;
    const outside = (target) => !panel.current?.contains(target) && !menuButton.current?.contains(target);
    const onDown = (e) => {
      if (outside(e.target)) close({ restoreFocus: Boolean(panel.current?.contains(document.activeElement)) });
    };
    const onFocus = (e) => {
      if (outside(e.target)) close({ restoreFocus: false });
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("focusin", onFocus);
    };
  }, [open, close]);

  return (
    <>
      <div className="hud hud--top">
        <button
          ref={menuButton}
          type="button"
          className="hud-button menu-button"
          aria-label="Menu"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => (open ? close() : openAt("main"))}
        >
          <MixerIcon />
        </button>
        <PlaybackButton paused={paused} onToggle={onTogglePlayback} />
      </div>

      <div
        ref={panel}
        id={panelId}
        className="controls-panel"
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        hidden={!open}
        onKeyDown={handlePopoverKey}
      >
        {open && page === "main" && (
          <>
            <div className="controls-head">
              <button type="button" className="controls-close" aria-label="close menu" onClick={() => close()}>
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
                  <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
              <h2 id={titleId} className="controls-title">
              menu
            </h2>
            </div>
            <ul className="controls-list">
              <li>
                <button ref={toggleItem} type="button" className="controls-item" aria-pressed={view.followCamera} onClick={toggleFollowCamera}>
                  <span className="controls-item-label">follow camera</span>
                  <span className="controls-item-end" aria-hidden="true">
                    <span className={`controls-switch${view.followCamera ? " is-on" : ""}`}>{view.followCamera ? "on" : "off"}</span>
                  </span>
                </button>
              </li>
              <li>
                <button type="button" className="controls-item" aria-pressed={view.firstPerson} onClick={toggleFirstPerson}>
                  <span className="controls-item-label">first-person view</span>
                  <span className="controls-item-end" aria-hidden="true">
                    <kbd>{commandHint("toggleView", isMac)}</kbd>
                    <span className={`controls-switch${view.firstPerson ? " is-on" : ""}`}>{view.firstPerson ? "on" : "off"}</span>
                  </span>
                </button>
              </li>
              <li>
                <label className="controls-item">
                  <span className="controls-item-label">goofy</span>
                  <input type="checkbox" checked={view.goofy} onChange={(e) => setGoofy(e.target.checked)} />
                </label>
              </li>
              <li>
                <label className="controls-item controls-select-row">
                  <span className="controls-item-label">time</span>
                  <select className="controls-select" aria-label="time" value={env.timeSetting} onChange={(e) => setTimeSetting(e.target.value)}>
                    <option value="local">local</option>
                    <option value="dawn">dawn</option>
                    <option value="day">day</option>
                    <option value="golden">golden hour</option>
                    <option value="dusk">dusk</option>
                    <option value="night">night</option>
                  </select>
                </label>
              </li>
              <li>
                <label className="controls-item controls-select-row">
                  <span className="controls-item-label">weather</span>
                  <select className="controls-select" aria-label="weather" value={env.weatherSetting} onChange={(e) => setWeatherSetting(e.target.value)}>
                    <option value="local">local</option>
                    <option value="clear">clear</option>
                    <option value="cloudy">cloudy</option>
                    <option value="fog">fog</option>
                    <option value="rain">rain</option>
                    <option value="snow">snow</option>
                    <option value="thunder">thunder</option>
                  </select>
                </label>
              </li>
              <li>
                <button ref={shortcutsItem} type="button" className="controls-item" onClick={() => setPage("shortcuts")}>
                  <span className="controls-item-label">keyboard shortcuts</span>
                  <span className="controls-item-end" aria-hidden="true">
                    <kbd>{commandHint("shortcuts", isMac)}</kbd>
                    <svg viewBox="0 0 24 24" width="18" height="18" focusable="false">
                      <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                </button>
              </li>
            </ul>
          </>
        )}
        {open && page === "shortcuts" && (
          <>
            <div className="controls-subhead">
              <button type="button" className="controls-close" aria-label="close menu" onClick={() => close()}>
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
                  <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
              <button
                ref={backButton}
                type="button"
                className="controls-back"
                onClick={() => {
                  cameBack.current = true;
                  setPage("main");
                }}
              >
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
                  <path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Back
              </button>
              <h2 id={titleId} className="controls-title">
                keyboard shortcuts
              </h2>
            </div>
            <ShortcutsList isMac={isMac} uid={uid} />
          </>
        )}
      </div>

      {!view.firstPerson && <ZoomButtons rigRef={rigRef} />}
    </>
  );
}
