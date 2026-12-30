import { useEffect } from "react";

// Shared player & camera input. Keyboard, touch joystick, pointer drag/pinch, and tap-to-walk write here.
export const input = {
  keys: new Set(),
  stick: { x: 0, y: 0 }, // touch joystick, each axis -1..1
  target: null,          // ground point from click/tap: { x, z }
};

const KEY_MAP = {
  KeyW: "forward",
  ArrowUp: "forward",
  KeyS: "back",
  ArrowDown: "back",
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
  ShiftLeft: "run",
  ShiftRight: "run",
  Equal: "zoomIn",
  NumpadAdd: "zoomIn",
  KeyE: "zoomIn",
  Minus: "zoomOut",
  NumpadSubtract: "zoomOut",
  KeyQ: "zoomOut",
};

export function useKeyboard() {
  useEffect(() => {
    const down = (e) => {
      const action = KEY_MAP[e.code];
      if (!action) return;
      if (e.target instanceof HTMLButtonElement && action !== "run") return;
      e.preventDefault();
      input.keys.add(action);
      if (action === "forward" || action === "back" || action === "left" || action === "right") {
        input.target = null;
      }
    };
    const up = (e) => {
      const action = KEY_MAP[e.code];
      if (action) input.keys.delete(action);
    };
    const clear = () => input.keys.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, []);
}
