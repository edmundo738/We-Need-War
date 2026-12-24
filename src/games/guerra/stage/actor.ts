import * as THREE from 'three';
import type { CharacterId, Mood } from '../cast/characters.ts';

/** Para onde a personagem está a olhar, visto por ela: x para a direita, y para cima. */
export interface Gaze {
  readonly x: number;
  readonly y: number;
}

/** Enquadramento na pintura: centro e largura, em pixels. A altura vem do formato do retrato. */
export type Frame = readonly [x: number, y: number, span: number];
export type Crop = 'face' | 'eyes' | 'bust';

export type Gesture = 'nod' | 'shake' | 'slam' | 'hop' | 'recoil' | 'tap' | 'lean';

/** O que a cena sabe fazer com quem está sentado à mesa, seja como for que está construído. */
export interface Actor {
  readonly id: CharacterId;
  readonly root: THREE.Group;
  /** Alvo dos cliques, com o UV da pintura inteira. */
  readonly surface: THREE.Mesh;
  readonly mood: Mood;
  readonly talking: boolean;
  readonly frames: Readonly<Record<Crop, Frame>>;
  /** Muda de expressão. O corpo acompanha. */
  feel(mood: Mood): void;
  look(gaze: Gaze): void;
  talk(seconds: number): void;
  gesture(kind: Gesture): void;
  flash(color: THREE.ColorRepresentation, amount?: number): void;
  /** Fora de jogo: perde a cor e afunda-se na cadeira, mas continua a assistir. */
  slump(out: boolean): void;
  /** Luz da sala sobre a pintura. `level` escurece quem não está em foco. */
  relight(key: THREE.Color, fill: THREE.Color, rim: THREE.Color, side: number, level: number): void;
  /** Por baixo do queixo: os balões saem daqui e nunca tapam a cara. */
  chin(target: THREE.Vector3): THREE.Vector3;
  /** Posição da boca no mundo. */
  head(target: THREE.Vector3): THREE.Vector3;
  update(dt: number, time: number): void;
  dispose(): void;
}

/** Sombra dos braços pousados na mesa. */
export function contactShadow(size: number): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 32;
  const pen = canvas.getContext('2d')!;
  pen.filter = 'blur(6px)';
  pen.fillStyle = '#05020a';
  pen.beginPath();
  pen.ellipse(64, 14, 48, 7, 0, 0, Math.PI * 2);
  pen.fill();
  const material = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, opacity: 0.8, depthWrite: false });
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.02, 0.9), material);
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(0, 0.006, 0.12);
  contact.renderOrder = 3;
  return contact;
}
