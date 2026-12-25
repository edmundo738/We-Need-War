import * as THREE from 'three';
import { CARD_T, type CardLibrary } from './cards.ts';
import type { Spot } from './layout.ts';
import { Spring } from './motion.ts';

const MAX = 52;

function wobble(i: number, salt: number): number {
  const n = Math.sin(i * 91.7 + salt * 47.3) * 43758.5453;
  return (n - Math.floor(n) - 0.5) * 2;
}

/** Um arsenal: tantas cartas quantas o jogador tem, todas viradas para baixo. */
export class Pile {
  readonly mesh: THREE.InstancedMesh;
  readonly spot: Spot;
  readonly scale: number;
  readonly #salt: number;
  readonly #squash = new Spring(0, 260, 13);
  readonly #lift = new Spring(0, 170, 16);
  #count = -1;
  /** Abertura da pilha, para se ver onde se vai tirar. */
  #spread = new Spring(0, 90, 13);
  #lastSpread = -1;

  constructor(library: CardLibrary, spot: Spot, scale: number, salt: number) {
    this.spot = spot;
    this.scale = scale;
    this.#salt = salt;
    this.mesh = new THREE.InstancedMesh(library.geometry, [library.blank, library.back, library.edge], MAX);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.position.set(spot.x, 0, spot.z);
    this.mesh.rotation.y = spot.yaw;
    this.mesh.scale.setScalar(scale);
    this.set(0);
  }

  get count(): number {
    return this.#count;
  }

  get height(): number {
    return this.#count * CARD_T * this.scale;
  }

  set(count: number, kick = 0): void {
    if (count === this.#count) return;
    this.#count = Math.max(0, count);
    this.mesh.count = this.#count;
    this.mesh.visible = this.#count > 0;
    this.#arrange();
    if (kick) this.#squash.kick(kick);
  }

  bump(power: number): void {
    this.#squash.kick(power);
  }

  spread(open: number): void {
    this.#spread.target = open;
  }

  raise(height: number): void {
    this.#lift.target = height;
  }

  #arrange(): void {
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
    const up = new THREE.Vector3(0, 1, 0);
    const one = new THREE.Vector3(1, 1, 1);
    const open = this.#spread.value;
    for (let i = 0; i < this.#count; i++) {
      quaternion.setFromAxisAngle(up, wobble(i, this.#salt) * 0.075).multiply(flat).multiply(flip);
      matrix.compose(
        new THREE.Vector3(wobble(i, this.#salt + 3) * 0.022, CARD_T * (i + 0.5) + i * open, wobble(i, this.#salt + 7) * 0.022 - i * open * 0.35),
        quaternion, one,
      );
      this.mesh.setMatrixAt(i, matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.computeBoundingSphere();
  }

  update(dt: number): void {
    const s = Math.max(-0.4, Math.min(0.4, this.#squash.update(dt) * 0.2));
    this.mesh.scale.set(this.scale * (1 - s * 0.25), this.scale * (1 + s), this.scale * (1 - s * 0.25));
    this.mesh.position.y = Math.max(0, this.#lift.update(dt));
    const open = this.#spread.update(dt);
    if (Math.abs(open - this.#lastSpread) > 0.0005) {
      this.#lastSpread = open;
      this.#arrange();
    }
  }

  dispose(): void {
    this.mesh.dispose();
  }
}
