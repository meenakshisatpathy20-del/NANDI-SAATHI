import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { VRButton } from 'three/examples/jsm/webxr/VRButton.js';
import type { Hotspot, SceneCue, Tool } from '../../shared/routes/types';

/**
 * The 3D village goshala. Everything is built from simple shapes so it loads fast
 * on cheap phones and works offline: a stylised Indian cow (with hump) or buffalo,
 * thatched shed, neem tree, haystack, charpai and trough.
 * A route step sends a SceneCue; the barn moves the camera, shows the condition
 * on the animal, lights up the exact spot and brings in the right tool.
 */

export type Species = 'cow' | 'buffalo';

const HOTSPOTS: Record<Hotspot, THREE.Vector3> = {
  leftFlank: new THREE.Vector3(-0.35, 1.35, -0.62),
  belly: new THREE.Vector3(0.05, 0.78, -0.4),
  frontLegs: new THREE.Vector3(0.62, 0.35, -0.34),
  mouth: new THREE.Vector3(1.86, 1.36, -0.05),
  nose: new THREE.Vector3(1.92, 1.48, -0.05),
  eye: new THREE.Vector3(1.55, 1.74, -0.22),
  tail: new THREE.Vector3(-1.2, 1.38, -0.1),
  udder: new THREE.Vector3(-0.45, 0.66, -0.24),
  skin: new THREE.Vector3(0.15, 1.62, -0.52),
  neck: new THREE.Vector3(1.02, 1.6, -0.32),
  chestGirth: new THREE.Vector3(0.55, 1.25, -0.62),
  bodyLength: new THREE.Vector3(0.0, 1.62, -0.6),
  rear: new THREE.Vector3(-1.25, 1.05, -0.05),
  wound: new THREE.Vector3(-0.65, 1.1, -0.6),
  ribs: new THREE.Vector3(0.12, 1.22, -0.64),
};

/** Where the camera stands to look at each spot (relative direction). */
const VIEW: Partial<Record<Hotspot, THREE.Vector3>> = {
  tail: new THREE.Vector3(-1.6, 0.5, -1.1),
  rear: new THREE.Vector3(-1.7, 0.4, -0.9),
  mouth: new THREE.Vector3(1.4, 0.3, -1.2),
  nose: new THREE.Vector3(1.4, 0.3, -1.2),
  eye: new THREE.Vector3(1.2, 0.3, -1.3),
  udder: new THREE.Vector3(-0.3, -0.25, -1.6),
  frontLegs: new THREE.Vector3(0.6, 0.4, -1.8),
};

const mat = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...extra });

function canvasTexture(draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, w = 256, h = 256): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function speckle(base: string, dots: string[], n: number) {
  return canvasTexture((g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) {
      g.fillStyle = dots[i % dots.length];
      g.globalAlpha = 0.25 + Math.random() * 0.35;
      g.beginPath();
      g.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 0, Math.PI * 2);
      g.fill();
    }
  });
}

function labelSprite(text: string, bg = '#ff7a1a') {
  const tex = canvasTexture((g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = bg;
    const r = 34;
    g.beginPath();
    g.roundRect(8, 8, w - 16, h - 40, r);
    g.fill();
    g.beginPath();
    g.moveTo(w / 2 - 18, h - 34);
    g.lineTo(w / 2 + 18, h - 34);
    g.lineTo(w / 2, h - 6);
    g.fill();
    g.fillStyle = '#1a1208';
    g.font = 'bold 64px "Baloo 2", "Mukta", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, (h - 32) / 2 + 6);
  }, 320, 150);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(0.62, 0.29, 1);
  s.renderOrder = 10;
  return s;
}

interface CowParts {
  root: THREE.Group;
  body: THREE.Mesh;
  bloat: THREE.Mesh;
  head: THREE.Group;
  jaw: THREE.Mesh;
  tongue: THREE.Mesh;
  tail: THREE.Group;
  legs: THREE.Group[];
  ears: THREE.Mesh[];
  lumps: THREE.Group;
  wet: THREE.Points;
  wound: THREE.Mesh;
}

function buildCow(species: Species, colour: string): CowParts {
  const root = new THREE.Group();
  const isBuff = species === 'buffalo';
  const coat = mat(isBuff ? '#2f2b2a' : colour);
  const dark = mat(isBuff ? '#1d1a19' : '#3a2a20');
  const pink = mat('#f2a7a7');
  const hoof = mat('#2b211b');
  const hornM = mat(isBuff ? '#3d3631' : '#d9c7a3');

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.56, 1.35, 8, 20), coat);
  body.rotation.z = Math.PI / 2;
  body.position.set(0, 1.25, 0);
  body.scale.set(1, 1, 0.92);
  root.add(body);

  // Left-flank bulge that swells with bloat (the left side faces the camera: -z).
  const bloat = new THREE.Mesh(new THREE.SphereGeometry(0.45, 20, 16), coat);
  bloat.position.set(-0.35, 1.38, -0.32);
  bloat.scale.set(1, 0.9, 0.2);
  root.add(bloat);

  if (!isBuff) {
    const hump = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), coat);
    hump.position.set(0.62, 1.8, 0);
    hump.scale.set(1, 0.9, 0.8);
    root.add(hump);
    const dewlap = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), coat);
    dewlap.position.set(0.98, 0.98, 0);
    dewlap.scale.set(0.9, 1.2, 0.35);
    root.add(dewlap);
  }

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 0.7, 14), coat);
  neck.position.set(1.0, 1.45, 0);
  neck.rotation.z = -1.0;
  root.add(neck);

  const head = new THREE.Group();
  head.position.set(1.42, 1.55, 0);
  const skull = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.38, 6, 14), coat);
  skull.rotation.z = Math.PI / 2 - 0.5;
  skull.position.set(0.12, 0.02, 0);
  head.add(skull);
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), isBuff ? dark : pink);
  muzzle.position.set(0.42, -0.16, 0);
  muzzle.scale.set(0.9, 0.8, 1.05);
  head.add(muzzle);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), isBuff ? dark : pink);
  jaw.position.set(0.38, -0.27, 0);
  jaw.scale.set(1, 0.45, 0.9);
  head.add(jaw);
  const tongue = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.14, 4, 8), mat('#e0607e'));
  tongue.position.set(0.5, -0.3, 0);
  tongue.rotation.z = Math.PI / 2;
  tongue.visible = false;
  head.add(tongue);
  for (const z of [-0.13, 0.13]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), mat('#120d0a', { roughness: 0.3 }));
    eye.position.set(0.2, 0.1, z * 1.25);
    head.add(eye);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), mat('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.6 }));
    shine.position.set(0.235, 0.12, z * 1.3);
    head.add(shine);
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), dark);
    nostril.position.set(0.57, -0.13, z * 0.45);
    head.add(nostril);
  }
  const ears: THREE.Mesh[] = [];
  for (const z of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 10), coat);
    ear.position.set(-0.05, 0.12, z * 0.28);
    ear.rotation.set(z * 1.25, 0, -0.4);
    ear.scale.set(1, 1, 0.45);
    head.add(ear);
    ears.push(ear);
    // Horns: short upright for Indian cows, swept-back curves for buffalo.
    if (isBuff) {
      const horn = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 8, 16, Math.PI * 0.9), hornM);
      horn.position.set(-0.05, 0.2, z * 0.16);
      horn.rotation.set(0, z > 0 ? 0 : Math.PI, 0.6);
      head.add(horn);
    } else {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.24, 8), hornM);
      horn.position.set(0.0, 0.27, z * 0.12);
      horn.rotation.set(z * 0.35, 0, 0.15);
      head.add(horn);
    }
  }
  root.add(head);

  const legs: THREE.Group[] = [];
  for (const [x, z] of [[0.62, -0.3], [0.62, 0.3], [-0.62, -0.3], [-0.62, 0.3]] as const) {
    const g = new THREE.Group();
    g.position.set(x, 0.95, z);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.88, 10), coat);
    leg.position.y = -0.44;
    g.add(leg);
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.1, 10), hoof);
    h.position.y = -0.9;
    g.add(h);
    root.add(g);
    legs.push(g);
  }

  const tail = new THREE.Group();
  tail.position.set(-1.18, 1.52, 0);
  const tailStick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.85, 6), coat);
  tailStick.position.y = -0.42;
  tail.add(tailStick);
  const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), dark);
  tuft.position.y = -0.88;
  tuft.scale.set(0.8, 1.6, 0.8);
  tail.add(tuft);
  tail.rotation.z = -0.12;
  root.add(tail);

  const udder = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), pink);
  udder.position.set(-0.45, 0.72, 0);
  udder.scale.set(1, 0.7, 1);
  root.add(udder);
  for (const [x, z] of [[-0.35, -0.11], [-0.35, 0.11], [-0.55, -0.11], [-0.55, 0.11]] as const) {
    const teat = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.1, 6), pink);
    teat.position.set(x, 0.55, z);
    root.add(teat);
  }

  // A few patches on a cow's coat (not on buffalo).
  if (!isBuff) {
    const patchM = mat('#ffffff');
    for (const [x, y, z, s] of [[-0.3, 1.55, -0.5, 0.18], [0.3, 1.1, -0.53, 0.13], [-0.7, 1.2, 0.5, 0.15]] as const) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), patchM);
      p.position.set(x, y, z);
      p.scale.set(1.3, 1, 0.12);
      root.add(p);
    }
  }

  // Lumpy-skin nodules, shown when a step asks about them.
  const lumps = new THREE.Group();
  const lumpM = mat(isBuff ? '#4a3f3b' : '#b88a6a');
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI - Math.PI / 2;
    const x = -0.9 + Math.random() * 1.8;
    const n = new THREE.Mesh(new THREE.SphereGeometry(0.04 + Math.random() * 0.03, 8, 6), lumpM);
    n.position.set(x, 1.25 + Math.sin(a) * 0.5, -Math.cos(a) * 0.52);
    lumps.add(n);
  }
  lumps.visible = false;
  root.add(lumps);

  const wound = new THREE.Mesh(new THREE.CircleGeometry(0.08, 14), mat('#a3182e', { emissive: '#5a0010', emissiveIntensity: 0.3 }));
  wound.position.set(-0.65, 1.1, -0.53);
  wound.rotation.y = Math.PI;
  wound.visible = false;
  root.add(wound);

  // Water drops for cooling.
  const n = 220;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = -0.8 + Math.random() * 1.8;
    pos[i * 3 + 1] = 1.4 + Math.random() * 1.2;
    pos[i * 3 + 2] = -0.4 + Math.random() * 0.8;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const wet = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#5ec8ff', size: 0.045, transparent: true, opacity: 0.85 }));
  wet.visible = false;
  root.add(wet);

  return { root, body, bloat, head, jaw, tongue, tail, legs, ears, lumps, wet, wound };
}

function buildTool(t: Tool): THREE.Object3D | null {
  const g = new THREE.Group();
  switch (t) {
    case 'thermometer': {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 8), mat('#e9f6ff', { transparent: true, opacity: 0.9 }));
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), mat('#e23b3b', { emissive: '#7a0000', emissiveIntensity: 0.4 }));
      bulb.position.y = -0.17;
      const red = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6), mat('#e23b3b'));
      red.position.y = -0.05;
      g.add(stem, bulb, red);
      g.rotation.z = 1.2;
      return g;
    }
    case 'tape': {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.025, 6, 40), mat('#ff6fa5', { emissive: '#a07800', emissiveIntensity: 0.25 }));
      ring.rotation.y = Math.PI / 2;
      g.add(ring);
      return g;
    }
    case 'bucket': {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.28, 16, 1, true), mat('#2f7fd6', { side: THREE.DoubleSide }));
      const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.15, 16), mat('#2f7fd6'));
      bottom.rotation.x = -Math.PI / 2;
      bottom.position.y = -0.14;
      const water = new THREE.Mesh(new THREE.CircleGeometry(0.18, 16), mat('#8fdcff', { emissive: '#2a8fc0', emissiveIntensity: 0.3 }));
      water.rotation.x = -Math.PI / 2;
      water.position.y = 0.08;
      g.add(b, bottom, water);
      return g;
    }
    case 'cloth': {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.22), mat('#ffffff', { side: THREE.DoubleSide }));
      g.add(c);
      return g;
    }
    case 'rope': {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 6, 24), mat('#b68a4a'));
      r.rotation.x = Math.PI / 2;
      g.add(r);
      return g;
    }
    case 'bag': {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.08), mat('#f7f7f7', { transparent: true, opacity: 0.85 }));
      g.add(b);
      return g;
    }
    case 'cup': {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.1, 12), mat('#1a1a1a'));
      g.add(c);
      return g;
    }
    case 'syringe': {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 10), mat('#eaf7ff', { transparent: true, opacity: 0.85 }));
      const plunger = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 6), mat('#2a9d8f'));
      plunger.position.y = 0.16;
      const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.12, 4), mat('#c0c0c0', { metalness: 0.8, roughness: 0.2 }));
      needle.position.y = -0.17;
      g.add(barrel, plunger, needle);
      g.rotation.z = 1.4;
      return g;
    }
    case 'gloves': {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), mat('#3bb273'));
      m.scale.set(1, 1.4, 0.5);
      g.add(m);
      return g;
    }
    default:
      return null;
  }
}

function buildYard(scene: THREE.Scene) {
  // Sky: warm morning gradient.
  scene.background = canvasTexture((g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#6fd6ff');
    grd.addColorStop(0.55, '#ffe0ec');
    grd.addColorStop(1, '#ffc6b2');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  }, 4, 256);
  scene.fog = new THREE.Fog('#ffdccb', 14, 34);

  const ground = new THREE.Mesh(new THREE.CircleGeometry(30, 48), mat('#d9a066', { map: speckle('#d9a066', ['#b97a45', '#e8bd85', '#9c6a3c'], 900) }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 4.2), mat('#c58a55', { map: speckle('#c58a55', ['#a86f3f', '#e2b07a'], 700) }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.01, 0.4);
  floor.receiveShadow = true;
  scene.add(floor);

  // Shed: four bamboo posts and a thatched roof.
  const bamboo = mat('#c9a464');
  for (const [x, z] of [[-2.6, -1.6], [2.6, -1.6], [-2.6, 2.4], [2.6, 2.4]] as const) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 3, 8), bamboo);
    p.position.set(x, 1.5, z);
    p.castShadow = true;
    scene.add(p);
  }
  const thatch = mat('#c99560', { map: speckle('#c99560', ['#b98a2f', '#ddb07a'], 1200) });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 1.3, 4, 1), thatch);
  roof.position.set(0, 3.55, 0.4);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1, 1, 0.78);
  roof.castShadow = true;
  scene.add(roof);

  // Mud back wall with a painted doodle border.
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(5.4, 1.6, 0.18),
    mat('#b9542f', {
      map: canvasTexture((g, w, h) => {
        g.fillStyle = '#b9542f';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#fff4e0';
        for (let x = 10; x < w; x += 26) {
          g.beginPath();
          g.arc(x, 18, 6, 0, Math.PI * 2);
          g.fill();
          g.beginPath();
          g.moveTo(x - 8, h - 14);
          g.lineTo(x, h - 30);
          g.lineTo(x + 8, h - 14);
          g.fill();
        }
      }, 512, 128),
    }),
  );
  wall.position.set(0, 0.8, 2.5);
  scene.add(wall);

  // Trough, haystack, charpai, neem tree.
  const trough = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.32, 0.3, 18), mat('#a65d3a'));
  trough.position.set(2.2, 0.15, 1.6);
  scene.add(trough);
  const hay = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.4, 14), thatch);
  hay.position.set(-3.6, 0.7, 1.8);
  scene.add(hay);
  const hay2 = new THREE.Mesh(new THREE.SphereGeometry(0.6, 14, 10), thatch);
  hay2.position.set(-3.0, 0.4, 2.6);
  hay2.scale.set(1, 0.7, 1);
  scene.add(hay2);

  const cot = new THREE.Group();
  const wood = mat('#8a5a33');
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 0.8), mat('#e9d6a8', { map: speckle('#e9d6a8', ['#bfa26b'], 400) }));
  top.position.y = 0.45;
  cot.add(top);
  for (const [x, z] of [[-0.75, -0.35], [0.75, -0.35], [-0.75, 0.35], [0.75, 0.35]] as const) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.45, 6), wood);
    l.position.set(x, 0.22, z);
    cot.add(l);
  }
  cot.position.set(3.7, 0, -0.6);
  cot.rotation.y = 0.4;
  scene.add(cot);

  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 2.6, 10), mat('#7a5233'));
  trunk.position.y = 1.3;
  tree.add(trunk);
  const leaf = mat('#3fae5a');
  const leaf2 = mat('#5cc96f');
  for (const [x, y, z, r, m] of [[0, 3.0, 0, 1.3, leaf], [0.9, 2.7, 0.3, 0.9, leaf2], [-0.9, 2.8, -0.2, 0.95, leaf2], [0.2, 3.6, -0.4, 0.8, leaf]] as const) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), m);
    b.position.set(x, y, z);
    b.castShadow = true;
    tree.add(b);
  }
  tree.position.set(-5.2, 0, -3.2);
  scene.add(tree);

  // Sun and doodle clouds.
  const sun = new THREE.Mesh(new THREE.SphereGeometry(1.2, 24, 16), new THREE.MeshBasicMaterial({ color: '#f2613f' }));
  sun.position.set(9, 11, 14);
  scene.add(sun);
  const cloudM = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  for (const [x, y, z] of [[-8, 9, 12], [5, 10, 16], [-2, 11, 18]] as const) {
    const c = new THREE.Group();
    for (const [dx, dy, r] of [[0, 0, 0.9], [0.9, 0.1, 0.7], [-0.9, 0.05, 0.75], [0.3, 0.5, 0.65]] as const) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudM);
      p.position.set(dx, dy, 0);
      c.add(p);
    }
    c.position.set(x, y, z);
    scene.add(c);
  }
  return { treeSpot: new THREE.Vector3(-4.2, 0, -2.4) };
}

export interface BarnOptions {
  species: Species;
  colour: string;
  vr?: boolean;
}

export class Barn {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private cow!: CowParts;
  private marker = new THREE.Group();
  private markerLabel: THREE.Sprite | null = null;
  private tool: THREE.Object3D | null = null;
  private cue: SceneCue = {};
  private camGoal = new THREE.Vector3(-0.6, 2.1, -4.4);
  private targetGoal = new THREE.Vector3(0, 1.2, 0);
  private cowGoal = new THREE.Vector3(0, 0, 0);
  private ramp: THREE.Mesh;
  private treeSpot: THREE.Vector3;
  private raf = 0;
  private clock = new THREE.Clock();
  private pickables: { obj: THREE.Object3D; id: Hotspot }[] = [];
  private onPick: ((h: Hotspot | null) => void) | null = null;
  private resizeObs: ResizeObserver;
  private vrButton: HTMLElement | null = null;
  /** In VR the headset moves the camera inside this rig; the rig is placed beside the animal for each step. */
  private rig = new THREE.Group();
  private camWorld = new THREE.Vector3();
  private labelText = 'यहाँ';
  private reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  constructor(private host: HTMLElement, opts: BarnOptions) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.touchAction = 'none';

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 80);
    this.camera.position.copy(this.camGoal);
    this.rig.add(this.camera);
    this.scene.add(this.rig);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.6;
    this.controls.maxDistance = 8;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05;
    this.controls.target.copy(this.targetGoal);
    this.controls.addEventListener('start', () => (this.userMoving = true));

    const hemi = new THREE.HemisphereLight('#fff6e0', '#c58a55', 1.5);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight('#fff1cf', 2.2);
    sun.position.set(5, 9, -6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -5;
    sun.shadow.camera.right = 5;
    sun.shadow.camera.top = 5;
    sun.shadow.camera.bottom = -5;
    this.scene.add(sun);

    this.treeSpot = buildYard(this.scene).treeSpot;
    this.ramp = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 1.0), mat('#9b6b43'));
    this.ramp.position.set(0.65, 0.11, 0);
    this.ramp.visible = false;
    this.setAnimal(opts.species, opts.colour);

    // Glowing ring + arrow marker for the current spot.
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 32), new THREE.MeshBasicMaterial({ color: '#ff7a1a', transparent: true, opacity: 0.95, depthTest: false }));
    ring.renderOrder = 9;
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), new THREE.MeshBasicMaterial({ color: '#ff6fa5', transparent: true, opacity: 0.75, depthTest: false }));
    glow.renderOrder = 9;
    this.marker.add(ring, glow);
    this.marker.visible = false;
    this.scene.add(this.marker);

    // Offer VR only where a headset session is actually supported.
    const xr = (navigator as Navigator & { xr?: { isSessionSupported: (m: string) => Promise<boolean> } }).xr;
    if (opts.vr && xr) {
      xr.isSessionSupported('immersive-vr').then((ok) => {
        if (!ok || this.disposed) return;
        this.renderer.xr.enabled = true;
        this.renderer.xr.setReferenceSpaceType('local-floor');
        this.renderer.xr.addEventListener('sessionstart', () => this.placeRig());
        this.renderer.xr.addEventListener('sessionend', () => {
          this.rig.position.set(0, 0, 0);
          this.rig.rotation.set(0, 0, 0);
          this.camera.position.copy(this.camGoal);
          this.userMoving = false;
        });
        this.vrButton = VRButton.createButton(this.renderer);
        this.vrButton.classList.add('vr-button');
        host.appendChild(this.vrButton);
      }).catch(() => undefined);
    }

    this.renderer.domElement.addEventListener('pointerdown', this.handleDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePick);
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(host);
    this.resize();
    this.renderer.setAnimationLoop(() => this.tick());
  }

  private userMoving = false;
  private disposed = false;

  setAnimal(species: Species, colour: string) {
    if (this.cow) this.scene.remove(this.cow.root);
    this.cow = buildCow(species, colour);
    this.cow.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    this.cow.root.add(this.ramp);
    this.scene.add(this.cow.root);
    this.applyCue(this.cue);
  }

  setLabel(text: string) {
    this.labelText = text;
  }

  /** Present a step: camera, symptoms, highlighted spot, tool. */
  applyCue(cue: SceneCue) {
    this.cue = cue;
    const c = this.cow;
    const cw = cue.cow ?? {};
    c.lumps.visible = !!cw.lumps;
    c.tongue.visible = !!cw.pant;
    c.wet.visible = !!cw.wet;
    c.wound.visible = cue.focus === 'wound';
    this.ramp.visible = !!cw.uphill;
    this.cowGoal.set(cw.shade ? this.treeSpot.x : 0, 0, cw.shade ? this.treeSpot.z : 0);

    if (this.tool) {
      this.tool.parent?.remove(this.tool);
      this.tool = null;
    }
    const t = cue.tool ? buildTool(cue.tool) : null;
    if (t) {
      this.tool = t;
      if (cue.tool === 'tape') {
        t.position.set(0.55, 1.25, 0);
        c.root.add(t);
      } else if (cue.tool === 'thermometer') {
        t.position.copy(HOTSPOTS.tail).add(new THREE.Vector3(-0.12, -0.06, 0));
        c.root.add(t);
      } else if (cue.tool === 'syringe') {
        t.position.copy(HOTSPOTS.neck).add(new THREE.Vector3(0, 0.05, -0.18));
        c.root.add(t);
      } else if (cue.tool === 'cloth' && cue.focus) {
        t.position.copy(HOTSPOTS[cue.focus]).add(new THREE.Vector3(0, 0, -0.06));
        t.rotation.y = Math.PI;
        c.root.add(t);
      } else {
        t.position.set(cue.focus === 'mouth' ? 2.1 : 0.2, cue.tool === 'bucket' ? 0.14 : 0.6, cue.focus === 'mouth' ? -0.4 : -1.1);
        c.root.add(t);
      }
    }

    if (this.markerLabel) {
      this.marker.remove(this.markerLabel);
      this.markerLabel = null;
    }
    if (cue.focus) {
      const p = HOTSPOTS[cue.focus];
      this.marker.position.copy(p);
      this.marker.visible = true;
      this.markerLabel = labelSprite(this.labelText);
      this.markerLabel.position.set(0, 0.36, 0);
      this.marker.add(this.markerLabel);
      if (this.marker.parent !== c.root) c.root.add(this.marker);
      const dir = (VIEW[cue.focus] ?? new THREE.Vector3(0, 0.45, -1.7)).clone();
      this.targetGoal.copy(p).add(this.cowGoal);
      // Close enough to see the spot, far enough to still see the whole animal.
      this.camGoal.copy(p).add(this.cowGoal).add(dir.setLength(Math.max(3.1, dir.length())));
      if (this.camGoal.y < 1.0) this.camGoal.y = 1.0;
    } else {
      this.marker.visible = false;
      this.targetGoal.set(0, 1.15, 0).add(this.cowGoal);
      this.camGoal.set(-0.6, 2.1, -4.4).add(this.cowGoal);
    }
    this.userMoving = false;
    if (this.renderer.xr.isPresenting) this.placeRig();
  }

  /**
   * VR: stand the viewer on the floor at this step's viewpoint, facing the spot.
   * (Without a rig the headset starts at the scene origin, inside the animal.)
   */
  private placeRig() {
    const from = this.camGoal.clone();
    const to = this.targetGoal.clone();
    const flat = new THREE.Vector3(from.x - to.x, 0, from.z - to.z);
    // Stand 1.6-2.4 m from the spot, on the ground.
    const d = Math.min(2.4, Math.max(1.6, flat.length()));
    if (flat.lengthSq() < 1e-4) flat.set(0, 0, -1);
    flat.setLength(d);
    this.rig.position.set(to.x + flat.x, 0, to.z + flat.z);
    // Face the spot: the headset looks down -Z of the rig.
    this.rig.rotation.set(0, Math.atan2(flat.x, flat.z), 0);
  }

  /** Practice mode: make spots tappable. */
  enablePicking(ids: Hotspot[], cb: (h: Hotspot | null) => void) {
    for (const p of this.pickables) p.obj.parent?.remove(p.obj);
    this.pickables = [];
    this.onPick = cb;
    for (const id of ids) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
      s.position.copy(HOTSPOTS[id]);
      this.cow.root.add(s);
      this.pickables.push({ obj: s, id });
    }
  }

  private downAt = { x: 0, y: 0 };
  private handleDown = (e: PointerEvent) => {
    this.downAt = { x: e.clientX, y: e.clientY };
  };
  /**
   * Forgiving touch: a drag (looking around) is not a tap; otherwise pick the
   * nearest spot on the side of the animal facing the camera, within ~70 px.
   */
  private handlePick = (e: PointerEvent) => {
    if (!this.onPick || !this.pickables.length || this.renderer.xr.isPresenting) return;
    if (Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) > 10) return;
    const r = this.renderer.domElement.getBoundingClientRect();
    const cam = this.camera.getWorldPosition(new THREE.Vector3());
    const camDist = cam.distanceTo(this.cow.root.position.clone().setY(1.2));
    let best: { id: Hotspot; d: number } | null = null;
    for (const p of this.pickables) {
      const w = p.obj.getWorldPosition(new THREE.Vector3());
      if (cam.distanceTo(w) > camDist + 0.15) continue; // on the far side of the animal
      const s = w.clone().project(this.camera);
      const px = ((s.x + 1) / 2) * r.width + r.left;
      const py = ((1 - s.y) / 2) * r.height + r.top;
      const d = Math.hypot(px - e.clientX, py - e.clientY);
      if (d < 70 && (!best || d < best.d)) best = { id: p.id, d };
    }
    this.onPick(best ? best.id : null);
  };

  private resize() {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private tick() {
    const dt = Math.min(0.05, this.clock.getDelta());
    const t = this.clock.elapsedTime;
    const c = this.cow;
    const cw = this.cue.cow ?? {};
    const calm = this.reduced ? 0 : 1;

    // Move towards shade or back.
    c.root.position.lerp(this.cowGoal, 1 - Math.pow(0.02, dt));
    // Breathing: faster when the step says so.
    const rate = (cw.breathRate ?? (cw.pant ? 70 : 24)) / 60;
    const breath = Math.sin(t * Math.PI * 2 * rate) * 0.025 * calm;
    c.body.scale.set(1 + breath * 0.5, 1 + breath, 0.92 + breath);
    const bl = cw.bloat ?? 0;
    const bulge = 0.2 + bl * 0.75;
    c.bloat.scale.z += (bulge - c.bloat.scale.z) * Math.min(1, dt * 3);
    c.bloat.scale.x = 1 + bl * 0.3;
    // Head, ears, tail: alive but gentle.
    c.head.rotation.z = Math.sin(t * 0.7) * 0.05 * calm + (cw.lying ? -0.5 : 0);
    c.jaw.position.y = cw.pant ? -0.31 + Math.sin(t * rate * 6) * 0.015 : -0.27;
    c.ears.forEach((e, i) => (e.rotation.y = Math.sin(t * 1.3 + i) * 0.15 * calm));
    c.tail.rotation.x = Math.sin(t * 1.6) * 0.25 * calm;
    // Walking: leg swing and a slow pace.
    const walk = cw.walking ? 1 : 0;
    c.legs.forEach((l, i) => (l.rotation.z = walk * Math.sin(t * 4 + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI / 2 : 0)) * 0.35 * calm));
    if (cw.walking && !cw.shade) c.root.position.x = Math.sin(t * 0.5) * 0.6;
    // Lying down / front feet raised.
    const tilt = cw.uphill ? 0.12 : 0;
    const drop = cw.lying ? -0.62 : cw.uphill ? 0.0 : 0;
    c.root.rotation.z += (tilt - c.root.rotation.z) * Math.min(1, dt * 3);
    c.root.position.y += (drop + (cw.uphill ? 0.1 : 0) - c.root.position.y) * Math.min(1, dt * 3);
    c.legs.forEach((l) => (l.visible = !cw.lying));
    // Water drops falling.
    if (c.wet.visible) {
      const a = c.wet.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < a.count; i++) {
        let y = a.getY(i) - dt * 2.2;
        if (y < 0.9) y = 2.6;
        a.setY(i, y);
      }
      a.needsUpdate = true;
    }
    // Marker pulse.
    if (this.marker.visible) {
      const s = 1 + Math.sin(t * 5) * 0.18 * calm;
      this.marker.children[0].scale.setScalar(s);
      this.marker.children[0].lookAt(this.camera.getWorldPosition(this.camWorld));
      this.marker.children[1].scale.setScalar(1.2 - (s - 1));
    }
    // Camera glides to the step's view unless the farmer is looking around.
    if (!this.renderer.xr.isPresenting) {
      if (!this.userMoving) {
        this.camera.position.lerp(this.camGoal, 1 - Math.pow(0.05, dt));
        this.controls.target.lerp(this.targetGoal, 1 - Math.pow(0.05, dt));
      }
      this.controls.update();
    }
    this.renderer.render(this.scene, this.camera);
  }

  /** Recentre on the current step (after the farmer dragged around). */
  recentre() {
    this.userMoving = false;
  }

  dispose() {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    cancelAnimationFrame(this.raf);
    this.resizeObs.disconnect();
    this.renderer.domElement.removeEventListener('pointerup', this.handlePick);
    this.renderer.domElement.removeEventListener('pointerdown', this.handleDown);
    this.controls.dispose();
    this.vrButton?.remove();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mm = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mm)) mm.forEach((x) => x.dispose());
      else mm?.dispose?.();
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

export const HOTSPOT_NAMES: Record<Hotspot, { hi: string; en: string }> = {
  leftFlank: { hi: 'बायाँ पेट', en: 'Left flank' },
  belly: { hi: 'पेट', en: 'Belly' },
  frontLegs: { hi: 'आगे के पैर', en: 'Front legs' },
  mouth: { hi: 'मुँह', en: 'Mouth' },
  nose: { hi: 'नाक', en: 'Nose' },
  eye: { hi: 'आँख', en: 'Eye' },
  tail: { hi: 'पूँछ के नीचे', en: 'Under the tail' },
  udder: { hi: 'थन', en: 'Udder' },
  skin: { hi: 'चमड़ी', en: 'Skin' },
  neck: { hi: 'गर्दन', en: 'Neck' },
  chestGirth: { hi: 'छाती का घेरा', en: 'Heart girth' },
  bodyLength: { hi: 'शरीर की लंबाई', en: 'Body length' },
  rear: { hi: 'पीछे', en: 'Rear' },
  wound: { hi: 'घाव', en: 'Wound' },
  ribs: { hi: 'पसलियाँ', en: 'Ribs' },
};
