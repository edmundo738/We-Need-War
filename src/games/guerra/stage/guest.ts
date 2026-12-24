import * as THREE from 'three';
import { Spring } from './motion.ts';

export type GuestMood = 'idle' | 'happy' | 'shocked' | 'out';

const EYES = ['#ffc94d', '#7dffb0', '#7fd2ff', '#ff8fc0', '#c79bff', '#ff9a5c'] as const;

/** Os gatos da casa sentam-se quando há mais de quatro à mesa. Jogam a sério. */
export class Guest {
  readonly root = new THREE.Group();
  readonly #mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  readonly #faces: Record<GuestMood, THREE.Texture>;
  readonly #hop = new Spring(0, 210, 10);
  readonly #lean = new Spring(0, 80, 8);
  readonly #seed: number;
  #mood: GuestMood = 'idle';
  #blink = 2;

  constructor(index: number) {
    this.#seed = index * 1.7;
    const eyes = EYES[index % EYES.length]!;
    this.#faces = {
      idle: paintCat(eyes, 'idle'), happy: paintCat(eyes, 'happy'), shocked: paintCat(eyes, 'shocked'), out: paintCat(eyes, 'out'),
    };
    const geometry = new THREE.PlaneGeometry(3.4, 3.4);
    geometry.translate(0, 1.6, 0);
    this.#mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: this.#faces.idle, transparent: true, alphaTest: 0.05 }));
    this.#mesh.renderOrder = 4;
    this.root.add(this.#mesh);
  }

  feel(mood: GuestMood): void {
    if (this.#mood === 'out') return;
    this.#mood = mood;
    this.#mesh.material.map = this.#faces[mood];
    this.#hop.kick(mood === 'idle' ? 0.6 : 3);
    if (mood === 'out') this.#mesh.material.color.setHex(0x77708a);
  }

  lean(x: number): void {
    this.#lean.target = x;
  }

  update(dt: number, time: number): void {
    const squash = this.#hop.update(dt) * 0.16;
    const breath = Math.sin(time * 1.9 + this.#seed) * 0.012;
    this.#mesh.scale.set(1 - squash * 0.6, 1 + squash + breath, 1);
    this.#mesh.rotation.z = this.#lean.update(dt) * 0.12 + Math.sin(time * 0.8 + this.#seed) * 0.03;
    if (this.#mood !== 'idle') return;
    this.#blink -= dt;
    this.#mesh.material.map = this.#blink < 0 ? this.#faces.happy : this.#faces.idle;
    if (this.#blink < -0.12) this.#blink = 2 + Math.random() * 3;
  }

  dispose(): void {
    this.#mesh.geometry.dispose();
    this.#mesh.material.dispose();
    for (const texture of Object.values(this.#faces)) texture.dispose();
  }
}

function paintCat(eyes: string, mood: GuestMood): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  drawCat(canvas.getContext('2d')!, eyes, mood);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function catEyes(index: number): string {
  return EYES[index % EYES.length]!;
}

export function drawCat(pen: CanvasRenderingContext2D, eyes: string, mood: GuestMood): void {
  const body = new Path2D('M62 250C44 206 62 172 84 160C50 142 40 104 50 70L46 18L88 46C112 38 144 38 168 46L210 18L206 70C216 104 206 142 172 160C194 172 212 206 194 250Z');
  pen.lineJoin = 'round';
  const fur = pen.createLinearGradient(0, 20, 0, 250);
  fur.addColorStop(0, '#3a2a4c');
  fur.addColorStop(1, '#17101f');
  pen.strokeStyle = '#0c0712';
  pen.lineWidth = 9;
  pen.stroke(body);
  pen.fillStyle = fur;
  pen.fill(body);
  pen.save();
  pen.clip(body);
  pen.lineWidth = 6;
  pen.strokeStyle = '#8538c8';
  pen.beginPath();
  pen.moveTo(40, 18);
  pen.bezierCurveTo(34, 110, 40, 150, 78, 164);
  pen.stroke();
  pen.strokeStyle = '#e52b50';
  pen.beginPath();
  pen.moveTo(216, 18);
  pen.bezierCurveTo(222, 110, 216, 150, 178, 164);
  pen.stroke();
  pen.restore();
  pen.fillStyle = '#7a3a5c';
  pen.fill(new Path2D('M56 34L62 62L82 52Z M200 34L194 62L174 52Z'));
  // Coleira com guizo.
  pen.strokeStyle = '#e52b50';
  pen.lineWidth = 11;
  pen.beginPath();
  pen.moveTo(82, 162);
  pen.quadraticCurveTo(128, 186, 174, 162);
  pen.stroke();
  pen.fillStyle = '#e8b85c';
  pen.beginPath();
  pen.arc(128, 182, 12, 0, 7);
  pen.fill();

  pen.lineCap = 'round';
  for (const x of [92, 164]) {
    if (mood === 'happy' || mood === 'out') {
      pen.strokeStyle = eyes;
      pen.lineWidth = 8;
      pen.beginPath();
      if (mood === 'happy') pen.arc(x, 112, 17, Math.PI * 1.12, Math.PI * 1.88);
      else {
        pen.moveTo(x - 13, 90);
        pen.lineTo(x + 13, 114);
        pen.moveTo(x + 13, 90);
        pen.lineTo(x - 13, 114);
      }
      pen.stroke();
    } else {
      const r = mood === 'shocked' ? 26 : 21;
      pen.fillStyle = eyes;
      pen.beginPath();
      pen.ellipse(x, 102, r, r * (mood === 'shocked' ? 1.05 : 0.86), 0, 0, 7);
      pen.fill();
      pen.fillStyle = '#17101f';
      pen.beginPath();
      pen.ellipse(x, 102, mood === 'shocked' ? 5 : 8, r * 0.74, 0, 0, 7);
      pen.fill();
      pen.fillStyle = '#fff';
      pen.beginPath();
      pen.arc(x - 7, 94, 5, 0, 7);
      pen.fill();
    }
  }
  pen.strokeStyle = '#d9b8d8';
  pen.lineWidth = 5;
  pen.beginPath();
  if (mood === 'shocked') pen.ellipse(128, 142, 8, 10, 0, 0, 7);
  else if (mood === 'out') pen.arc(128, 150, 12, Math.PI * 1.15, Math.PI * 1.85);
  else {
    pen.arc(118, 132, 10, 0.1, Math.PI - 0.1);
    pen.moveTo(148, 133);
    pen.arc(138, 132, 10, 0.1, Math.PI - 0.1);
  }
  pen.stroke();
  pen.fillStyle = '#ff9dbb';
  pen.beginPath();
  pen.ellipse(128, 126, 6, 4, 0, 0, 7);
  pen.fill();
}
