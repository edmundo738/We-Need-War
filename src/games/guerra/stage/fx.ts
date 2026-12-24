import * as THREE from 'three';
import { crown } from './cardart.ts';
import { ease, type Timeline } from './motion.ts';
import type { Dust } from './themes.ts';

const POOL = 900;
const KINDS = ['glow', 'petal', 'star', 'crown', 'shard', 'smoke', 'heart', 'ring'] as const;
export type Kind = (typeof KINDS)[number];

interface Particle {
  life: number;
  span: number;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  gravity: number;
  drag: number;
  size: number;
  spin: number;
  turn: number;
  /** Rebate no tampo. */
  bounce: boolean;
}

export interface Burst {
  readonly kind: Kind;
  readonly count: number;
  readonly at: readonly [number, number, number];
  readonly colors: readonly THREE.ColorRepresentation[];
  readonly speed?: number;
  readonly up?: number;
  readonly size?: number;
  readonly life?: number;
  readonly gravity?: number;
  readonly spread?: number;
  readonly bounce?: boolean;
}

/** Partículas num só desenho: brilhos, pétalas, coroas, estilhaços. */
export class Effects {
  readonly root = new THREE.Group();
  readonly #points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly #pool: Particle[] = [];
  readonly #position = new Float32Array(POOL * 3);
  readonly #color = new Float32Array(POOL * 4);
  readonly #shape = new Float32Array(POOL * 3);
  readonly #timeline: Timeline;
  readonly #tint = new THREE.Color();
  readonly #crowns = new Set<() => void>();
  #next = 0;
  #dust: Dust = 'petal';
  #debt = 0;
  /** Quanto anda no ar: 1 em sossego, mais em guerra. */
  air = 1;
  heat = 0;

  constructor(timeline: Timeline) {
    this.#timeline = timeline;
    for (let i = 0; i < POOL; i++) {
      this.#pool.push({ life: 0, span: 1, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, gravity: 0, drag: 0, size: 0, spin: 0, turn: 0, bounce: false });
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.#position, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('tint', new THREE.BufferAttribute(this.#color, 4).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('shape', new THREE.BufferAttribute(this.#shape, 3).setUsage(THREE.DynamicDrawUsage));
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uAtlas: { value: atlas() }, uScale: { value: 500 } },
      vertexShader: /* glsl */ `
        attribute vec4 tint; attribute vec3 shape; uniform float uScale;
        varying vec4 vTint; varying vec2 vShape;
        void main() {
          vTint = tint; vShape = shape.yz;
          vec4 eye = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * eye;
          gl_PointSize = shape.x * uScale / max(0.6, -eye.z);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uAtlas; varying vec4 vTint; varying vec2 vShape;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float c = cos(vShape.y), s = sin(vShape.y);
          p = mat2(c, s, -s, c) * p;
          if (abs(p.x) > 0.5 || abs(p.y) > 0.5) discard;
          float cell = floor(vShape.x + 0.5);
          vec2 uv = (p + 0.5 + vec2(mod(cell, 4.0), floor(cell / 4.0))) / vec2(4.0, 2.0);
          vec4 t = texture2D(uAtlas, uv);
          float glow = cell < 0.5 || cell > 6.5 ? 0.0 : 1.0;
          vec3 color = vTint.rgb * t.rgb;
          gl_FragColor = vec4(color * t.a * vTint.a, t.a * vTint.a * glow);
          #include <colorspace_fragment>
        }`,
    });
    this.#points = new THREE.Points(geometry, material);
    this.#points.frustumCulled = false;
    this.#points.renderOrder = 8;
    this.root.add(this.#points);
  }

  resize(height: number, fov: number): void {
    this.#points.material.uniforms['uScale']!.value = height / (2 * Math.tan((fov * Math.PI) / 360));
  }

  dust(kind: Dust): void {
    this.#dust = kind;
  }

  burst({ kind, count, at, colors, speed = 3, up = 2, size = 0.14, life = 1, gravity = 5, spread = 0.1, bounce = false }: Burst): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.75);
      this.#spawn(kind, colors[i % colors.length]!, 1, {
        x: at[0] + Math.cos(a) * spread * Math.random(), y: at[1] + Math.random() * 0.1, z: at[2] + Math.sin(a) * spread * Math.random(),
        vx: Math.cos(a) * v, vy: up * (0.4 + Math.random()), vz: Math.sin(a) * v,
        gravity, drag: 1.4, size: size * (0.6 + Math.random() * 0.9), life: life * (0.6 + Math.random() * 0.7), spin: (Math.random() - 0.5) * 12, bounce,
      });
    }
  }

  /** Rasto: poucas partículas quase paradas. */
  trail(x: number, y: number, z: number, color: THREE.ColorRepresentation, size = 0.12): void {
    this.#spawn('glow', color, 0.75, {
      x, y, z, vx: (Math.random() - 0.5) * 0.4, vy: Math.random() * 0.3, vz: (Math.random() - 0.5) * 0.4,
      gravity: 0, drag: 2, size, life: 0.45, spin: 0, bounce: false,
    });
  }

  #spawn(kind: Kind, color: THREE.ColorRepresentation, alpha: number, p: Omit<Particle, 'span' | 'turn'>): void {
    const i = this.#next;
    this.#next = (i + 1) % POOL;
    Object.assign(this.#pool[i]!, p, { span: p.life, turn: Math.random() * 6.28 });
    this.#tint.set(color);
    this.#color.set([this.#tint.r, this.#tint.g, this.#tint.b, alpha], i * 4);
    this.#shape[i * 3 + 1] = KINDS.indexOf(kind);
  }

  #ambient(dt: number): void {
    this.#debt += dt * (this.heat > 0.4 ? 26 : 7) * this.air;
    while (this.#debt > 1) {
      this.#debt -= 1;
      const x = (Math.random() - 0.5) * 15;
      const z = -7 + Math.random() * 11;
      if (this.heat > 0.4) {
        this.#spawn('glow', Math.random() < 0.5 ? 0xff4a2a : 0xffa040, 0.9, {
          x, y: -0.4, z, vx: (Math.random() - 0.5) * 0.7, vy: 0.9 + Math.random() * 1.7, vz: 0, gravity: -0.5, drag: 0.2,
          size: 0.05 + Math.random() * 0.06, life: 2.4, spin: 0, bounce: false,
        });
      } else if (this.#dust === 'petal') {
        this.#spawn('petal', Math.random() < 0.5 ? 0xff9dbb : 0xffc4d4, 0.85, {
          x: x - 2, y: 5.4, z, vx: 0.4 + Math.random() * 0.5, vy: -0.5 - Math.random() * 0.4, vz: 0.15, gravity: 0, drag: 0,
          size: 0.1 + Math.random() * 0.1, life: 9, spin: (Math.random() - 0.5) * 2.6, bounce: false,
        });
      } else {
        const color = { gold: 0xffcf7a, firefly: 0xffb0d0, spark: 0xffa860 }[this.#dust];
        this.#spawn('glow', color, 0.6, {
          x, y: Math.random() * 4.5, z, vx: (Math.random() - 0.5) * 0.22, vy: 0.08 + Math.random() * 0.16, vz: 0, gravity: 0, drag: 0,
          size: 0.035 + Math.random() * 0.07, life: 6, spin: 0, bounce: false,
        });
      }
    }
  }

  update(dt: number, time: number): void {
    this.#ambient(dt);
    this.#pool.forEach((p, i) => {
      if (p.life <= 0) {
        this.#shape[i * 3] = 0;
        return;
      }
      p.life -= dt;
      p.vy -= p.gravity * dt;
      const slow = Math.exp(-p.drag * dt);
      p.vx *= slow;
      p.vz *= slow;
      p.x += (p.vx + (p.span > 5 ? Math.sin(time * 1.3 + i) * 0.25 : 0)) * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.turn += p.spin * dt;
      if (p.bounce && p.y < 0.05 && p.vy < 0) {
        p.y = 0.05;
        p.vy *= -0.42;
        p.spin *= 0.5;
      }
      const t = Math.max(0, p.life / p.span);
      this.#position.set([p.x, p.y, p.z], i * 3);
      this.#shape[i * 3] = p.size * (p.span > 5 ? Math.min(1, t * 6, (1 - t) * 8) : Math.min(1, t * 2.4));
      this.#shape[i * 3 + 2] = p.turn;
    });
    for (const name of ['position', 'tint', 'shape']) this.#points.geometry.getAttribute(name).needsUpdate = true;
  }

  /** Texto em cena, com pancada: contas, bónus, VS. */
  text(words: string, options: TextOptions): Promise<void> {
    const { at, color = '#ffe6a8', size = 0.7, hold = 0.9, rise = 0.25, stroke = '#17101f' } = options;
    const sprite = new THREE.Sprite(textMaterial(words, color, stroke));
    const image = sprite.material.map!.image as HTMLCanvasElement;
    const wide = (size * image.width) / image.height;
    sprite.renderOrder = 12;
    sprite.position.set(...at);
    this.root.add(sprite);
    const enter = this.#timeline.tween(0.26, ease.back, (t) => sprite.scale.set(wide * (1.9 - 0.9 * t), size * (1.9 - 0.9 * t), 1));
    return enter.done
      .then(() => this.#timeline.wait(hold))
      .then(() => this.#timeline.tween(0.28, ease.in, (t) => {
        sprite.material.opacity = 1 - t;
        sprite.position.y = at[1] + rise * t;
      }).done)
      .then(() => {
        this.root.remove(sprite);
        sprite.material.map!.dispose();
        sprite.material.dispose();
      });
  }

  /** Coroa que aparece por cima de quem ganha. Com `hold` infinito fica até a mesa ser levantada. */
  crown(at: THREE.Vector3, size = 0.9, hold = 1.2): void {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 192;
    crown(canvas.getContext('2d')!, 96, 104, 66);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false }));
    sprite.renderOrder = 11;
    this.root.add(sprite);
    const remove = () => {
      this.#crowns.delete(remove);
      this.root.remove(sprite);
      map.dispose();
      sprite.material.dispose();
    };
    this.#crowns.add(remove);
    const enter = this.#timeline.tween(0.5, ease.back, (t) => {
      sprite.scale.setScalar(Math.max(0.01, size * t));
      sprite.position.set(at.x, at.y + 1.1 * (1 - t), at.z);
    });
    if (hold === Infinity) return;
    void enter.done
      .then(() => this.#timeline.tween(hold, ease.linear, (t) => (sprite.material.rotation = Math.sin(t * 14) * 0.08)).done)
      .then(() => this.#timeline.tween(0.35, ease.in, (t) => (sprite.material.opacity = 1 - t)).done)
      .then(remove);
  }

  clearCrowns(): void {
    for (const remove of [...this.#crowns]) remove();
  }
}

export interface TextOptions {
  readonly at: readonly [number, number, number];
  readonly color?: string;
  readonly size?: number;
  readonly hold?: number;
  readonly rise?: number;
  readonly stroke?: string;
}

function textMaterial(words: string, color: string, stroke: string): THREE.SpriteMaterial {
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d')!;
  const font = '400 104px "Permanent Marker", cursive';
  pen.font = font;
  canvas.width = Math.ceil(pen.measureText(words).width) + 64;
  canvas.height = 168;
  pen.font = font;
  pen.textBaseline = 'middle';
  pen.textAlign = 'center';
  pen.lineJoin = 'round';
  pen.lineWidth = 24;
  pen.strokeStyle = stroke;
  pen.strokeText(words, canvas.width / 2, 88);
  pen.fillStyle = color;
  pen.fillText(words, canvas.width / 2, 88);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map, transparent: true, depthTest: false });
}

function atlas(): THREE.Texture {
  const C = 128;
  const canvas = document.createElement('canvas');
  canvas.width = C * 4;
  canvas.height = C * 2;
  const pen = canvas.getContext('2d')!;
  const cell = (kind: Kind, draw: () => void) => {
    const i = KINDS.indexOf(kind);
    pen.save();
    pen.translate((i % 4) * C + C / 2, Math.floor(i / 4) * C + C / 2);
    pen.fillStyle = '#fff';
    draw();
    pen.restore();
  };
  cell('glow', () => {
    const g = pen.createRadialGradient(0, 0, 0, 0, 0, C / 2);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.25, 'rgba(255,255,255,.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    pen.fillStyle = g;
    pen.fillRect(-C / 2, -C / 2, C, C);
  });
  cell('petal', () => {
    pen.beginPath();
    pen.moveTo(0, 46);
    pen.bezierCurveTo(-46, 12, -34, -40, -10, -44);
    pen.lineTo(0, -30);
    pen.lineTo(10, -44);
    pen.bezierCurveTo(34, -40, 46, 12, 0, 46);
    pen.fill();
  });
  cell('star', () => {
    pen.beginPath();
    for (let i = 0; i < 10; i++) pen.lineTo(Math.sin((i * Math.PI) / 5) * (i % 2 ? 22 : 54), -Math.cos((i * Math.PI) / 5) * (i % 2 ? 22 : 54));
    pen.fill();
  });
  cell('crown', () => {
    pen.beginPath();
    for (const [x, y] of [[-42, 34], [-52, -24], [-22, 2], [0, -42], [22, 2], [52, -24], [42, 34]] as const) pen.lineTo(x, y);
    pen.fill();
  });
  cell('shard', () => {
    pen.beginPath();
    for (const [x, y] of [[-12, 50], [-24, -8], [4, -54], [22, 14]] as const) pen.lineTo(x, y);
    pen.fill();
  });
  cell('smoke', () => {
    const g = pen.createRadialGradient(0, 0, 0, 0, 0, C / 2);
    g.addColorStop(0, 'rgba(255,255,255,.5)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    pen.fillStyle = g;
    pen.fillRect(-C / 2, -C / 2, C, C);
  });
  cell('heart', () => {
    pen.beginPath();
    pen.moveTo(0, 48);
    pen.bezierCurveTo(-90, -14, -34, -70, 0, -22);
    pen.bezierCurveTo(34, -70, 90, -14, 0, 48);
    pen.fill();
  });
  cell('ring', () => {
    pen.strokeStyle = '#fff';
    pen.lineWidth = 7;
    pen.beginPath();
    pen.arc(0, 0, 50, 0, Math.PI * 2);
    pen.stroke();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  return texture;
}
