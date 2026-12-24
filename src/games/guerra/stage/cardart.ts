import type { Card, Rank, Suit } from '../engine/index.ts';
import { faceOf, type CharacterId, type Mood } from '../cast/characters.ts';
import { RIGS } from '../cast/rigs.ts';
import { FacePainter } from './face.ts';

/** Desenho das 52 cartas. Cada família tem cor e ornamento próprios; Ás e 7 têm um cartão à parte. */

export const CARD_PIXELS = { width: 400, height: 560 } as const;
const W = CARD_PIXELS.width;
const H = CARD_PIXELS.height;

const GOLD = '#e8b85c';
const IVORY = '#f7eedf';
const PLUM = '#17101f';

interface SuitStyle {
  readonly ink: string;
  /** Cor sobre fundo escuro. */
  readonly neon: string;
  readonly deep: string;
}

export const SUIT_STYLE: Readonly<Record<Suit, SuitStyle>> = {
  hearts: { ink: '#d81f45', neon: '#ff4467', deep: '#5c0c26' },
  diamonds: { ink: '#c76a08', neon: '#ffb13d', deep: '#5a2c08' },
  clubs: { ink: '#6d2bb5', neon: '#b46bff', deep: '#2e0f5a' },
  spades: { ink: '#1b1326', neon: '#d9dcff', deep: '#181432' },
};

/** Quem empresta a cara a cada figura, e com que disposição em cada família. */
const COURT: Readonly<Record<'J' | 'Q' | 'K', { who: CharacterId; moods: Readonly<Record<Suit, Mood>> }>> = {
  J: { who: 'star', moods: { hearts: 'flirt', diamonds: 'proud', clubs: 'laugh', spades: 'angry' } },
  Q: { who: 'hinami', moods: { hearts: 'flirt', diamonds: 'smug', clubs: 'laugh', spades: 'bored' } },
  K: { who: 'zuleika', moods: { hearts: 'flirt', diamonds: 'proud', clubs: 'laugh', spades: 'smug' } },
};

export interface CardPaintings {
  readonly back: CanvasImageSource;
  readonly cast: Readonly<Record<CharacterId, CanvasImageSource>>;
}

type Pen = CanvasRenderingContext2D;

export function paintCard(card: Card, art: CardPaintings): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const pen = canvas.getContext('2d')!;
  if (card.rank === 'A') paintAce(pen, card.suit, art);
  else if (card.rank === '7') paintSeven(pen, card.suit);
  else if (card.rank === 'J' || card.rank === 'Q' || card.rank === 'K') paintCourt(pen, card.rank, card.suit, art);
  else paintNumber(pen, card.rank, card.suit);
  return canvas;
}

export function paintBack(art: CardPaintings): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  canvas.getContext('2d')!.drawImage(art.back, 0, 0, W, H);
  return canvas;
}

/** Lado da frente de uma carta que ninguém viu: em branco, para nunca se poder espreitar. */
export function paintBlank(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 8;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = PLUM;
  pen.fillRect(0, 0, 8, 8);
  return canvas;
}

// ---------- Naipes ----------

export function suitPath(suit: Suit, x: number, y: number, size: number): Path2D {
  const p = new Path2D();
  const s = size / 2;
  const m = (dx: number, dy: number) => [x + dx * s, y + dy * s] as const;
  switch (suit) {
    case 'hearts':
      p.moveTo(...m(0, 0.95));
      p.bezierCurveTo(...m(-0.35, 0.5), ...m(-1, 0.2), ...m(-1, -0.32));
      p.bezierCurveTo(...m(-1, -0.95), ...m(-0.22, -1.05), ...m(0, -0.42));
      p.bezierCurveTo(...m(0.22, -1.05), ...m(1, -0.95), ...m(1, -0.32));
      p.bezierCurveTo(...m(1, 0.2), ...m(0.35, 0.5), ...m(0, 0.95));
      break;
    case 'diamonds':
      p.moveTo(...m(0, -1.05));
      p.quadraticCurveTo(...m(0.28, -0.42), ...m(0.76, 0));
      p.quadraticCurveTo(...m(0.28, 0.42), ...m(0, 1.05));
      p.quadraticCurveTo(...m(-0.28, 0.42), ...m(-0.76, 0));
      p.quadraticCurveTo(...m(-0.28, -0.42), ...m(0, -1.05));
      break;
    case 'clubs':
      for (const [cx, cy] of [[0, -0.5], [-0.52, 0.18], [0.52, 0.18]] as const) {
        const [px, py] = m(cx, cy);
        p.moveTo(px + s * 0.45, py);
        p.arc(px, py, s * 0.45, 0, Math.PI * 2);
      }
      p.moveTo(x + s * 0.3, y);
      p.arc(x, y, s * 0.3, 0, Math.PI * 2);
      p.moveTo(...m(-0.1, 0));
      p.lineTo(...m(0.1, 0));
      p.quadraticCurveTo(...m(0.1, 0.7), ...m(0.38, 0.98));
      p.lineTo(...m(-0.38, 0.98));
      p.quadraticCurveTo(...m(-0.1, 0.7), ...m(-0.1, 0));
      break;
    case 'spades':
      p.moveTo(...m(0, -1.02));
      p.bezierCurveTo(...m(0.3, -0.5), ...m(0.98, -0.2), ...m(0.98, 0.3));
      p.bezierCurveTo(...m(0.98, 0.82), ...m(0.3, 0.84), ...m(0.1, 0.4));
      p.quadraticCurveTo(...m(0.12, 0.78), ...m(0.38, 0.98));
      p.lineTo(...m(-0.38, 0.98));
      p.quadraticCurveTo(...m(-0.12, 0.78), ...m(-0.1, 0.4));
      p.bezierCurveTo(...m(-0.3, 0.84), ...m(-0.98, 0.82), ...m(-0.98, 0.3));
      p.bezierCurveTo(...m(-0.98, -0.2), ...m(-0.3, -0.5), ...m(0, -1.02));
      break;
  }
  return p;
}

// ---------- Peças comuns ----------

function mirrored(pen: Pen, draw: () => void): void {
  draw();
  pen.save();
  pen.translate(W, H);
  pen.rotate(Math.PI);
  draw();
  pen.restore();
}

const INDEX = { x: 62, rank: 108, suit: 154, size: 56 } as const;

function index(pen: Pen, rank: Rank, suit: Suit, color: string, outline?: string): void {
  mirrored(pen, () => {
    pen.textAlign = 'center';
    pen.textBaseline = 'alphabetic';
    pen.font = '900 106px Cinzel, serif';
    pen.save();
    pen.translate(INDEX.x, INDEX.rank);
    if (rank === '10') pen.scale(0.74, 1);
    if (outline) {
      pen.strokeStyle = outline;
      pen.lineWidth = 12;
      pen.lineJoin = 'round';
      pen.strokeText(rank, 0, 0);
    }
    pen.fillStyle = color;
    pen.fillText(rank, 0, 0);
    pen.restore();
    const emblem = suitPath(suit, INDEX.x, INDEX.suit, INDEX.size);
    if (outline) pen.stroke(emblem);
    pen.fill(emblem);
  });
}

function goldGradient(pen: Pen, y0: number, y1: number): CanvasGradient {
  const g = pen.createLinearGradient(0, y0, W * 0.3, y1);
  g.addColorStop(0, '#fff2c4');
  g.addColorStop(0.3, GOLD);
  g.addColorStop(0.55, '#a86c1f');
  g.addColorStop(0.75, '#f6d587');
  g.addColorStop(1, '#8f5716');
  return g;
}

/** O canto diz a quem pertence a família: estrela, coroa, pata de gato, sakura. */
function motif(pen: Pen, suit: Suit, x: number, y: number, r: number): void {
  pen.beginPath();
  if (suit === 'hearts') {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const d = i % 2 ? r * 0.44 : r;
      pen.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    pen.closePath();
  } else if (suit === 'diamonds') {
    pen.moveTo(x - r, y + r * 0.6);
    for (const [dx, dy] of [[-1, -0.5], [-0.5, 0.05], [0, -0.9], [0.5, 0.05], [1, -0.5], [1, 0.6]] as const) {
      pen.lineTo(x + dx * r, y + dy * r);
    }
    pen.closePath();
  } else if (suit === 'clubs') {
    pen.ellipse(x, y + r * 0.35, r * 0.55, r * 0.45, 0, 0, Math.PI * 2);
    for (const [dx, dy] of [[-0.72, -0.12], [-0.27, -0.62], [0.27, -0.62], [0.72, -0.12]] as const) {
      pen.moveTo(x + dx * r + r * 0.22, y + dy * r);
      pen.arc(x + dx * r, y + dy * r, r * 0.22, 0, Math.PI * 2);
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      pen.moveTo(x, y);
      pen.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.48, r * 0.33, a, 0, Math.PI * 2);
    }
  }
  pen.fill();
}

function frame(pen: Pen, suit: Suit, line: string, accent: string): void {
  pen.lineWidth = 3;
  pen.strokeStyle = line;
  const i = 16;
  const c = 34;
  pen.beginPath();
  pen.moveTo(i + c, i);
  pen.lineTo(W - i - c, i);
  pen.quadraticCurveTo(W - i - c, i + c, W - i, i + c);
  pen.lineTo(W - i, H - i - c);
  pen.quadraticCurveTo(W - i - c, H - i - c, W - i - c, H - i);
  pen.lineTo(i + c, H - i);
  pen.quadraticCurveTo(i + c, H - i - c, i, H - i - c);
  pen.lineTo(i, i + c);
  pen.quadraticCurveTo(i + c, i + c, i + c, i);
  pen.stroke();
  pen.fillStyle = accent;
  motif(pen, suit, W - 27, 28, 13);
  motif(pen, suit, 27, H - 28, 13);
}

function paper(pen: Pen, tint: string): void {
  const g = pen.createRadialGradient(W / 2, H * 0.42, 40, W / 2, H / 2, H * 0.72);
  g.addColorStop(0, '#fffaf0');
  g.addColorStop(0.7, IVORY);
  g.addColorStop(1, '#e2d2bd');
  pen.fillStyle = g;
  pen.fillRect(0, 0, W, H);
  // Raios muito leves, na cor da família.
  pen.save();
  pen.translate(W / 2, H / 2);
  pen.globalAlpha = 0.07;
  pen.fillStyle = tint;
  for (let i = 0; i < 24; i += 2) {
    pen.beginPath();
    pen.moveTo(0, 0);
    pen.arc(0, 0, H, (i * Math.PI) / 12, ((i + 1) * Math.PI) / 12);
    pen.fill();
  }
  pen.restore();
}

// ---------- Números ----------

const PIPS: Partial<Record<Rank, readonly (readonly [number, number])[]>> = {
  '2': [[0, -1], [0, 1]],
  '3': [[0, -1], [0, 0], [0, 1]],
  '4': [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  '5': [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  '6': [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  '8': [[-1, -1], [1, -1], [0, -0.5], [-1, 0], [1, 0], [0, 0.5], [-1, 1], [1, 1]],
  '9': [[-1, -1], [1, -1], [-1, -0.34], [1, -0.34], [0, 0], [-1, 0.34], [1, 0.34], [-1, 1], [1, 1]],
  '10': [[-1, -1], [1, -1], [0, -0.67], [-1, -0.34], [1, -0.34], [-1, 0.34], [1, 0.34], [0, 0.67], [-1, 1], [1, 1]],
};

function paintNumber(pen: Pen, rank: Rank, suit: Suit): void {
  const { ink } = SUIT_STYLE[suit];
  paper(pen, ink);
  frame(pen, suit, ink, GOLD);
  const pips = PIPS[rank]!;
  const few = pips.length <= 3;
  const size = few ? 116 : pips.length <= 6 ? 84 : 68;
  for (const [px, py] of pips) {
    const x = W / 2 + px * 62;
    const y = H / 2 + py * (few ? 138 : 166);
    pen.save();
    if (py > 0.01) {
      pen.translate(x, y);
      pen.rotate(Math.PI);
      pen.translate(-x, -y);
    }
    const g = pen.createLinearGradient(x, y - size / 2, x, y + size / 2);
    g.addColorStop(0, SUIT_STYLE[suit].ink);
    g.addColorStop(1, suit === 'spades' ? '#4a3566' : SUIT_STYLE[suit].deep);
    pen.fillStyle = g;
    pen.fill(suitPath(suit, x, y, size));
    pen.globalAlpha = 0.35;
    pen.fillStyle = '#fff';
    pen.beginPath();
    pen.ellipse(x - size * 0.2, y - size * 0.16, size * 0.09, size * 0.05, -0.7, 0, Math.PI * 2);
    pen.fill();
    pen.restore();
  }
  index(pen, rank, suit, ink, 'rgba(250,243,230,.92)');
}

// ---------- 7: a carta que passa por cima do Rei ----------

function paintSeven(pen: Pen, suit: Suit): void {
  const { neon, deep } = SUIT_STYLE[suit];
  const g = pen.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#3a0a2c');
  g.addColorStop(0.45, deep);
  g.addColorStop(1, '#1c0b33');
  pen.fillStyle = g;
  pen.fillRect(0, 0, W, H);
  // Sete lâminas em leque.
  pen.save();
  pen.translate(W / 2, H * 0.94);
  for (let i = -3; i <= 3; i++) {
    pen.save();
    pen.rotate(i * 0.2);
    const blade = pen.createLinearGradient(0, -H * 0.9, 0, 0);
    blade.addColorStop(0, neon);
    blade.addColorStop(1, 'rgba(255,255,255,0)');
    pen.globalAlpha = 0.34 - Math.abs(i) * 0.04;
    pen.fillStyle = blade;
    pen.beginPath();
    pen.moveTo(-17, 0);
    pen.lineTo(-23, -H * 0.72);
    pen.lineTo(0, -H * 0.84);
    pen.lineTo(23, -H * 0.72);
    pen.lineTo(17, 0);
    pen.fill();
    pen.restore();
  }
  pen.restore();
  frame(pen, suit, GOLD, GOLD);
  pen.textAlign = 'center';
  pen.textBaseline = 'alphabetic';
  pen.font = '900 400px Cinzel, serif';
  pen.lineJoin = 'round';
  pen.strokeStyle = '#12060f';
  pen.lineWidth = 26;
  pen.strokeText('7', W / 2 + 14, H / 2 + 150);
  pen.fillStyle = goldGradient(pen, 120, 460);
  pen.fillText('7', W / 2 + 14, H / 2 + 150);
  pen.strokeStyle = '#12060f';
  pen.lineWidth = 14;
  const emblem = suitPath(suit, W / 2 + 12, H * 0.635, 118);
  pen.stroke(emblem);
  pen.fillStyle = neon;
  pen.fill(emblem);
  index(pen, '7', suit, '#fff1d0', '#12060f');
  recolorSuits(pen, suit, neon);
}

function recolorSuits(pen: Pen, suit: Suit, color: string): void {
  pen.fillStyle = color;
  mirrored(pen, () => pen.fill(suitPath(suit, INDEX.x, INDEX.suit, INDEX.size)));
}

// ---------- Ás ----------

function paintAce(pen: Pen, suit: Suit, art: CardPaintings): void {
  const { neon } = SUIT_STYLE[suit];
  pen.drawImage(art.back, 0, 0, W, H);
  const veil = pen.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, H * 0.55);
  veil.addColorStop(0, 'rgba(10,5,16,.98)');
  veil.addColorStop(0.62, 'rgba(12,6,18,.94)');
  veil.addColorStop(1, 'rgba(12,6,18,.3)');
  pen.fillStyle = veil;
  pen.fillRect(0, 0, W, H);
  const glow = pen.createRadialGradient(W / 2, H * 0.54, 10, W / 2, H * 0.54, 210);
  glow.addColorStop(0, neon);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  pen.globalAlpha = 0.42;
  pen.fillStyle = glow;
  pen.fillRect(0, 0, W, H);
  pen.globalAlpha = 1;
  // Raios da coroa.
  pen.save();
  pen.translate(W / 2, H * 0.55);
  pen.strokeStyle = GOLD;
  pen.lineWidth = 2;
  pen.globalAlpha = 0.5;
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI) / 18;
    const from = i % 2 ? 138 : 128;
    pen.beginPath();
    pen.moveTo(Math.cos(a) * from, Math.sin(a) * from);
    pen.lineTo(Math.cos(a) * (i % 2 ? 158 : 178), Math.sin(a) * (i % 2 ? 158 : 178));
    pen.stroke();
  }
  pen.restore();
  const emblem = suitPath(suit, W / 2, H * 0.55, 210);
  pen.lineJoin = 'round';
  pen.strokeStyle = goldGradient(pen, 180, 420);
  pen.lineWidth = 20;
  pen.stroke(emblem);
  const fill = pen.createLinearGradient(0, H * 0.36, 0, H * 0.74);
  fill.addColorStop(0, neon);
  fill.addColorStop(1, SUIT_STYLE[suit].deep);
  pen.fillStyle = fill;
  pen.fill(emblem);
  crown(pen, W / 2, H * 0.27, 62);
  index(pen, 'A', suit, '#ffe6a8', '#0d0614');
  recolorSuits(pen, suit, neon);
}

export function crown(pen: Pen, x: number, y: number, r: number): void {
  pen.save();
  pen.translate(x, y);
  pen.beginPath();
  pen.moveTo(-r, r * 0.55);
  pen.lineTo(-r * 1.15, -r * 0.42);
  pen.lineTo(-r * 0.52, r * 0.02);
  pen.lineTo(0, -r * 0.86);
  pen.lineTo(r * 0.52, r * 0.02);
  pen.lineTo(r * 1.15, -r * 0.42);
  pen.lineTo(r, r * 0.55);
  pen.quadraticCurveTo(0, r * 0.78, -r, r * 0.55);
  pen.closePath();
  const g = pen.createLinearGradient(-r, -r, r, r);
  g.addColorStop(0, '#fff2c4');
  g.addColorStop(0.4, GOLD);
  g.addColorStop(1, '#9a601a');
  pen.lineJoin = 'round';
  pen.strokeStyle = '#12060f';
  pen.lineWidth = r * 0.16;
  pen.stroke();
  pen.fillStyle = g;
  pen.fill();
  pen.fillStyle = '#e52b50';
  for (const [dx, dy, s] of [[0, 0.32, 0.15], [-0.55, 0.28, 0.1], [0.55, 0.28, 0.1]] as const) {
    pen.beginPath();
    pen.arc(dx * r, dy * r, s * r, 0, Math.PI * 2);
    pen.fill();
  }
  pen.fillStyle = '#fff2c4';
  for (const [dx, dy] of [[-1.15, -0.46], [0, -0.92], [1.15, -0.46]] as const) {
    pen.beginPath();
    pen.arc(dx * r, dy * r, r * 0.12, 0, Math.PI * 2);
    pen.fill();
  }
  pen.restore();
}

// ---------- Figuras ----------

function paintCourt(pen: Pen, rank: 'J' | 'Q' | 'K', suit: Suit, art: CardPaintings): void {
  const { ink, neon, deep } = SUIT_STYLE[suit];
  const { who, moods } = COURT[rank];
  paper(pen, ink);
  const rig = RIGS[who];
  const painter = new FacePainter(rig);
  painter.paint(faceOf(who, moods[suit]), 0.4);

  const inset = 30;
  const half = (flip: boolean) => {
    pen.save();
    if (flip) {
      pen.translate(W, H);
      pen.rotate(Math.PI);
    }
    // Metade de cima, com corte em diagonal.
    pen.beginPath();
    pen.moveTo(inset, inset + 20);
    pen.quadraticCurveTo(inset + 20, inset + 20, inset + 20, inset);
    pen.lineTo(W - inset - 20, inset);
    pen.quadraticCurveTo(W - inset - 20, inset + 20, W - inset, inset + 20);
    pen.lineTo(W - inset, H / 2 - 34);
    pen.lineTo(inset, H / 2 + 34);
    pen.closePath();
    pen.clip();
    const g = pen.createRadialGradient(W / 2, 170, 20, W / 2, 200, 330);
    g.addColorStop(0, neon);
    g.addColorStop(0.35, ink);
    g.addColorStop(1, deep);
    pen.fillStyle = g;
    pen.fillRect(0, 0, W, H);
    pen.save();
    pen.translate(W / 2, 150);
    pen.fillStyle = suit === 'spades' ? '#8f86c8' : '#ffe6a8';
    pen.globalAlpha = 0.2;
    for (let i = 0; i < 20; i += 2) {
      pen.beginPath();
      pen.moveTo(0, 0);
      pen.arc(0, 0, 400, (i * Math.PI) / 10, ((i + 1) * Math.PI) / 10);
      pen.fill();
    }
    pen.restore();
    const scale = 0.47;
    const ox = W / 2 + 14 - 514 * scale;
    const oy = rank === 'K' ? 52 : 34;
    pen.shadowColor = 'rgba(10,4,18,.8)';
    pen.shadowBlur = 16;
    pen.drawImage(art.cast[who], ox, oy, 1024 * scale, 1024 * scale);
    pen.shadowBlur = 0;
    const [x, y, w, h] = rig.box;
    pen.drawImage(painter.canvas, ox + x * scale, oy + y * scale, w * scale, h * scale);
    if (rank === 'K') crown(pen, W / 2 + 14, oy + 26, 44);
    if (rank === 'Q') crown(pen, W / 2 + 14, oy + 40, 26);
    pen.restore();
  };
  half(false);
  half(true);
  pen.strokeStyle = goldGradient(pen, H / 2 - 40, H / 2 + 40);
  pen.lineWidth = 9;
  pen.beginPath();
  pen.moveTo(inset, H / 2 + 34);
  pen.lineTo(W - inset, H / 2 - 34);
  pen.stroke();
  pen.lineWidth = 6;
  pen.strokeStyle = PLUM;
  pen.beginPath();
  pen.arc(W / 2, H / 2, 27, 0, Math.PI * 2);
  pen.fillStyle = PLUM;
  pen.fill();
  pen.strokeStyle = GOLD;
  pen.lineWidth = 4;
  pen.stroke();
  pen.fillStyle = neon;
  pen.fill(suitPath(suit, W / 2, H / 2, 34));
  frame(pen, suit, ink, GOLD);
  index(pen, rank, suit, suit === 'spades' ? '#1b1326' : ink, IVORY);
}
