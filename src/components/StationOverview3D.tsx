import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Eye, RotateCcw } from 'lucide-react';
import { ActiveTrain, SimulationState, TimeOfDay, WeatherCondition } from '../engine/types';

interface StationOverview3DProps {
  state: SimulationState;
  graphicsQuality: 'HIGH' | 'BALANCED';
  onSelectSignal: (signalId: string) => void;
  onSelectTrain: (trainId: string) => void;
}

const SCALE = 0.14;
const toWorldX = (x2d: number) => (x2d - 600) * SCALE;
const toWorldZ = (y2d: number) => (y2d - 280) * SCALE;

type CameraPreset = 'YARD' | 'CABIN' | 'WEST' | 'EAST';

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  YARD: { pos: [0, 52, 68], target: [0, 0, 2] },
  CABIN: { pos: [-18, 22, -46], target: [8, 1, 6] },
  WEST: { pos: [-68, 26, 38], target: [-25, 1, 0] },
  EAST: { pos: [68, 26, 38], target: [25, 1, 0] },
};

const _vec3 = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function makeStationBoardTexture(
  hindiName: string,
  englishName: string,
  code: string,
  maxAniso: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 502, 150);

    ctx.fillStyle = '#0F172A';
    ctx.textAlign = 'center';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText(hindiName, 256, 66);
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(`${englishName.toUpperCase()} (${code})`, 256, 122);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function getLightingPalette(tod: TimeOfDay, weather: WeatherCondition) {
  let skyHex = 0x7dd3fc;
  let fogDensity = 0.0022;
  let sunColor = 0xfff5d6;
  let sunIntensity = 2.0;
  let sunPos: [number, number, number] = [60, 75, 45];
  let hemiSky = 0xbae6fd;
  let hemiGround = 0x334155;
  let hemiIntensity = 0.85;
  let nightFactor = 0;

  if (tod === 'MORNING') {
    skyHex = 0x93c5fd;
    sunColor = 0xfde68a;
    sunIntensity = 1.9;
    sunPos = [80, 42, 35];
  } else if (tod === 'AFTERNOON') {
    skyHex = 0x60a5fa;
    sunColor = 0xfffbeb;
    sunIntensity = 2.2;
    sunPos = [20, 90, 30];
  } else if (tod === 'EVENING') {
    skyHex = 0x3b2d54;
    sunColor = 0xfb923c;
    sunIntensity = 1.35;
    sunPos = [-85, 22, 40];
    hemiSky = 0xfdba74;
    hemiGround = 0x1e293b;
    hemiIntensity = 0.65;
    nightFactor = 0.55;
  } else if (tod === 'NIGHT') {
    skyHex = 0x09101d;
    sunColor = 0x93c5fd;
    sunIntensity = 0.45;
    sunPos = [-30, 65, -40];
    hemiSky = 0x1e293b;
    hemiGround = 0x090e17;
    hemiIntensity = 0.48;
    nightFactor = 1;
  }

  if (weather === 'RAIN' || weather === 'HEAVY_RAIN') {
    skyHex = tod === 'NIGHT' ? 0x070b14 : 0x334155;
    sunIntensity *= 0.55;
    fogDensity = weather === 'HEAVY_RAIN' ? 0.0055 : 0.0038;
  } else if (weather === 'FOG') {
    skyHex = tod === 'NIGHT' ? 0x1e293b : 0x94a3b8;
    sunIntensity *= 0.6;
    fogDensity = 0.0115;
  }

  return {
    skyHex,
    fogDensity,
    sunColor,
    sunIntensity,
    sunPos,
    hemiSky,
    hemiGround,
    hemiIntensity,
    nightFactor,
  };
}

function buildTrainGroup(train: ActiveTrain): {
  group: THREE.Group;
  hitBox: THREE.Mesh;
  headlightBeam: THREE.Mesh;
} {
  const group = new THREE.Group();

  const isVandeBharat = train.category === 'VANDE_BHARAT';
  const isRajShatabdi =
    train.category === 'RAJDHANI' ||
    train.category === 'SHATABDI' ||
    train.category === 'JAN_SHATABDI' ||
    train.category === 'DURONTO' ||
    train.category === 'AMRIT_BHARAT' ||
    train.category === 'SUPERFAST';
  const isFreight = train.category === 'FREIGHT';
  const isLocal =
    train.category === 'LOCAL_EMU' ||
    train.category === 'MEMU' ||
    train.category === 'DEMU';

  // Primary materials with varied roughness/metalness
  const locoColor = isVandeBharat
    ? 0xf8fafc
    : isFreight
    ? 0x15803d
    : isLocal
    ? 0xeab308
    : 0xdc2626;
  const coachColor = isVandeBharat
    ? 0xf1f5f9
    : isRajShatabdi
    ? 0xb91c1c
    : isFreight
    ? 0x78350f
    : isLocal
    ? 0xfacc15
    : 0x1d4ed8;

  const locoMat = new THREE.MeshStandardMaterial({
    color: locoColor,
    roughness: 0.35,
    metalness: 0.28,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.55,
    metalness: 0.45,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.75,
    metalness: 0.35,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x020617,
    roughness: 0.1,
    metalness: 0.85,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: isVandeBharat ? 0xea580c : 0xf8fafc,
    roughness: 0.3,
    metalness: 0.2,
  });

  // 1. Locomotive assembly (grounded at y=0, facing +X in local space)
  const locoGroup = new THREE.Group();
  const locoChassis = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.4, 1.5), chassisMat);
  locoChassis.position.set(0, 0.35, 0);
  locoGroup.add(locoChassis);

  const locoBody = new THREE.Mesh(
    new THREE.BoxGeometry(isVandeBharat ? 4.2 : 4.6, 1.45, 1.42),
    locoMat
  );
  locoBody.position.set(isVandeBharat ? -0.2 : 0, 1.25, 0);
  locoBody.castShadow = true;
  locoGroup.add(locoBody);

  if (isVandeBharat) {
    // Aerodynamic sloped nose
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.7, 4), locoMat);
    nose.rotation.z = -Math.PI / 2;
    nose.rotation.x = Math.PI / 4;
    nose.scale.set(0.85, 1, 0.9);
    nose.position.set(2.45, 1.0, 0);
    locoGroup.add(nose);
  }

  // Roof & Pantograph
  const locoRoof = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.22, 1.15), roofMat);
  locoRoof.position.set(-0.1, 2.05, 0);
  locoGroup.add(locoRoof);

  const panto = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.55, 0.85), roofMat);
  panto.position.set(-0.6, 2.4, 0);
  locoGroup.add(panto);

  // Windshield & Accent Stripe
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.52, 1.15), glassMat);
  windshield.position.set(isVandeBharat ? 1.95 : 2.28, 1.48, 0);
  locoGroup.add(windshield);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.16, 1.46), stripeMat);
  stripe.position.set(-0.1, 1.18, 0);
  locoGroup.add(stripe);

  // Twin glowing headlights
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 2.2,
  });
  const headLamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.8), lampMat);
  headLamp.position.set(isVandeBharat ? 2.65 : 2.34, 0.82, 0);
  locoGroup.add(headLamp);

  // Conical Headlight Beam
  const beamGeo = new THREE.ConeGeometry(1.6, 10, 12, 1, true);
  beamGeo.translate(0, -5, 0);
  beamGeo.rotateZ(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const headlightBeam = new THREE.Mesh(beamGeo, beamMat);
  headlightBeam.position.set(2.4, 0.85, 0);
  locoGroup.add(headlightBeam);

  group.add(locoGroup);

  // 2. Trailing Coaches / Wagons (4 coaches behind loco along -X)
  const coachMat = new THREE.MeshStandardMaterial({
    color: coachColor,
    roughness: isFreight ? 0.8 : 0.38,
    metalness: isFreight ? 0.25 : 0.2,
  });
  const coachCount = isFreight ? 5 : 4;
  for (let i = 1; i <= coachCount; i++) {
    const cx = -i * 4.95;
    const coach = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.35, 1.45), chassisMat);
    base.position.set(0, 0.32, 0);
    coach.add(base);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(4.45, isFreight ? 1.15 : 1.4, 1.38),
      coachMat
    );
    body.position.set(0, isFreight ? 1.0 : 1.18, 0);
    body.castShadow = true;
    coach.add(body);

    if (!isFreight) {
      const winBand = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.42, 1.41), glassMat);
      winBand.position.set(0, 1.32, 0);
      coach.add(winBand);

      const cRoof = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.18, 1.25), roofMat);
      cRoof.position.set(0, 1.95, 0);
      coach.add(cRoof);
    }

    coach.position.set(cx, 0, 0);
    group.add(coach);
  }

  // Proxy raycast hit box (layer 1)
  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(24, 3.4, 3.2),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.set(-8, 1.5, 0);
  hitBox.layers.set(1);
  hitBox.userData = { kind: 'TRAIN', id: train.id };
  group.add(hitBox);

  return { group, hitBox, headlightBeam };
}

export const StationOverview3D: React.FC<StationOverview3DProps> = ({
  state,
  graphicsQuality,
  onSelectSignal,
  onSelectTrain,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const callbacksRef = useRef({ onSelectSignal, onSelectTrain });
  callbacksRef.current = { onSelectSignal, onSelectTrain };

  const [activePreset, setActivePreset] = useState<CameraPreset>('YARD');
  const presetTargetRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  const selectedTrain = state.trains.find((t) => t.id === state.selectedTrainId);

  const applyCameraPreset = (preset: CameraPreset) => {
    setActivePreset(preset);
    const p = CAMERA_PRESETS[preset];
    presetTargetRef.current = {
      pos: new THREE.Vector3(...p.pos),
      target: new THREE.Vector3(...p.target),
    };
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL() || graphicsQuality === 'BALANCED';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      46,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.5,
      500
    );
    camera.position.set(...CAMERA_PRESETS.YARD.pos);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.minDistance = 16;
    controls.maxDistance = 150;
    controls.target.set(...CAMERA_PRESETS.YARD.target);

    controls.addEventListener('start', () => {
      presetTargetRef.current = null;
    });

    // Lighting rig
    const hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x334155, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5d6, 2.0);
    keyLight.position.set(60, 75, 45);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.left = -90;
    keyLight.shadow.camera.right = 90;
    keyLight.shadow.camera.top = 55;
    keyLight.shadow.camera.bottom = -55;
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 220;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const pal = getLightingPalette(stateRef.current.timeOfDay, stateRef.current.weather);
    scene.background = new THREE.Color(pal.skyHex);
    scene.fog = new THREE.FogExp2(pal.skyHex, pal.fogDensity);

    // 1. Extended natural ground & yard ballast bed
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x1c2826,
      roughness: 0.92,
      metalness: 0.05,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(460, 460), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.04;
    ground.receiveShadow = true;
    scene.add(ground);

    const ballastMat = new THREE.MeshStandardMaterial({
      color: 0x2a323d,
      roughness: 0.95,
      metalness: 0.05,
    });
    const ballast = new THREE.Mesh(new THREE.BoxGeometry(176, 0.14, 82), ballastMat);
    ballast.position.set(0, 0.02, 0);
    ballast.receiveShadow = true;
    scene.add(ballast);

    // Natural perimeter tree groves outside yard
    const treeCount = 60;
    const trunkGeo = new THREE.CylinderGeometry(0.35, 0.5, 3.2, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
    const crownGeo = new THREE.ConeGeometry(2.4, 5.2, 7);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x1e4d2b, roughness: 0.85 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < treeCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tx = -110 + (i * 37) % 220;
      const tz = side * (52 + ((i * 19) % 45));
      const sc = 0.85 + ((i * 7) % 30) / 100;
      dummy.position.set(tx, 1.5 * sc, tz);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      dummy.position.set(tx, 4.8 * sc, tz);
      dummy.updateMatrix();
      crowns.setMatrixAt(i, dummy.matrix);
    }
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    scene.add(trunks, crowns);

    // 2. Heritage Station Building + Nameboard + Foot Overbridge
    const stationBuilding = new THREE.Group();
    const bldgBase = new THREE.Mesh(
      new THREE.BoxGeometry(44, 5.8, 9),
      new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.78 })
    );
    bldgBase.position.set(0, 2.9, -43);
    bldgBase.castShadow = true;
    stationBuilding.add(bldgBase);

    const bldgTrim = new THREE.Mesh(
      new THREE.BoxGeometry(45, 0.9, 9.6),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 })
    );
    bldgTrim.position.set(0, 6.1, -43);
    stationBuilding.add(bldgTrim);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const boardTex = makeStationBoardTexture(
      stateRef.current.station.hindiName,
      stateRef.current.station.name,
      stateRef.current.station.code,
      maxAniso
    );
    const boardMesh = new THREE.Mesh(
      new THREE.BoxGeometry(16, 4.2, 0.4),
      new THREE.MeshStandardMaterial({
        map: boardTex,
        emissive: 0xfacc15,
        emissiveMap: boardTex,
        emissiveIntensity: 0.2,
        roughness: 0.5,
      })
    );
    boardMesh.position.set(0, 8.6, -39.2);
    stationBuilding.add(boardMesh);
    scene.add(stationBuilding);

    // Foot Overbridge (FOB) spanning across platforms
    const fobGroup = new THREE.Group();
    const fobMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.4 });
    const fobDeck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.5, 68), fobMat);
    fobDeck.position.set(0, 5.2, 0);
    fobGroup.add(fobDeck);
    const fobRoof = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.25, 68), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.5 }));
    fobRoof.position.set(0, 7.6, 0);
    fobGroup.add(fobRoof);
    [-32, 0, 32].forEach((pz) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 5.2, 8), fobMat);
      col.position.set(0, 2.6, pz);
      fobGroup.add(col);
    });
    scene.add(fobGroup);

    // 3. Platforms + Animated Passengers + Canopy Lights
    const platformLamps: THREE.PointLight[] = [];
    const passengerMeshes: Array<{ mesh: THREE.Mesh; baseX: number; baseZ: number; phase: number }> = [];
    const pfConcreteMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
    const pfEdgeMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.55 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.45, metalness: 0.4 });

    stateRef.current.platforms.forEach((pf) => {
      const x1 = toWorldX(pf.x1);
      const x2 = toWorldX(pf.x2);
      const z = toWorldZ(pf.y);
      const len = Math.abs(x2 - x1);
      const cx = (x1 + x2) / 2;

      const slab = new THREE.Mesh(new THREE.BoxGeometry(len, 0.85, 3.8), pfConcreteMat);
      slab.position.set(cx, 0.425, z);
      slab.receiveShadow = true;
      scene.add(slab);

      const tactile = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.35), pfEdgeMat);
      tactile.position.set(cx, 0.86, z + (pf.side === 'BOTTOM' ? -1.7 : 1.7));
      scene.add(tactile);

      // Platform canopy shelter
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(len * 0.65, 0.18, 3.2), canopyMat);
      canopy.position.set(cx, 3.4, z);
      canopy.castShadow = true;
      scene.add(canopy);

      [-14, 0, 14].forEach((ox) => {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.6, 6), fobMat);
        pillar.position.set(cx + ox, 2.1, z);
        scene.add(pillar);
      });

      // Platform name sign
      const pfSign = new THREE.Mesh(
        new THREE.BoxGeometry(4.5, 1.1, 0.25),
        new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.5 })
      );
      pfSign.position.set(cx - 12, 2.5, z);
      scene.add(pfSign);

      // Warm station lamps for Evening / Night
      const lamp = new THREE.PointLight(0xfde68a, pal.nightFactor * 4.5, 22, 1.6);
      lamp.position.set(cx, 3.1, z);
      scene.add(lamp);
      platformLamps.push(lamp);

      // Passengers & tea stall vendors on platform
      const paxCount = Math.max(4, Math.round(pf.crowdLevel / 12));
      for (let p = 0; p < paxCount; p++) {
        const paxColor = p % 3 === 0 ? 0xf97316 : p % 3 === 1 ? 0x38bdf8 : 0xe2e8f0;
        const pax = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.18, 0.55, 4, 6),
          new THREE.MeshStandardMaterial({ color: paxColor, roughness: 0.7 })
        );
        const px = cx - len * 0.35 + ((p * 7.3) % (len * 0.7));
        const pz = z + ((p % 2 === 0 ? 1 : -1) * 0.55);
        pax.position.set(px, 1.32, pz);
        scene.add(pax);
        passengerMeshes.push({ mesh: pax, baseX: px, baseZ: pz, phase: p * 1.3 });
      }
    });

    // 4. Track Segments, Steel Rails, Sleepers, & Route Status Glow Strips
    const railMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.88, roughness: 0.25 });
    const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 });
    const segmentStripMap = new Map<string, THREE.Mesh>();

    stateRef.current.segments.forEach((seg) => {
      const p1x = toWorldX(seg.x1);
      const p1z = toWorldZ(seg.y1);
      const p2x = toWorldX(seg.x2);
      const p2z = toWorldZ(seg.y2);
      const dx = p2x - p1x;
      const dz = p2z - p1z;
      const len = Math.hypot(dx, dz);
      const angle = Math.atan2(dz, dx);

      const segGroup = new THREE.Group();
      segGroup.position.set((p1x + p2x) / 2, 0.14, (p1z + p2z) / 2);
      segGroup.rotation.y = -angle;

      // Twin steel rails
      [-0.48, 0.48].forEach((rz) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, 0.09), railMat);
        rail.position.set(0, 0.08, rz);
        segGroup.add(rail);
      });

      // Instanced sleepers along segment
      const sCount = Math.max(2, Math.floor(len / 1.1));
      const sleeperGeo = new THREE.BoxGeometry(0.24, 0.07, 1.5);
      const sleepers = new THREE.InstancedMesh(sleeperGeo, sleeperMat, sCount);
      for (let i = 0; i < sCount; i++) {
        const sx = -len / 2 + (i + 0.5) * (len / sCount);
        dummy.position.set(sx, 0.01, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        sleepers.setMatrixAt(i, dummy.matrix);
      }
      sleepers.computeBoundingSphere();
      segGroup.add(sleepers);

      // Route / occupancy glowing status strip in center of track
      const stripMat = new THREE.MeshBasicMaterial({
        color: 0x334155,
        transparent: true,
        opacity: 0,
      });
      const strip = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.45), stripMat);
      strip.position.set(0, 0.12, 0);
      strip.userData = { segId: seg.id };
      segGroup.add(strip);
      segmentStripMap.set(seg.id, strip);

      scene.add(segGroup);
    });

    // OHE Electrification Portals
    if (stateRef.current.station.electrified) {
      const oheMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.75, roughness: 0.35 });
      [-55, -28, 28, 55].forEach((ox) => {
        const mastL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 5.2, 0.35), oheMat);
        mastL.position.set(ox, 2.6, -34);
        const mastR = new THREE.Mesh(new THREE.BoxGeometry(0.35, 5.2, 0.35), oheMat);
        mastR.position.set(ox, 2.6, 34);
        const cross = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 68), oheMat);
        cross.position.set(ox, 4.9, 0);
        scene.add(mastL, mastR, cross);
      });
    }

    // 5. 3D Colour-Light Signals (Interactive Raycast Layer 1)
    const clickableMeshes: THREE.Object3D[] = [];
    const signalLightRefs = new Map<
      string,
      { red: THREE.Mesh; yellow: THREE.Mesh; green: THREE.Mesh; ring: THREE.Mesh }
    >();

    stateRef.current.signals.forEach((sig) => {
      const sg = new THREE.Group();
      sg.position.set(toWorldX(sig.x), 0.12, toWorldZ(sig.y));

      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.12, 3.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.35 })
      );
      post.position.y = 1.6;
      sg.add(post);

      const hood = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 1.35, 0.42),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 })
      );
      hood.position.y = 3.1;
      sg.add(hood);

      const makeLens = (yOff: number) => {
        const m = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 10, 10),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0x000000 })
        );
        m.position.set(sig.direction === 'UP' ? -0.22 : 0.22, yOff, 0);
        sg.add(m);
        return m;
      };

      const green = makeLens(3.45);
      const yellow = makeLens(3.1);
      const red = makeLens(2.75);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.8, 1.05, 20),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      ring.visible = false;
      sg.add(ring);

      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4, 1.4, 4.4, 8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.y = 2.2;
      hit.layers.set(1);
      hit.userData = { kind: 'SIGNAL', id: sig.id };
      sg.add(hit);
      clickableMeshes.push(hit);

      signalLightRefs.set(sig.id, { red, yellow, green, ring });
      scene.add(sg);
    });

    // 6. 3D Point Switch Beacons
    const pointBeaconRefs = new Map<string, THREE.Mesh>();
    stateRef.current.points.forEach((pt) => {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.4, 0.7),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 })
      );
      box.position.set(toWorldX(pt.x), 0.32, toWorldZ(pt.y));
      scene.add(box);
      pointBeaconRefs.set(pt.id, box);
    });

    // 7. Rain Streak Particle System
    const rainCount = 320;
    const rainGeo = new THREE.BoxGeometry(0.05, 1.5, 0.05);
    const rainMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.42 });
    const rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
    const rainSeeds = Array.from({ length: rainCount }, (_, i) => ({
      x: ((i * 29) % 170) - 85,
      y: (i * 17) % 42,
      z: ((i * 41) % 90) - 45,
    }));
    rainMesh.frustumCulled = false;
    rainMesh.visible = false;
    scene.add(rainMesh);

    // Dynamic Train Mesh Pool
    const trainMeshes = new Map<
      string,
      { group: THREE.Group; hitBox: THREE.Mesh; headlightBeam: THREE.Mesh }
    >();

    // Raycaster for clicks & taps
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 7) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointerNdc, camera);
      const targets = [
        ...clickableMeshes,
        ...Array.from(trainMeshes.values()).map((v) => v.hitBox),
      ];
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length > 0) {
        const ud = hits[0].object.userData;
        if (ud.kind === 'SIGNAL') callbacksRef.current.onSelectSignal(ud.id);
        else if (ud.kind === 'TRAIN') callbacksRef.current.onSelectTrain(ud.id);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObs = new ResizeObserver(onResize);
    resizeObs.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Animation Loop
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let lastLitKey = '';

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(0.1, clock.getDelta());
      const elapsed = clock.getElapsedTime();
      const cur = stateRef.current;

      // Update Time-of-Day & Weather Lighting dynamically when changed
      const litKey = `${cur.timeOfDay}:${cur.weather}`;
      if (litKey !== lastLitKey) {
        lastLitKey = litKey;
        const p = getLightingPalette(cur.timeOfDay, cur.weather);
        (scene.background as THREE.Color).setHex(p.skyHex);
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.setHex(p.skyHex);
          scene.fog.density = p.fogDensity;
        }
        keyLight.color.setHex(p.sunColor);
        keyLight.intensity = p.sunIntensity;
        keyLight.position.set(...p.sunPos);
        hemiLight.color.setHex(p.hemiSky);
        hemiLight.groundColor.setHex(p.hemiGround);
        hemiLight.intensity = p.hemiIntensity;
        platformLamps.forEach((l) => {
          l.intensity = p.nightFactor * 5.0;
        });
      }

      // Smooth Camera Preset damping
      if (presetTargetRef.current) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, presetTargetRef.current.pos.x, 5, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, presetTargetRef.current.pos.y, 5, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, presetTargetRef.current.pos.z, 5, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, presetTargetRef.current.target.x, 5, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, presetTargetRef.current.target.y, 5, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, presetTargetRef.current.target.z, 5, delta);
        _vec3.copy(camera.position).sub(presetTargetRef.current.pos);
        if (_vec3.length() < 0.25) {
          presetTargetRef.current = null;
        }
      }

      controls.update();

      // Update Track Route/Occupancy Strips
      for (const seg of cur.segments) {
        const strip = segmentStripMap.get(seg.id);
        if (!strip) continue;
        const mat = strip.material as THREE.MeshBasicMaterial;
        if (seg.obstructed) {
          mat.color.setHex(0xf97316);
          mat.opacity = 0.85;
        } else if (seg.occupiedByTrainId) {
          mat.color.setHex(0xef4444);
          mat.opacity = 0.82;
        } else if (seg.lockedByRouteId) {
          mat.color.setHex(0x10b981);
          mat.opacity = 0.8;
        } else if (seg.proposedByRouteId) {
          mat.color.setHex(0xf59e0b);
          mat.opacity = 0.45 + 0.35 * Math.sin(elapsed * 5);
        } else {
          mat.opacity = 0;
        }
      }

      // Update Signal Aspects
      for (const sig of cur.signals) {
        const refs = signalLightRefs.get(sig.id);
        if (!refs) continue;
        const setLamp = (m: THREE.Mesh, on: boolean, hex: number) => {
          const mat = m.material as THREE.MeshStandardMaterial;
          mat.color.setHex(on ? hex : 0x1e293b);
          mat.emissive.setHex(on ? hex : 0x000000);
          mat.emissiveIntensity = on ? 2.5 : 0;
        };
        setLamp(refs.red, sig.aspect === 'RED', 0xef4444);
        setLamp(refs.yellow, sig.aspect === 'YELLOW', 0xfacc15);
        setLamp(refs.green, sig.aspect === 'GREEN', 0x22c55e);
        refs.ring.visible = sig.id === cur.selectedSignalId;
      }

      // Update Point Beacons
      for (const pt of cur.points) {
        const box = pointBeaconRefs.get(pt.id);
        if (!box) continue;
        const mat = box.material as THREE.MeshStandardMaterial;
        mat.color.setHex(
          pt.faulted ? 0xef4444 : pt.locked ? 0x10b981 : pt.position === 'REVERSE' ? 0xf59e0b : 0x475569
        );
      }

      // Sync Active Trains
      const activeIds = new Set(cur.trains.map((t) => t.id));
      for (const [tid, entry] of trainMeshes.entries()) {
        if (!activeIds.has(tid)) {
          scene.remove(entry.group);
          trainMeshes.delete(tid);
        }
      }
      for (const tr of cur.trains) {
        let entry = trainMeshes.get(tr.id);
        if (!entry) {
          entry = buildTrainGroup(tr);
          scene.add(entry.group);
          trainMeshes.set(tr.id, entry);
        }
        entry.group.position.set(toWorldX(tr.x), 0.14, toWorldZ(tr.y));
        entry.group.rotation.y = -tr.angleRad;
        const beamMat = entry.headlightBeam.material as THREE.MeshBasicMaterial;
        beamMat.opacity = cur.timeOfDay === 'NIGHT' || cur.weather === 'FOG' ? 0.28 : 0.12;
      }

      // Subtle animated passengers strolling on platforms
      for (const pax of passengerMeshes) {
        pax.mesh.position.x = pax.baseX + Math.sin(elapsed * 0.6 + pax.phase) * 0.85;
      }

      // Rain animation
      const isRaining = cur.weather === 'RAIN' || cur.weather === 'HEAVY_RAIN';
      rainMesh.visible = isRaining;
      if (isRaining) {
        const spd = cur.weather === 'HEAVY_RAIN' ? 42 : 28;
        for (let i = 0; i < rainCount; i++) {
          const rs = rainSeeds[i];
          const ry = (rs.y - elapsed * spd + 420) % 42;
          dummy.position.set(rs.x, ry, rs.z);
          dummy.scale.set(1, cur.weather === 'HEAVY_RAIN' ? 1.35 : 1, 1);
          dummy.updateMatrix();
          rainMesh.setMatrixAt(i, dummy.matrix);
        }
        rainMesh.instanceMatrix.needsUpdate = true;
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      boardTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [state.station.code, graphicsQuality]);

  return (
    <div className="relative w-full h-full min-h-[340px] bg-[#0B111A] overflow-hidden select-none">
      {/* Isolated WebGL Mount Container */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Minimal Top-Left Selected Train / Camera Readout (No backdrop-blur over WebGL) */}
      <div className="absolute top-3 left-3 px-3 py-1.5 rounded-lg bg-[#0B111A]/90 border border-slate-700/80 text-xs text-slate-200 pointer-events-none">
        <div className="flex items-center gap-2">
          <Eye className="w-3.5 h-3.5 text-amber-400" />
          <span className="font-semibold">3D Station Overview</span>
          {selectedTrain && (
            <>
              <span className="text-slate-500">·</span>
              <span className="font-mono text-amber-300">
                {selectedTrain.number} ({Math.round(selectedTrain.currentSpeedKmh)} km/h)
              </span>
            </>
          )}
        </div>
      </div>

      {/* Unified Bottom Dock: Camera Presets & Track Legend (No backdrop-blur over WebGL) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 max-w-[96%] flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 rounded-lg bg-[#0B111A]/92 border border-slate-700/90 text-[11px]">
        <div className="flex items-center gap-1">
          {(
            [
              ['YARD', 'Yard 3D'],
              ['CABIN', 'SM Cabin'],
              ['WEST', 'West Throat'],
              ['EAST', 'East Throat'],
            ] as Array<[CameraPreset, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => applyCameraPreset(id)}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activePreset === id
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => applyCameraPreset('YARD')}
            title="Reset 3D camera"
            className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        <span className="hidden md:inline text-slate-600">|</span>

        <div className="hidden md:flex items-center gap-3 text-slate-300">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-1 bg-amber-400 rounded" />
            AI Proposed
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-1 bg-emerald-400 rounded" />
            Locked
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-1 bg-red-500 rounded" />
            Occupied
          </span>
        </div>
      </div>
    </div>
  );
};
