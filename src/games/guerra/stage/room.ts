import * as THREE from 'three';
import type { Theme } from './themes.ts';

const WIDTH = 34;
const HEIGHT = WIDTH * (768 / 1376);
const WALL_Z = -10.5;
/** A pintura continua em espelho para os lados: nos grandes planos a câmara vira-se e via-se onde ela acabava. */
const SPREAD = 1.7;
/** Altura do tampo acima do chão da sala. */
export const FLOOR_Y = -2.6;

/** A sala: a pintura dobra-se no chão, por isso há paralaxe verdadeira quando a câmara se mexe. */
export class Room {
  readonly root = new THREE.Group();
  readonly #wall: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  readonly #floor: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  readonly #textures = new Map<string, THREE.Texture>();
  #dim = 1;
  #dimGoal = 1;
  #tint = new THREE.Color(1, 1, 1);
  #tintGoal = new THREE.Color(1, 1, 1);

  constructor() {
    const sheet = new THREE.PlaneGeometry(1, 1, 60, 30);
    const uv = sheet.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, 0.5 + (uv.getX(i) - 0.5) * SPREAD);
    this.#wall = new THREE.Mesh(sheet, new THREE.MeshBasicMaterial({ fog: false }));
    this.#wall.renderOrder = -10;
    this.#floor = new THREE.Mesh(new THREE.PlaneGeometry(70, 44), new THREE.MeshBasicMaterial({ color: 0x120914 }));
    this.#floor.rotation.x = -Math.PI / 2;
    this.#floor.position.set(0, FLOOR_Y - 0.03, 6);
    this.#floor.renderOrder = -11;
    this.root.add(this.#floor, this.#wall);
  }

  get texture(): THREE.Texture | null {
    return this.#wall.material.map;
  }

  async load(theme: Theme): Promise<THREE.Texture> {
    let texture = this.#textures.get(theme.id);
    if (!texture) {
      texture =
        typeof theme.backdrop === 'string'
          ? await new THREE.TextureLoader().loadAsync(theme.backdrop)
          : new THREE.CanvasTexture(theme.backdrop());
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      texture.wrapS = THREE.MirroredRepeatWrapping;
      this.#textures.set(theme.id, texture);
    }
    return texture;
  }

  show(theme: Theme, texture: THREE.Texture): void {
    this.#wall.material.map = texture;
    this.#wall.material.needsUpdate = true;
    this.#fold(theme.horizon);
    (this.#floor.material as THREE.MeshBasicMaterial).color.set(theme.fog).multiplyScalar(0.55);
  }

  #fold(horizon: number): void {
    const position = this.#wall.geometry.getAttribute('position') as THREE.BufferAttribute;
    const uv = this.#wall.geometry.getAttribute('uv');
    for (let i = 0; i < position.count; i++) {
      const down = 1 - uv.getY(i);
      const across = (uv.getX(i) - 0.5) * WIDTH;
      const side = Math.abs(across / (WIDTH / 2));
      const bend = side < 1 ? side ** 2 : 2 * side - 1;
      if (down <= horizon) {
        position.setXYZ(i, across, FLOOR_Y + (horizon - down) * HEIGHT, WALL_Z + bend * 3.4);
      } else {
        const t = (down - horizon) / (1 - horizon);
        position.setXYZ(i, across * (1 + t * 0.35), FLOOR_Y, WALL_Z + bend * 3.4 + t * 13);
      }
    }
    position.needsUpdate = true;
    this.#wall.geometry.computeBoundingSphere();
  }

  /** Escurece a sala para o confronto ficar sozinho em cena. */
  mood(dim: number, tint: THREE.ColorRepresentation = 0xffffff): void {
    this.#dimGoal = dim;
    this.#tintGoal.set(tint);
  }

  update(dt: number): void {
    const k = 1 - Math.exp(-dt * 3.2);
    this.#dim += (this.#dimGoal - this.#dim) * k;
    this.#tint.lerp(this.#tintGoal, k);
    this.#wall.material.color.copy(this.#tint).multiplyScalar(this.#dim);
  }
}
