import * as THREE from "three";
import { FIGURE_WIDTH, CLOSED_GAP, boxGap } from "./aisles.js";
import { siteBox } from "../sites.js";

// Phase 13: shared solid-mesh audit & aisle-width checker.
// Covers both regular Mesh and InstancedMesh instances at walk height.

export function markNonSolid(obj) {
  if (!obj) return obj;
  obj.userData.nonSolid = true;
  return obj;
}

function isMarkedNonSolid(obj) {
  let cur = obj;
  while (cur) {
    if (cur.userData?.nonSolid) return true;
    cur = cur.parent;
  }
  return false;
}

import { OBSTACLE_STEP } from "./collision.js";

export function isBoxCovered(box3, colliders, tol = 0.75) {
  const cx = (box3.min.x + box3.max.x) / 2;
  const cz = (box3.min.z + box3.max.z) / 2;
  const baseY = box3.min.y > 2.2 ? Math.floor(box3.min.y) : 0;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    // Collider must actually block walking at this floor height (not be stepped over).
    if (c.height <= baseY + OBSTACLE_STEP) continue;
    if (c.minY != null && baseY + OBSTACLE_STEP < c.minY) continue;
    if (c.shape === "cylinder") {
      if (Math.hypot(cx - c.x, cz - c.z) <= c.radius + tol) return true;
    } else if (cx >= c.minX - tol && cx <= c.maxX + tol && cz >= c.minZ - tol && cz <= c.maxZ + tol) {
      return true;
    }
  }
  return false;
}

const WALKABLE_OR_DECORATIVE = new Set([
  "vinyl-disc",
  "portal-ring-0",
  "portal-ring-1",
  "portal-ring-2",
  "stage-guitar",
  "stage-drums",
  "stage-keys",
  "stage-bass",
  "parks",
]);

export function auditWorldSolids(root, colliders, { groups = null } = {}) {
  root.updateMatrixWorld(true);
  const box3 = new THREE.Box3();
  const mat4 = new THREE.Matrix4();
  let scanned = 0;
  let instancedGroups = 0;
  const uncovered = [];

  const checkBox = (obj, b) => {
    if (b.max.y <= 0.35 || b.min.y >= 2.0) return;
    if (b.max.x - b.min.x > 50 || b.max.z - b.min.z > 50) return;
    const tag = obj.name || obj.parent?.name || "mesh";
    if (WALKABLE_OR_DECORATIVE.has(tag)) return;
    if (tag.endsWith("-shell-walls")) return;
    if (groups && !groups.has(tag)) return;
    scanned++;
    if (!isBoxCovered(b, colliders)) {
      uncovered.push({
        group: tag,
        cx: Number(((b.min.x + b.max.x) / 2).toFixed(2)),
        cz: Number(((b.min.z + b.max.z) / 2).toFixed(2)),
        maxY: Number(b.max.y.toFixed(2)),
      });
    }
  };

  root.traverse((obj) => {
    if (!obj.isMesh && !obj.isInstancedMesh) return;
    if (isMarkedNonSolid(obj)) return;
    if (obj.isInstancedMesh) {
      instancedGroups++;
      obj.geometry.computeBoundingBox();
      const gBox = obj.geometry.boundingBox;
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, mat4);
        mat4.premultiply(obj.matrixWorld);
        box3.copy(gBox).applyMatrix4(mat4);
        checkBox(obj, box3);
      }
      return;
    }
    box3.setFromObject(obj);
    checkBox(obj, box3);
  });

  return { scanned, instancedGroups, uncovered };
}

export function auditSpaceAisles(spaces, collidersBySpace) {
  const perSpace = {};
  let narrowest = { space: null, gap: Infinity, pillWidths: Infinity };
  for (const s of spaces) {
    const solid = (collidersBySpace[s.slug] ?? []).filter((b) => !b.water && b.shape !== "cylinder");
    // Walk height is measured from the space's own floor (a roof deck sits up high).
    const floor = solid.length ? Math.min(...solid.map((b) => b.minY ?? 0)) : 0;
    const cols = solid
      .filter((b) => b.height - floor > 0.4 && (b.minY ?? 0) - floor < 2.2)
      .map((b) => siteBox(s.site, b));
    let minGap = Infinity;
    for (let i = 0; i < cols.length; i++) {
      for (let j = i + 1; j < cols.length; j++) {
        const g = boxGap(cols[i], cols[j]);
        if (g > CLOSED_GAP && g < minGap) minGap = g;
      }
    }
    if (minGap < Infinity) {
      const pw = minGap / FIGURE_WIDTH;
      perSpace[s.slug] = { gap: Number(minGap.toFixed(3)), pillWidths: Number(pw.toFixed(2)) };
      if (minGap < narrowest.gap) narrowest = { space: s.slug, gap: minGap, pillWidths: pw };
    }
  }
  return { narrowest, perSpace };
}

