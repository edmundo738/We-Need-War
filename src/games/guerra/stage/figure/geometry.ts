/**
 * Personagem em camadas: uma malha só, desenhada de trás para a frente, com cada peça da pintura
 * no seu lugar e à sua profundidade. Aqui só há contas, sem three.js, para se poderem testar.
 *
 * Medidas em pixels da pintura mestra (1024, y para baixo). "L" é a esquerda de quem vê.
 */

type Point = readonly [number, number];
type Line = readonly Point[];

interface Strip {
  readonly line: Line;
  readonly up: number;
  readonly down: number;
}

export interface FigureRig {
  readonly canvas: number;
  readonly atlas: Point;
  readonly axis: number;
  /** Altura do tampo na pintura. */
  readonly table: number;
  readonly pieces: Readonly<Record<string, { readonly uv: readonly [number, number, number, number]; readonly at?: readonly [number, number, number, number] }>>;
  readonly head: { readonly center: Point; readonly radius: Point; readonly pivot: Point; readonly nose: Point };
  readonly eye: { readonly upper: Line; readonly lower: Line; readonly iris: Point; readonly radius: number };
  readonly mouth: Line;
  readonly strips: {
    readonly lash: Strip;
    readonly under: Strip;
    readonly brow: Strip;
    readonly lipT: Omit<Strip, 'line'>;
    readonly lipB: Omit<Strip, 'line'>;
  };
  readonly strands: Readonly<Record<string, { readonly line: Line; readonly width: number }>>;
  readonly hook: Point;
  readonly arms: readonly { readonly elbow: Point; readonly rim: Point; readonly wrist: Point }[];
}

/** O estado do corpo num instante. Tudo o que se mexe passa por aqui. */
export interface Pose {
  /** Rotação da cabeça, de -1 a 1 (cerca de 25 graus). Positivo: para a direita de quem vê, e para cima. */
  yaw: number;
  pitch: number;
  /** Inclinação da cabeça sobre o pescoço, em radianos. */
  roll: number;
  headX: number;
  headY: number;
  breath: number;
  lean: number;
  shrug: number;
  squash: number;
  /** Chega-se à frente, sobre a mesa. */
  forward: number;
  /** Cabelo solto: balanço das pontas e do meio, da cortina e dos brincos. */
  tip: number;
  whip: number;
  curtain: number;
  earring: number;
  /** Mão esquerda e direita levantadas da mesa, em radianos. */
  liftL: number;
  liftR: number;
  /** Dedos a tamborilar: força e fase. */
  tap: number;
  beat: number;
  /** Braço direito por pose: opacidade, ângulo do antebraço e quanto está descido. */
  arm: [ArmPose, ArmPose, ArmPose];
  /** Pálpebras: 0 fechadas, 1 em repouso, acima arregalam. */
  lidL: number;
  lidR: number;
  squint: number;
  /** Íris, em fração do percurso possível. y para baixo. */
  gazeX: number;
  gazeY: number;
  iris: number;
  /** Sobrancelhas: altura em pixels, inclinação (positiva franze) e arco. */
  browL: number;
  browR: number;
  tiltL: number;
  tiltR: number;
  arch: number;
  open: number;
  wide: number;
  /** Cantos da boca, em pixels para cima. */
  cornerL: number;
  cornerR: number;
  /** Dentes cerrados. */
  clench: number;
  /** Lábios apertados. */
  press: number;
}

export interface ArmPose {
  alpha: number;
  angle: number;
  drop: number;
}

export const restPose = (): Pose => ({
  yaw: 0, pitch: 0, roll: 0, headX: 0, headY: 0, breath: 0, lean: 0, shrug: 0, squash: 0, forward: 0,
  tip: 0, whip: 0, curtain: 0, earring: 0, liftL: 0, liftR: 0, tap: 0, beat: 0,
  arm: [{ alpha: 1, angle: 0, drop: 0 }, { alpha: 0, angle: 0, drop: 0 }, { alpha: 0, angle: 0, drop: 0 }],
  lidL: 1, lidR: 1, squint: 0, gazeX: 0, gazeY: 0, iris: 1, browL: 0, browR: 0, tiltL: 0, tiltR: 0, arch: 0,
  open: 0, wide: 0, cornerL: 0, cornerR: 0, clench: 0, press: 0,
});

/** Como o fragmento trata a peça. */
export const KIND = { plain: 0, eye: 1, inside: 2, skin: 3 } as const;

/** Altura da pintura em cena, em unidades do mundo. */
export const FIGURE_SIZE = 4.3;

/** Distância entre camadas. Mais do que isto e, vistas de lado, o cabelo de trás descola das tranças. */
const RELIEF = 0.42;

/** Pontos da coluna onde se dobra o tronco, em pixels da pintura. */
const SPINE = 164;
const SPINE_TOP = -80;
const SPINE_STEP = 8;

const clamp = (v: number, low = 0, high = 1): number => Math.min(high, Math.max(low, v));
const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export interface Part {
  readonly name: string;
  readonly piece: string;
  readonly mirror: boolean;
  readonly kind: number;
  readonly cols: number;
  readonly rows: number;
  readonly start: number;
  readonly count: number;
}

type Mover = (pose: Pose, part: Part) => void;

export class FigureGeometry {
  readonly rig: FigureRig;
  readonly parts: readonly Part[];
  readonly count: number;
  /** Mudam a cada quadro. `extra`: x e y do olho, da boca ou da sombra; opacidade; sombra da pálpebra. */
  readonly position: Float32Array;
  readonly extra: Float32Array;
  /** Fixos. `style`: tipo, contraluz (negativo quando a peça é espelhada), normal x e y. */
  readonly uv: Float32Array;
  readonly style: Float32Array;
  readonly index: Uint16Array;
  /** Posição de repouso, na pintura. */
  readonly rest: Float32Array;
  readonly #movers: Mover[] = [];
  readonly #at = { x: 0, y: 0 };
  readonly #hidden = new Set<Part>();
  /** Tronco dobrado, de cima para baixo: largura, desvio, altura e avanço. */
  readonly #spine = new Float32Array(SPINE * 4);
  readonly #lips: [x: number, top: number, bottom: number][] = [];
  #cos = 1;
  #sin = 0;

  constructor(rig: FigureRig) {
    this.rig = rig;
    const parts: Part[] = [];
    let start = 0;
    const add = (name: string, piece: string, cols: number, rows: number, mover: Mover, { mirror = false, kind = KIND.plain as number } = {}) => {
      const count = (cols + 1) * (rows + 1);
      parts.push({ name, piece, mirror, kind, cols, rows, start, count });
      this.#movers.push(mover);
      start += count;
    };
    const arm = (layer: 'jack' | 'fore' | 'cuff', cols: number, rows: number) => {
      const move = (pose: number, right = false) => (layer === 'fore' ? this.#forearm(pose, right) : this.#sleeve(pose, right));
      if (layer === 'jack') add('jackL', 'jack0', cols, rows, move(0));
      return [0, 1, 2].map((pose) => () => add(`${layer}R${pose}`, `${layer}${pose}`, cols, rows, move(pose, true), { mirror: pose === 0 }));
    };

    add('curtain', 'curtain', 12, 18, this.#curtain);
    add('body', 'body', 16, 20, this.#body);
    for (const draw of arm('jack', 10, 12)) draw();
    for (const strand of ['braidC', 'braidB']) for (const mirror of [false, true]) add(strand + (mirror ? 'R' : 'L'), strand, 1, 18, this.#strand, { mirror });
    add('earL', 'earL', 2, 3, this.#head(-0.3));
    add('earR', 'earR', 2, 3, this.#head(-0.3));
    add('face', 'face', 16, 22, this.#face, { kind: KIND.skin });
    for (const side of ['L', 'R']) add(`lid${side}`, `lid${side}`, 6, 5, this.#head(1));
    for (const side of ['L', 'R']) add(`eye${side}`, 'white', 16, 3, this.#eye, { mirror: side === 'R', kind: KIND.eye });
    for (const side of ['L', 'R']) add(`under${side}`, `under${side}`, 16, 1, this.#lid, { mirror: side === 'R' });
    for (const side of ['L', 'R']) add(`lash${side}`, `lash${side}`, 16, 1, this.#lid, { mirror: side === 'R' });
    add('cave', 'cave', 16, 3, this.#mouth, { kind: KIND.inside });
    add('lipB', 'lipB', 16, 2, this.#lip);
    add('lipT', 'lipT', 16, 2, this.#lip);
    for (const side of ['L', 'R']) add(`brow${side}`, `brow${side}`, 16, 1, this.#brow, { mirror: side === 'R' });
    for (const mirror of [false, true]) add(mirror ? 'braidAR' : 'braidAL', 'braidA', 1, 18, this.#strand, { mirror });
    add('cap', 'cap', 12, 8, this.#cap);
    for (const mirror of [false, true]) add(mirror ? 'earringR' : 'earringL', 'earring', 1, 3, this.#earring, { mirror });
    const fore = arm('fore', 14, 12);
    const cuff = arm('cuff', 5, 5);
    add('foreL', 'fore0', 14, 8, this.#forearm(0));
    add('cuffL', 'cuff0', 5, 5, this.#sleeve(0));
    for (let i = 0; i < 3; i++) {
      fore[i]!();
      cuff[i]!();
    }

    this.parts = parts;
    this.count = start;
    this.position = new Float32Array(start * 3);
    this.extra = new Float32Array(start * 4);
    this.uv = new Float32Array(start * 2);
    this.style = new Float32Array(start * 4);
    this.rest = new Float32Array(start * 2);
    const faces: number[] = [];
    for (const part of parts) this.#lay(part, faces);
    this.index = new Uint16Array(faces);
    this.deform(restPose());
  }

  part(name: string): Part {
    return this.parts.find((part) => part.name === name)!;
  }

  // ---------- Repouso ----------

  #lay(part: Part, faces: number[]): void {
    const { rig, rest, uv, style } = this;
    const { cols, rows, start, mirror } = part;
    const [ux, uy, uw, uh] = rig.pieces[part.piece]!.uv;
    const at = rig.pieces[part.piece]!.at;
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const i = start + r * (cols + 1) + c;
        const s = c / cols;
        const t = r / rows;
        const [x, y] = at ? [at[0] + s * at[2], at[1] + t * at[3]] : this.#along(part, s, t);
        rest[i * 2] = mirror ? 2 * rig.axis - x : x;
        rest[i * 2 + 1] = y;
        // Meio pixel para dentro, para as peças vizinhas do atlas não entrarem.
        uv[i * 2] = (ux + 0.5 + s * (uw - 1)) / rig.atlas[0];
        uv[i * 2 + 1] = (uy + 0.5 + t * (uh - 1)) / rig.atlas[1];
        this.#shade(part, i, s, t);
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = start + r * (cols + 1) + c;
        const b = a + cols + 1;
        faces.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    if (mirror) for (let i = start; i < start + part.count; i++) style[i * 4 + 1]! *= -1;
  }

  /** Repouso das peças que seguem uma linha: tranças, pestanas, sobrancelhas, lábios. */
  #along(part: Part, s: number, t: number): [number, number] {
    const { rig } = this;
    const strand = rig.strands[part.piece];
    if (strand) {
      const p = strand.line[Math.round(t * part.rows)]!;
      return [p[0] + (s - 0.5) * strand.width, p[1]];
    }
    const name = part.piece.replace(/[LR]$/, '');
    const strip = (name === 'lash' || name === 'under' || name === 'brow') ? rig.strips[name] : null;
    if (strip) {
      const p = strip.line[Math.round(s * part.cols)]!;
      return [p[0], p[1] - strip.up + t * (strip.up + strip.down)];
    }
    const i = Math.round(s * part.cols);
    if (part.kind === KIND.eye) {
      const a = rig.eye.upper[i]!;
      const b = rig.eye.lower[i]!;
      return [a[0], a[1] + (b[1] - a[1]) * t];
    }
    const p = rig.mouth[i]!;
    const lip = part.piece === 'lipB' ? rig.strips.lipB : part.piece === 'lipT' ? rig.strips.lipT : { up: 0, down: 0 };
    return [p[0], p[1] - lip.up + t * (lip.up + lip.down)];
  }

  /** Normal aproximada e força do contraluz: só as bordas de fora da silhueta apanham luz por trás. */
  #shade(part: Part, i: number, s: number, t: number): void {
    const { rig, rest, style } = this;
    const x = rest[i * 2]! - rig.axis;
    const y = rest[i * 2 + 1]!;
    const [, cy] = rig.head.center;
    const u = x / rig.head.radius[0];
    const v = (y - cy) / rig.head.radius[1];
    let nx = x / 330;
    let ny = clamp((620 - y) / 420, -0.6, 0.7);
    let rim = 0;
    const { piece } = part;
    if (piece === 'curtain') {
      nx = x / 200;
      ny = clamp((260 - y) / 260, -0.3, 0.8);
      rim = smooth(0.55, 0.9, Math.max(Math.abs(x) / 185, Math.hypot(x / 150, (y - 250) / 195)));
    } else if (piece === 'cap') {
      nx = u * 0.8;
      ny = -v * 0.9;
      // Em baixo esta peça esbate-se sobre a de trás: ali não há silhueta, não há contraluz.
      rim = smooth(0.72, 0.98, Math.hypot(x / 152, (y - 250) / 195)) * smooth(200, 170, y);
    } else if (piece === 'body') rim = smooth(130, 215, Math.abs(x)) * smooth(690, 640, y);
    else if (piece.startsWith('jack')) rim = smooth(200, 330, Math.abs(x));
    else if (piece.startsWith('fore')) {
      nx = (part.mirror ? 0.5 - s : s - 0.5) * 0.9;
      ny = 0.5 - t;
      rim = 0.55;
    } else if (piece.startsWith('braid')) {
      nx = x / 230;
      // A de fora faz a silhueta: o contraluz continua nela, só na borda exterior.
      if (piece === 'braidC') rim = 0.8 * (1 - s) ** 3 * smooth(0, 0.06, t);
    } else if (part.kind === KIND.eye || part.kind === KIND.inside) nx = ny = 0;
    else {
      nx = u * 0.85;
      ny = -v * 0.7;
    }
    style[i * 4] = part.kind;
    style[i * 4 + 1] = Math.max(rim, 0.0001);
    style[i * 4 + 2] = clamp(nx, -1, 1);
    style[i * 4 + 3] = clamp(ny, -1, 1);
  }

  // ---------- Movimento ----------

  deform(pose: Pose): void {
    this.#cos = Math.cos(pose.roll);
    this.#sin = Math.sin(pose.roll);
    this.#bend(pose);
    for (let c = 0; c < this.rig.mouth.length; c++) this.#lips[c] = this.#line(pose, c);
    for (let i = 0; i < this.parts.length; i++) this.#movers[i]!(pose, this.parts[i]!);
  }

  /** Peça invisível: encolhe para um ponto, uma vez só, e não gasta contas nem pixels. */
  #hide(part: Part): void {
    if (this.#hidden.has(part)) return;
    this.#hidden.add(part);
    this.position.fill(0, part.start * 3, (part.start + part.count) * 3);
    for (let i = part.start; i < part.start + part.count; i++) this.extra[i * 4 + 2] = 0;
  }

  /**
   * Osso da cabeça. A face desliza como a superfície de um oval: o meio anda muito, o contorno quase nada,
   * e por isso o rosto roda sem a silhueta se partir.
   */
  #turn(pose: Pose, x: number, y: number, depth: number): { x: number; y: number } {
    const { center, radius, pivot } = this.rig.head;
    const u = (x - center[0]) / radius[0];
    const v = (y - center[1]) / radius[1];
    const bulge = Math.sqrt(Math.max(0, 1 - u * u)) * Math.sqrt(Math.max(0, 1 - v * v)) * depth;
    const dx = x + pose.yaw * (9 + 33 * bulge) - pivot[0];
    const dy = y - pose.pitch * (5 + 21 * bulge) - pivot[1];
    const c = this.#cos;
    const s = this.#sin;
    this.#at.x = pivot[0] + dx * c - dy * s + pose.headX;
    this.#at.y = pivot[1] + dx * s + dy * c + pose.headY;
    return this.#at;
  }

  /**
   * Osso do tronco, comum a todas as peças: por isso nunca se abrem frestas entre elas.
   * Só depende da altura, e por isso faz-se uma vez por quadro numa coluna de pontos em vez de uma vez por vértice.
   */
  #bend(pose: Pose): void {
    const { rig } = this;
    const { table } = rig;
    const unit = FIGURE_SIZE / rig.canvas;
    const spine = this.#spine;
    for (let n = 0; n < SPINE; n++) {
      const y = SPINE_TOP + n * SPINE_STEP;
      const h = clamp((table - y) / 520, 0, 1.6);
      const w = Math.min(1, h);
      const up = 2.8 * pose.breath * w * w + pose.shrug * smooth(900, 540, y);
      const chest = 0.007 * pose.breath * smooth(980, 700, y) * smooth(470, 560, y);
      const near = (1 + pose.forward * 0.05 * h) * (1 - pose.squash * 0.4) * unit;
      spine[n * 4] = (1 + chest) * near;
      spine[n * 4 + 1] = pose.lean * h ** 1.4 * near;
      spine[n * 4 + 2] = (table - y + up) * (1 + pose.squash) * (1 + pose.forward * 0.014 * h) * unit;
      spine[n * 4 + 3] = pose.forward * 0.16 * h;
    }
  }

  /** Põe o vértice no tronco e fecha as contas em unidades do mundo. */
  #put(i: number, x: number, y: number, z: number, alpha = 1): void {
    const spine = this.#spine;
    const k = (y - SPINE_TOP) / SPINE_STEP;
    const n = k < 0 ? 0 : k > SPINE - 2 ? SPINE - 2 : k | 0;
    const f = k - n;
    const a = n * 4;
    const at = (j: number): number => spine[a + j]! + (spine[a + 4 + j]! - spine[a + j]!) * f;
    const { position } = this;
    position[i * 3] = (x - this.rig.axis) * at(0) + at(1);
    position[i * 3 + 1] = at(2);
    position[i * 3 + 2] = z * RELIEF + at(3);
    this.extra[i * 4 + 2] = alpha;
  }

  #bulge(x: number, y: number): number {
    const { center, radius } = this.rig.head;
    return Math.sqrt(Math.max(0, 1 - ((x - center[0]) / radius[0]) ** 2 - ((y - center[1]) / radius[1]) ** 2));
  }

  #each(part: Part, action: (i: number, x: number, y: number, col: number, row: number) => void): void {
    let i = part.start;
    for (let r = 0; r <= part.rows; r++) for (let c = 0; c <= part.cols; c++, i++) action(i, this.rest[i * 2]!, this.rest[i * 2 + 1]!, c, r);
  }

  /** Cabelo de trás: em cima segue a cabeça, em baixo quase não. */
  #drape(pose: Pose, x: number, y: number): [dx: number, dy: number] {
    const at = this.#turn(pose, x, y, -0.35);
    const hold = 1 - 0.72 * smooth(230, 640, y);
    return [(at.x - x) * hold, (at.y - y) * hold];
  }

  readonly #curtain: Mover = (pose, part) => {
    this.#each(part, (i, x, y) => {
      const [dx, dy] = this.#drape(pose, x, y);
      const t = clamp((y - 210) / 480);
      this.#put(i, x + dx + pose.curtain * t * t, y + dy, -0.28);
    });
  };

  readonly #body: Mover = (pose, part) => {
    this.#each(part, (i, x, y) => {
      const neck = smooth(505, 385, y) * 0.62;
      const at = this.#turn(pose, x, y, 0.15);
      this.#put(i, x + (at.x - x) * neck, y + (at.y - y) * neck, 0.02);
    });
  };

  #head(depth: number): Mover {
    return (pose, part) => this.#each(part, (i, x, y) => {
      const at = this.#turn(pose, x, y, depth);
      this.#put(i, at.x, at.y, 0.1 + this.#bulge(x, y) * 0.28 * Math.max(0, depth));
    });
  }

  readonly #cap: Mover = (pose, part) => {
    this.#each(part, (i, x, y) => {
      const at = this.#turn(pose, x, y, capDepth(y));
      // As pontas de fora recuam até ao cabelo de trás, onde se prendem.
      const side = smooth(100, 145, Math.abs(x - this.rig.axis)) * smooth(90, 190, y);
      this.#put(i, at.x, at.y, 0.13 + this.#bulge(x, y) * 0.28 - 0.38 * side);
    });
  };

  readonly #face: Mover = (pose, part) => {
    const { nose } = this.rig.head;
    const jaw = pose.open * 13;
    this.#each(part, (i, x, y) => {
      const tip = Math.exp(-(((x - nose[0]) / 24) ** 2 + ((y - nose[1]) / 30) ** 2));
      const at = this.#turn(pose, x, y + jaw * smooth(352, 402, y), 1 + tip * 0.3);
      const fx = at.x;
      const fy = at.y;
      this.#put(i, fx, fy, 0.1 + this.#bulge(x, y) * 0.28 + tip * 0.05);
      // Sombra do cabelo na testa: o mesmo ponto, visto na peça do cabelo, com a luz a cair de cima.
      const hair = this.#turn(pose, x, y, capDepth(y));
      this.extra[i * 4] = x + (fx - hair.x);
      this.extra[i * 4 + 1] = y + (fy - hair.y) - 9;
    });
  };

  /** Deslocação da pálpebra de cima e da de baixo no ponto x do olho esquerdo. */
  #lids(pose: Pose, right: boolean, x: number): [up: number, down: number] {
    const { upper, lower } = this.rig.eye;
    const lid = right ? pose.lidR : pose.lidL;
    const x0 = upper[0]![0];
    const x1 = upper[upper.length - 1]![0];
    const k = clamp((x - x0) / (x1 - x0)) * (upper.length - 1);
    const n = Math.min(upper.length - 2, Math.floor(k));
    const mix = (line: Line) => line[n]![1] + (line[n + 1]![1] - line[n]![1]) * (k - n);
    const arc = Math.sin((Math.PI * k) / (upper.length - 1));
    const top = mix(upper);
    const bottom = mix(lower);
    const down = -pose.squint * 4.4 * arc;
    const shut = bottom - top + down;
    const up = lid < 1 ? shut * (1 - Math.max(0, lid)) : -(lid - 1) * 9 * arc ** 0.8;
    return [Math.min(up, bottom + down - top), down];
  }

  /** O branco e a íris vivem dentro da abertura das pálpebras: não há máscara, a própria malha corta. */
  readonly #eye: Mover = (pose, part) => {
    const { rig } = this;
    const { upper, lower, iris, radius } = rig.eye;
    const flip = part.mirror ? -1 : 1;
    // O olho de dentro anda menos: a íris não se esconde no canto do nariz.
    const inward = pose.gazeX * flip > 0;
    const px = iris[0] + pose.gazeX * flip * (inward ? 8.5 : 10.5);
    const py = iris[1] + pose.gazeY * 5;
    const r = radius * pose.iris;
    const row = part.cols + 1;
    for (let c = 0; c <= part.cols; c++) {
      const a = upper[c]!;
      const b = lower[c]!;
      const x = a[0];
      const [up, down] = this.#lids(pose, part.mirror, x);
      const y0 = a[1] + up;
      const y1 = Math.max(y0, b[1] + down);
      for (let q = 0; q <= part.rows; q++) {
        const i = part.start + q * row + c;
        const y = y0 + ((y1 - y0) * q) / part.rows;
        const at = this.#turn(pose, part.mirror ? 2 * rig.axis - x : x, y, 0.98);
        this.#put(i, at.x, at.y, 0.1 + this.#bulge(x, y) * 0.28);
        this.extra[i * 4] = ((x - px) / r) * flip;
        this.extra[i * 4 + 1] = (y - py) / r;
        // Sombra da pálpebra sobre o olho, medida em pixels desde a pestana.
        this.extra[i * 4 + 3] = y - y0;
      }
    }
  };

  readonly #lid: Mover = (pose, part) => {
    const lash = part.piece.startsWith('lash');
    const strip = this.rig.strips[lash ? 'lash' : 'under'];
    const lid = part.mirror ? pose.lidR : pose.lidL;
    const thick = lash ? 0.62 + 0.38 * clamp(lid) : 1;
    this.#each(part, (i, x, _, c, r) => {
      const p = strip.line[c]!;
      const [up, down] = this.#lids(pose, part.mirror, p[0]);
      const at = this.#turn(pose, x, p[1] + (lash ? up : down) + (r === 0 ? -strip.up * thick : strip.down), 1.02);
      this.#put(i, at.x, at.y, 0.11 + this.#bulge(x, p[1]) * 0.28);
    });
  };

  readonly #brow: Mover = (pose, part) => {
    const lift = part.mirror ? pose.browR : pose.browL;
    const tilt = part.mirror ? pose.tiltR : pose.tiltL;
    const flip = part.mirror ? -1 : 1;
    this.#each(part, (i, x, y, c) => {
      const s = c / part.cols;
      const dy = tilt * (s * 1.35 - 0.6) * 9 - lift - pose.arch * Math.sin(Math.PI * Math.min(1, s * 1.25)) * 5;
      const at = this.#turn(pose, x + flip * Math.max(0, tilt) * s * s * 5, y + dy, 1.05);
      this.#put(i, at.x, at.y, 0.11 + this.#bulge(x, y) * 0.28);
    });
  };

  /** Linha dos lábios na coluna `c`: x, lábio de cima, lábio de baixo. */
  #line(pose: Pose, c: number): [x: number, top: number, bottom: number] {
    const { mouth, axis } = this.rig;
    const [x, y] = mouth[c]!;
    const half = (mouth[mouth.length - 1]![0] - mouth[0]![0]) / 2;
    const s = clamp((x - axis) / half, -1, 1);
    const corner = s < 0 ? pose.cornerL * (-s) ** 1.7 : pose.cornerR * s ** 1.7;
    const smile = (pose.cornerL + pose.cornerR) / 2;
    const belly = (1 - s * s) ** 0.75;
    const base = y - corner + smile * 0.22 * (1 - s * s);
    const gap = pose.open * 25 * belly;
    return [axis + (x - axis) * (1 + pose.wide * 0.2 + smile * 0.008) + (pose.cornerR - pose.cornerL) * 0.35, base - gap * 0.2, base + gap * 0.8];
  }

  readonly #lip: Mover = (pose, part) => {
    const top = part.piece === 'lipT';
    const { up, down } = this.rig.strips[top ? 'lipT' : 'lipB'];
    const thick = (1 - pose.press * 0.38) * (1 - pose.open * (top ? 0.18 : 0.12)) * (1 - Math.max(0, pose.wide) * 0.1);
    this.#each(part, (i, _x, _y, c, r) => {
      const [x, y0, y1] = this.#lips[c]!;
      const v = -up + (r / part.rows) * (up + down);
      const at = this.#turn(pose, x, (top ? y0 : y1) + v * thick, 1.08);
      this.#put(i, at.x, at.y, 0.12 + this.#bulge(x, y0) * 0.28);
    });
  };

  readonly #mouth: Mover = (pose, part) => {
    const { atlas, pieces } = this.rig;
    const [ux, uy, uw, uh] = pieces[pose.clench > 0.5 ? 'clench' : 'cave']!.uv;
    const shut = pose.open < 0.02;
    const [, m0, m1] = this.#lips[part.cols / 2]!;
    this.#each(part, (i, _x, _y, c, r) => {
      const [x, y0, y1] = this.#lips[c]!;
      const y = y0 + ((y1 - y0) * r) / part.rows;
      const at = this.#turn(pose, x, y, 1.02);
      this.#put(i, at.x, at.y, 0.1 + this.#bulge(x, y) * 0.28, shut ? 0 : 1);
      const v = pose.clench > 0.5 ? 0.53 + (y - (m0 + m1) / 2) / 40 : 0.14 + (y - m0) / 34;
      this.extra[i * 4] = (ux + 4 + (c / part.cols) * (uw - 8)) / atlas[0];
      this.extra[i * 4 + 1] = (uy + 4 + clamp(v) * (uh - 8)) / atlas[1];
    });
  };

  /** Trança solta: presa à cabeça em cima, pousada no peito em baixo, e com peso pelo meio. */
  readonly #strand: Mover = (pose, part) => {
    const { rig } = this;
    const { line, width } = rig.strands[part.piece]!;
    const flip = part.mirror ? -1 : 1;
    const [rx, ry] = line[0]!;
    const x0 = part.mirror ? 2 * rig.axis - rx : rx;
    const front = part.piece === 'braidA';
    const at = this.#turn(pose, x0, ry, capDepth(ry));
    const dx = at.x - x0;
    const dy = at.y - ry;
    const n = part.rows;
    const point = (r: number): [number, number] => {
      const s = clamp(r / n);
      const p = line[clamp(Math.round(r), 0, n)]!;
      const x = part.mirror ? 2 * rig.axis - p[0] : p[0];
      const swing = pose.tip * s * s + pose.whip * Math.sin(Math.PI * s) * smooth(0, 0.3, s);
      if (!front) {
        // Sai de dentro do cabelo de trás: na raiz anda exatamente com ele, para não se ver o corte.
        const [bx, by] = this.#drape(pose, x, p[1]);
        return [x + bx + swing, p[1] + by];
      }
      const hold = 1 - 0.62 * s * s;
      return [x + dx * hold + swing + Math.sin(pose.roll) * (1 - hold) * -90 * s, p[1] + dy * hold];
    };
    for (let r = 0; r <= n; r++) {
      const [x, y] = point(r);
      const a = point(r - 1);
      const b = point(r + 1);
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = ((b[1] - a[1]) / length) * (width / 2);
      const ny = (-(b[0] - a[0]) / length) * (width / 2);
      // As de trás nascem à profundidade da cortina e só depois passam para a frente dos ombros.
      const z = front ? 0.34 - 0.12 * (r / n) : -0.28 + 0.44 * smooth(0, 0.7, r / n);
      const i = part.start + r * 2;
      this.#put(i, x - nx * flip, y - ny * flip, z);
      this.#put(i + 1, x + nx * flip, y + ny * flip, z);
    }
  };

  readonly #earring: Mover = (pose, part) => {
    const { hook, axis } = this.rig;
    const hx = part.mirror ? 2 * axis - hook[0] : hook[0];
    const at = this.#turn(pose, hx, hook[1], 0.1);
    const x0 = at.x;
    const y0 = at.y;
    const c = Math.cos(pose.earring);
    const s = Math.sin(pose.earring);
    // Virada a cabeça, o brinco mostra-se mais de perfil do lado que se afasta.
    const thin = 1 - 0.22 * Math.max(0, pose.yaw * (part.mirror ? 1 : -1));
    this.#each(part, (i, x, y) => {
      const dx = (x - hx) * thin;
      const dy = y - hook[1];
      this.#put(i, x0 + dx * c + dy * s, y0 - dx * s + dy * c, 0.32);
    });
  };

  // ---------- Braços ----------

  /** Casaco e punho da manga. As duas peças usam a mesma conta: o punho nunca se vê a dobrar. */
  #sleeve(which: number, right = false): Mover {
    return (pose, part) => {
      const { axis, arms } = this.rig;
      const { elbow } = arms[which]!;
      const state = pose.arm[which]!;
      const mirror = right && which === 0;
      const alpha = right ? state.alpha : 1;
      if (alpha <= 0) return this.#hide(part);
      this.#hidden.delete(part);
      const angle = right ? (which === 0 ? pose.liftR : state.angle) : pose.liftL;
      this.#each(part, (i, x, y) => {
        const lx = mirror ? 2 * axis - x : x;
        const pull = which === 0
          ? 0.4 * smooth(270, 190, lx) * smooth(690, 860, y)
          : 0.35 * smooth(700, 760, x) * smooth(900, 760, y) * smooth(640, 690, y);
        const [rx, ry] = spin(lx, y, elbow, -angle * pull);
        this.#put(i, mirror ? 2 * axis - rx : rx, ry, 0.1, alpha);
      });
    };
  }

  #forearm(which: number, right = false): Mover {
    return (pose, part) => {
      const { axis, arms, head } = this.rig;
      const { elbow, rim, wrist } = arms[which]!;
      const state = pose.arm[which]!;
      const mirror = right && which === 0;
      const alpha = right ? state.alpha : 1;
      if (alpha <= 0) return this.#hide(part);
      this.#hidden.delete(part);
      const angle = right ? (which === 0 ? pose.liftR : state.angle) : pose.liftL;
      // Punho no queixo: a mão acompanha a cabeça, o cotovelo fica na mesa.
      const chin = which === 1 ? this.#turn(pose, 560, 400, 0.75) : null;
      const cx = chin ? chin.x - 560 : 0;
      const cy = chin ? chin.y - 400 : 0;
      this.#each(part, (i, x, y) => {
        const lx = mirror ? 2 * axis - x : x;
        if (which === 0) {
          let [rx, ry] = spin(lx, y, elbow, -angle);
          // A mão atrasa-se em relação ao braço.
          const hand = smooth(wrist[0] - 14, wrist[0] + 50, lx);
          const [wx, wy] = spin(wrist[0], wrist[1], elbow, -angle);
          [rx, ry] = spin(rx, ry, [wx, wy], angle * 0.55 * hand);
          if (pose.tap > 0) {
            const finger = smooth(395, 470, lx) * smooth(905, 940, y);
            ry -= pose.tap * finger * 11 * Math.max(0, Math.sin(pose.beat - (y - 930) * 0.055));
          }
          this.#put(i, mirror ? 2 * axis - rx : rx, ry, 0.26 + 0.16 * smooth(180, 460, lx), alpha);
          return;
        }
        const [rx, ry] = spin(x, y, rim, -angle);
        const follow = chin ? smooth(rim[1] - 20, head.pivot[1], y) : 0;
        // A descer, a ponta do antebraço fica dentro da manga em vez de sair por baixo dela.
        const low = Math.min(ry + state.drop, Math.max(ry, rim[1] + 6));
        this.#put(i, rx + cx * follow, low + cy * follow, 0.3 + 0.14 * smooth(rim[1], rim[1] - 260, y), alpha);
      });
    };
  }
}

/** O cabelo da frente desliza muito junto à testa e quase nada no cimo. */
const capDepth = (y: number): number => 0.12 + 0.86 * smooth(70, 200, y);

function spin(x: number, y: number, [px, py]: Point, angle: number): [number, number] {
  // Um braço pousado não roda: quase todos os quadros passam por aqui.
  if (Math.abs(angle) < 1e-4) return [x, y];
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [px + (x - px) * c - (y - py) * s, py + (x - px) * s + (y - py) * c];
}
