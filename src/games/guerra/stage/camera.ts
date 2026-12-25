import * as THREE from 'three';
import { drift, ease, lerp, Spring, type Ease, type Timeline, type Tween } from './motion.ts';

export interface Shot {
  readonly from: readonly [number, number, number];
  readonly at: readonly [number, number, number];
  /** Abertura para um ecrã 16:9. Noutros formatos ajusta-se para nada sair do enquadramento. */
  readonly fov: number;
}

export type ShotName = 'menu' | 'pairs' | 'round' | 'war' | 'final';

const WIDE: Record<ShotName, Shot> = {
  menu: { from: [0, 2.35, 6.7], at: [0, 1.72, -2.2], fov: 38 },
  // Mais perto e mais baixo: o que interessa é a mesa e as cartas, não o tecto.
  pairs: { from: [0, 6.9, 8.0], at: [0, 0.75, -0.5], fov: 46 },
  round: { from: [0, 5.9, 7.9], at: [0, 0.7, -0.4], fov: 45 },
  war: { from: [0, 5.3, 7.3], at: [0, 0.7, -0.35], fov: 43 },
  final: { from: [0, 2.7, 6.2], at: [0, 1.9, -2.6], fov: 38 },
};

const TALL: Record<ShotName, Shot> = {
  menu: { from: [0, 3, 5.4], at: [0, 0.65, -4.4], fov: 52 },
  pairs: { from: [0, 10.6, 5.4], at: [0, 0.05, -0.3], fov: 56 },
  round: { from: [0, 8.6, 7.2], at: [0, 0.15, -0.25], fov: 53 },
  war: { from: [0, 8.0, 6.7], at: [0, 0.2, -0.15], fov: 51 },
  final: { from: [0, 3.6, 5.2], at: [0, 1, -4.4], fov: 52 },
};

/** Câmara com peso: viaja, treme com as pancadas e segue ligeiramente o rato. */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 80);
  readonly #timeline: Timeline;
  readonly #from = new THREE.Vector3();
  readonly #at = new THREE.Vector3();
  readonly #panX = new Spring(0, 26, 10);
  readonly #panY = new Spring(0, 26, 10);
  readonly #punch = new Spring(0, 130, 13);
  #fov = 40;
  #aspect = 1.6;
  #trauma = 0;
  #name: ShotName = 'menu';
  #move: Tween | null = null;
  /** Movimentos reduzidos: sem tremor nem deriva. */
  calm = false;

  constructor(timeline: Timeline) {
    this.#timeline = timeline;
    this.cut('menu');
  }

  get tall(): boolean {
    return this.#aspect < 0.95;
  }

  shot(name: ShotName): Shot {
    return (this.tall ? TALL : WIDE)[name];
  }

  resize(aspect: number): void {
    const flipped = aspect < 0.95 !== this.tall;
    this.#aspect = aspect;
    this.camera.aspect = aspect;
    if (flipped) this.cut(this.#name);
  }

  cut(name: ShotName): void {
    this.#move?.stop();
    this.#name = name;
    const { from, at, fov } = this.shot(name);
    this.#from.set(...from);
    this.#at.set(...at);
    this.#fov = fov;
  }

  go(name: ShotName, seconds = 1.4, curve: Ease = ease.inOut): Promise<void> {
    this.#name = name;
    return this.#travel(this.shot(name), seconds, curve);
  }

  /** Aproxima-se de um ponto sem mudar de plano. `amount` entre 0 e 1. */
  focus(target: THREE.Vector3, amount = 0.35, seconds = 0.7): Promise<void> {
    const { from, at, fov } = this.shot(this.#name);
    const eye = new THREE.Vector3(...from).lerp(target, amount * 0.7);
    eye.y = Math.max(eye.y, 1.6);
    const look = new THREE.Vector3(...at).lerp(target, Math.min(1, amount * 1.9));
    return this.#travel({ from: eye.toArray(), at: look.toArray(), fov: fov * (1 - amount * 0.22) }, seconds, ease.inOut);
  }

  /** Plano feito à medida, fora da lista. */
  visit(from: THREE.Vector3, at: THREE.Vector3, fov: number, seconds: number): Promise<void> {
    return this.#travel({ from: from.toArray(), at: at.toArray(), fov }, seconds, ease.inOut);
  }

  back(seconds = 0.8): Promise<void> {
    return this.go(this.#name, seconds);
  }

  #travel(shot: Shot, seconds: number, curve: Ease): Promise<void> {
    this.#move?.stop();
    const from = this.#from.clone();
    const at = this.#at.clone();
    const fov = this.#fov;
    // Arco: ao subir afasta-se um pouco, como uma grua.
    const crane = Math.abs(shot.from[1] - from.y) * 0.12;
    this.#move = this.#timeline.tween(seconds, curve, (t) => {
      this.#from.set(lerp(from.x, shot.from[0], t), lerp(from.y, shot.from[1], t), lerp(from.z, shot.from[2], t) + Math.sin(Math.PI * t) * crane);
      this.#at.set(lerp(at.x, shot.at[0], t), lerp(at.y, shot.at[1], t), lerp(at.z, shot.at[2], t));
      this.#fov = lerp(fov, shot.fov, t);
    });
    return this.#move.done;
  }

  shake(power: number): void {
    if (!this.calm) this.#trauma = Math.min(1, this.#trauma + power);
  }

  punch(amount: number): void {
    if (!this.calm) this.#punch.kick(-amount * 60);
  }

  /** Ponteiro entre -1 e 1. */
  lean(x: number, y: number): void {
    this.#panX.target = x;
    this.#panY.target = y;
  }

  update(dt: number, time: number): void {
    const { camera } = this;
    const px = this.#panX.update(dt);
    const py = this.#panY.update(dt);
    const sway = this.calm ? 0 : 0.05;
    this.#trauma = Math.max(0, this.#trauma - dt * 1.5);
    const shake = this.#trauma ** 2 * 0.34;
    camera.position.set(
      this.#from.x + px * 0.42 + drift(time * 0.4, 3) * sway + drift(time * 31, 1) * shake,
      this.#from.y + py * 0.2 + drift(time * 0.33, 7) * sway + drift(time * 29, 2) * shake,
      this.#from.z,
    );
    camera.lookAt(this.#at.x + px * 0.12, this.#at.y + drift(time * 27, 5) * shake * 0.5, this.#at.z);
    camera.rotateZ(drift(time * 23, 9) * shake * 0.09);
    const reference = this.tall ? 0.52 : 1.7;
    const vertical = Math.tan((this.#fov * Math.PI) / 360) * Math.max(1, reference / this.#aspect);
    camera.fov = (Math.atan(vertical) * 360) / Math.PI + this.#punch.update(dt);
    camera.updateProjectionMatrix();
  }
}
