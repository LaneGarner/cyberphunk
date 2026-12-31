import * as THREE from "three";

// Upload every texture the scene uses, including maps on materials that are not in view.
export function initSceneTextures(gl, scene) {
  const seen = new Set();
  const upload = (tex) => {
    if (!tex || !tex.isTexture || seen.has(tex)) return;
    seen.add(tex);
    try { gl.initTexture(tex); } catch {}
  };
  scene.traverse((obj) => {
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const mat of mats) {
      for (const key of Object.keys(mat)) upload(mat[key]);
      if (mat.uniforms) {
        for (const u of Object.values(mat.uniforms)) upload(u && u.value);
      }
    }
    if (obj.isInstancedMesh && obj.instanceColor) {
      // instance buffers upload on first draw
    }
  });
  return seen.size;
}

// Compile materials and draw one warm-up frame into an offscreen target,
// so the launch screen stays the dark starless view.
export async function warmRenderer(gl, scene, camera) {
  const prevTarget = gl.getRenderTarget();
  const rt = new THREE.WebGLRenderTarget(8, 8);
  try {
    if (typeof gl.compileAsync === "function") await gl.compileAsync(scene, camera);
    else gl.compile(scene, camera);
  } catch {}
  initSceneTextures(gl, scene);
  try {
    gl.setRenderTarget(rt);
    gl.render(scene, camera);
  } catch {}
  gl.setRenderTarget(prevTarget);
  rt.dispose();
}
