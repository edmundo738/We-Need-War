import type { EyeRig, FaceRig, Point } from '../cast/rigs.ts';

/** Músculos do rosto. Cada expressão é só um alvo para estes valores. */
export interface Face {
  /** Abertura das pálpebras: 0 fechada, 1 em repouso, 1.8 arregalada. */
  lidL: number;
  lidR: number;
  /** Olhos fechados em arco, de tanto rir. */
  happy: number;
  /** Pálpebra de baixo a subir. */
  squint: number;
  lookX: number;
  lookY: number;
  iris: number;
  browY: number;
  /** Positivo franze, negativo aflige. */
  browTilt: number;
  /** Só uma sobrancelha levantada. */
  browOne: number;
  open: number;
  wide: number;
  smile: number;
  /** Sorriso de lado. */
  smirk: number;
  teeth: number;
  tongue: number;
  blush: number;
  tears: number;
  sweat: number;
  vein: number;
  gloom: number;
  sparkle: number;
}

export const REST: Face = {
  lidL: 1, lidR: 1, happy: 0, squint: 0, lookX: 0, lookY: 0, iris: 1,
  browY: 0, browTilt: 0, browOne: 0,
  open: 0, wide: 0, smile: 0, smirk: 0, teeth: 0, tongue: 0,
  blush: 0, tears: 0, sweat: 0, vein: 0, gloom: 0, sparkle: 0,
};

const SCALE = 2.2;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));

type Pen = CanvasRenderingContext2D;

/** Desenha as feições por cima da pele. O resultado é uma textura colada ao osso da cabeça. */
export class FacePainter {
  readonly canvas: HTMLCanvasElement;
  readonly #pen: Pen;
  readonly #rig: FaceRig;

  constructor(rig: FaceRig) {
    this.#rig = rig;
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.round(rig.box[2] * SCALE);
    this.canvas.height = Math.round(rig.box[3] * SCALE);
    this.#pen = this.canvas.getContext('2d')!;
  }

  paint(face: Face, time: number): void {
    const pen = this.#pen;
    const [x, y, w, h] = this.#rig.box;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, this.canvas.width, this.canvas.height);
    pen.setTransform(SCALE, 0, 0, SCALE, -x * SCALE, -y * SCALE);
    pen.lineCap = 'round';
    pen.lineJoin = 'round';
    if (face.blush > 0.02) this.#blush(face.blush);
    if (face.gloom > 0.02) this.#gloom(face.gloom, x, y, w, h);
    this.#eye(this.#rig.eyes[0], face, face.lidL, time);
    this.#eye(this.#rig.eyes[1], face, face.lidR, time);
    this.#brow(0, face);
    this.#brow(1, face);
    this.#mouth(face);
    if (face.tears > 0.02) this.#tears(face, time);
    if (face.sweat > 0.02) this.#sweat(face.sweat, time);
    if (face.vein > 0.02) this.#vein(face.vein, time);
  }

  #eye(eye: EyeRig, face: Face, lid: number, time: number): void {
    const pen = this.#pen;
    const { colors } = this.#rig;
    const { inner, outer, wing } = eye;
    const side = Math.sign(outer[0] - inner[0]);
    const happy = face.happy;
    const open = clamp(lid, 0, 1.9) * (1 - happy);
    const low = lerp(eye.down * (1 - 0.65 * face.squint), -eye.up * 0.95, happy);
    const high = Math.max(-low + 0.6, lerp(-low, lerp(eye.up, eye.up * 2.1, clamp(open - 1)), Math.min(open, 1)));
    const at = (t: number, rise: number): Point => [lerp(inner[0], outer[0], t), lerp(inner[1], outer[1], t) - rise];
    const upper = [inner, at(0.28, high * 1.18), at(0.74, high * 1.42), outer] as const;
    const lower = [inner, at(0.24, -low * 1.05), at(0.78, -low * 1.5), outer] as const;

    if (open > 0.06) {
      pen.save();
      pen.beginPath();
      curve(pen, upper, true);
      pen.bezierCurveTo(...lower[2], ...lower[1], ...lower[0]);
      pen.closePath();
      pen.fillStyle = colors.white;
      pen.fill();
      pen.clip();
      this.#iris(eye, face, time);
      // A pálpebra faz sombra no olho.
      pen.beginPath();
      curve(pen, upper, true);
      pen.strokeStyle = colors.shade;
      pen.globalAlpha = 0.5;
      pen.lineWidth = 7;
      pen.stroke();
      pen.restore();
    }

    // Pestanas de cima: finas no canto de dentro, grossas até à ponta do eyeliner.
    const steps = 18;
    const line: Point[] = [];
    for (let i = 0; i <= steps; i++) line.push(cubic(upper, i / steps));
    const drop = (1 - Math.min(1, open)) * 3.5 * (1 - happy);
    const tip: Point = [wing[0] + side * -1, wing[1] + drop + happy * 6];
    pen.beginPath();
    pen.moveTo(...line[0]!);
    for (const point of line) pen.lineTo(...point);
    pen.lineTo(outer[0] + side * 3, outer[1] + 3);
    pen.lineTo(...tip);
    for (let i = steps; i >= 0; i--) {
      const t = i / steps;
      const [px, py] = line[i]!;
      const weight = (1.4 + 7.4 * smooth(t)) * (1 - 0.35 * happy);
      pen.lineTo(px + side * t * 2, py - weight);
    }
    pen.closePath();
    pen.fillStyle = colors.lash;
    pen.fill();
    for (const [t, length] of [[0.5, 6], [0.68, 8], [0.86, 9]] as const) {
      const [px, py] = cubic(upper, t);
      const fall = Math.min(1, open) * (1 - happy);
      pen.beginPath();
      pen.moveTo(px - side * 2.4, py - 5);
      pen.quadraticCurveTo(px + side * 1, py - 6 - length * 0.5 * fall, px + side * (3 + length * 0.35), py - 5 - length * fall);
      pen.quadraticCurveTo(px + side * 3, py - 7 - length * 0.3 * fall, px + side * 3.2, py - 5);
      pen.fill();
    }

    // Linha de baixo, só na metade de fora.
    if (happy < 0.6) {
      pen.strokeStyle = colors.lash;
      pen.globalAlpha = 1 - happy;
      for (let i = 6; i < steps; i++) {
        const t = i / steps;
        pen.beginPath();
        pen.lineWidth = 0.5 + 2.6 * smooth((t - 0.3) / 0.7);
        pen.moveTo(...cubic(lower, t));
        pen.lineTo(...cubic(lower, (i + 1) / steps));
        pen.stroke();
      }
      pen.lineWidth = 1.2;
      for (const t of [0.62, 0.76, 0.9]) {
        const [px, py] = cubic(lower, t);
        pen.beginPath();
        pen.moveTo(px, py);
        pen.quadraticCurveTo(px + side * 1.5, py + 2.5, px + side * 4, py + 4.6);
        pen.stroke();
      }
      pen.globalAlpha = 1;
    }
  }

  #iris(eye: EyeRig, face: Face, time: number): void {
    const pen = this.#pen;
    const [dark, main, light] = this.#rig.colors.iris;
    const r = eye.radius * face.iris;
    const x = eye.iris[0] + face.lookX * 9;
    const y = eye.iris[1] + face.lookY * 4;
    const glow = pen.createRadialGradient(x, y + r * 0.35, r * 0.1, x, y, r);
    glow.addColorStop(0, light);
    glow.addColorStop(0.45, main);
    glow.addColorStop(0.86, main);
    glow.addColorStop(1, dark);
    pen.beginPath();
    pen.arc(x, y, r, 0, Math.PI * 2);
    pen.fillStyle = glow;
    pen.fill();
    const top = pen.createLinearGradient(0, y - r, 0, y + r);
    top.addColorStop(0, dark);
    top.addColorStop(0.55, 'rgba(0,0,0,0)');
    pen.fillStyle = top;
    pen.globalAlpha = 0.8;
    pen.fill();
    pen.globalAlpha = 1;
    pen.strokeStyle = dark;
    pen.lineWidth = 2;
    pen.stroke();
    pen.beginPath();
    pen.ellipse(x, y - r * 0.02, r * 0.36, r * 0.42, 0, 0, Math.PI * 2);
    pen.fillStyle = '#080308';
    pen.fill();
    pen.fillStyle = '#fff';
    pen.beginPath();
    pen.ellipse(x - r * 0.42, y - r * 0.18, r * 0.24, r * 0.15, -0.3, 0, Math.PI * 2);
    pen.fill();
    pen.beginPath();
    pen.arc(x + r * 0.45, y + r * 0.42, r * 0.09, 0, Math.PI * 2);
    pen.fill();
    if (face.sparkle > 0.05) {
      pen.globalAlpha = face.sparkle;
      star(pen, x + r * 0.15, y - r * 0.1, r * (0.62 + 0.08 * Math.sin(time * 9)), time * 0.6);
      pen.globalAlpha = 1;
    }
  }

  #brow(index: 0 | 1, face: Face): void {
    const pen = this.#pen;
    const points = this.#rig.brows[index];
    const [thickIn, thickMid] = this.#rig.browWeight;
    const side = index === 0 ? -1 : 1;
    const raise = face.browY * 9 + (index === 1 ? face.browOne * 11 : -face.browOne * 2);
    const moved = points.map(([x, y], i): Point => {
      const t = i / (points.length - 1);
      const inner = 1 - t;
      return [
        x - side * face.browTilt * 3 * inner,
        y - raise * (0.7 + 0.3 * Math.sin(t * Math.PI)) + face.browTilt * (9 * inner - 4 * t),
      ];
    });
    pen.save();
    if (this.#rig.browWindows) {
      pen.beginPath();
      const window = this.#rig.browWindows[index]!;
      window.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
      pen.closePath();
      pen.clip();
    }
    const samples = 14;
    const spine: Point[] = [];
    for (let i = 0; i <= samples; i++) spine.push(catmull(moved, i / samples));
    const weight = (t: number) =>
      lerp(lerp(thickIn, thickMid, Math.min(1, t * 2)), 1.2, clamp((t - 0.5) * 2)) * (0.45 + 0.55 * smooth(t * 7));
    pen.beginPath();
    spine.forEach(([x, y], i) => {
      const offset = weight(i / samples) / 2;
      if (i) pen.lineTo(x, y - offset);
      else pen.moveTo(x, y - offset);
    });
    for (let i = samples; i >= 0; i--) pen.lineTo(spine[i]![0], spine[i]![1] + weight(i / samples) / 2);
    pen.closePath();
    pen.fillStyle = this.#rig.colors.brow;
    pen.fill();
    pen.restore();
  }

  #mouth(face: Face): void {
    const pen = this.#pen;
    const { mouth, colors } = this.#rig;
    const [upperLip, lowerLip, lineColor, shine] = colors.lip;
    const open = clamp(face.open, 0, 1.2);
    const smile = mouth.smile + face.smile;
    const half = mouth.half * (1 + face.wide * 0.32) * (1 - open * 0.08);
    const [cx, cy] = mouth.center;
    const gap = open * 34;
    const top = cy - open * 4;
    const lift = (sign: number) => smile * 9 + sign * face.smirk * 8;
    const left: Point = [cx - half, top - lift(-1) + open * 3];
    const right: Point = [cx + half, top - lift(1) + open * 3];
    const dip = 2.5 + smile * 3.5 - open * 1.5;
    const thin = 1 - 0.3 * clamp(open) - 0.25 * clamp(face.wide);

    // Linha de dentro do lábio de cima e do lábio de baixo.
    const upper = (reverse = false) => {
      const points: (readonly [Point, Point, Point])[] = [
        [[left[0] + half * 0.4, left[1] + dip * 1.2 + 1], [cx - half * 0.22, top + dip - 2.4], [cx, top + dip]],
        [[cx + half * 0.22, top + dip - 2.4], [right[0] - half * 0.4, right[1] + dip * 1.2 + 1], right],
      ];
      if (!reverse) for (const [a, b, c] of points) pen.bezierCurveTo(...a, ...b, ...c);
      else {
        pen.bezierCurveTo(...points[1]![1], ...points[1]![0], cx, top + dip);
        pen.bezierCurveTo(...points[0]![1], ...points[0]![0], ...left);
      }
    };
    const depth = gap * (1.22 + 0.12 * smile);

    // Lábio de baixo.
    const lower = mouth.lower * thin;
    pen.beginPath();
    pen.moveTo(left[0] + half * 0.12, left[1] + dip * 0.7);
    pen.bezierCurveTo(
      cx - half * 0.72, top + dip + depth + lower * 1.18,
      cx + half * 0.72, top + dip + depth + lower * 1.18,
      right[0] - half * 0.12, right[1] + dip * 0.7,
    );
    pen.bezierCurveTo(cx + half * 0.5, top + dip + depth * 0.9, cx - half * 0.5, top + dip + depth * 0.9, left[0] + half * 0.12, left[1] + dip * 0.7);
    const fillLow = pen.createLinearGradient(0, top, 0, top + depth + lower + 4);
    fillLow.addColorStop(0, upperLip);
    fillLow.addColorStop(1, lowerLip);
    pen.fillStyle = fillLow;
    pen.fill();

    // Lábio de cima, com o arco.
    const rise = mouth.upper * thin;
    pen.beginPath();
    pen.moveTo(left[0] + half * 0.1, left[1] + 0.5);
    pen.bezierCurveTo(cx - half * 0.55, top - rise * 0.5, cx - half * 0.3, top - rise * 1.05, cx - half * 0.14, top - rise);
    pen.quadraticCurveTo(cx, top - rise * 0.62, cx + half * 0.14, top - rise);
    pen.bezierCurveTo(cx + half * 0.3, top - rise * 1.05, cx + half * 0.55, top - rise * 0.5, right[0] - half * 0.1, right[1] + 0.5);
    upper(true);
    pen.fillStyle = upperLip;
    pen.fill();

    if (gap > 1) {
      pen.save();
      pen.beginPath();
      pen.moveTo(...left);
      upper();
      pen.bezierCurveTo(cx + half * 0.72, top + dip + depth, cx - half * 0.72, top + dip + depth, ...left);
      pen.closePath();
      pen.fillStyle = '#3a0714';
      pen.fill();
      pen.clip();
      const bottom = top + dip + depth * 0.75;
      pen.fillStyle = '#c8485c';
      pen.beginPath();
      pen.ellipse(cx, bottom + gap * 0.12, half * 0.56, gap * 0.42, 0, 0, Math.PI * 2);
      pen.fill();
      pen.fillStyle = '#fff6f0';
      if (face.teeth > 0.6) {
        // Dentes cerrados.
        pen.fillRect(cx - half, top - 14, half * 2, gap + 26);
        pen.strokeStyle = 'rgba(80,20,40,.45)';
        pen.lineWidth = 1;
        pen.beginPath();
        pen.moveTo(left[0], left[1] + depth * 0.36);
        pen.quadraticCurveTo(cx, top + dip + depth * 0.5, right[0], right[1] + depth * 0.36);
        for (let i = -3; i <= 3; i++) {
          pen.moveTo(cx + i * half * 0.24, top - 10);
          pen.lineTo(cx + i * half * 0.22, top + depth + 6);
        }
        pen.stroke();
      } else {
        pen.beginPath();
        pen.moveTo(left[0] + 4, left[1] - 4);
        pen.lineTo(right[0] - 4, right[1] - 4);
        pen.quadraticCurveTo(cx + half * 0.5, top + dip + gap * 0.24, cx, top + dip + gap * 0.26);
        pen.quadraticCurveTo(cx - half * 0.5, top + dip + gap * 0.24, left[0] + 4, left[1] - 4);
        pen.fill();
      }
      pen.restore();
    }

    // Contorno: a linha entre os lábios e os cantos.
    pen.strokeStyle = lineColor;
    pen.lineWidth = 1.9;
    pen.beginPath();
    pen.moveTo(...left);
    upper();
    if (gap > 1) pen.bezierCurveTo(cx + half * 0.72, top + dip + depth, cx - half * 0.72, top + dip + depth, ...left);
    pen.stroke();
    pen.lineWidth = 3;
    for (const [px, py] of [left, right]) {
      pen.beginPath();
      pen.moveTo(px, py);
      pen.lineTo(px + Math.sign(px - cx) * 1.5, py - smile * 1.6);
      pen.stroke();
    }

    if (face.tongue > 0.05) {
      const length = face.tongue * 17;
      const from = top + dip + depth * 0.55 - 1;
      pen.beginPath();
      pen.moveTo(cx - 9, from);
      pen.bezierCurveTo(cx - 13, from + length * 1.3, cx + 13, from + length * 1.3, cx + 9, from);
      pen.closePath();
      pen.fillStyle = '#e8607c';
      pen.fill();
      pen.lineWidth = 1.7;
      pen.stroke();
      pen.beginPath();
      pen.moveTo(cx, from + 2);
      pen.lineTo(cx, from + length * 0.55);
      pen.lineWidth = 1;
      pen.stroke();
    } else {
      // Brilho.
      const gloss = top + dip + depth + lower * 0.42;
      pen.strokeStyle = shine;
      pen.globalAlpha = 0.75;
      pen.lineWidth = 2;
      pen.beginPath();
      pen.moveTo(cx - half * 0.26, gloss);
      pen.quadraticCurveTo(cx - half * 0.12, gloss + 1.6, cx - half * 0.02, gloss + 1.3);
      pen.moveTo(cx + half * 0.12, gloss + 1);
      pen.lineTo(cx + half * 0.28, gloss - 0.6);
      pen.stroke();
      pen.globalAlpha = 1;
    }
  }

  #blush(amount: number): void {
    const pen = this.#pen;
    for (const eye of this.#rig.eyes) {
      const x = lerp(eye.inner[0], eye.outer[0], 0.72);
      const y = eye.inner[1] + 27;
      const glow = pen.createRadialGradient(x, y, 1, x, y, 32);
      glow.addColorStop(0, this.#rig.colors.blush);
      glow.addColorStop(1, 'rgba(255,60,80,0)');
      pen.save();
      pen.globalAlpha = amount * 0.6;
      pen.translate(0, y * 0.42);
      pen.scale(1, 0.58);
      pen.fillStyle = glow;
      pen.fillRect(x - 34, y - 34, 68, 68);
      pen.restore();
      pen.strokeStyle = this.#rig.colors.blush;
      pen.globalAlpha = amount * 0.75;
      pen.lineWidth = 1.8;
      pen.beginPath();
      for (const dx of [-9, 0, 9]) {
        pen.moveTo(x + dx + 3, y - 4);
        pen.lineTo(x + dx - 3, y + 5);
      }
      pen.stroke();
      pen.globalAlpha = 1;
    }
  }

  /** A sombra clássica de quem acabou de perder tudo. */
  #gloom(amount: number, x: number, y: number, w: number, h: number): void {
    const pen = this.#pen;
    const [a, b] = this.#rig.eyes;
    const left = a.outer[0] - 6;
    const right = b.outer[0] + 6;
    const shade = pen.createLinearGradient(0, y, 0, y + h * 0.66);
    shade.addColorStop(0, 'rgba(22,10,48,0)');
    shade.addColorStop(0.18, 'rgba(22,10,48,.72)');
    shade.addColorStop(0.5, 'rgba(26,12,56,.55)');
    shade.addColorStop(1, 'rgba(26,12,56,0)');
    pen.save();
    pen.globalAlpha = amount;
    pen.beginPath();
    pen.ellipse(x + w / 2, a.inner[1] - 6, (right - left) / 2, h * 0.5, 0, 0, Math.PI * 2);
    pen.clip();
    pen.fillStyle = shade;
    pen.fillRect(x, y, w, h);
    pen.strokeStyle = 'rgba(30,14,64,.55)';
    pen.lineWidth = 1.6;
    pen.beginPath();
    for (let i = 0; i < 9; i++) {
      const lx = lerp(left + 18, right - 18, i / 8);
      pen.moveTo(lx, a.inner[1] - 62);
      pen.lineTo(lx, a.inner[1] - 22 + ((i * 37) % 17));
    }
    pen.stroke();
    pen.restore();
  }

  #tears(face: Face, time: number): void {
    const pen = this.#pen;
    for (const [index, eye] of this.#rig.eyes.entries()) {
      const x = lerp(eye.inner[0], eye.outer[0], 0.5);
      const y = eye.inner[1] + 1;
      const wobble = Math.sin(time * 7 + index) * 1.4;
      const length = 74 * face.tears;
      pen.save();
      pen.globalAlpha = clamp(face.tears * 1.4) * 0.82;
      const water = pen.createLinearGradient(0, y, 0, y + length);
      water.addColorStop(0, 'rgba(210,240,255,.95)');
      water.addColorStop(0.7, 'rgba(120,200,255,.75)');
      water.addColorStop(1, 'rgba(120,200,255,.95)');
      pen.beginPath();
      pen.moveTo(x - 8, y);
      pen.bezierCurveTo(x - 6 + wobble, y + length * 0.4, x - 10 - wobble, y + length * 0.7, x - 8, y + length);
      pen.arc(x, y + length, 8, Math.PI, 0, true);
      pen.bezierCurveTo(x + 6 + wobble, y + length * 0.7, x + 9 - wobble, y + length * 0.4, x + 8, y);
      pen.closePath();
      pen.fillStyle = water;
      pen.fill();
      pen.strokeStyle = 'rgba(30,70,130,.6)';
      pen.lineWidth = 1.2;
      pen.stroke();
      pen.strokeStyle = '#fff';
      pen.lineWidth = 2;
      pen.beginPath();
      const flow = (time * 60 + index * 20) % Math.max(20, length);
      pen.moveTo(x - 2, y + flow * 0.8);
      pen.lineTo(x - 2, y + flow * 0.8 + 9);
      pen.stroke();
      pen.restore();
    }
  }

  #sweat(amount: number, time: number): void {
    const pen = this.#pen;
    const [, eye] = this.#rig.eyes;
    const slide = (time * 0.35) % 1;
    const x = eye.outer[0] - 6;
    const y = eye.outer[1] - 36 + slide * 26;
    pen.save();
    pen.globalAlpha = amount * (1 - slide * 0.5);
    pen.beginPath();
    pen.moveTo(x, y - 12);
    pen.bezierCurveTo(x + 9, y + 1, x + 7, y + 10, x, y + 10);
    pen.bezierCurveTo(x - 7, y + 10, x - 9, y + 1, x, y - 12);
    pen.fillStyle = '#9adcff';
    pen.fill();
    pen.strokeStyle = '#1c3c6e';
    pen.lineWidth = 1.6;
    pen.stroke();
    pen.fillStyle = '#fff';
    pen.beginPath();
    pen.arc(x - 2.4, y + 3, 1.9, 0, Math.PI * 2);
    pen.fill();
    pen.restore();
  }

  #vein(amount: number, time: number): void {
    const pen = this.#pen;
    const [, eye] = this.#rig.eyes;
    const size = 11 * (1 + 0.14 * Math.sin(time * 14));
    pen.save();
    pen.globalAlpha = amount;
    pen.translate(eye.outer[0] - 20, eye.outer[1] - 48);
    pen.rotate(0.25);
    pen.lineWidth = 3.6;
    pen.strokeStyle = '#ff2038';
    for (let i = 0; i < 4; i++) {
      pen.rotate(Math.PI / 2);
      pen.beginPath();
      pen.moveTo(size * 0.32, size);
      pen.quadraticCurveTo(size * 0.32, size * 0.32, size, size * 0.32);
      pen.stroke();
    }
    pen.restore();
  }
}

const smooth = (t: number) => {
  const v = clamp(t);
  return v * v * (3 - 2 * v);
};

function curve(pen: Pen, [a, b, c, d]: readonly [Point, Point, Point, Point], move: boolean): void {
  if (move) pen.moveTo(...a);
  pen.bezierCurveTo(...b, ...c, ...d);
}

function cubic([a, b, c, d]: readonly [Point, Point, Point, Point], t: number): Point {
  const u = 1 - t;
  const mix = (i: 0 | 1) =>
    u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i];
  return [mix(0), mix(1)];
}

/** Curva que passa por todos os pontos. */
function catmull(points: readonly Point[], t: number): Point {
  const last = points.length - 1;
  const at = Math.min(last - 1, Math.floor(t * last));
  const u = t * last - at;
  const pick = (i: number) => points[clamp(i, 0, last)]!;
  const [a, b, c, d] = [pick(at - 1), pick(at), pick(at + 1), pick(at + 2)];
  const mix = (i: 0 | 1) =>
    0.5 * (2 * b[i] + (c[i] - a[i]) * u + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * u * u + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * u * u * u);
  return [mix(0), mix(1)];
}

function star(pen: Pen, x: number, y: number, r: number, turn: number): void {
  pen.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = turn + (i * Math.PI) / 4;
    const reach = i % 2 ? r * 0.3 : r;
    pen.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
  }
  pen.closePath();
  pen.fillStyle = '#fff';
  pen.fill();
}
