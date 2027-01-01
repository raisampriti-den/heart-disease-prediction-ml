import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { bpmToFrequency, sampleCardiacPhase } from '../utils/cardiacMath';

interface HeartHero3DProps {
  externalPhaseRef?: React.MutableRefObject<number>;
  onHoverRegionChange?: (region: string | null) => void;
  onBpmChange?: (bpm: number) => void;
  className?: string;
}

const REGION_DESCRIPTIONS: Record<string, string> = {
  'Left Ventricle': 'Primary muscular pumping chamber ejecting oxygenated blood',
  'Right Ventricle': 'Anterior crescent chamber directing blood to the lungs',
  'Left Atrium': 'Upper chamber receiving oxygen-rich pulmonary blood',
  'Right Atrium': 'Upper right chamber receiving systemic venous return',
  'Aortic Arch': 'Main systemic arterial arch branching to upper body',
  'Pulmonary Trunk': 'Muted-teal arterial trunk carrying blood to both lungs',
  'Vena Cava': 'Major venous conduits returning blood to the right atrium',
  'Coronary Arteries': 'Epicardial vessels supplying the myocardium itself',
};

function createProceduralMyocardiumBump(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 200; i++) {
      const y = (i / 200) * size;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(210,210,210,0.16)' : 'rgba(60,60,60,0.16)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 12) {
        const wave = Math.sin((x / size) * Math.PI * 2 + i * 0.22) * 3.5;
        if (x === 0) ctx.moveTo(x, y + wave);
        else ctx.lineTo(x, y + wave);
      }
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createSoftGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(238, 111, 104, 0.55)');
    grad.addColorStop(0.32, 'rgba(244, 182, 194, 0.28)');
    grad.addColorStop(0.65, 'rgba(77, 158, 155, 0.12)');
    grad.addColorStop(1, 'rgba(9, 19, 30, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Smooth organic rounded end cap for vessels so they read as sculpted glass tubes */
function addVesselCollar(
  parent: THREE.Group,
  pos: THREE.Vector3,
  dir: THREE.Vector3,
  radius: number,
  mat: THREE.Material,
  region: string,
  register: (obj: THREE.Object3D, label: string) => void,
) {
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.94, radius * 0.17, 10, 24),
    mat,
  );
  collar.position.copy(pos);
  const up = new THREE.Vector3(0, 0, 1);
  collar.quaternion.setFromUnitVectors(up, dir.clone().normalize());
  register(collar, region);
  parent.add(collar);
}

/**
 * Create a smooth parametric anatomical ventricular body using displaced sphere
 * for a cohesive, silky organic silhouette without awkward glued-on spheres.
 */
function createSculptedHeartChamberGeometry(
  sx: number,
  sy: number,
  sz: number,
  taperBottom: number,
  skewX: number,
  skewZ: number,
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 44, 34);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Smoothly taper bottom toward the anatomical apex
    const normY = (y + 1) * 0.5; // 0 = bottom apex, 1 = top base
    const taper = 1 - taperBottom * Math.pow(1 - normY, 1.45);
    // Gentle muscular shoulder fullness on upper lateral wall
    const shoulder = 1 + 0.14 * Math.sin(normY * Math.PI) * (normY > 0.45 ? 1 : 0.35);

    x = x * sx * taper * shoulder + (1 - normY) * skewX;
    z = z * sz * taper * (0.94 + 0.08 * Math.sin(normY * Math.PI)) + (1 - normY) * skewZ;
    y = y * sy;

    // Slight anterior-posterior organic curvature
    z += Math.sin(x * 1.4) * 0.04;

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildAnatomicalHeart(bumpTex: THREE.CanvasTexture) {
  const heartGroup = new THREE.Group();
  const interactables: THREE.Object3D[] = [];

  const registerPart = (obj: THREE.Object3D, label: string) => {
    obj.userData.region = label;
    interactables.push(obj);
  };

  // Rich frosted rose-coral borosilicate materials (deep enough to avoid ACES whiteout)
  const lvMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#C84B55'),
    emissive: new THREE.Color('#8A1F31'),
    emissiveIntensity: 0.34,
    roughness: 0.36,
    metalness: 0.04,
    clearcoat: 0.65,
    clearcoatRoughness: 0.28,
    sheen: 0.7,
    sheenColor: new THREE.Color('#F7D6DC'),
    bumpMap: bumpTex,
    bumpScale: 0.022,
  });

  const rvMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#B2475D'),
    emissive: new THREE.Color('#6F1E33'),
    emissiveIntensity: 0.28,
    roughness: 0.4,
    metalness: 0.04,
    clearcoat: 0.56,
    clearcoatRoughness: 0.32,
    sheen: 0.65,
    sheenColor: new THREE.Color('#F4B6C2'),
    bumpMap: bumpTex,
    bumpScale: 0.02,
  });

  const atriaMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#C46677'),
    emissive: new THREE.Color('#6E2538'),
    emissiveIntensity: 0.22,
    roughness: 0.44,
    metalness: 0.02,
    clearcoat: 0.48,
    clearcoatRoughness: 0.34,
    sheen: 0.6,
    sheenColor: new THREE.Color('#FCEBEF'),
  });

  const aortaMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#DC605D'),
    emissive: new THREE.Color('#7C232A'),
    emissiveIntensity: 0.3,
    roughness: 0.3,
    metalness: 0.05,
    clearcoat: 0.75,
    clearcoatRoughness: 0.2,
    sheen: 0.5,
    sheenColor: new THREE.Color('#FFD9D2'),
  });

  const tealVesselMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#348986'),
    emissive: new THREE.Color('#134241'),
    emissiveIntensity: 0.35,
    roughness: 0.3,
    metalness: 0.08,
    clearcoat: 0.72,
    clearcoatRoughness: 0.22,
    sheen: 0.45,
    sheenColor: new THREE.Color('#A7DBD8'),
  });

  const coronaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#FFD8D0'),
    emissive: new THREE.Color('#FF786E'),
    emissiveIntensity: 0.92,
    roughness: 0.22,
    metalness: 0.08,
  });

  // --- Ventricles Group (contracts harmoniously on lub-dub) ---
  const ventriclesGroup = new THREE.Group();
  heartGroup.add(ventriclesGroup);

  // Unified sculpted Left Ventricle sweeping down to a graceful apex
  const lvGeo = createSculptedHeartChamberGeometry(0.84, 1.18, 0.78, 0.64, 0.42, 0.08);
  const lvMesh = new THREE.Mesh(lvGeo, lvMat);
  lvMesh.position.set(0.24, -0.22, -0.02);
  lvMesh.rotation.set(0.06, 0.14, -0.22);
  lvMesh.castShadow = true;
  registerPart(lvMesh, 'Left Ventricle');
  ventriclesGroup.add(lvMesh);

  // Sculpted Right Ventricle wrapping smoothly across anterior face
  const rvGeo = createSculptedHeartChamberGeometry(0.68, 0.98, 0.64, 0.6, 0.34, -0.08);
  const rvMesh = new THREE.Mesh(rvGeo, rvMat);
  rvMesh.position.set(-0.26, -0.14, 0.22);
  rvMesh.rotation.set(0.1, -0.22, -0.12);
  rvMesh.castShadow = true;
  registerPart(rvMesh, 'Right Ventricle');
  ventriclesGroup.add(rvMesh);

  // --- Glowing Coronary Arteries hugging the interventricular sulcus ---
  const ladCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.04, 0.56, 0.62),
    new THREE.Vector3(0.02, 0.22, 0.76),
    new THREE.Vector3(0.14, -0.18, 0.74),
    new THREE.Vector3(0.32, -0.62, 0.58),
    new THREE.Vector3(0.5, -0.98, 0.3),
  ]);
  const ladMesh = new THREE.Mesh(new THREE.TubeGeometry(ladCurve, 32, 0.032, 10, false), coronaryMat);
  registerPart(ladMesh, 'Coronary Arteries');
  ventriclesGroup.add(ladMesh);

  const diagBranch1 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.04, 0.14, 0.76),
    new THREE.Vector3(0.38, -0.02, 0.78),
    new THREE.Vector3(0.7, -0.22, 0.58),
    new THREE.Vector3(0.86, -0.46, 0.28),
  ]);
  const diag1Mesh = new THREE.Mesh(new THREE.TubeGeometry(diagBranch1, 22, 0.022, 8, false), coronaryMat);
  registerPart(diag1Mesh, 'Coronary Arteries');
  ventriclesGroup.add(diag1Mesh);

  const diagBranch2 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.16, -0.22, 0.73),
    new THREE.Vector3(0.46, -0.38, 0.68),
    new THREE.Vector3(0.7, -0.6, 0.42),
  ]);
  const diag2Mesh = new THREE.Mesh(new THREE.TubeGeometry(diagBranch2, 20, 0.019, 8, false), coronaryMat);
  registerPart(diag2Mesh, 'Coronary Arteries');
  ventriclesGroup.add(diag2Mesh);

  const rcaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.24, 0.48, 0.62),
    new THREE.Vector3(-0.54, 0.22, 0.66),
    new THREE.Vector3(-0.7, -0.14, 0.48),
    new THREE.Vector3(-0.56, -0.54, 0.26),
  ]);
  const rcaMesh = new THREE.Mesh(new THREE.TubeGeometry(rcaCurve, 22, 0.024, 8, false), coronaryMat);
  registerPart(rcaMesh, 'Coronary Arteries');
  ventriclesGroup.add(rcaMesh);

  const fineVeinCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.5, 0.02, 0.62),
    new THREE.Vector3(-0.34, -0.28, 0.68),
    new THREE.Vector3(-0.18, -0.62, 0.56),
  ]);
  const fineVeinMesh = new THREE.Mesh(new THREE.TubeGeometry(fineVeinCurve, 18, 0.014, 8, false), coronaryMat);
  registerPart(fineVeinMesh, 'Coronary Arteries');
  ventriclesGroup.add(fineVeinMesh);

  // --- Snugly Tucked Atria Group ---
  const atriaGroup = new THREE.Group();
  heartGroup.add(atriaGroup);

  const rightAtriumGeo = createSculptedHeartChamberGeometry(0.44, 0.52, 0.44, 0.12, -0.05, 0.04);
  const rightAtrium = new THREE.Mesh(rightAtriumGeo, atriaMat);
  rightAtrium.position.set(-0.52, 0.46, -0.08);
  rightAtrium.rotation.set(0.1, 0.2, 0.15);
  registerPart(rightAtrium, 'Right Atrium');
  atriaGroup.add(rightAtrium);

  const leftAtriumGeo = createSculptedHeartChamberGeometry(0.46, 0.42, 0.4, 0.1, 0.08, 0.06);
  const leftAtrium = new THREE.Mesh(leftAtriumGeo, atriaMat);
  leftAtrium.position.set(0.42, 0.48, -0.18);
  leftAtrium.rotation.set(0.12, -0.18, -0.16);
  registerPart(leftAtrium, 'Left Atrium');
  atriaGroup.add(leftAtrium);

  // Tucked left auricle crescent
  const auricleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.42, 0.56, 0.06),
    new THREE.Vector3(0.54, 0.5, 0.34),
    new THREE.Vector3(0.36, 0.44, 0.52),
  ]);
  const leftAuricle = new THREE.Mesh(new THREE.TubeGeometry(auricleCurve, 16, 0.15, 14, false), lvMat);
  registerPart(leftAuricle, 'Left Atrium');
  atriaGroup.add(leftAuricle);

  // --- Great Vessels with smooth rounded collars ---
  const aortaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.08, 0.44, -0.02),
    new THREE.Vector3(0.16, 1.04, 0.02),
    new THREE.Vector3(0.02, 1.42, -0.12),
    new THREE.Vector3(-0.24, 1.38, -0.34),
    new THREE.Vector3(-0.3, 0.94, -0.52),
  ]);
  const aortaArch = new THREE.Mesh(new THREE.TubeGeometry(aortaCurve, 32, 0.21, 18, false), aortaMat);
  aortaArch.castShadow = true;
  registerPart(aortaArch, 'Aortic Arch');
  heartGroup.add(aortaArch);

  const branchDefs = [
    { start: [0.13, 1.34, -0.05], end: [0.22, 1.8, -0.08], r: 0.078 },
    { start: [-0.01, 1.42, -0.14], end: [-0.02, 1.86, -0.17], r: 0.066 },
    { start: [-0.16, 1.38, -0.26], end: [-0.24, 1.8, -0.29], r: 0.064 },
  ];
  branchDefs.forEach((b) => {
    const startV = new THREE.Vector3(...(b.start as [number, number, number]));
    const endV = new THREE.Vector3(...(b.end as [number, number, number]));
    const c = new THREE.LineCurve3(startV, endV);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(c, 8, b.r, 14, false), aortaMat);
    registerPart(mesh, 'Aortic Arch');
    heartGroup.add(mesh);
    addVesselCollar(heartGroup, endV, endV.clone().sub(startV), b.r, aortaMat, 'Aortic Arch', registerPart);
  });

  // Pulmonary Trunk bifurcating gracefully in rich muted teal
  const pulmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.22, 0.36, 0.26),
    new THREE.Vector3(-0.18, 0.88, 0.36),
    new THREE.Vector3(0.08, 1.02, 0.18),
    new THREE.Vector3(0.46, 1.02, 0.04),
  ]);
  const pulmTrunk = new THREE.Mesh(new THREE.TubeGeometry(pulmCurve, 28, 0.165, 16, false), tealVesselMat);
  registerPart(pulmTrunk, 'Pulmonary Trunk');
  heartGroup.add(pulmTrunk);
  addVesselCollar(heartGroup, new THREE.Vector3(0.46, 1.02, 0.04), new THREE.Vector3(1, 0, -0.3), 0.165, tealVesselMat, 'Pulmonary Trunk', registerPart);

  const pulmRightCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.02, 0.99, 0.18),
    new THREE.Vector3(-0.34, 0.99, 0.06),
    new THREE.Vector3(-0.62, 0.96, -0.08),
  ]);
  const pulmRight = new THREE.Mesh(new THREE.TubeGeometry(pulmRightCurve, 18, 0.125, 14, false), tealVesselMat);
  registerPart(pulmRight, 'Pulmonary Trunk');
  heartGroup.add(pulmRight);

  // Superior & Inferior Vena Cava with rounded collars
  const svcStart = new THREE.Vector3(-0.56, 0.56, -0.14);
  const svcEnd = new THREE.Vector3(-0.56, 1.56, -0.18);
  const svcMesh = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.LineCurve3(svcStart, svcEnd), 10, 0.165, 16, false),
    tealVesselMat,
  );
  registerPart(svcMesh, 'Vena Cava');
  heartGroup.add(svcMesh);
  addVesselCollar(heartGroup, svcEnd, svcEnd.clone().sub(svcStart), 0.165, tealVesselMat, 'Vena Cava', registerPart);

  const ivcStart = new THREE.Vector3(-0.48, 0.12, -0.22);
  const ivcEnd = new THREE.Vector3(-0.48, -0.78, -0.32);
  const ivcMesh = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.LineCurve3(ivcStart, ivcEnd), 8, 0.145, 14, false),
    tealVesselMat,
  );
  registerPart(ivcMesh, 'Vena Cava');
  heartGroup.add(ivcMesh);
  addVesselCollar(heartGroup, ivcEnd, ivcEnd.clone().sub(ivcStart), 0.145, tealVesselMat, 'Vena Cava', registerPart);

  heartGroup.rotation.set(0.06, -0.2, 0.05);

  return {
    heartGroup,
    ventriclesGroup,
    atriaGroup,
    lvMat,
    rvMat,
    coronaryMat,
    interactables,
  };
}

export function HeartHero3D({
  externalPhaseRef,
  onHoverRegionChange,
  onBpmChange,
  className = '',
}: HeartHero3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const hoverRegionCbRef = useRef(onHoverRegionChange);
  hoverRegionCbRef.current = onHoverRegionChange;
  const bpmCbRef = useRef(onBpmChange);
  bpmCbRef.current = onBpmChange;

  const [hoveredRegion, setHoveredRegion] = useState<string | null>(null);
  const [fallbackMode, setFallbackMode] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallbackMode(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);

    const width = Math.max(240, container.clientWidth);
    const height = Math.max(280, container.clientHeight);
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0, 0.14, 8.2);
    camera.lookAt(0, 0.1, 0);

    // Calibrated lighting rig preserving deep rose-coral shadows & luminous rim
    const hemiLight = new THREE.HemisphereLight('#F7D6DC', '#0F2236', 0.62);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFDCD4', 1.65);
    keyLight.position.set(4.8, 5.2, 5.4);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#63AEAB', 1.85);
    rimLight.position.set(-5.2, 2.0, -3.2);
    scene.add(rimLight);

    const blushFill = new THREE.PointLight('#F27970', 1.4, 10);
    blushFill.position.set(1.4, -1.6, 3.2);
    scene.add(blushFill);

    // Soft radial luminous glow sprite behind the heart
    const glowTex = createSoftGlowSpriteTexture();
    const glowMat = new THREE.SpriteMaterial({
      map: glowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    const glowSprite = new THREE.Sprite(glowMat);
    glowSprite.position.set(0.05, 0.06, -1.6);
    glowSprite.scale.set(5.4, 5.4, 1);
    scene.add(glowSprite);

    const bumpTex = createProceduralMyocardiumBump();
    const {
      heartGroup,
      ventriclesGroup,
      atriaGroup,
      lvMat,
      rvMat,
      coronaryMat,
      interactables,
    } = buildAnatomicalHeart(bumpTex);
    heartGroup.position.set(0, 0.06, 0);
    scene.add(heartGroup);

    // Refined pulsing orbital rings sized comfortably inside the hero frame
    const ringsGroup = new THREE.Group();
    ringsGroup.position.set(0, 0.06, 0);
    scene.add(ringsGroup);

    const ringDefs = [
      { radius: 1.98, tube: 0.015, color: '#F4B6C2', opacity: 0.56, rot: [1.18, 0.25, 0.1] },
      { radius: 2.28, tube: 0.012, color: '#63AEAB', opacity: 0.44, rot: [1.34, -0.45, -0.18] },
      { radius: 2.54, tube: 0.009, color: '#EE6F68', opacity: 0.28, rot: [0.98, 0.52, 0.3] },
    ];
    const rings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; baseOpacity: number }> = [];
    ringDefs.forEach((def) => {
      const geo = new THREE.TorusGeometry(def.radius, def.tube, 10, 96);
      const mat = new THREE.MeshBasicMaterial({
        color: def.color,
        transparent: true,
        opacity: def.opacity,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.set(def.rot[0], def.rot[1], def.rot[2]);
      ringsGroup.add(mesh);
      rings.push({ mesh, mat, baseOpacity: def.opacity });
    });

    // Instanced orbiting micro-particles
    const particleCount = 30;
    const pGeo = new THREE.SphereGeometry(0.026, 8, 8);
    const pMat = new THREE.MeshBasicMaterial({
      color: '#FCEBEF',
      transparent: true,
      opacity: 0.72,
    });
    const particles = new THREE.InstancedMesh(pGeo, pMat, particleCount);
    particles.frustumCulled = false;
    const pBase: Array<{ angle: number; radius: number; y: number; speed: number; scale: number }> = [];
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    const paletteHex = ['#F4B6C2', '#63AEAB', '#FCEBEF', '#EE6F68'];

    for (let i = 0; i < particleCount; i++) {
      const angle = (i / particleCount) * Math.PI * 2 + (i % 3) * 0.4;
      const radius = 1.85 + (i % 5) * 0.22;
      const y = ((i % 7) - 3) * 0.4;
      const speed = 0.08 + (i % 4) * 0.03;
      const scale = 0.6 + (i % 3) * 0.35;
      pBase.push({ angle, radius, y, speed, scale });
      dummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      particles.setMatrixAt(i, dummy.matrix);
      tint.set(paletteHex[i % paletteHex.length]);
      particles.setColorAt(i, tint);
    }
    particles.instanceMatrix.needsUpdate = true;
    if (particles.instanceColor) particles.instanceColor.needsUpdate = true;
    scene.add(particles);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const pointer = new THREE.Vector2(99, 99);
    let targetRotX = 0.06;
    let targetRotY = -0.2;
    let curRotX = 0.06;
    let curRotY = -0.2;
    let isHovered = false;
    let currentBpm = 68;
    let lastReportedBpm = 68;
    let phase = 0;
    let elapsed = 0;
    let lastRaycast = 0;
    let activeRegion: string | null = null;
    const raycaster = new THREE.Raycaster();
    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const handlePointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      pointer.set(nx, ny);
      isHovered = true;
      targetRotY = -0.2 + nx * 0.42;
      targetRotX = 0.06 - ny * 0.24;

      const now = performance.now();
      if (now - lastRaycast > 80) {
        lastRaycast = now;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(interactables, false);
        const nextRegion = hits.length > 0 ? (hits[0].object.userData.region as string) : null;
        if (nextRegion !== activeRegion) {
          activeRegion = nextRegion;
          setHoveredRegion(nextRegion);
          hoverRegionCbRef.current?.(nextRegion);
        }
      }
    };

    const handlePointerLeave = () => {
      isHovered = false;
      targetRotX = 0.06;
      targetRotY = -0.2;
      if (activeRegion !== null) {
        activeRegion = null;
        setHoveredRegion(null);
        hoverRegionCbRef.current?.(null);
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);

    const handleResize = () => {
      if (!container || disposed) return;
      const w = Math.max(240, container.clientWidth);
      const h = Math.max(280, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      const targetBpm = isHovered ? 86 : 68;
      currentBpm = THREE.MathUtils.damp(currentBpm, targetBpm, 3.2, dt);
      if (Math.abs(Math.round(currentBpm) - lastReportedBpm) >= 2) {
        lastReportedBpm = Math.round(currentBpm);
        bpmCbRef.current?.(lastReportedBpm);
      }

      if (!prefersReduced) {
        phase = (phase + dt * bpmToFrequency(currentBpm)) % 1;
      } else {
        phase = 0.31;
      }

      if (externalPhaseRef) {
        externalPhaseRef.current = phase;
      }

      const cardiac = sampleCardiacPhase(phase);
      const vPulse = prefersReduced ? 0 : cardiac.ventricularPulse;
      const aPulse = prefersReduced ? 0 : cardiac.atrialPulse;

      const vScale = 1 + vPulse * 0.068;
      ventriclesGroup.scale.set(vScale, 1 + vPulse * 0.044, vScale * 1.015);
      const aScale = 1 + aPulse * 0.048;
      atriaGroup.scale.set(aScale, aScale, aScale);

      const hoverBoost = isHovered ? 0.16 : 0;
      lvMat.emissiveIntensity = 0.32 + vPulse * 0.38 + hoverBoost;
      rvMat.emissiveIntensity = 0.26 + vPulse * 0.28 + hoverBoost * 0.8;
      coronaryMat.emissiveIntensity = 0.85 + vPulse * 1.15 + hoverBoost * 1.2;
      glowMat.opacity = 0.65 + vPulse * 0.25 + (isHovered ? 0.1 : 0);
      const glowScale = 5.2 + vPulse * 0.7;
      glowSprite.scale.set(glowScale, glowScale, 1);

      const idleSway = prefersReduced ? 0 : Math.sin(elapsed * 0.55) * 0.08;
      curRotX = THREE.MathUtils.damp(curRotX, targetRotX, 4.5, dt);
      curRotY = THREE.MathUtils.damp(curRotY, targetRotY + idleSway, 4.5, dt);
      heartGroup.rotation.x = curRotX;
      heartGroup.rotation.y = curRotY;
      heartGroup.position.y = 0.06 + (prefersReduced ? 0 : Math.sin(elapsed * 1.15) * 0.055);

      rings.forEach((ring, idx) => {
        const ringExpand = 1 + vPulse * (0.04 + idx * 0.02);
        ring.mesh.scale.setScalar(ringExpand);
        ring.mesh.rotation.z += dt * (idx % 2 === 0 ? 0.09 : -0.06) * (prefersReduced ? 0 : 1);
        ring.mat.opacity = ring.baseOpacity + vPulse * 0.18;
      });

      if (!prefersReduced) {
        for (let i = 0; i < particleCount; i++) {
          const item = pBase[i];
          const a = item.angle + elapsed * item.speed;
          const r = item.radius + vPulse * 0.07;
          dummy.position.set(
            Math.cos(a) * r,
            item.y + Math.sin(elapsed * 0.8 + i) * 0.11,
            Math.sin(a) * r,
          );
          dummy.scale.setScalar(item.scale * (1 + vPulse * 0.18));
          dummy.updateMatrix();
          particles.setMatrixAt(i, dummy.matrix);
        }
        particles.instanceMatrix.needsUpdate = true;
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
      bumpTex.dispose();
      glowTex.dispose();
      envTarget.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [externalPhaseRef]);

  return (
    <div className={`relative w-full h-full min-h-[340px] ${className}`}>
      {fallbackMode ? (
        <div className="flex items-center justify-center w-full h-full">
          <img
            src="/src/assets/images/cardiac_lab_studio_1798710249448.jpg"
            alt="Translucent frosted coral glass anatomical heart model in a calm cardiac research studio"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover rounded-3xl cv-float"
          />
        </div>
      ) : (
        <div
          ref={mountRef}
          data-testid="heart-3d-viewport"
          className="w-full h-full cursor-pointer"
        />
      )}

      {hoveredRegion && (
        <div
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-3 px-4 py-2 rounded-2xl text-center max-w-[90%]"
          style={{
            backgroundColor: 'rgba(13, 27, 42, 0.9)',
            border: '1px solid rgba(244, 182, 194, 0.32)',
          }}
        >
          <p className="text-xs font-semibold text-[#FCEBEF] tracking-tight">{hoveredRegion}</p>
          <p className="text-[11px] text-[#C8D4E2] leading-snug mt-0.5">
            {REGION_DESCRIPTIONS[hoveredRegion] ?? 'Anatomical cardiac structure'}
          </p>
        </div>
      )}
    </div>
  );
}
