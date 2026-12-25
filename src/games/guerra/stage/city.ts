import { createRandom } from '../engine/index.ts';

/** O terraço ao fim da tarde, pintado em código: céu, sol, três planos de prédios e o parapeito. */
export function paintCity(): HTMLCanvasElement {
  const W = 1376;
  const H = 768;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const pen = canvas.getContext('2d')!;
  const random = createRandom(20261223);
  const floor = H * 0.7;

  const sky = pen.createLinearGradient(0, 0, 0, floor);
  sky.addColorStop(0, '#1c1040');
  sky.addColorStop(0.38, '#552273');
  sky.addColorStop(0.68, '#c23d6e');
  sky.addColorStop(0.88, '#ff8a4e');
  sky.addColorStop(1, '#ffc874');
  pen.fillStyle = sky;
  pen.fillRect(0, 0, W, floor);

  const sun = pen.createRadialGradient(W * 0.52, floor - 92, 12, W * 0.52, floor - 92, 420);
  sun.addColorStop(0, 'rgba(255,244,205,1)');
  sun.addColorStop(0.15, 'rgba(255,214,140,.85)');
  sun.addColorStop(0.4, 'rgba(255,120,90,.32)');
  sun.addColorStop(1, 'rgba(255,80,110,0)');
  pen.fillStyle = sun;
  pen.fillRect(0, 0, W, floor);
  pen.fillStyle = '#fff0c4';
  pen.beginPath();
  pen.arc(W * 0.52, floor - 92, 58, 0, Math.PI * 2);
  pen.fill();

  // Nuvens em faixas, com a barriga iluminada pelo sol.
  for (let i = 0; i < 26; i++) {
    const y = 40 + random() * floor * 0.62;
    const x = random() * W;
    const w = 90 + random() * 250;
    pen.globalAlpha = 0.16 + random() * 0.22;
    for (let k = 0; k < 4; k++) {
      pen.fillStyle = k === 3 ? '#ffb08a' : '#5d2a7c';
      pen.beginPath();
      pen.ellipse(x + (k - 1.5) * w * 0.24, y + k * 5, w * 0.42, 9 + random() * 7, 0, 0, Math.PI * 2);
      pen.fill();
    }
  }
  pen.globalAlpha = 1;

  const page = pen;
  const planes = [
    { base: '#8d3a72', lit: '#ffc98a', low: 90, high: 210, width: 34, chance: 0.24 },
    { base: '#532560', lit: '#ffb860', low: 120, high: 320, width: 52, chance: 0.34 },
    { base: '#26123a', lit: '#ffd38a', low: 110, high: 440, width: 84, chance: 0.42 },
  ];
  planes.forEach((plane, depth) => {
    const layer = document.createElement('canvas');
    layer.width = W;
    layer.height = H;
    const pen = layer.getContext('2d')!;
    for (let x = -30; x < W; ) {
      const w = plane.width * (0.6 + random() * 0.8);
      const middle = Math.abs((x + w / 2) / W - 0.52) * 2;
      const h = plane.low + (plane.high - plane.low) * (random() * 0.45 + 0.55) * (depth === 0 ? 1 : 0.24 + middle * 0.86);
      const top = floor - h;
      const g = pen.createLinearGradient(x, top, x + w, floor);
      g.addColorStop(0, plane.base);
      g.addColorStop(1, depth === 2 ? '#1b0d2b' : '#6b2c5c');
      pen.fillStyle = g;
      pen.fillRect(x, top, w, h);
      // Aresta virada para o sol.
      pen.fillStyle = 'rgba(255,170,110,.55)';
      pen.fillRect(x + (x < W * 0.52 ? w - 3 : 0), top, 3, h);
      if (random() < 0.4) pen.fillRect(x + w * 0.5, top - 34, 2, 34);
      const cell = 5 + depth * 2;
      for (let wy = top + cell; wy < floor - cell; wy += cell * 1.5) {
        for (let wx = x + cell * 0.7; wx < x + w - cell; wx += cell * 1.25) {
          if (random() > plane.chance) continue;
          pen.globalAlpha = 0.45 + random() * 0.55;
          pen.fillStyle = random() < 0.14 ? '#ff5a86' : random() < 0.18 ? '#a672ff' : plane.lit;
          pen.fillRect(wx, wy, cell * 0.6, cell * 0.75);
        }
      }
      pen.globalAlpha = 1;
      const haze = pen.createLinearGradient(0, top, 0, floor);
      haze.addColorStop(0, 'rgba(255,120,110,0)');
      haze.addColorStop(1, `rgba(255,130,100,${0.42 - depth * 0.15})`);
      pen.fillStyle = haze;
      pen.fillRect(x, top, w, h);
      if (depth === 2 && h > 190 && random() < 0.75) {
        const neon = ['#ff3f6c', '#a672ff', '#ffb35c', '#5ad1ff'][Math.floor(random() * 4)]!;
        pen.save();
        pen.shadowColor = neon;
        pen.shadowBlur = 26;
        pen.strokeStyle = neon;
        pen.lineWidth = 4;
        const bw = Math.min(46, w * 0.42);
        pen.strokeRect(x + w * 0.28, top + 34, bw, 118);
        for (let r = 0; r < 4; r++) {
          pen.beginPath();
          pen.moveTo(x + w * 0.28 + 9, top + 52 + r * 24);
          pen.lineTo(x + w * 0.28 + bw - 9, top + 52 + r * 24 + (r % 2 ? 9 : 0));
          pen.stroke();
        }
        pen.restore();
      }
      x += w + (depth === 2 ? random() * 26 : 2);
    }
    // Quanto mais longe, mais desfocado.
    page.filter = `blur(${2.2 - depth * 0.8}px)`;
    page.drawImage(layer, 0, 0);
    page.filter = 'none';
  });

  // Chão molhado do terraço: a cidade virada ao contrário.
  pen.save();
  pen.translate(0, floor * 2);
  pen.scale(1, -1);
  pen.filter = 'blur(5px)';
  pen.drawImage(canvas, 0, 0, W, floor, 0, 0, W, floor);
  pen.restore();
  const wet = pen.createLinearGradient(0, floor, 0, H);
  wet.addColorStop(0, 'rgba(26,12,36,.55)');
  wet.addColorStop(0.5, 'rgba(22,11,30,.86)');
  wet.addColorStop(1, 'rgba(18,9,25,1)');
  pen.fillStyle = wet;
  pen.fillRect(0, floor, W, H - floor);

  pen.fillStyle = '#170b22';
  pen.fillRect(0, floor - 74, W, 8);
  pen.fillRect(0, floor - 6, W, 13);
  for (let x = 10; x < W; x += 58) pen.fillRect(x, floor - 74, 5, 74);
  pen.fillStyle = 'rgba(255,170,110,.7)';
  pen.fillRect(0, floor - 74, W, 2);

  // Fio de luzes a atravessar o terraço.
  for (const [x0, x1, y0, sag] of [[-20, 720, 96, 118], [680, 1400, 86, 132]] as const) {
    pen.strokeStyle = '#1a0c26';
    pen.lineWidth = 3;
    pen.beginPath();
    for (let i = 0; i <= 40; i++) pen.lineTo(x0 + ((x1 - x0) * i) / 40, y0 + Math.sin((Math.PI * i) / 40) * sag);
    pen.stroke();
    for (let i = 2; i < 40; i += 4) {
      const x = x0 + ((x1 - x0) * i) / 40;
      const y = y0 + Math.sin((Math.PI * i) / 40) * sag + 9;
      const glow = pen.createRadialGradient(x, y, 2, x, y, 38);
      glow.addColorStop(0, 'rgba(255,236,180,1)');
      glow.addColorStop(0.2, 'rgba(255,196,110,.65)');
      glow.addColorStop(1, 'rgba(255,150,80,0)');
      pen.fillStyle = glow;
      pen.fillRect(x - 38, y - 38, 76, 76);
    }
  }
  return canvas;
}
