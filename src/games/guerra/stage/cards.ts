import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Card } from '../engine/index.ts';
import { paintBack, paintBlank, paintCard, SUIT_STYLE, type CardPaintings } from './cardart.ts';
import { ease, lerp, type Ease, type Timeline, type Tween } from './motion.ts';

export const CARD_W = 0.6;
export const CARD_H = 0.84;
export const CARD_T = 0.016;

const RADIUS = 0.045;

function outline(): THREE.Shape {
  const w = CARD_W / 2;
  const h = CARD_H / 2;
  const s = new THREE.Shape();
  s.moveTo(-w + RADIUS, -h);
  s.lineTo(w - RADIUS, -h);
  s.quadraticCurveTo(w, -h, w, -h + RADIUS);
  s.lineTo(w, h - RADIUS);
  s.quadraticCurveTo(w, h, w - RADIUS, h);
  s.lineTo(-w + RADIUS, h);
  s.quadraticCurveTo(-w, h, -w, h - RADIUS);
  s.lineTo(-w, -h + RADIUS);
  s.quadraticCurveTo(-w, -h, -w + RADIUS, -h);
  return s;
}

function planarUv(geometry: THREE.BufferGeometry, flip: boolean): void {
  const position = geometry.getAttribute('position');
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i) / CARD_W + 0.5;
    uv[i * 2] = flip ? 1 - u : u;
    uv[i * 2 + 1] = position.getY(i) / CARD_H + 0.5;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** Uma carta com espessura: frente, verso e rebordo são materiais diferentes. */
function cardGeometry(): THREE.BufferGeometry {
  const front = new THREE.ShapeGeometry(outline(), 4).toNonIndexed();
  planarUv(front, false);
  front.translate(0, 0, CARD_T / 2);
  const back = new THREE.ShapeGeometry(outline(), 4).toNonIndexed();
  planarUv(back, false);
  back.rotateY(Math.PI);
  back.translate(0, 0, -CARD_T / 2);
  const body = new THREE.ExtrudeGeometry(outline(), { depth: CARD_T, bevelEnabled: false, curveSegments: 4 });
  body.translate(0, 0, -CARD_T / 2);
  // Só interessam as paredes; as tampas já existem com a pintura certa.
  const wall = body.groups.find((group) => group.materialIndex === 1)!;
  const cut = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const source = body.getAttribute(name) as THREE.BufferAttribute;
    cut.setAttribute(
      name,
      new THREE.BufferAttribute(source.array.slice(wall.start * source.itemSize, (wall.start + wall.count) * source.itemSize), source.itemSize),
    );
  }
  return mergeGeometries([front, back, cut], true)!;
}

/** Pinturas partilhadas por todas as cartas. Cada frente só é pintada quando alguém a vê. */
export class CardLibrary {
  readonly geometry = cardGeometry();
  readonly back: THREE.MeshStandardMaterial;
  readonly edge = new THREE.MeshStandardMaterial({ color: 0xf3e6cc, emissive: 0xf3e6cc, emissiveIntensity: 0.22, roughness: 0.6 });
  readonly blank: THREE.MeshStandardMaterial;
  readonly halo: THREE.Texture;
  readonly #paintings: CardPaintings;
  readonly #fronts = new Map<string, THREE.MeshStandardMaterial>();
  readonly #anisotropy: number;

  constructor(paintings: CardPaintings, anisotropy: number) {
    this.#paintings = paintings;
    this.#anisotropy = anisotropy;
    // As cartas lêem-se pela própria tinta: o `emissiveMap` é a mesma pintura, por isso o desenho aparece igual
    // debaixo da luz ou na sombra. Sem isto, o metal e a penumbra da sala engoliam o verso.
    const back = this.#texture(paintBack(paintings));
    this.back = new THREE.MeshStandardMaterial({
      map: back, emissiveMap: back, emissive: 0xffffff, emissiveIntensity: 0.46, roughness: 0.64, metalness: 0,
    });
    const blank = this.#texture(paintBlank());
    this.blank = new THREE.MeshStandardMaterial({
      map: blank, emissiveMap: blank, emissive: 0xffffff, emissiveIntensity: 0.34, roughness: 0.8, metalness: 0,
    });
    this.halo = haloTexture();
  }

  front(card: Card): THREE.MeshStandardMaterial {
    let material = this.#fronts.get(card.id);
    if (!material) {
      const special = card.rank === 'A' || card.rank === '7';
      const face = this.#texture(paintCard(card, this.#paintings));
      material = new THREE.MeshStandardMaterial({
        map: face,
        emissiveMap: face,
        emissive: 0xffffff,
        emissiveIntensity: special ? 0.62 : 0.46,
        roughness: special ? 0.34 : 0.58,
        metalness: 0,
      });
      this.#fronts.set(card.id, material);
    }
    return material;
  }

  #texture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = this.#anisotropy;
    return texture;
  }
}

function haloTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 160;
  const pen = canvas.getContext('2d')!;
  pen.filter = 'blur(10px)';
  pen.fillStyle = '#fff';
  pen.beginPath();
  pen.roundRect(24, 24, 80, 112, 10);
  pen.fill();
  return new THREE.CanvasTexture(canvas);
}

export interface Pose {
  x: number;
  y: number;
  z: number;
  /** Rotação sobre a mesa. */
  yaw: number;
  /** 1 com a frente para cima, 0 com o verso. */
  face: number;
  tiltX: number;
  tiltZ: number;
  scale: number;
}

export const LYING: Pose = { x: 0, y: CARD_T / 2, z: 0, yaw: 0, face: 0, tiltX: 0, tiltZ: 0, scale: 1 };

export interface Flight {
  readonly time: number;
  readonly ease?: Ease;
  /** Altura extra a meio do caminho. */
  readonly arc?: number;
  /** Voltas extra sobre si mesma. */
  readonly spin?: number;
  readonly delay?: number;
}

/** Uma carta em cena. Não sabe que carta é enquanto ninguém a revelar. */
export class CardToken {
  readonly root = new THREE.Group();
  readonly pose: Pose = { ...LYING };
  readonly mesh: THREE.Mesh;
  /** Realce, elevação e tremor, por cima da pose. */
  lift = 0;
  tremble = 0;
  card: Card | null = null;
  readonly #tilt = new THREE.Group();
  readonly #halo: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  readonly #library: CardLibrary;
  readonly #timeline: Timeline;
  #tween: Tween | null = null;
  #haloGoal = 0;
  #liftNow = 0;
  #shift = 0;
  #jump = 0;
  #jumpSpeed = 0;
  #jumpTilt = 0;

  constructor(library: CardLibrary, timeline: Timeline) {
    this.#library = library;
    this.#timeline = timeline;
    this.mesh = new THREE.Mesh(library.geometry, [library.blank, library.back, library.edge]);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    // A carta tapa o reflexo que está no tampo.
    for (const material of this.mesh.material as THREE.Material[]) {
      material.stencilWrite = true;
      material.stencilRef = 0;
      material.stencilZPass = THREE.ReplaceStencilOp;
    }
    this.mesh.userData['token'] = this;
    this.#halo = new THREE.Mesh(
      new THREE.PlaneGeometry(CARD_W * 1.62, CARD_H * 1.45),
      new THREE.MeshBasicMaterial({
        map: library.halo, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0,
      }),
    );
    this.#halo.visible = false;
    this.#halo.renderOrder = 3;
    this.#tilt.add(this.mesh);
    this.root.add(this.#tilt, this.#halo);
    this.apply();
  }

  /** Mostra a frente. Só é chamado com cartas que toda a mesa já viu. */
  show(card: Card): void {
    this.card = card;
    const material = this.#library.front(card);
    material.stencilWrite = true;
    material.stencilRef = 0;
    material.stencilZPass = THREE.ReplaceStencilOp;
    (this.mesh.material as THREE.Material[])[0] = material;
  }

  forget(): void {
    this.card = null;
    (this.mesh.material as THREE.Material[])[0] = this.#library.blank;
  }

  glow(color: THREE.ColorRepresentation | null, strength = 0.9): void {
    this.#haloGoal = color === null ? 0 : strength;
    if (color !== null) this.#halo.material.color.set(color);
  }

  /** Salta com a pancada na mesa. */
  hop(power: number): void {
    this.#jumpSpeed = Math.max(this.#jumpSpeed, power * 2.4);
    this.#jumpTilt = (Math.random() - 0.5) * power * 0.9;
  }

  suitColor(): string {
    return this.card ? SUIT_STYLE[this.card.suit].neon : '#e8b85c';
  }

  fly(to: Partial<Pose>, flight: Flight): Promise<void> {
    this.#tween?.stop();
    const from = { ...this.pose };
    const goal = { ...this.pose, ...to };
    const { time, arc = 0, spin = 0, delay = 0 } = flight;
    const curve = flight.ease ?? ease.inOut;
    const total = time + delay;
    const start = delay / total;
    this.#tween = this.#timeline.tween(total, ease.linear, (raw) => {
      if (raw < start) return;
      const t = curve(start === 1 ? 1 : (raw - start) / (1 - start));
      const p = this.pose;
      p.x = lerp(from.x, goal.x, t);
      p.z = lerp(from.z, goal.z, t);
      p.y = lerp(from.y, goal.y, t) + Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * arc;
      p.yaw = lerp(from.yaw, goal.yaw + spin * Math.PI * 2, t);
      p.face = lerp(from.face, goal.face, t);
      p.tiltX = lerp(from.tiltX, goal.tiltX, t);
      p.tiltZ = lerp(from.tiltZ, goal.tiltZ, t);
      p.scale = lerp(from.scale, goal.scale, t);
      if (raw === 1) p.yaw = goal.yaw;
    });
    return this.#tween.done;
  }

  hold(): void {
    this.#tween?.stop();
    this.#tween = null;
  }

  update(dt: number, time: number): void {
    this.#liftNow += (this.lift - this.#liftNow) * (1 - Math.exp(-dt * 16));
    this.#shift = this.tremble > 0 ? Math.sin(time * 47 + this.pose.x * 9 + this.pose.z * 5) * this.tremble : 0;
    if (this.#jump > 0 || this.#jumpSpeed > 0) {
      this.#jumpSpeed -= 13 * dt;
      this.#jump += this.#jumpSpeed * dt;
      if (this.#jump <= 0) {
        this.#jump = 0;
        this.#jumpSpeed = this.#jumpSpeed < -1 ? -this.#jumpSpeed * 0.3 : 0;
      }
    }
    const halo = this.#halo.material;
    halo.opacity += (this.#haloGoal - halo.opacity) * (1 - Math.exp(-dt * 12));
    this.#halo.visible = halo.opacity > 0.01;
    this.apply();
  }

  apply(): void {
    const { pose } = this;
    const flip = Math.PI * (1 - pose.face);
    this.root.position.set(pose.x + this.#shift * 0.02, pose.y + this.#jump + this.#liftNow * 0.22 + Math.abs(Math.sin(flip)) * CARD_W * 0.5 * pose.scale, pose.z);
    this.root.rotation.y = pose.yaw + this.#shift * 0.05;
    this.root.scale.setScalar(pose.scale);
    this.#tilt.rotation.set(-Math.PI / 2 + pose.tiltX - this.#liftNow * 0.16 + this.#jumpTilt * this.#jump, 0, pose.tiltZ + this.#jumpTilt * this.#jump * 1.4);
    this.mesh.rotation.y = flip;
    this.#halo.rotation.x = -Math.PI / 2;
    // Fica sempre no tampo, por baixo da carta, por mais que ela se levante.
    this.#halo.position.y = 0.006 - this.root.position.y / pose.scale;
  }
}
