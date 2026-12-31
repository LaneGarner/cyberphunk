// Pure world-to-screen projection for action hints anchored beside Dude.
// Keeps hints on screen at viewport edges and avoids covering Dude.

export function projectHintPosition({
  ndcX,
  ndcY,
  ndcZ,
  width,
  height,
  offsetX = 48,
  offsetY = -10,
  margin = 14,
  estWidth = 185,
  estHeight = 44,
}) {
  if (!Number.isFinite(ndcX) || !Number.isFinite(ndcY) || !Number.isFinite(ndcZ) || width <= 0 || height <= 0) {
    return { x: Math.max(margin, width - estWidth - margin), y: Math.max(margin, height - 160), visible: false };
  }
  const visible = ndcZ >= -1 && ndcZ <= 1;
  const sx = (ndcX * 0.5 + 0.5) * width;
  const sy = (-ndcY * 0.5 + 0.5) * height;

  // Prefer right of Dude; flip to left side if placing on right would overflow viewport.
  let x = sx + offsetX;
  if (x + estWidth > width - margin) {
    x = sx - offsetX - estWidth;
  }
  x = Math.max(margin, Math.min(width - estWidth - margin, x));
  const y = Math.max(margin + 56, Math.min(height - estHeight - margin - 64, sy + offsetY - estHeight / 2));
  return { x: Math.round(x), y: Math.round(y), visible };
}
