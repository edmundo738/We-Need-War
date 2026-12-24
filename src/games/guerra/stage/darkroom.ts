import * as THREE from 'three';
import { FIGURE_SIZE } from './figure/geometry.ts';
import type { Figure } from './figure/figure.ts';
import type { Frame } from './actor.ts';

/** Fotografa as personagens em camadas para fora do palco: retratos da interface e figuras das cartas. */
export class Darkroom {
  readonly #renderer: THREE.WebGLRenderer;
  readonly #scene = new THREE.Scene();
  readonly #camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  readonly #plates = new Map<string, THREE.WebGLRenderTarget>();
  readonly #clear = new THREE.Color();
  /** Telas que já mostraram alguma coisa. */
  readonly #seen = new WeakSet<HTMLCanvasElement>();

  constructor(renderer: THREE.WebGLRenderer) {
    this.#renderer = renderer;
  }

  /** Desenha o enquadramento numa chapa à parte, sem mexer no ecrã. */
  #expose(figure: Figure, [cx, cy, span]: Frame, width: number, height: number): THREE.WebGLRenderTarget {
    const key = `${width}x${height}`;
    let plate = this.#plates.get(key);
    if (!plate) {
      plate = new THREE.WebGLRenderTarget(width, height, { samples: 4, depthBuffer: false });
      this.#plates.set(key, plate);
    }
    const { axis, table, canvas } = figure.geometry.rig;
    const unit = FIGURE_SIZE / canvas;
    const camera = this.#camera;
    const tall = (span * height) / width;
    camera.left = (cx - span / 2 - axis) * unit;
    camera.right = (cx + span / 2 - axis) * unit;
    camera.top = (table - cy + tall / 2) * unit;
    camera.bottom = (table - cy - tall / 2) * unit;
    camera.updateProjectionMatrix();

    const renderer = this.#renderer;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.#clear);
    this.#scene.add(figure.print);
    renderer.setRenderTarget(plate);
    renderer.setClearColor(0x000000, 0);
    renderer.render(this.#scene, camera);
    renderer.setRenderTarget(null);
    renderer.setClearColor(this.#clear, alpha);
    this.#scene.remove(figure.print);
    return plate;
  }

  /** Retrato vivo. A leitura é assíncrona, para não fazer o ecrã esperar; só a primeira espera, senão a moldura nascia vazia. */
  async live(figure: Figure, frame: Frame, canvas: HTMLCanvasElement): Promise<void> {
    const { width, height } = canvas;
    const plate = this.#expose(figure, frame, width, height);
    const raw = new Uint8Array(width * height * 4);
    if (this.#seen.has(canvas)) await this.#renderer.readRenderTargetPixelsAsync(plate, 0, 0, width, height, raw);
    else this.#renderer.readRenderTargetPixels(plate, 0, 0, width, height, raw);
    this.#seen.add(canvas);
    canvas.getContext('2d')?.putImageData(develop(raw, width, height), 0, 0);
  }

  /** Imagem fixa, já pronta à saída. */
  still(figure: Figure, frame: Frame, size: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const raw = new Uint8Array(size * size * 4);
    this.#renderer.readRenderTargetPixels(this.#expose(figure, frame, size, size), 0, 0, size, size, raw);
    canvas.getContext('2d')!.putImageData(develop(raw, size, size), 0, 0);
    return canvas;
  }

  dispose(): void {
    for (const plate of this.#plates.values()) plate.dispose();
    this.#plates.clear();
  }
}

/** A placa gráfica devolve a imagem de pernas para o ar e com a cor já multiplicada pela opacidade. */
function develop(raw: Uint8Array, width: number, height: number): ImageData {
  const image = new ImageData(width, height);
  const out = image.data;
  for (let y = 0; y < height; y++) {
    let from = (height - 1 - y) * width * 4;
    let to = y * width * 4;
    for (let x = 0; x < width; x++, from += 4, to += 4) {
      const a = raw[from + 3]!;
      if (a === 0) continue;
      const k = 255 / a;
      out[to] = raw[from]! * k;
      out[to + 1] = raw[from + 1]! * k;
      out[to + 2] = raw[from + 2]! * k;
      out[to + 3] = a;
    }
  }
  return image;
}
