import * as THREE from 'three';
import { createRandom } from '../engine/index.ts';
import type { Theme } from './themes.ts';
import { FLOOR_Y } from './room.ts';

const SQUARE = 3.2;
const TEXTURE = 2048;

function rim(rx: number, rz: number, steps = 120): THREE.Vector2[] {
  return Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return new THREE.Vector2(
      Math.sign(c) * Math.abs(c) ** (2 / SQUARE) * rx,
      Math.sign(s) * Math.abs(s) ** (2 / SQUARE) * rz,
    );
  });
}

/** Madeira escura com embutidos que acendem. A onda de choque passa por dentro do próprio material. */
export class Tabletop {
  readonly root = new THREE.Group();
  readonly surface: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  readonly #edge: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  readonly #trim: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  readonly #mirror: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  readonly #wave = { uWaveAt: { value: new THREE.Vector2() }, uWave: { value: 9 }, uWavePower: { value: 0 }, uWaveColor: { value: new THREE.Color() } };
  readonly #inlay = new THREE.Color();
  readonly #glow = new THREE.Color();
  #heat = 0;
  #heatGoal = 0;
  #rx = 0;
  #rz = 0;

  constructor() {
    const material = new THREE.MeshStandardMaterial({ roughness: 0.52, metalness: 0.05, color: 0x9a8794, emissive: 0xffffff });
    material.stencilWrite = true;
    material.stencilRef = 1;
    material.stencilZPass = THREE.ReplaceStencilOp;
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.#wave);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vSpot;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position.xz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec2 vSpot; uniform vec2 uWaveAt; uniform float uWave, uWavePower; uniform vec3 uWaveColor;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float away = distance(vSpot, uWaveAt);
          float ring = exp(-pow((away - uWave * 7.5) * 2.1, 2.0)) * uWavePower * (1.0 - smoothstep(0.0, 1.0, uWave));
          totalEmissiveRadiance += uWaveColor * ring + uWaveColor * exp(-away * 1.1) * uWavePower * 0.5 * (1.0 - smoothstep(0.0, 0.7, uWave));`);
    };
    this.surface = new THREE.Mesh(new THREE.BufferGeometry(), material);
    this.surface.receiveShadow = true;
    this.surface.renderOrder = -2;
    this.#edge = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.3, color: 0x1a0e1a }));
    this.#trim = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.#mirror = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 19),
      new THREE.MeshBasicMaterial({
        transparent: true, opacity: 0.085, depthTest: false, depthWrite: false, fog: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc,
      }),
    );
    // A pintura da sala, de pernas para o ar, vista só através do tampo.
    this.#mirror.scale.y = -1;
    this.#mirror.position.set(0, -9.5 - FLOOR_Y * 0.4, -10.5);
    this.#mirror.renderOrder = -1;
    this.root.add(this.surface, this.#edge, this.#trim, this.#mirror);
  }

  shape(rx: number, rz: number): void {
    if (rx === this.#rx && rz === this.#rz) return;
    this.#rx = rx;
    this.#rz = rz;
    const points = rim(rx, rz);

    const top = new THREE.ShapeGeometry(new THREE.Shape(points.map((p) => new THREE.Vector2(p.x, -p.y))));
    top.rotateX(-Math.PI / 2);
    const position = top.getAttribute('position');
    const uv = new Float32Array(position.count * 2);
    const span = Math.max(rx, rz) * 2;
    for (let i = 0; i < position.count; i++) {
      uv[i * 2] = position.getX(i) / span + 0.5;
      uv[i * 2 + 1] = 0.5 - position.getZ(i) / span;
    }
    top.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.surface.geometry.dispose();
    this.surface.geometry = top;

    this.#edge.geometry.dispose();
    this.#edge.geometry = band(points, 1.0, 1.035, 0.0, -0.42);
    this.#trim.geometry.dispose();
    this.#trim.geometry = band(points, 1.036, 1.04, -0.1, -0.15);
  }

  dress(theme: Theme, backdrop: THREE.Texture): void {
    this.#inlay.set(theme.inlay);
    const { map, light } = paintWood(theme, this.#rx, this.#rz);
    const material = this.surface.material;
    material.map?.dispose();
    material.emissiveMap?.dispose();
    material.map = map;
    material.emissiveMap = light;
    // A madeira acende-se com o próprio brilho do tampo: sem isto o meio da mesa era um borrão escuro.
    material.emissiveIntensity = 1.22;
    material.color.set(0xb0a0b0);
    material.needsUpdate = true;
    this.#edge.material.color.set(theme.wood[0]);
    this.#mirror.material.map = backdrop;
    this.#mirror.material.needsUpdate = true;
  }

  /** 0 em repouso, 1 em guerra. */
  heat(value: number): void {
    this.#heatGoal = value;
  }

  shock(x: number, z: number, power: number, color: THREE.ColorRepresentation): void {
    this.#wave.uWaveAt.value.set(x, z);
    this.#wave.uWave.value = 0;
    this.#wave.uWavePower.value = power;
    this.#wave.uWaveColor.value.set(color);
  }

  update(dt: number, time: number): void {
    this.#wave.uWave.value = Math.min(9, this.#wave.uWave.value + dt * 1.15);
    this.#heat += (this.#heatGoal - this.#heat) * (1 - Math.exp(-dt * 4));
    const pulse = 0.72 + Math.sin(time * (1.2 + this.#heat * 5)) * (0.1 + this.#heat * 0.22);
    this.#glow.copy(this.#inlay).lerp(WAR, this.#heat).multiplyScalar(pulse * (1 + this.#heat * 1.1));
    this.surface.material.emissive.copy(this.#glow);
    this.#trim.material.color.copy(this.#glow);
  }
}

const WAR = new THREE.Color(0xff2348);

function band(points: readonly THREE.Vector2[], inner: number, outer: number, y0: number, y1: number): THREE.BufferGeometry {
  const position: number[] = [];
  const index: number[] = [];
  for (const p of points) {
    position.push(p.x * inner, y0, p.y * inner, p.x * outer, y0 - 0.05, p.y * outer, p.x * outer, y1, p.y * outer);
  }
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const a = i * 3;
    const b = ((i + 1) % n) * 3;
    index.push(a, b, a + 1, b, b + 1, a + 1, a + 1, b + 1, a + 2, b + 1, b + 2, a + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function paintWood(theme: Theme, rx: number, rz: number): { map: THREE.Texture; light: THREE.Texture } {
  const random = createRandom(77);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TEXTURE;
  const pen = canvas.getContext('2d')!;
  const [base, high, low] = theme.wood;
  pen.fillStyle = base;
  pen.fillRect(0, 0, TEXTURE, TEXTURE);
  const plank = TEXTURE / 13;
  for (let row = 0; row < 13; row++) {
    for (let x = -random() * 700; x < TEXTURE; ) {
      const w = 520 + random() * 620;
      pen.globalAlpha = 0.5 + random() * 0.5;
      const g = pen.createLinearGradient(0, row * plank, 0, (row + 1) * plank);
      g.addColorStop(0, random() < 0.5 ? high : base);
      g.addColorStop(1, base);
      pen.fillStyle = g;
      pen.fillRect(x, row * plank, w, plank);
      pen.globalAlpha = 1;
      pen.save();
      pen.beginPath();
      pen.rect(x, row * plank, w, plank);
      pen.clip();
      for (let i = 0; i < 26; i++) {
        const y = row * plank + random() * plank;
        pen.strokeStyle = random() < 0.55 ? low : high;
        pen.globalAlpha = 0.12 + random() * 0.26;
        pen.lineWidth = 1 + random() * 2.4;
        pen.beginPath();
        pen.moveTo(x, y);
        pen.bezierCurveTo(x + w * 0.3, y + (random() - 0.5) * 34, x + w * 0.6, y + (random() - 0.5) * 34, x + w, y + (random() - 0.5) * 16);
        pen.stroke();
      }
      pen.restore();
      pen.globalAlpha = 0.85;
      pen.fillStyle = low;
      pen.fillRect(x, row * plank, 3, plank);
      pen.fillRect(x, row * plank, w, 3);
      x += w;
    }
  }
  pen.globalAlpha = 1;

  const lines = document.createElement('canvas');
  lines.width = lines.height = TEXTURE;
  const ink = lines.getContext('2d')!;
  ink.fillStyle = '#000';
  ink.fillRect(0, 0, TEXTURE, TEXTURE);
  const scale = TEXTURE / (Math.max(rx, rz) * 2);
  const trace = (k: number, width: number, alpha: number) => {
    for (const [target, color] of [[ink, '#fff'], [pen, theme.inlay]] as const) {
      target.save();
      target.globalAlpha = target === pen ? alpha * 0.7 : alpha;
      target.strokeStyle = color;
      target.lineWidth = width;
      if (target === ink) {
        target.shadowColor = '#fff';
        target.shadowBlur = 16;
      }
      target.beginPath();
      for (const p of rim(rx * k, rz * k)) target.lineTo(TEXTURE / 2 + p.x * scale, TEXTURE / 2 + p.y * scale);
      target.closePath();
      target.stroke();
      target.restore();
    }
  };
  trace(0.965, 5, 0.75);
  trace(0.94, 2, 0.4);
  trace(0.62, 4, 0.34);
  trace(0.6, 2, 0.2);
  // Coroa ao centro.
  ink.save();
  ink.globalAlpha = 0.26;
  ink.strokeStyle = '#fff';
  ink.lineWidth = 5;
  ink.shadowColor = '#fff';
  ink.shadowBlur = 14;
  ink.translate(TEXTURE / 2, TEXTURE / 2);
  ink.beginPath();
  const r = scale * 0.62;
  for (const [x, y] of [[-0.8, 0.5], [-1, -0.4], [-0.42, 0.02], [0, -0.7], [0.42, 0.02], [1, -0.4], [0.8, 0.5]] as const) ink.lineTo(x * r, y * r);
  ink.closePath();
  ink.stroke();
  ink.beginPath();
  ink.arc(0, 0, r * 1.45, 0, Math.PI * 2);
  ink.stroke();
  ink.restore();

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const light = new THREE.CanvasTexture(lines);
  light.colorSpace = THREE.SRGBColorSpace;
  light.anisotropy = 8;
  return { map, light };
}
