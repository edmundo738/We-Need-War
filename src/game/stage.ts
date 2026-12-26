// DESIRE WAR — palco 3D: WebGPU (Three.js) + cel/toon shading anime
// Tenta WebGPURenderer; se falhar, usa WebGLRenderer. Visual: MeshToonMaterial + outline invertido + rim.
import * as THREE from 'three';
import { HOUSES } from './houses';
import type { HouseId } from './types';

export interface StageHandle {
  renderer: THREE.WebGLRenderer | any;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  setMood: (mood: 'calm' | 'war' | 'win' | 'lose') => void;
  pulse: (house: HouseId) => void;
  shake: (amount: number) => void;
  dispose: () => void;
  mode: 'webgpu' | 'webgl';
}

function toonGradient(): THREE.DataTexture {
  const colors = new Uint8Array([90, 140, 190, 255]);
  const tex = new THREE.DataTexture(colors, 4, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function toonMat(color: string, gradient: THREE.DataTexture, opts: Partial<THREE.MeshToonMaterialParameters> = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: gradient, ...opts });
}

function outline(mesh: THREE.Mesh, scale = 1.04, color = '#17101f') {
  const m = new THREE.Mesh(
    mesh.geometry,
    new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }),
  );
  m.scale.setScalar(scale);
  mesh.add(m);
  return m;
}

function makeFigure(house: HouseId, gradient: THREE.DataTexture): THREE.Group {
  const g = new THREE.Group();
  const h = HOUSES[house];
  // corpo (vestido/coat estilizado)
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.7, 6, 12), toonMat(h.colors.primary, gradient));
  body.position.y = 0.95;
  outline(body, 1.05);
  g.add(body);
  // cabeça
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 16), toonMat('#f4e9da', gradient));
  head.position.y = 1.72;
  outline(head, 1.06);
  g.add(head);
  // cabelo (esfera achatada + pontas)
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.29, 20, 16), toonMat(h.colors.deep, gradient));
  hair.position.set(0, 1.82, -0.05);
  hair.scale.set(1, 0.85, 1);
  g.add(hair);
  // olhos (2 esferas pequenas, brilho anime)
  for (const x of [-0.09, 0.09]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 10), new THREE.MeshBasicMaterial({ color: '#17101f' }));
    eye.position.set(x, 1.74, 0.23);
    g.add(eye);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    glint.position.set(x + 0.012, 1.755, 0.255);
    g.add(glint);
  }
  // acessório da Casa (anel/flor/lâmina simplificada)
  const acc = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 20), toonMat(h.colors.glow, gradient, { emissive: h.colors.glow, emissiveIntensity: 0.35 }));
  acc.position.set(0.34, 1.55, 0);
  acc.rotation.y = Math.PI / 2;
  g.add(acc);
  return g;
}

function makeCardMesh(house: HouseId, gradient: THREE.DataTexture, faceUp: boolean): THREE.Group {
  const g = new THREE.Group();
  const h = HOUSES[house];
  const geo = new THREE.BoxGeometry(0.62, 0.88, 0.04);
  const front = new THREE.Mesh(geo, toonMat(faceUp ? '#f4e9da' : h.colors.deep, gradient));
  outline(front, 1.06);
  g.add(front);
  // faixa da Casa
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.045), toonMat(h.colors.primary, gradient, { emissive: h.colors.primary, emissiveIntensity: 0.25 }));
  band.position.y = 0.28;
  g.add(band);
  // símbolo (losango)
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), toonMat(h.colors.glow, gradient, { emissive: h.colors.glow, emissiveIntensity: 0.6 }));
  gem.position.y = -0.08;
  g.add(gem);
  return g;
}

export async function createStage(container: HTMLElement): Promise<StageHandle> {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#17101f');
  scene.fog = new THREE.Fog('#17101f', 8, 22);

  const camera = new THREE.PerspectiveCamera(46, container.clientWidth / Math.max(1, container.clientHeight), 0.1, 100);
  camera.position.set(0, 5.4, 7.2);
  camera.lookAt(0, 1.2, 0);

  let renderer: any;
  let mode: 'webgpu' | 'webgl' = 'webgl';
  try {
    // Three r180+: WebGPURenderer experimental
    const { WebGPURenderer } = await import('three/webgpu' as any).catch(() => ({ WebGPURenderer: null }));
    if (WebGPURenderer) {
      renderer = new WebGPURenderer({ antialias: true });
      await renderer.init();
      mode = 'webgpu';
    } else {
      throw new Error('no webgpu');
    }
  } catch {
    renderer = new THREE.WebGLRenderer({ antialias: true });
    mode = 'webgl';
  }
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  container.appendChild(renderer.domElement);

  const gradient = toonGradient();

  // luzes anime: key quente + rim frio + fill
  const key = new THREE.DirectionalLight('#ffe9c9', 2.2);
  key.position.set(4, 7, 5);
  scene.add(key);
  const rim = new THREE.DirectionalLight('#7a8cff', 1.4);
  rim.position.set(-5, 4, -4);
  scene.add(rim);
  scene.add(new THREE.AmbientLight('#3a2a4a', 0.9));
  const point = new THREE.PointLight('#e52b50', 8, 12);
  point.position.set(0, 3, 0);
  scene.add(point);

  // mesa toon
  const table = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.22, 40), toonMat('#2a1a3a', gradient));
  table.position.y = 0.11;
  outline(table, 1.02);
  scene.add(table);
  const felt = new THREE.Mesh(new THREE.CylinderGeometry(3.05, 3.05, 0.06, 40), toonMat('#3d2452', gradient));
  felt.position.y = 0.25;
  scene.add(felt);
  // anel da Casa
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.035, 8, 60), new THREE.MeshBasicMaterial({ color: '#e8b85c' }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.29;
  scene.add(ring);

  // 4 figuras das Casas
  const houses: HouseId[] = ['escarlate', 'dourada', 'selvagem', 'veu'];
  const figures = houses.map((house, i) => {
    const f = makeFigure(house, gradient);
    const angle = (i / houses.length) * Math.PI * 2 + Math.PI / 4;
    f.position.set(Math.cos(angle) * 3.9, 0, Math.sin(angle) * 3.9);
    f.lookAt(0, 0, 0);
    scene.add(f);
    return f;
  });

  // cartas de exemplo no centro
  const cards = houses.map((house, i) => {
    const c = makeCardMesh(house, gradient, true);
    c.position.set((i - 1.5) * 0.75, 0.42, 0.2);
    c.rotation.x = -Math.PI / 2 + 0.25;
    scene.add(c);
    return c;
  });

  let shakeAmt = 0;
  let pulseHouse: HouseId | null = null;
  let pulseT = 0;
  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);
    const t = clock.getElapsedTime();
    // idle anime: respiração + balanço leve
    figures.forEach((f, i) => {
      f.position.y = Math.sin(t * 1.6 + i * 1.3) * 0.05;
      f.rotation.z = Math.sin(t * 0.9 + i) * 0.03;
    });
    cards.forEach((c, i) => {
      c.position.y = 0.42 + Math.sin(t * 2 + i * 0.7) * 0.03;
    });
    if (pulseHouse) {
      pulseT += 0.03;
      const idx = houses.indexOf(pulseHouse);
      figures[idx].scale.setScalar(1 + Math.sin(pulseT * 10) * 0.06);
      if (pulseT > 1.2) { pulseHouse = null; figures[idx].scale.setScalar(1); }
    }
    if (shakeAmt > 0.001) {
      camera.position.x = (Math.random() - 0.5) * shakeAmt;
      camera.position.y = 5.4 + (Math.random() - 0.5) * shakeAmt;
      shakeAmt *= 0.88;
    } else {
      camera.position.x *= 0.9;
      camera.position.y += (5.4 - camera.position.y) * 0.1;
    }
    camera.lookAt(0, 1.2, 0);
    renderer.render(scene, camera);
  }
  animate();

  const onResize = () => {
    camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
  };
  window.addEventListener('resize', onResize);

  return {
    renderer, scene, camera, mode,
    setMood(mood) {
      if (mood === 'war') { point.color.set('#ff3b5c'); key.intensity = 2.8; }
      else if (mood === 'win') { point.color.set('#e8b85c'); key.intensity = 2.4; }
      else if (mood === 'lose') { point.color.set('#7a8cff'); key.intensity = 1.6; }
      else { point.color.set('#e52b50'); key.intensity = 2.2; }
    },
    pulse(house) { pulseHouse = house; pulseT = 0; },
    shake(amount) { shakeAmt = amount; },
    dispose() {
      window.removeEventListener('resize', onResize);
      renderer.dispose?.();
      container.removeChild(renderer.domElement);
    },
  };
}
