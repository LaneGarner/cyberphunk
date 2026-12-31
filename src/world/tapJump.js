// Screen-space figure hit test for tap-or-click-to-jump (touch >= 44px, mouse >= 28px).
// Pure helper so unit tests verify hit detection, multi-tap boost, no walk on hit, and no jump after drag.
import * as THREE from "three";

const _foot = new THREE.Vector3();
const _head = new THREE.Vector3();

export function pointToSegmentDistSq(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return (px - ax) * (px - ax) + (py - ay) * (py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq));
  const cx = ax + vx * t;
  const cy = ay + vy * t;
  return (px - cx) * (px - cx) + (py - cy) * (py - cy);
}

export function hitsFigureTap({ clientX, clientY, rect, camera, pos, figureHeight = 1.78, pointerType = "mouse" }) {
  if (!camera || !rect || rect.width <= 0 || rect.height <= 0) return false;
  _foot.set(pos.x, pos.y + 0.12, pos.z).project(camera);
  _head.set(pos.x, pos.y + figureHeight, pos.z).project(camera);
  if (_foot.z > 1 || _head.z > 1 || _foot.z < -1 || _head.z < -1) return false;
  const fx = rect.left + (_foot.x * 0.5 + 0.5) * rect.width;
  const fy = rect.top + (-_foot.y * 0.5 + 0.5) * rect.height;
  const hx = rect.left + (_head.x * 0.5 + 0.5) * rect.width;
  const hy = rect.top + (-_head.y * 0.5 + 0.5) * rect.height;
  const screenHeight = Math.hypot(hx - fx, hy - fy);
  const minRadius = pointerType === "touch" ? 24 : 16; // >= 48px touch diameter, >= 32px mouse
  const radius = Math.max(minRadius, screenHeight * 0.34);
  return pointToSegmentDistSq(clientX, clientY, fx, fy, hx, hy) <= radius * radius;
}
