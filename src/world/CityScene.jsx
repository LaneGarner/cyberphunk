import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

import { getCityWorld, disposeObject, buildingAABBs, playerColliders, cameraAABBs, cityWalkBounds, groundHeightAt, computeStageGlow, TONEARM, stepTonearm, SPACE_SITES, spaceLocal, spaceInteriors, spaceCeilings, VINYL_RADIUS, VINYL_TOP, tonearmCapsule } from "./city.js";
import { carryOnPlatform, carryTarget, platformDt, platformVelocity, pushOutOfCapsule } from "./movingPlatform.js";
import { aboveCeiling } from "./collision.js";
import { createOccluderFader, shouldCutawayWall, CAMERA_MARGIN } from "./cameraClearance.js";
import { FOG_DENSITY } from "./cityLayout.js";
import { createQualityScaler } from "./qualityScaler.js";
import { cappedPixelRatio, isCoarsePointer, shadowExtentForDistance } from "./frameBudget.js";
import { stepTrainBoarding, trainStateAt, createSmartTrainScheduler, TRAIN_RIDER_Y } from "./loopTrain.js";
import { CLEAR_WEATHER, WEATHER_REFRESH_MS, fetchLiveWeather, subscribeEnvSettings, weatherVisuals } from "./weather.js";
import { applySkyLights, cloudCoverage, setSrgb } from "./timeOfDay.js";
import { useSkyClock, currentSky } from "./useSkyClock.js";
import { envSignature } from "../skyClock.js";
import { ROOFTOP, STATION, trainZAt, inListeningBooth } from "./spaces.js";
import { createElevatorController } from "./rooftopPool.js";
import { cityRides, riderPose, rideMeshOrigin } from "./rides.js";
import { buildPaddleboardMesh, sharedWaterUniforms } from "./waterway.js";
import { buildScooterMesh, buildEbikeMesh } from "./vehicles.js";
import { createBasketballGame, buildBasketballVisuals } from "./basketball.js";
import { CONTEXT_KEY, CONTEXT_PRIORITY, ESCAPE_PRIORITY } from "./keys.js";
import { createPlayModeController, findNearbyStage } from "../audio/playMode.js";
import { createSpaceInteractions, leaveAreaActivities , isNearInteractionSpot } from "./spaceInteractions.js";
import { triggerPlayDown, triggerPlayUp, releaseAllPlayNotes, setDroneEnvironment, setRecordShopTrack, getMixBands } from "../audio/engine.js";
import { createClubLights } from "./clubLights.js";
import { setPlayKeyIntercept, resetInput, registerEscape, registerContextAction } from "./input.js";
import { PlayerFigure } from "./PlayerFigure.jsx";
import { buildStarGlobe } from "./starGlobe.js";
import { detectHiddenRoom } from "./hiddenRooms.js";
import { warmupSceneGPU } from "./preload.js";
import { updateInteriorProximityLOD } from "./scaleFoundation.js";
import { projectHintPosition } from "./actionHint.js";
import { usePlayerRig } from "./rig.js";
import { placeEntryDistance, placeStartView } from "./placeView.js";
import { input, worldState } from "./input.js";
import { prefersFollowCamera, prefersFirstPerson } from "./view.js";
import { intro } from "./intro.js";
import { turntable, vinylPortal, originMonument, spaces, palette, stages, stageBand, playerConfig, cameraConfig } from "../config.js";
import { siteToWorld, siteYaw } from "../sites.js";
import { placeAt, createPlaceTracker, isInside, capPlacesAtCeilings, streetExitFor } from "../places.js";
import { smoothstep } from "../mix.js";
import { listener, loadDestinationAudio } from "../audio/engine.js";

const noRaycast = () => null;
const heading = new THREE.Vector3();

function figureCam(angle) {
  const p = [0, 23];
  return {
    player: p,
    facing: 0,
    cam: { pos: [p[0] + Math.sin(angle) * 4.6, 2.3, p[1] + Math.cos(angle) * 4.6], target: [p[0], 1.05, p[1]], fov: 36 },
  };
}

// Space shots are framed in each space's design coordinates and moved with its building.
function placedShot(slug, { player, facing, cam }) {
  const site = SPACE_SITES[slug];
  const at = (x, y, z) => {
    const [wx, wz] = siteToWorld(site, x, z);
    return [wx, y, wz];
  };
  return {
    player: siteToWorld(site, player[0], player[1]),
    facing: siteYaw(site, facing),
    cam: { pos: at(...cam.pos), target: at(...cam.target), fov: cam.fov },
  };
}

// Deterministic views for automated visual checks (?shot=...).
export const CITY_SHOTS = {
  wide: { player: [0, 11.5], facing: Math.PI, dist: 82, yaw: 0.1, pitch: 0.4 },
  city: { player: [0, 11.5], cam: { pos: [0, 16, 48], target: [0, 20, -48], fov: 48 } },
  rooftop: placedShot("rooftop", { player: [27, 22], facing: 2.4, cam: { pos: [10, 17, 42], target: [28, 4.5, 22], fov: 44 } }),
  pizzeria: placedShot("pizzeria", { player: [-28, 10], facing: Math.PI, cam: { pos: [-28, 12, 3], target: [-28, 1.2, 16], fov: 52 } }),
  "coffee-shop": placedShot("coffee-shop", { player: [63, 10.5], facing: Math.PI, cam: { pos: [61, 10.5, 6], target: [61, 1.2, 16], fov: 50 } }),
  gym: placedShot("gym", { player: [73, 86], facing: Math.PI, cam: { pos: [73, 12, 95], target: [73, 1.2, 82], fov: 52 } }),
  library: placedShot("library", { player: [-35, -114.5], facing: Math.PI / 2, cam: { pos: [-43, 12, -114.5], target: [-18, 1.6, -114.5], fov: 52 } }),
  "juice-bar": placedShot("juice-bar", { player: [-58.5, 61], facing: -Math.PI / 2, cam: { pos: [-51, 8, 61], target: [-62, 1.4, 61], fov: 50 } }),
  "farmers-market": placedShot("farmers-market", { player: [24, 114], facing: 0, cam: { pos: [24, 14, 102], target: [24, 1.4, 126], fov: 52 } }),
  "vegetable-garden": placedShot("vegetable-garden", { player: [-33.5, 63.75], facing: -Math.PI / 2, cam: { pos: [-22, 11, 64], target: [-34, 1.0, 64], fov: 50 } }),
  "rooftop-pool": placedShot("rooftop-pool", { player: [76, -120.8], facing: Math.PI, cam: { pos: [76, 14, -110], target: [76, 7.5, -127], fov: 52 } }),
  "the-boardwalk": placedShot("the-boardwalk", { player: [-60, 133], facing: Math.PI / 2, cam: { pos: [-70, 10, 124], target: [-45, 1.0, 136], fov: 52 } }),
  greenbelt: placedShot("greenbelt", { player: [-110, 70], facing: 0, cam: { pos: [-104, 12, 60], target: [-122, 1.2, 90], fov: 52 } }),
  "record-shop": placedShot("record-shop", { player: [26, -19.5], facing: Math.PI, cam: { pos: [26, 13, -8], target: [26, 0.5, -25], fov: 50 } }),
  turntable: { player: [13.5, -10.5], facing: 2.2, cam: { pos: [9, 6.5, -3.5], target: [17, 1.2, -13], fov: 44 } },
  guitar: { player: [33, 30], facing: Math.PI, cam: { pos: [24, 9, 36], target: [25.4, 3, 20.8], fov: 42 } },
  amps: { player: [35, 30], facing: Math.PI, cam: { pos: [26, 8, 31], target: [26, 4, 15], fov: 46 } },
  drums: { player: [-17, 31], facing: Math.PI, cam: { pos: [-24, 7, 34], target: [-26, 2, 22], fov: 44 } },
  keys: { player: [-15, -14], facing: Math.PI, cam: { pos: [-19, 10, -2], target: [-24.5, 2.5, -23], fov: 44 } },
  bass: { player: [33, -12], facing: Math.PI, cam: { pos: [24, 9, -6], target: [25.6, 3, -21], fov: 42 } },
  "underground-club": placedShot("underground-club", { player: [-52, -47], facing: Math.PI, cam: { pos: [-52, 15.5, -33.5], target: [-52, 0.4, -50.5], fov: 52 } }),
  "elevated-train-platform": placedShot("elevated-train-platform", { player: [56, -4], facing: Math.PI / 2, cam: { pos: [33, 17, -27], target: [56, 4.5, -1], fov: 46 } }),
  "pier-lighthouse": placedShot("pier-lighthouse", { player: [-24, 44], facing: 0, cam: { pos: [-24, 7, 34.2], target: [-24, 6, 58], fov: 56 } }),
  "music-store": placedShot("music-store", { player: [52, -48], facing: Math.PI, cam: { pos: [52, 14.5, -32.5], target: [52, 0.4, -50.5], fov: 52 } }),
  "stages-top": { player: [0, 11.5], facing: Math.PI, cam: { pos: [0, 88, 0.01], target: [0, 0, 0], fov: 52 } },
  "stages-eye": { player: [0, 8], facing: 0, cam: { pos: [0, 5.2, 6], target: [16, 2.5, -14], fov: 56 } },
  "park-west": { player: [-24, 68], facing: 0, cam: { pos: [-34, 14, 58], target: [-19.5, 1.5, 74], fov: 52 } },
  "fountain-guitar": { player: [-63, 130], facing: Math.PI, cam: { pos: [-55, 7, 134], target: [-63, 1.8, 118], fov: 50 } },
  court: { player: [-16, -120], facing: Math.PI, cam: { pos: [-8, 11, -110], target: [-20, 1.8, -127], fov: 50 } },
  backstage: { player: [0, -57.6], facing: Math.PI, cam: { pos: [0, 12, -50], target: [0, 1.8, -80], fov: 54 } },
  creek: { player: [-128, 70], facing: -Math.PI / 2, cam: { pos: [-120, 12, 80], target: [-136, 0.8, 62], fov: 52 } },
  paddleboard: { player: [-100, 136.6], facing: 0, cam: { pos: [-92, 9, 130], target: [-100, 0.8, 142], fov: 50 } },
  scooter: { player: [133, -92.4], facing: Math.PI / 2, cam: { pos: [127, 5, -88], target: [137.4, 1.0, -92.4], fov: 46 } },
  ebike: { player: [-92.4, 85], facing: 0, cam: { pos: [-86, 5, 82], target: [-92.4, 1.0, 89.4], fov: 46 } },
  elevator: { player: [72.5, -125], facing: -Math.PI / 2, cam: { pos: [77, 5, -121], target: [68.8, 2.2, -125], fov: 50 } },
  "train-street": { player: [50, 60], facing: Math.PI / 2, cam: { pos: [45, 6, 68], target: [55.5, 5, 46], fov: 52 } },
  "train-aboard": { player: [100, -13.95], facing: -Math.PI / 2, cam: { pos: [112, 9.8, -13.95], target: [86, 5.5, -13.95], fov: 58 } },
  "figure-front": figureCam(0),
  "figure-side": figureCam(Math.PI / 2),
  "figure-threequarter": figureCam(Math.PI / 4),
  "figure-back": figureCam(Math.PI),
};

// Shots that show a space from above hide its roof.
const SHOT_SPACE = {};

// Environment map kit: a small gradient sky + four light panels rendered through one
// PMREM generator. Re-rendering reuses the scene and materials and disposes the old target.
const ENV_PANELS = [
  { color: "#ffc58a", pos: [-34, 8, -22], size: 22, strength: 4.2, sun: true },
  { color: palette.terracotta, pos: [30, 10, 14], size: 16, strength: 1.6 },
  { color: palette.seafoam, pos: [14, 12, -32], size: 14, strength: 1.0 },
  { color: palette.duskPlum, pos: [-10, 30, 26], size: 16, strength: 1.2 },
];

function createEnvKit(gl) {
  const pmrem = new THREE.PMREMGenerator(gl);
  const envScene = new THREE.Scene();
  const u = {
    uLow: { value: new THREE.Color() },
    uHor: { value: new THREE.Color() },
    uMid: { value: new THREE.Color() },
    uTop: { value: new THREE.Color() },
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: u,
    vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: `
      uniform vec3 uLow;
      uniform vec3 uHor;
      uniform vec3 uMid;
      uniform vec3 uTop;
      varying vec3 vP;
      void main() {
        float h = normalize(vP).y;
        vec3 c = mix(uLow, uHor, smoothstep(-0.35, 0.05, h));
        c = mix(c, uMid, smoothstep(0.05, 0.38, h));
        c = mix(c, uTop, smoothstep(0.38, 0.9, h));
        gl_FragColor = vec4(c, 1.0);
      }
    `,
  });
  const sphereGeo = new THREE.SphereGeometry(50, 32, 16);
  envScene.add(new THREE.Mesh(sphereGeo, skyMat));
  const panelGeo = new THREE.PlaneGeometry(1, 1);
  const panels = ENV_PANELS.map((p) => {
    const mesh = new THREE.Mesh(panelGeo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    mesh.scale.setScalar(p.size);
    envScene.add(mesh);
    return { ...p, mesh };
  });
  const place = (panel, pos) => {
    panel.mesh.position.set(pos[0], pos[1], pos[2]);
    panel.mesh.lookAt(0, 0, 0);
  };
  const tmp = new THREE.Color();
  let rt = null;

  return {
    /** Renders the env map for a sky state (or the original golden-hour look) and returns it. */
    render(sky) {
      if (!sky) {
        // Unchanged golden-hour environment for realms that pass no sky.
        u.uLow.value.setRGB(0.1, 0.06, 0.07);
        u.uHor.value.setRGB(0.95, 0.58, 0.32);
        u.uMid.value.setRGB(0.55, 0.32, 0.36);
        u.uTop.value.setRGB(0.14, 0.1, 0.16);
        for (const p of panels) {
          p.mesh.material.color.set(p.color).multiplyScalar(p.strength);
          place(p, p.pos);
        }
      } else {
        setSrgb(u.uLow.value, sky.fog).multiplyScalar(0.6);
        setSrgb(u.uHor.value, sky.horizon);
        setSrgb(u.uMid.value, sky.mid);
        setSrgb(u.uTop.value, sky.zenith);
        for (const p of panels) {
          if (p.sun) {
            setSrgb(p.mesh.material.color, sky.sun).multiplyScalar(0.6 + 1.2 * sky.sunIntensity);
            const d = sky.lightDir;
            const flat = Math.hypot(d[0], d[2]) || 1;
            const y = Math.max(0.15, Math.min(0.75, d[1]));
            const k = Math.sqrt(1 - y * y) / flat;
            place(p, [d[0] * k * 40, y * 40, d[2] * k * 40]);
          } else {
            p.mesh.material.color.copy(tmp.set(p.color)).multiplyScalar(p.strength * sky.env);
            place(p, p.pos);
          }
        }
      }
      const next = pmrem.fromScene(envScene, 0.05);
      rt?.dispose();
      rt = next;
      return rt.texture;
    },
    dispose() {
      rt?.dispose();
      rt = null;
      pmrem.dispose();
      sphereGeo.dispose();
      skyMat.dispose();
      panelGeo.dispose();
      panels.forEach((p) => p.mesh.material.dispose());
    },
  };
}

const orbitDir = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];

const fadeScratch = { m: new THREE.Matrix4(), zero: new THREE.Matrix4().makeScale(0, 0, 0), c: new THREE.Color() };

// Shows a fader item at its opacity. Plain meshes swap to a transparent clone of their
// material while faded; one instance of an instanced mesh is hidden and drawn by a
// temporary fading copy, so its neighbours stay solid.
function applyOccluderFade(item) {
  const m = item.mesh;
  if (item.instance == null) {
    if (item.opacity < 1) {
      if (!m.userData._origMat) {
        m.userData._origMat = m.material;
        m.userData._fadeMat = Array.isArray(m.material) ? m.material.map((mm) => mm.clone()) : m.material.clone();
      }
      m.material = m.userData._fadeMat;
      for (const mm of Array.isArray(m.material) ? m.material : [m.material]) {
        mm.transparent = true;
        mm.depthWrite = false;
        mm.opacity = item.opacity * (mm.userData._baseOpacity ?? (mm.userData._baseOpacity = mm.opacity));
      }
    } else if (m.userData._origMat) {
      m.material = m.userData._origMat;
    }
    return;
  }
  if (item.opacity < 1) {
    if (!item.proxy) {
      const src = Array.isArray(m.material) ? m.material[0] : m.material;
      const mat = src.clone();
      if (m.instanceColor && mat.color) mat.color.multiply(fadeScratch.c.fromBufferAttribute(m.instanceColor, item.instance));
      mat.transparent = true;
      mat.depthWrite = false;
      item.baseOpacity = src.opacity;
      m.getMatrixAt(item.instance, fadeScratch.m);
      item.savedMatrix = fadeScratch.m.clone();
      const proxy = new THREE.Mesh(m.geometry, mat);
      proxy.matrixAutoUpdate = false;
      proxy.matrix.multiplyMatrices(m.matrix, item.savedMatrix);
      proxy.raycast = () => null;
      proxy.castShadow = m.castShadow;
      proxy.receiveShadow = m.receiveShadow;
      m.parent?.add(proxy);
      proxy.updateMatrixWorld(true);
      m.setMatrixAt(item.instance, fadeScratch.zero);
      m.instanceMatrix.needsUpdate = true;
      item.proxy = proxy;
    }
    item.proxy.material.opacity = item.opacity * item.baseOpacity;
  } else if (item.proxy) {
    m.setMatrixAt(item.instance, item.savedMatrix);
    m.instanceMatrix.needsUpdate = true;
    item.proxy.removeFromParent();
    item.proxy.material.dispose();
    item.proxy = null;
  }
}

// Warm environment so glass towers and clearcoat finishes pick up sky reflections. With a
// `sky` (skyClock state) it follows the time of day, re-rendering only when envSignature
// changes; without one it is the original golden-hour environment.
export function SunsetEnv({ intensity = 1, sky = null }) {
  const { gl, scene } = useThree();
  const kit = useRef(null);
  useEffect(() => {
    const k = createEnvKit(gl);
    kit.current = k;
    return () => {
      scene.environment = null;
      k.dispose();
      if (kit.current === k) kit.current = null;
    };
  }, [gl, scene]);

  const signature = sky ? envSignature(sky) : "golden-hour";
  useEffect(() => {
    const k = kit.current;
    if (!k) return;
    scene.environment = k.render(sky);
    scene.environmentIntensity = intensity * (sky ? sky.env : 1);
    // `sky` only matters through its signature.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, intensity, signature]);
  return null;
}

export function BloomPost({ strength = 0.34, radius = 0.5, threshold = 0.95, enabledRef = null, activeRef = null }) {
  const { gl, scene, camera, size } = useThree();
  const passes = useMemo(() => {
    const composer = new EffectComposer(gl);
    const render = new RenderPass(scene, camera);
    const bloom = new UnrealBloomPass(new THREE.Vector2(size.width, size.height), strength, radius, threshold);
    const output = new OutputPass();
    composer.addPass(render);
    composer.addPass(bloom);
    composer.addPass(output);
    return { composer, render, bloom, output };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera]);

  useEffect(
    () => () => {
      passes.render.dispose?.();
      passes.bloom.dispose();
      passes.output.dispose();
      passes.composer.dispose();
    },
    [passes]
  );
  useEffect(() => {
    passes.composer.setSize(size.width, size.height);
  }, [passes, size]);
  // Warm bloom shaders offscreen while the launch screen is still up.
  useEffect(() => {
    let cancelled = false;
    const warm = () => {
      if (cancelled || intro.phase !== "pre") return;
      const prev = gl.getRenderTarget();
      const rt = new THREE.WebGLRenderTarget(8, 8);
      try {
        passes.composer.renderToScreen = false;
        gl.setRenderTarget(rt);
        passes.composer.render();
      } catch {}
      passes.composer.renderToScreen = true;
      gl.setRenderTarget(prev);
      rt.dispose();
    };
    const id = window.requestIdleCallback ? window.requestIdleCallback(warm, { timeout: 600 }) : setTimeout(warm, 120);
    return () => {
      cancelled = true;
      if (window.cancelIdleCallback) window.cancelIdleCallback(id);
      else clearTimeout(id);
    };
  }, [gl, passes]);
  // Before Launch only the intro star field is drawn (IntroSky); the city stays hidden.
  useFrame(() => {
    if (intro.phase === "pre") return;
    if (activeRef && !activeRef.current) {
      // This callback disables R3F's automatic render, so draw the other realm here.
      gl.render(scene, camera);
      return;
    }
    if (enabledRef && !enabledRef.current) {
      gl.render(scene, camera);
      return;
    }
    passes.composer.render();
  }, 1);
  return null;
}

const VINYL_PLATFORM = { x: 0, y: VINYL_TOP, z: 0, radius: VINYL_RADIUS };
// Places end at their ceilings: flying out through a roof (or standing on it) is outside.
const TRACKED_PLACES = capPlacesAtCeilings(spaces, spaceCeilings);
const FIGURE_RADIUS = playerConfig.radius * playerConfig.scale * 0.7;
const FIGURE_HEIGHT = 1.45;
const DECK_VIEW = { minX: STATION.deck.minX - 0.3, maxX: STATION.deck.maxX + 0.3, minZ: STATION.deck.minZ - 0.3, maxZ: STATION.deck.maxZ + 0.3 };

function approach(current, target, rate, dt) {
  return current + (target - current) * Math.min(1, dt * rate);
}

const _sunDir = new THREE.Vector3();
const _hintVec = new THREE.Vector3();


// Tiny props cast shadows that are not visible, but they still cost a shadow draw.
// Keep shadows on anything large enough to read on the ground.
function limitSmallShadowCasters(root, minRadius = 0.35) {
  const sphere = new THREE.Sphere();
  let kept = 0;
  let dropped = 0;
  root.traverse((obj) => {
    if (!obj.castShadow || !(obj.isMesh || obj.isInstancedMesh)) return;
    const geo = obj.geometry;
    if (!geo) return;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    if (!geo.boundingSphere) return;
    sphere.copy(geo.boundingSphere).applyMatrix4(obj.matrixWorld);
    let radius = sphere.radius;
    if (obj.isInstancedMesh && obj.instanceMatrix) {
      const m = new THREE.Matrix4();
      const inst = new THREE.Sphere();
      let maxR = 0;
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, m);
        inst.copy(geo.boundingSphere).applyMatrix4(m).applyMatrix4(obj.matrixWorld);
        if (inst.radius > maxR) maxR = inst.radius;
      }
      radius = maxR || radius;
    }
    if (radius < minRadius) {
      obj.castShadow = false;
      dropped++;
    } else kept++;
  });
  return { kept, dropped };
}

export default function CityScene({ reducedMotion, paused, active = true, spawn, shot, onTogglePlayback, onEngageRecord, onNeedleContact, onEnterRealm, onPlaceChange, onRidePrompt, onBallState, onPlayState, onPlayPrompt, onHoldingRecord, onOpenCredits, hintAnchorRef, onReady, rigRef }) {
  const world = useMemo(() => getCityWorld(), []);
  const starGlobe = useMemo(() => buildStarGlobe(), []);
  useEffect(() => () => starGlobe.dispose(), [starGlobe]);
  const qualityScaler = useMemo(() => createQualityScaler(), []);
  const bloomEnabledRef = useRef(true)
  const activeRef = useRef(active);
  activeRef.current = active;
  const weatherRef = useRef(weatherVisuals(CLEAR_WEATHER));
  const trainRidingRef = useRef(false);
  const trainClockRef = useRef(0);
  const trainScheduler = useMemo(() => createSmartTrainScheduler(), []);
  const trainAudioStationRef = useRef(null);
  const lightningRef = useRef(0);
  useEffect(() => {
    let alive = true;
    const load = () => {
      if (intro.phase !== "done") return;
      fetchLiveWeather({ search: window.location.search }).then((w) => { if (alive) weatherRef.current = weatherVisuals(w); });
    };
    load();
    const wait = setInterval(() => {
      if (intro.phase === "done") {
        clearInterval(wait);
        load();
      }
    }, 250);
    const off = subscribeEnvSettings(load);
    const id = setInterval(load, WEATHER_REFRESH_MS);
    return () => { alive = false; off(); clearInterval(id); clearInterval(wait); };
  }, []);
  const precip = useMemo(() => {
    const N = 720;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 90;
      pos[i * 3 + 1] = Math.random() * 28;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: "#cfe6f8", size: 0.24, transparent: true, opacity: 0, depthWrite: false });
    const pts = new THREE.Points(geo, mat);
    pts.name = "weather-precip";
    pts.frustumCulled = false;
    return { pts, geo, mat, pos, N };
  }, []);
  useEffect(() => () => { precip.geo.dispose(); precip.mat.dispose(); }, [precip]);
  useEffect(() => {
    onReady?.();
  }, [world, onReady]);
  const elevator = useMemo(() => createElevatorController(), []);
  const rideMeshes = useMemo(() => {
    const grp = new THREE.Group();
    grp.name = "city-rides";
    const byId = new Map();
    for (const v of cityRides.vehicles) {
      const mesh = v.kind === "scooter" ? buildScooterMesh() : v.kind === "ebike" ? buildEbikeMesh() : buildPaddleboardMesh();
      const [mx, mz] = rideMeshOrigin(v.kind, v.x, v.z, v.yaw);
      mesh.position.set(mx, riderPose(v.kind, 0).meshY, mz);
      mesh.rotation.y = v.yaw;
      grp.add(mesh);
      byId.set(v.id, mesh);
    }
    return { group: grp, byId };
  }, []);
  const lastPromptRef = useRef(null);
  const bball = useMemo(() => createBasketballGame(), []);
  const bballVis = useMemo(() => buildBasketballVisuals(), []);
  const lastBallHeldRef = useRef(false);
  const lastPlayPromptRef = useRef(null);
  const autopilotRef = useRef(null);
  const skyProjVec = useMemo(() => new THREE.Vector3(), []);
  const skyTimerRef = useRef(0);
  const cullTimerRef = useRef(0);
  const spaceInteriorsRef = useRef(null);
  const playMode = useMemo(() => createPlayModeController({ onTrigger: (id, pad) => triggerPlayDown(id, pad), onRelease: (id, pad) => triggerPlayUp(id, pad), onReleaseAll: () => releaseAllPlayNotes(), onStateChange: (st) => onPlayState?.(st) }), []);
  const spaceInteractions = useMemo(() => createSpaceInteractions(), []);
  const fadeElRef = useRef(null);
  useEffect(() => {
    const el = document.createElement("div");
    el.setAttribute("aria-hidden", "true");
    Object.assign(el.style, {
      position: "fixed", inset: "0", background: "#09070d",
      opacity: "0", pointerEvents: "none", zIndex: "40",
    });
    document.body.appendChild(el);
    fadeElRef.current = el;
    return () => { el.remove(); fadeElRef.current = null; };
  }, []);
  useEffect(() => {
    world.root.updateMatrixWorld(true);
    limitSmallShadowCasters(world.root);
    // Do not dispose the city when leaving for the hidden world or origin room.
    return undefined;
  }, [world]);

  // Time-of-day sky from the visitor's clock (?time=HH:MM pins it for testing). Lights,
  // fog, sky and night glow update in place about once a minute; the env map re-renders
  // only when its signature changes.
  const fogRef = useRef();
  const hemiRef = useRef();
  const sunRef = useRef();
  const fillRef = useRef();
  const accentRef = useRef();
  const [initialSky] = useState(currentSky);
  const [envSky, setEnvSky] = useState(initialSky);
  const envSig = useRef(envSignature(initialSky));
  const skyStateRef = useRef(initialSky);
  const applySky = useCallback(
    (sky) => {
      skyStateRef.current = sky;
      world.setTimeOfDay(sky);
      applySkyLights(
        {
          fog: fogRef.current,
          hemi: hemiRef.current,
          sun: sunRef.current,
          fills: [
            { light: fillRef.current, base: 50 },
            { light: accentRef.current, base: 30 },
          ],
        },
        sky,
      );
      const sig = envSignature(sky);
      if (sig !== envSig.current) {
        envSig.current = sig;
        setEnvSky(sky);
      }
    },
    [world],
  );
  useSkyClock(applySky);
  const initialFog = useMemo(() => setSrgb(new THREE.Color(), initialSky.fog), [initialSky]);

  const clubLightState = useMemo(() => createClubLights(), []);
  const anim = useRef({
    spin: paused ? 0 : turntable.playingSpin,
    yaw: paused ? TONEARM.restingYaw : TONEARM.playingYaw,
    lift: paused ? TONEARM.restingLift : TONEARM.playingLift,
    switchDwell: 0,
    switchArmed: true,
    portalDwell: 0,
    originDwell: 0,
    place: undefined,
    time: 0,
  });

  const handlers = useRef({ onTogglePlayback, onEngageRecord, onNeedleContact, onEnterRealm, onPlaceChange });
  handlers.current = { onTogglePlayback, onEngageRecord, onNeedleContact, onEnterRealm, onPlaceChange };

  const onTap = useMemo(() => {
    const hits = [];
    return (raycaster) => {
      hits.length = 0;
      raycaster.intersectObjects(world.turntableTargets, true, hits);
      if (hits.length) {
        handlers.current.onTogglePlayback();
        return true;
      }
      raycaster.intersectObject(world.originMonument, true, hits);
      if (hits.length) {
        handlers.current.onEnterRealm("origin");
        return true;
      }
      return false;
    };
  }, [world]);

  // A stacked place (the pizzeria under the rooftop) spawns on its own level.
  const spawnFromY = spawn.level != null ? spawn.level + 1 : Infinity;
  const spawnY = useMemo(() => groundHeightAt(spawn.position[0], spawn.position[1], spawnFromY), [spawn.position, spawnFromY]);
  const initialPlace = useMemo(() => placeAt(spawn.position[0], spawn.position[1], spaces, spawnY), [spawn.position, spawnY]);

  // The one stable place (doorway hysteresis + cooldown). Roofs, the ?place= URL, camera
  // memory / room-entry zoom and the space audio all follow it.
  const placeTracker = useMemo(() => {
    const t = createPlaceTracker(TRACKED_PLACES);
    t.sync(spawn.position[0], spawn.position[1], -Infinity, spawnY);
    return t;
    // A new spawn remounts the scene; teleports go through syncPlace.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ground lookups know the player's current level (street vs. elevated deck).
  // While teleporting (or before the rig exists) the upper level wins.
  const level = useRef(spawn.level != null ? { groundY: spawnFromY } : null);
  const groundAt = useMemo(() => (x, z) => {
    const fy = level.current ? level.current.groundY : Infinity;
    const hrY = world.hiddenRooms?.groundHeightAt(x, z, fy);
    if (hrY != null) return hrY;
    return groundHeightAt(x, z, fy);
  }, [world]);

  // A ?place= deep link spawns at the space's own spawn and starts the camera inside.
  const startView = useMemo(() => {
    const space = initialPlace ? spaces.find((sp) => sp.slug === initialPlace) : null;
    return space?.spawn === spawn.position ? placeStartView(space.slug) : spawn;
  }, [initialPlace, spawn]);

  // Track indoor wall boxes currently cut away so the spring-arm doesn't pop on them.
  const cutawaySlugsRef = useRef(new Set());
  const ignoreCameraBox = useCallback((b) => {
    const slugs = cutawaySlugsRef.current;
    if (!slugs.size) return false;
    for (const slug of slugs) {
      const interior = spaceInteriors[slug];
      if (!interior) continue;
      // Only ignore perimeter walls belonging to the active cut-away room.
      if (b.maxX >= interior.minX - 1.2 && b.minX <= interior.maxX + 1.2 && b.maxZ >= interior.minZ - 1.2 && b.minZ <= interior.maxZ + 1.2) {
        return true;
      }
    }
    return false;
  }, []);

  // Everything that can block the view of the figure (trees, lamps, signs, awnings, props),
  // indexed once per built world. Ground, floors, roofs and room shells are left out.
  const occluderFader = useMemo(() => {
    const entries = [];
    const tmpBox = new THREE.Box3();
    const instM = new THREE.Matrix4();
    const worldM = new THREE.Matrix4();
    const roofObjs = new Set();
    for (const r of world.roofs) for (const o of r.objects) roofObjs.add(o);
    const excludedUnder = (obj) => {
      for (let cur = obj; cur && cur !== world.root; cur = cur.parent) {
        if (cur === world.skyRig || roofObjs.has(cur) || cur.userData?.noFade) return true;
        if (typeof cur.name === "string" && cur.name.endsWith("-shell-walls")) return true;
      }
      return false;
    };
    const toBox = (b) => ({ minX: b.min.x, maxX: b.max.x, minY: b.min.y, height: b.max.y, minZ: b.min.z, maxZ: b.max.z });
    world.root.updateMatrixWorld(true);
    world.root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const excluded = excludedUnder(obj);
      if (obj.isInstancedMesh) {
        if (excluded || obj.count > 4000) return;
        if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
        for (let i = 0; i < obj.count; i++) {
          obj.getMatrixAt(i, instM);
          tmpBox.copy(obj.geometry.boundingBox).applyMatrix4(worldM.multiplyMatrices(obj.matrixWorld, instM));
          if (!tmpBox.isEmpty()) entries.push({ mesh: obj, instance: i, name: obj.name, box: toBox(tmpBox) });
        }
        return;
      }
      tmpBox.setFromObject(obj);
      if (!tmpBox.isEmpty()) entries.push({ mesh: obj, instance: null, name: obj.name, box: toBox(tmpBox), excluded });
    });
    return createOccluderFader(entries);
  }, [world]);

  // Index indoor shell wall groups so tight rooms can cut away their near wall instead of clipping.
  const shellWallGroups = useMemo(() => {
    const map = new Map();
    const tmpBox = new THREE.Box3();
    world.root.updateMatrixWorld(true);
    world.root.traverse((obj) => {
      if (typeof obj.name === "string" && obj.name.endsWith("-shell-walls")) {
        const slug = obj.name.slice(0, -"-shell-walls".length);
        tmpBox.setFromObject(obj);
        if (!tmpBox.isEmpty()) {
          map.set(slug, {
            group: obj,
            box: { minX: tmpBox.min.x, maxX: tmpBox.max.x, minY: tmpBox.min.y, height: tmpBox.max.y, minZ: tmpBox.min.z, maxZ: tmpBox.max.z },
          });
        }
      }
    });
    return map;
  }, [world]);

  const loadTeleportAudio = useCallback((x, z) => {
    loadDestinationAudio({ x, z });
  }, []);
  const rig = usePlayerRig({
    memoryKey: initialPlace || "city",
    ignoreCameraBox,
    onTeleport: loadTeleportAudio,
    active,
    rides: cityRides,
    start: spawn.position,
    // Deep links and landmark links land facing in from the entrance.
    startFacing: spawn.facing ?? spaces.find((sp) => sp.slug === initialPlace && sp.spawn === spawn.position)?.facing ?? Math.PI,
    startDistance: startView.dist,
    startYaw: startView.yaw,
    startPitch: startView.pitch,
    // A fresh Launch lands on the close view, whatever this session last saved for the city.
    ignoreSavedView: Boolean(spawn.fresh),
    groundAt,
    colliders: playerColliders,
    cameraColliders: cameraAABBs,
    bounds: cityWalkBounds,
    reducedMotion,
    onTap,
  });


  const toggleRide = useCallback(() => {
    if (playMode.isActive()) return;
    const p = rig.state.pos;
    // Item 63: Smooth autopilot flight to sky-marker target (canceled immediately by movement or Esc)
    const ap = autopilotRef.current;
    if (ap) {
      const moved = input.forward || input.backward || input.left || input.right || input.jump;
      if (moved) {
        autopilotRef.current = null;
      } else {
        const dx = ap.x - p.x;
        const dz = ap.z - p.z;
        const dist = Math.hypot(dx, dz);
        const targetY = dist > 6 ? Math.max(ap.y + 4, p.y - dt * 12) : ap.y;
        const step = Math.min(dist, dt * 36);
        if (dist > 0.6) {
          p.x += (dx / dist) * step;
          p.z += (dz / dist) * step;
          p.y += (targetY - p.y) * Math.min(1, dt * 5);
          rig.state.facing = Math.atan2(dx, dz);
          rig.state.jump.air = p.y > ap.y + 0.15;
          rig.state.jump.vy = 0;
        } else {
          p.x = ap.x;
          p.z = ap.z;
          p.y = ap.y;
          rig.state.facing = ap.facing;
          rig.state.jump.air = false;
          rig.state.jump.vy = 0;
          autopilotRef.current = null;
        }
      }
    }
    cullTimerRef.current += dt;
    if (cullTimerRef.current >= 0.25) {
      cullTimerRef.current = 0;
      if (!spaceInteriorsRef.current) {
        const list = [];
        (scene).traverse((obj) => {
          if (obj.name && obj.name.startsWith("space-")) {
            const slug = obj.name.slice(6);
            const sp = spaces.find((s) => s.slug === slug && !s.outdoor);
            if (sp) list.push({ obj, slug, cx: sp.center[0], cz: sp.center[1] });
          }
        });
        spaceInteriorsRef.current = list;
      }
      for (const item of spaceInteriorsRef.current) {
        const dx = p.x - item.cx;
        const dz = p.z - item.cz;
        item.obj.visible = !shouldCullInterior(dx * dx + dz * dz, anim.current.place, item.slug);
      }
    }
    skyTimerRef.current += dt;
    if (skyTimerRef.current >= 0.1) {
      skyTimerRef.current = 0;
      if (p.y >= SKY_MARKER_ALTITUDE && active) {
        const out = [];
        for (const s of spaces) {
          const [ex, ez] = s.entrance;
          const sy = (s.bounds?.minY ?? 0) + 2.5;
          skyProjVec.set(ex, sy, ez).project(camera);
          if (skyProjVec.z >= -1 && skyProjVec.z <= 1) {
            const sx = (skyProjVec.x * 0.5 + 0.5) * 100;
            const syPct = (-skyProjVec.y * 0.5 + 0.5) * 100;
            if (sx >= 6 && sx <= 94 && syPct >= 8 && syPct <= 90) {
              out.push({
                id: s.slug,
                name: (s.name || s.slug).toLowerCase(),
                x: Number(sx.toFixed(1)),
                y: Number(syPct.toFixed(1)),
                landing: { x: ex, y: s.bounds?.minY ?? 0, z: ez, facing: Math.atan2(s.center[0] - ex, s.center[1] - ez) },
              });
            }
          }
        }
        window.__cyberphunkSkyMarkers = out;
      } else if (window.__cyberphunkSkyMarkers?.length) {
        window.__cyberphunkSkyMarkers = [];
      }
    }
    // Check elevated loop train boarding/alighting first (at stations when stopped)
    const tr = trainStateAt(trainClockRef.current);
    const tRes = stepTrainBoarding({ riding: trainRidingRef.current, wantToggle: true, pos: p, train: tr });
    if (tRes.changed || trainRidingRef.current) {
      trainRidingRef.current = tRes.riding;
      if (tRes.alightPos) rig.api.teleport(tRes.alightPos[0], tRes.alightPos[1], groundHeightAt(tRes.alightPos[0], tRes.alightPos[1], 0));
      return;
    }
    const res = cityRides.toggle(p.x, p.z, rig.state.facing);
    if (!res) return;
    if (res.action === "mount") {
      const spec = cityRides.activeSpec;
      rig.api.teleport(res.pos[0], res.pos[1], spec?.waterOnly ? spec.deckY : undefined);
    } else {
      rig.api.teleport(res.pos[0], res.pos[1], groundHeightAt(res.pos[0], res.pos[1], 0));
    }
  }, [rig, playMode]);
  useEffect(() => {
    window.__cyberphunkToggleRide = toggleRide;
    const canToggleRide = () => {
      if (playMode.isActive()) return false;
      const p = rig.state.pos;
      if (trainRidingRef.current) return true;
      if (stepTrainBoarding({ riding: false, wantToggle: true, pos: p, train: trainStateAt(trainClockRef.current) }).changed) return true;
      return Boolean(cityRides.promptAt(p.x, p.z));
    };
    const unreg = registerContextAction({
      id: "ride",
      priority: CONTEXT_PRIORITY.ride,
      available: canToggleRide,
      run: () => toggleRide(),
    });
    return () => {
      delete window.__cyberphunkToggleRide;
      unreg();
    };
  }, [toggleRide, playMode, rig]);
  useEffect(() => {
    const startShoot = () => bball.startCharge();
    const releaseShoot = () => {
      if (!bball.charging) return;
      const p = rig.state.pos;
      bball.releaseShot(p.x, p.y, p.z, rig.state.facing);
    };
    window.__cyberphunkShootStart = startShoot;
    window.__cyberphunkShootRelease = releaseShoot;
    const unreg = registerContextAction({
      id: "shoot",
      priority: CONTEXT_PRIORITY.shoot,
      available: () => !playMode.isActive() && bball.held,
      run: () => startShoot(),
    });
    const onKeyUp = (e) => {
      if (e.code === CONTEXT_KEY && bball.charging) releaseShoot();
    };
    window.addEventListener("keyup", onKeyUp);
    return () => {
      unreg();
      delete window.__cyberphunkShootStart;
      delete window.__cyberphunkShootRelease;
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [bball, rig, playMode]);
  useEffect(() => {
    const findInstrumentTarget = () => {
      const p = rig.state.pos;
      const st = findNearbyStage(p.x, p.z, stages);
      if (st) return st;
      const spaceInst = spaceInteractions.instrumentFor(anim.current.place);
      if (spaceInst) return { id: spaceInst.id, name: spaceInst.name, songKey: spaces.find((s) => s.slug === anim.current.place)?.key ?? null };
      return null;
    };
    const enterInstrument = () => {
      const target = findInstrumentTarget();
      if (!target) return false;
      resetInput();
      playMode.enter(target);
      return true;
    };
    const isInListeningRoom = () => {
      if (anim.current.place !== "record-shop") return false;
      const p = rig.state.pos;
      return inListeningBooth(...spaceLocal("record-shop", p.x, p.z));
    };
    const isNearTacoTruck = () => {
      const p = rig.state.pos;
      return Math.hypot(p.x - 24.0, p.z - 108.5) < 6.4;
    };
    const runInteract = () => {
      const pl = isNearTacoTruck() ? "taco-truck" : anim.current.place;
      const inListeningRoom = isInListeningRoom();
      const act = spaceInteractions.interact(pl, { inListeningRoom });
      if (act) {
        if (act.kind === "pizza-start") {
          const rm = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
          world.spaces?.pizzeria?.pizzeriaAnim?.start(rm);
          if (rm) spaceInteractions.finishPizza();
        }
        if (act.kind === "pizza-skip") {
          world.spaces?.pizzeria?.pizzeriaAnim?.skip();
        }
        if (act.kind === "coffee") {
          const rm = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
          world.spaces?.["coffee-shop"]?.coffeeAnim?.start(rm);
          if (rm) spaceInteractions.finishCoffee();
        }
        if (act.kind === "coffee-skip") {
          world.spaces?.["coffee-shop"]?.coffeeAnim?.skip();
        }
        if (act.kind === "taco-start") {
          const rm = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
          world.root.userData?.tacoAnim?.start(rm);
          if (rm) spaceInteractions.finishTaco();
        }
        if (act.kind === "taco-skip") {
          world.root.userData?.tacoAnim?.skip();
        }
        if (act.kind === "gym-start") {
          const rm = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
          world.spaces?.gym?.gymAnim?.start(rm);
          if (rm) spaceInteractions.finishGym();
        }
        if (act.kind === "gym-skip") {
          world.spaces?.gym?.gymAnim?.skip();
        }
        if (act.kind === "credits-open") {
          onOpenCredits?.();
        }
        if (act.kind === "turntable-play") {
          setRecordShopTrack(act.record.file);
        } else if (act.kind === "turntable-stop") {
          setRecordShopTrack(null);
        } else if (act.notes?.length) {
          const pad = { notes: act.notes, kind: "chord" };
          triggerPlayDown("keys", pad);
          window.setTimeout(() => triggerPlayUp("keys", pad), act.kind === "vinyl" ? 380 : 260);
        }
        onHoldingRecord?.(spaceInteractions.carriedRecord ? spaceInteractions.carriedRecord.title : null);
        const nextText = spaceInteractions.promptFor(pl, { inListeningRoom });
        const nextP = nextText ? { text: nextText, key: "e" } : null;
        lastPlayPromptRef.current = nextP ? `${nextP.text}:${nextP.key}` : null;
        onPlayPrompt?.(nextP);
        return true;
      }
      return false;
    };
    const enterNearby = () => enterInstrument() || runInteract();
    const exitPlay = () => {
      playMode.exit();
      resetInput();
    };
    window.__cyberphunkEnterPlay = enterNearby;
    window.__cyberphunkExitPlay = exitPlay;
    window.__cyberphunkTriggerPad = (idx) => playMode.triggerPadDown(idx);
    window.__cyberphunkTriggerPadUp = (idx) => playMode.triggerPadUp(idx);
    window.__cyberphunkShiftOctave = (delta) => playMode.shiftOctave(delta);
    window.__cyberphunkShiftVelocity = (delta) => playMode.shiftVelocity(delta);
    window.__cyberphunkToggleChords = () => playMode.toggleMode();
    const onPlayKeyUp = (e) => {
      if (playMode.isActive() || playMode.heldCount() > 0) playMode.handleKeyUp(e.code);
    };
    const onPlayBlur = () => playMode.releaseAll();
    const onPlayVis = () => { if (document.hidden) playMode.releaseAll(); };
    window.addEventListener("keyup", onPlayKeyUp);
    window.addEventListener("blur", onPlayBlur);
    document.addEventListener("visibilitychange", onPlayVis);
    setPlayKeyIntercept((e) => {
      if (!playMode.isActive()) return false;
      const res = playMode.handleKeyDown(e.code, { repeat: Boolean(e.repeat) });
      if (res.exited) resetInput();
      return res.handled;
    });
    const unregInteract = registerContextAction({
      id: "play",
      priority: CONTEXT_PRIORITY.play,
      available: () => {
        if (playMode.isActive()) return false;
        if (rig.state.jump.air) return false;
        if (findInstrumentTarget()) return true;
        const pl = isNearTacoTruck() ? "taco-truck" : anim.current.place;
        if (!pl) return false;
        const sp = spaces.find((s) => s.slug === pl);
        if (sp && Math.abs(rig.state.pos.y - (sp.bounds?.minY ?? 0)) > 2.2) return false;
        return Boolean(spaceInteractions.promptFor(pl, { inListeningRoom: isInListeningRoom() }));
      },
      run: () => enterNearby(),
    });
    const unregEsc = registerEscape({
      id: "play",
      priority: ESCAPE_PRIORITY.play,
      available: () => playMode.isActive(),
      run: () => exitPlay(),
    });
    return () => {
      setPlayKeyIntercept(null);
      unregInteract();
      unregEsc();
      delete window.__cyberphunkEnterPlay;
      delete window.__cyberphunkExitPlay;
      delete window.__cyberphunkShiftOctave;
      delete window.__cyberphunkShiftVelocity;
      delete window.__cyberphunkToggleChords;
      window.removeEventListener("keyup", onPlayKeyUp);
      window.removeEventListener("blur", onPlayBlur);
      document.removeEventListener("visibilitychange", onPlayVis);
      playMode.releaseAll();
      delete window.__cyberphunkTriggerPad;
      delete window.__cyberphunkTriggerPadUp;
    };
  }, [rig, playMode]);

  // Leaving a space or area cancels its activity; a held instrument (play mode) carries on.
  const leaveArea = useCallback(
    (place) => {
      const p = rig.state.pos;
      const cancelled = leaveAreaActivities({ place, interactions: spaceInteractions, x: p.x, z: p.z });
      if (!cancelled.length) return;
      if (cancelled.includes("turntable")) setRecordShopTrack(null);
      if (cancelled.includes("coffee")) world.spaces?.["coffee-shop"]?.coffeeAnim?.skip();
      if (cancelled.includes("pizza")) world.spaces?.pizzeria?.pizzeriaAnim?.skip();
      if (cancelled.includes("gym")) world.spaces?.gym?.gymAnim?.skip();
      if (cancelled.includes("taco")) world.root.userData?.tacoAnim?.skip();
      if (cancelled.includes("record")) onHoldingRecord?.(null);
    },
    [rig.state, spaceInteractions, world, onHoldingRecord],
  );

  // Publishes a stable place change. `enterDist` glides a first visit in from a wide view.
  const applyPlace = useCallback(
    (place, memory) => {
      const a = anim.current;
      if (memory) rig.api.setMemoryKey(place || "city", memory);
      if (a.place && a.place !== place) leaveArea(a.place);
      a.place = place;
      worldState.place = place;
      listener.place = place;
      if (place) {
        const sp = spaces.find((s) => s.slug === place);
        cityRides.parkAtDoorway(sp);
      }
      handlers.current.onPlaceChange(place);
    },
    [rig.api, leaveArea],
  );

  // Teleports land on the upper level (e.g. the elevated platform), like shots do, and set
  // the stable place at once (no doorway bounce on landing).
  const exposedApi = useMemo(() => {
    const syncPlace = (x, z) => {
      const place = placeTracker.sync(x, z, anim.current.time, groundAt(x, z));
      applyPlace(place, { instant: true });
      return place;
    };
    return {
      ...rig.api,
      syncPlace,
      teleport(x, z, landLevel) {
        level.current = typeof landLevel === "number" ? { groundY: landLevel + 1 } : null;
        rig.api.teleport(x, z);
        level.current = rig.state;
        syncPlace(rig.state.pos.x, rig.state.pos.z);
      },
    };
  }, [rig.api, rig.state, placeTracker, applyPlace]);

  // Esc inside a space (after play mode and any open menu, dialog or map): back out on the
  // street at the space's entrance, facing out.
  useEffect(() => {
    if (!active) return undefined;
    return registerEscape({
      id: "space",
      priority: ESCAPE_PRIORITY.space,
      available: () => input.enabled && !rig.state.shot && Boolean(anim.current.place && streetExitFor(spaces.find((s) => s.slug === anim.current.place))),
      run: () => {
        const exit = streetExitFor(spaces.find((s) => s.slug === anim.current.place));
        if (!exit) return;
        if (cityRides.active) cityRides.forceDismount();
        trainRidingRef.current = false;
        resetInput();
        exposedApi.teleport(exit.x, exit.z, 0);
        rig.state.facing = exit.facing;
        exposedApi.setView({ yaw: exit.facing + Math.PI });
      },
    });
  }, [active, exposedApi, rig.state]);

  const wasActive = useRef(active);
  useEffect(() => {
    const resumed = active && !wasActive.current;
    wasActive.current = active;
    if (!resumed || !spawn?.position) return;
    exposedApi.teleport(spawn.position[0], spawn.position[1], spawn.level);
    if (typeof spawn.facing === "number") rig.state.facing = spawn.facing;
    if (spawn.dist) exposedApi.setView?.({ dist: spawn.dist, yaw: spawn.yaw, pitch: spawn.pitch });
  }, [active, spawn, exposedApi]);

  useEffect(() => {
    if (!active) return undefined;
    if (rigRef) rigRef.current = exposedApi;
    return () => {
      if (rigRef && rigRef.current === exposedApi) rigRef.current = null;
    };
  }, [exposedApi, rigRef, active]);

  level.current = rig.state;

  useEffect(() => {
    const preset = shot ? CITY_SHOTS[shot] : null;
    if (!preset) return;
    level.current = null;
    rig.api.setShot(preset);
    level.current = rig.state;
  }, [shot, rig.api, rig.state]);

  // Advance the record before the figure's own movement, so both stay in sync.
  useFrame((_, rawDelta) => {
    if (!activeRef.current) return;
    const a = anim.current;
    const dt = platformDt(rawDelta);
    // Giant vinyl: steady slow spin while playing, smooth deceleration to a full stop when paused.
    const spinTarget = paused ? 0 : reducedMotion ? turntable.reducedMotionSpin : turntable.playingSpin;
    a.spin = approach(a.spin, spinTarget, paused ? 0.8 : 0.6, dt);
    if (a.spin < 0.0005 && paused) a.spin = 0;
    const delta = -a.spin * dt;
    world.disc.rotation.y += delta;
    if (!trainRidingRef.current) {
      const carried = carryOnPlatform(rig.state, VINYL_PLATFORM, delta, {
        rotateCamera: prefersFollowCamera() || prefersFirstPerson(),
      });
      if (carried) {
        carryTarget(input.target, VINYL_PLATFORM, delta);
        if (cityRides.activeSpec) {
          const f = rig.state.facing;
          rig.state._prevRideFacing = (rig.state._prevRideFacing ?? f - delta) + delta;
        }
      }
      // A jump off the spinning record keeps the record's surface speed.
      const pv = carried && dt > 0 ? platformVelocity(rig.state.pos, VINYL_PLATFORM, delta / dt) : null;
      rig.state.platformVX = pv ? pv.vx : 0;
      rig.state.platformVZ = pv ? pv.vz : 0;
      // The record carries Dude round into the tonearm: the arm blocks and pushes him.
      pushOutOfCapsule(rig.state.pos, tonearmCapsule(a.yaw, a.lift), FIGURE_RADIUS, FIGURE_HEIGHT);
    }
  }, -0.5);

  useFrame((frameState, rawDelta) => {
    if (!activeRef.current) return;
    const { camera, gl, scene } = frameState;
    const dt = Math.min(rawDelta, 0.05);
    // Phase 14: Automatic live-FPS mobile/desktop quality scaling
    // Don't treat a deliberate idle/launch throttle as a slow device.
    if (intro.phase === "done" && frameState.frameloop === "always") {
      const qRes = qualityScaler.step(rawDelta);
      if (qRes.changed) {
        const sp = qRes.spec;
        gl.setPixelRatio(cappedPixelRatio(window.devicePixelRatio, { coarse: isCoarsePointer(), tierMax: sp.dprMax }));
        if (gl.shadowMap.enabled !== sp.shadows) {
          gl.shadowMap.enabled = sp.shadows;
          gl.shadowMap.needsUpdate = true;
        }
        bloomEnabledRef.current = sp.bloom;
        if (world.waterUniforms) {
          for (const wu of world.waterUniforms) {
            if (wu.uQuality) wu.uQuality.value = sp.waterQuality;
          }
        }
      }
      window.__cyberphunkQuality = { tier: qualityScaler.tier, name: qualityScaler.spec.name, fps: Math.round(qualityScaler.fps) };
    }
    const a = anim.current;
    a.time += dt;

    // Sky dome + stars stay centred on the camera and scale out when zoomed far away
    // so the sky dome never sits in front of the city island; fog fades out at high altitude.
    world.skyRig.position.copy(camera.position);
    const camDistNow = rig.state.dist || 0;
    if (!a.gpuWarmed) {
      a.gpuWarmed = true;
      warmupSceneGPU(gl, scene, camera);
    }
    const rp = rig.state.pos;
    if (a.time - (a.lastLodAt || 0) > 0.22) {
      a.lastLodAt = a.time;
      updateInteriorProximityLOD(world.spaces, spaces, [rp.x, rp.z], camDistNow);
    }
    const skyScale = Math.max(1, camDistNow / 240);
    world.skyRig.scale.setScalar(skyScale);
    starGlobe.update(camDistNow, a.time, gl.getPixelRatio(), reducedMotion);
    world.hiddenRooms?.update(a.time, reducedMotion);
    const hr = detectHiddenRoom(rp.x, rp.y, rp.z);
    if (hr && a.lastHiddenRoom !== hr.id) {
      a.lastHiddenRoom = hr.id;
      playChord?.(hr.tone, 1.4);
    } else if (!hr && a.lastHiddenRoom) {
      a.lastHiddenRoom = null;
    }
    const pa = world.spaces?.pizzeria?.pizzeriaAnim;
    if (pa) {
      const wasActive = pa.active;
      pa.update(dt);
      if (wasActive && !pa.active) spaceInteractions.finishPizza();
    }
    const ca = world.spaces?.["coffee-shop"]?.coffeeAnim;
    if (ca) {
      const wasActive = ca.active;
      ca.update(dt);
      if (wasActive && !ca.active) spaceInteractions.finishCoffee();
    }
    const ga = world.spaces?.gym?.gymAnim;
    if (ga) {
      const wasActive = ga.active;
      ga.update(dt, rig.state.pos, window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false);
      if (wasActive && !ga.active) spaceInteractions.finishGym();
    }
    const ta = world.root.userData?.tacoAnim;
    if (ta) {
      const wasActive = ta.active;
      ta.update(dt);
      if (wasActive && !ta.active) spaceInteractions.finishTaco();
    }
    const wv = weatherRef.current;
    if (fogRef.current) {
      const fogKeep = 1 - Math.max(0, Math.min(1, (camDistNow - 140) / 240));
      const targetFog = FOG_DENSITY * wv.fogMul * fogKeep;
      fogRef.current.density += (targetFog - fogRef.current.density) * (reducedMotion ? 1 : Math.min(1, dt * 3));
    }
    const indoors = Boolean(a.place && spaceInteriors[a.place] && !spaces.find((s) => s.slug === a.place)?.outdoor);
    const isRain = wv.rainRate > 0;
    const isSnow = wv.snowRate > 0;
    if (!indoors && (isRain || isSnow)) {
      const rate = isRain ? wv.rainRate : wv.snowRate;
      const qual = qualityScaler.spec.waterQuality;
      precip.pts.visible = true;
      precip.mat.color.set(isSnow ? "#f2f7ff" : "#b8d6ee");
      precip.mat.size = isSnow ? 0.34 : 0.22;
      precip.mat.opacity = Math.min(0.85, (0.35 + rate * 0.45) * (0.5 + 0.5 * qual));
      const fallSpeed = isSnow ? 3.2 : 22.0 + rate * 10;
      const driftX = (isSnow ? Math.sin(a.time * 1.4) * 1.8 : 2.5) * (0.4 + wv.wind * 0.04);
      const arr = precip.pos;
      const stepDt = reducedMotion ? 0 : dt;
      const activeCount = Math.floor(precip.N * (0.45 + 0.55 * qual));
      precip.geo.setDrawRange(0, activeCount);
      for (let i = 0; i < activeCount; i++) {
        let x = arr[i * 3] + driftX * stepDt;
        let y = arr[i * 3 + 1] - fallSpeed * stepDt;
        let z = arr[i * 3 + 2];
        if (y < 0.2) {
          x = rig.state.pos.x + (Math.random() - 0.5) * 76;
          y = 18 + Math.random() * 14;
          z = rig.state.pos.z + (Math.random() - 0.5) * 76;
        }
        arr[i * 3] = x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = z;
      }
      precip.geo.attributes.position.needsUpdate = true;
    } else {
      precip.pts.visible = false;
    }
    if (wv.thunder && !reducedMotion && !indoors) {
      if (lightningRef.current <= 0 && Math.random() < dt * 0.12) lightningRef.current = 0.22;
      if (lightningRef.current > 0) {
        lightningRef.current = Math.max(0, lightningRef.current - dt);
        if (sunRef.current) sunRef.current.intensity += lightningRef.current * 4.5;
      }
    }
    if (world.clouds) {
      world.clouds.setCoverage(cloudCoverage(wv.cloudCover));
      world.clouds.update(dt, reducedMotion);
    }
    if (!reducedMotion) world.stars.material.uniforms.uTime.value = a.time;
    const starU = world.stars.material.uniforms;
    if (starU.uReducedMotion) starU.uReducedMotion.value = reducedMotion ? 1 : 0;
    if (starU.uDroneBreath) starU.uDroneBreath.value = reducedMotion ? 0 : 0.5 + 0.5 * Math.sin(a.time * 0.45);
    if (starU.uStageGlow) {
      let maxG = 0;
      if (world.stageGlows) for (const g of Object.values(world.stageGlows)) maxG = Math.max(maxG, g.lastLevel || 0);
      starU.uStageGlow.value = maxG;
    }
    // Rare shooting star streak (~every 17s, disabled under reduced motion)
    if (!world.shootingStar) {
      const sg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(14, -4, 0)]);
      const sm = new THREE.LineBasicMaterial({ color: "#e6f2ff", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      const line = new THREE.Line(sg, sm);
      line.name = "shooting-star";
      line.frustumCulled = false;
      world.skyRig.add(line);
      world.shootingStar = line;
    }
    if (world.shootingStar) {
      const period = 17;
      const phase = a.time % period;
      if (!reducedMotion && phase < 0.75) {
        const u = phase / 0.75;
        const cycle = Math.floor(a.time / period);
        const az = (cycle * 2.39996) % (Math.PI * 2);
        const R = 360;
        const x0 = Math.cos(az) * R;
        const z0 = Math.sin(az) * R;
        world.shootingStar.position.set(x0 - Math.sin(az) * u * 110, 175 - u * 48, z0 + Math.cos(az) * u * 110);
        world.shootingStar.rotation.y = -az;
        world.shootingStar.material.opacity = Math.sin(u * Math.PI) * 0.85 * (skyStateRef.current.stars ?? 1);
      } else {
        world.shootingStar.material.opacity = 0;
      }
    }
    const p = rig.state.pos;
    // Shots and the pre-launch view never trigger walk-on interactions.
    const frozen = Boolean(rig.state.shot) || !input.enabled;

    // Music starts only on the frame the needle touches the vinyl.
    const { contact } = stepTonearm(a, { paused, reducedMotion, dt });
    if (contact) handlers.current.onNeedleContact?.();
    if (!trainRidingRef.current) pushOutOfCapsule(p, tonearmCapsule(a.yaw, a.lift), FIGURE_RADIUS, FIGURE_HEIGHT);
    world.tonearmYaw.rotation.y = a.yaw;
    world.tonearmLift.rotation.x = a.lift;
    world.switchLever.rotation.x = approach(world.switchLever.rotation.x, paused ? -0.55 : 0.55, 10, dt);
    world.switchLight.emissiveIntensity = approach(world.switchLight.emissiveIntensity, paused ? 0.2 : 1.2, 6, dt);

    // Stepping onto the record engages the turntable (tonearm swings in, spins, drone starts) once.
    if (!frozen && paused && Math.hypot(p.x, p.z) <= VINYL_RADIUS) {
      handlers.current.onEngageRecord?.();
    }

    // Walk-on power switch: ~0.5 s dwell, re-armed only after stepping well off the pad.
    const dSwitch = Math.hypot(p.x - turntable.switchPosition[0], p.z - turntable.switchPosition[1]);
    if (!frozen && dSwitch < turntable.switchRadius) {
      a.switchDwell += dt;
      if (a.switchArmed && a.switchDwell >= turntable.dwellSeconds) {
        a.switchArmed = false;
        handlers.current.onTogglePlayback();
      }
    } else {
      a.switchDwell = 0;
      if (dSwitch > turntable.rearmDistance) a.switchArmed = true;
    }

    // Vinyl centre: glow rings, motes and the shimmer cue intensify as you near the label.
    const rad = Math.hypot(p.x, p.z);
    const near = 1 - smoothstep(vinylPortal.triggerRadius, vinylPortal.cueRadius, rad);
    const pulse = reducedMotion ? 1 : 0.8 + 0.2 * Math.sin(a.time * 2.4);
    world.portalCue.children.forEach((child, i) => {
      if (child.isPoints) {
        child.material.opacity = near * 0.85;
        if (!reducedMotion) child.rotation.y += dt * (0.25 + near * 0.9);
      } else {
        child.material.opacity = (0.08 + near * (0.55 - i * 0.1)) * pulse;
      }
    });
    if (!frozen && rad < vinylPortal.triggerRadius) {
      a.portalDwell += dt;
      if (a.portalDwell > vinylPortal.dwellSeconds) {
        a.portalDwell = 0;
        handlers.current.onEnterRealm("hidden");
      }
    } else {
      a.portalDwell = 0;
    }

    // Rooftop origin monument: hovering coral cube; step onto its tile to enter.
    world.originCube.position.y = 1.3 + (reducedMotion ? 0 : Math.sin(a.time * 1.3) * 0.12);
    if (!reducedMotion) world.originCube.rotation.y += dt * 0.4;
    const [mx, mz] = originMonument.position;
    if (!frozen && p.y > ROOFTOP.deck.y - 0.5 && Math.hypot(p.x - mx, p.z - mz) < originMonument.radius) {
      a.originDwell += dt;
      if (a.originDwell > originMonument.dwellSeconds) {
        a.originDwell = 0;
        handlers.current.onEnterRealm("origin");
      }
    } else {
      a.originDwell = 0;
    }

    // Brick oven warm ember pulse (steady under reduced motion)
    if (world.ovenGlow?.userData?.light) {
      const pulse = reducedMotion ? 1 : 0.9 + 0.1 * Math.sin(a.time * 5.2) * Math.cos(a.time * 3.1);
      world.ovenGlow.userData.light.intensity = world.ovenGlow.userData.baseIntensity * pulse;
      const flames = world.ovenGlow.userData.flames;
      if (flames) for (let i = 0; i < flames.length; i++) flames[i].scale.y = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(a.time * (6.1 + i * 1.7) + i);
    }

    // The stable place: changes at most once per doorway crossing.
    if (a.place === undefined) applyPlace(placeTracker.place, null);
    else if (placeTracker.update(p.x, p.z, a.time, p.y)) {
      const place = placeTracker.place;
      applyPlace(place, { enterDist: place ? placeEntryDistance(place) : undefined });
    }

    // Building roofs hide while you are inside (or camera is inside / looking down into that space);
    // outdoor spaces have no roof objects to hide.
    const shotSpace = SHOT_SPACE[shot] ?? shot;
    const camPos = [camera.position.x, camera.position.y, camera.position.z];
    const headPos = [p.x, p.y + 1.2 * playerConfig.scale, p.z];
    const cutSlugs = cutawaySlugsRef.current;
    cutSlugs.clear();
    for (const r of world.roofs) {
      const interior = spaceInteriors[r.slug];
      const camInside = interior && camPos[0] >= interior.minX - 0.8 && camPos[0] <= interior.maxX + 0.8 && camPos[2] >= interior.minZ - 0.8 && camPos[2] <= interior.maxZ + 0.8 && camPos[1] <= 12;
      // Keep building roofs visible when the player has jumped onto the rooftop above ceiling height.
      const roofY = spaceCeilings[r.slug];
      const standingOnRoof = roofY != null ? aboveCeiling(r.slug, p.y, spaceCeilings) && camPos[1] >= roofY + 0.2 : p.y >= 3.2;
      const show = standingOnRoof || (shotSpace !== r.slug && a.place !== r.slug && !camInside);
      for (const o of r.objects) o.visible = show;
      const wallEntry = shellWallGroups.get(r.slug);
      if (wallEntry) {
        const isTightIndoor = a.place === r.slug && rig.state.dist < 16 && shouldCutawayWall({
          head: headPos,
          dir: orbitDir(rig.state.yaw, Math.max(rig.state.pitch, cameraConfig.orbitFloorPitch)),
          want: Math.max(4.5, rig.state.dist),
          wallBox: wallEntry.box,
          margin: CAMERA_MARGIN,
        });
        if (isTightIndoor) cutSlugs.add(r.slug);
        wallEntry.group.visible = !isTightIndoor;
      }
    }

    // Anything between the camera and the figure fades out, and back in once clear.
    const fadedNow = occluderFader.update({
      head: headPos,
      chest: [p.x, p.y + 0.7 * playerConfig.scale, p.z],
      cam: camPos,
      dt,
      reducedMotion,
      skip: Boolean(shot) || rig.state.dist > 140 || rig.state.viewBlend > 0.5,
    });
    for (let i = 0; i < fadedNow.length; i++) applyOccluderFade(fadedNow[i]);
    const [sx, sz] = spaceLocal("elevated-train-platform", p.x, p.z);
    world.stationCanopy.visible = shot !== "elevated-train-platform" && !(p.y > STATION.deck.y - 1.2 && isInside(DECK_VIEW, sx, sz));

    // Phase-2 ambient motion (reduced motion: beam slows, everything else holds still)
    world.lighthouseBeam.rotation.y += dt * (reducedMotion ? 0.08 : 0.42);
    if (world.trainGroup) world.trainGroup.position.z = reducedMotion ? 0 : trainZAt(a.time);
    if (!reducedMotion && world.rainLines) {
      const rain = world.rainLines;
      const { base, height, speed } = rain.userData;
      const arr = rain.geometry.attributes.position.array;
      const fall = a.time * speed;
      for (let i = 0; i < base.length; i++) {
        const y = height - ((height - base[i] + fall) % height);
        arr[i * 6 + 1] = y + 0.55;
        arr[i * 6 + 4] = y;
      }
      rain.geometry.attributes.position.needsUpdate = true;
    }
    if (world.clubLights) {
      const inClub = anim.current.place === "underground-club";
      clubLightState.step(inClub ? getMixBands() : null, dt, { reducedMotion });
      if (inClub || !clubLightState.state.idle) world.clubLights.apply(clubLightState.state);
    }

    // Park trees sway in the wind; fountain spray and ripples run. Reduced motion: no sway,
    // and the water holds still (a calm, thinned spray frozen in place).
    world.sway.uSway.value = reducedMotion ? 0 : 1;
    world.fountainWater.uCalm.value = reducedMotion ? 1 : 0;
    sharedWaterUniforms.uTime.value = a.time;
    sharedWaterUniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
    if (rig.state.inWater || cityRides.activeSpec?.waterOnly) {
      sharedWaterUniforms.uRipplePos.value.set(p.x, p.z, 1);
    } else {
      sharedWaterUniforms.uRipplePos.value.z = Math.max(0, sharedWaterUniforms.uRipplePos.value.z - dt * 1.8);
    }
    if (!reducedMotion) {
      world.sway.uTime.value = a.time;
      world.fountainWater.uTime.value = a.time;
    }
    const sched = trainScheduler.step(dt, { pos: p, riding: trainRidingRef.current });
    trainClockRef.current = sched.trainTime;
    const trainNow = world.updateLoopTrain ? world.updateLoopTrain(sched.trainTime, { riding: trainRidingRef.current }) : null;
    if (trainRidingRef.current && trainNow) {
      const station = trainNow.stoppedAt;
      if (station && trainAudioStationRef.current !== station.id) {
        loadDestinationAudio({ x: station.platform[0], z: station.platform[1] });
      }
      trainAudioStationRef.current = station?.id ?? null;
      p.x = trainNow.x;
      p.y = TRAIN_RIDER_Y;
      p.z = trainNow.z;
    } else {
      trainAudioStationRef.current = null;
    }

    // The camera's heading pans the fountain water ambience (audio engine).
    camera.getWorldDirection(heading);
    listener.headX = heading.x;
    listener.headZ = heading.z;

    // Rooftop pool water shimmer + elevator ride (ground lobby <-> roof deck)
    const poolWater = world.root.getObjectByName("rooftop-pool-water");
    if (poolWater && !reducedMotion) {
      const pos = poolWater.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const wx = pos.getX(i);
        const wy = pos.getY(i);
        pos.setZ(i, 0.04 * Math.sin(wx * 0.9 + a.time * 2.1) + 0.03 * Math.cos(wy * 1.1 - a.time * 1.7));
      }
      pos.needsUpdate = true;
    }
    const elevAction = elevator.step(p.x, p.y, p.z, dt);
    if (elevAction?.teleport) {
      const [tx, tz, ty] = elevAction.teleport;
      rig.api.teleport(tx, tz, ty);
    }
    if (fadeElRef.current) fadeElRef.current.style.opacity = String(elevator.fade);

    const activeRideId = cityRides.active?.id ?? null;
    for (const v of cityRides.vehicles) {
      const m = rideMeshes.byId.get(v.id);
      if (m) {
        // The seat sits under Dude; the active ride leaves the ground with him on a hop.
        const [mx, mz] = rideMeshOrigin(v.kind, v.x, v.z, v.yaw);
        m.position.set(mx, riderPose(v.kind, v.id === activeRideId ? p.y : 0).meshY, mz);
        m.rotation.y = v.yaw;
        m.rotation.z = v.lean || 0;
      }
    }
    const prompt = cityRides.promptAt(p.x, p.z);
    if (prompt !== lastPromptRef.current) {
      lastPromptRef.current = prompt;
      onRidePrompt?.(prompt);
    }
    if (!frozen) bball.leaveCourtIfAway(p.x, p.z);
    const nearTaco = Math.hypot(p.x - 24.0, p.z - 108.5) < 6.4;
    if (a.nearTaco && !nearTaco) leaveArea("taco-truck");
    a.nearTaco = nearTaco;
    bball.step(dt, { x: p.x, y: p.y, z: p.z, facing: rig.state.facing });
    bballVis.ballMesh.position.set(bball.ball.x, bball.ball.y, bball.ball.z);
    const glow = bball.swishGlow;
    bballVis.swishMat.emissiveIntensity = glow * 2.4;
    bballVis.swishMat.opacity = glow * 0.85;
    if (bball.held !== lastBallHeldRef.current || bball.charging) {
      lastBallHeldRef.current = bball.held;
      onBallState?.(bball.held ? { held: true, charge: bball.charge, charging: bball.charging } : null);
    }
    playMode.step(dt);
    const rsGroup = world.groups?.["record-shop"];
    if (rsGroup) {
      const plat = rsGroup.getObjectByName("record-shop-platter");
      const arm = rsGroup.getObjectByName("record-shop-tonearm");
      const spinning = Boolean(spaceInteractions.playingRecord);
      if (plat && spinning && !reducedMotion) plat.rotation.y -= dt * 2.2;
      if (arm) arm.rotation.y += ((spinning ? -0.45 : 0.12) - arm.rotation.y) * Math.min(1, dt * 6);
    }
    const nearStage = findNearbyStage(p.x, p.z, stages);
    const nearSpaceInst = spaceInteractions.instrumentFor(a.place);
    if (playMode.isActive()) {
      const target = nearStage ?? (nearSpaceInst ? { id: nearSpaceInst.id, name: nearSpaceInst.name, songKey: spaces.find((s) => s.slug === a.place)?.key ?? null } : null);
      const cur = playMode.activeStage();
      if (target && cur && (target.id !== cur.id || target.name !== cur.name)) {
        playMode.enter(target);
      }
    }
    const promptObj = playMode.isActive()
      ? null
      : rig.state.jump.air
        ? null
        : nearStage
          ? { text: `play ${nearStage.name.toLowerCase()}`, key: "e" }
          : nearSpaceInst
            ? { text: nearSpaceInst.prompt.toLowerCase(), key: "e" }
            : (() => {
                const inLR = a.place === "record-shop" && inListeningBooth(...spaceLocal("record-shop", p.x, p.z));
                const effPl = Math.hypot(p.x - 24.0, p.z - 108.5) < 6.4 ? "taco-truck" : a.place;
                if (!effPl) return null;
                const sp = spaces.find((s) => s.slug === effPl);
                if (sp && Math.abs(p.y - (sp.bounds?.minY ?? 0)) > 2.2) return null;
                const spot = sp ? { x: sp.center[0], z: sp.center[1], y: sp.bounds?.minY ?? 0, radius: 5.5, exitRadius: 6.4 } : null;
                if (spot && !inLR && !isNearInteractionSpot({ pos: p, facing: rig.state.facing, spot, airborne: rig.state.jump.air, wasActive: Boolean(lastPlayPromptRef.current) })) return null;
                const t = spaceInteractions.promptFor(effPl, { inListeningRoom: inLR });
                return t ? { text: t.toLowerCase(), key: "e" } : null;
              })();
    const promptKey = promptObj ? `${promptObj.text}:${promptObj.key}` : null;
    if (promptKey !== lastPlayPromptRef.current) { lastPlayPromptRef.current = promptKey; onPlayPrompt?.(promptObj); }
    if (hintAnchorRef?.current) {
      _hintVec.set(p.x, p.y + 1.55, p.z).project(camera);
      const pos2d = projectHintPosition({
        ndcX: _hintVec.x,
        ndcY: _hintVec.y,
        ndcZ: _hintVec.z,
        width: window.innerWidth,
        height: window.innerHeight,
      });
      hintAnchorRef.current.style.transform = `translate3d(${pos2d.x}px, ${pos2d.y}px, 0)`;
    }
    const baseGlow = computeStageGlow({ x: p.x, z: p.z, stages, band: stageBand, place: a.place, time: a.time, reducedMotion });
    world.setStageGlow(playMode.applyGlowBoost(baseGlow));

    const sun = sunRef.current;
    if (sun) {
      const target = sun.target;
      _sunDir.copy(sun.position).sub(target.position);
      if (_sunDir.lengthSq() > 1e-4) _sunDir.normalize();
      target.position.set(p.x, p.y, p.z);
      target.updateMatrixWorld();
      sun.position.copy(target.position).addScaledVector(_sunDir, 110);
      const extent = shadowExtentForDistance(rig.state.dist || 48);
      const cam = sun.shadow.camera;
      if (Math.abs(cam.right - extent) > 0.4) {
        cam.left = -extent;
        cam.right = extent;
        cam.top = extent;
        cam.bottom = -extent;
        cam.updateProjectionMatrix();
      }
    }

    setDroneEnvironment({ weather: weatherRef.current.kind || "clear", hour: skyStateRef.current.minutes / 60, place: a.place });
    listener.mode = "city";
    listener.x = p.x;
    listener.y = p.y;
    listener.z = p.z;
    listener.speed = rig.state.speed;
    worldState.realm = "city";
    worldState.x = p.x;
    worldState.y = p.y;
    worldState.z = p.z;
  });

  return (
    <>
      <fogExp2 ref={fogRef} attach="fog" args={[initialFog, FOG_DENSITY]} />
      <SunsetEnv sky={envSky} />
      <hemisphereLight visible={active} ref={hemiRef} args={["#f0b08e", "#2c1a22", 1.05]} />
      <directionalLight
        visible={active}
        ref={sunRef}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-80}
        shadow-camera-right={80}
        shadow-camera-top={80}
        shadow-camera-bottom={-80}
        shadow-camera-far={220}
        shadow-bias={-0.0004}
      />
      <pointLight visible={active} ref={fillRef} position={[0, 14, 0]} intensity={50} distance={42} color="#ffc27e" />
      <pointLight visible={active} ref={accentRef} position={[-28, 7, 18]} intensity={30} distance={26} color={palette.terracotta} />
      <primitive object={world.root} visible={active} />
      <primitive object={precip.pts} visible={active} />
      <primitive object={rideMeshes.group} visible={active} />
      <primitive object={bballVis.group} visible={active} />
      <primitive object={starGlobe.group} />
      <group visible={active}><PlayerFigure ref={rig.figure} scale={1.45} /></group>
      <mesh ref={rig.marker} raycast={noRaycast} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.45, 0.65, 32]} />
        <meshBasicMaterial color={palette.cream} transparent opacity={0.75} />
      </mesh>
      <BloomPost enabledRef={bloomEnabledRef} activeRef={activeRef} />
    </>
  );
}
