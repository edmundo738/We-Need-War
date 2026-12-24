import { useEffect, useRef } from 'react';
import { CAST } from '../cast/characters.ts';
import { RIGS } from '../cast/rigs.ts';
import { catEyes, drawCat } from '../stage/guest.ts';
import type { Sitter } from '../stage/seating.ts';
import type { Stage, StageArt } from '../stage/stage.ts';

type Crop = 'face' | 'eyes';

/** Enquadramentos da pintura de 1024 px: x, y, largura. A altura vem do formato do retrato. */
const CROPS: Record<Crop, readonly [number, number, number]> = { face: [514, 285, 400], eyes: [514, 278, 330] };

/** Retrato vivo: mostra a mesma cara que está sentada à mesa, com a expressão desse instante. */
export function Portrait({ stage, art, sitter, crop = 'face', width, height }: {
  stage: Stage;
  art: StageArt;
  sitter: Sitter | null;
  crop?: Crop;
  width: number;
  height: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const character = sitter?.kind === 'character' ? sitter.id : null;
  const cat = sitter?.kind === 'guest' ? sitter.index : null;

  useEffect(() => {
    const canvas = ref.current!;
    const pen = canvas.getContext('2d')!;
    if (cat !== null) {
      pen.clearRect(0, 0, canvas.width, canvas.height);
      const s = Math.min(canvas.width, canvas.height * 1.2) / 256;
      pen.setTransform(s, 0, 0, s, (canvas.width - 256 * s) / 2, crop === 'eyes' ? canvas.height / 2 - 105 * s : 0);
      drawCat(pen, catEyes(cat), 'idle');
      pen.setTransform(1, 0, 0, 1, 0, 0);
      return;
    }
    if (!character) return;
    const [cx, cy, span] = CROPS[crop];
    const [fx, fy, fw, fh] = RIGS[character].box;
    let wait = 0;
    const draw = (dt: number) => {
      wait -= dt;
      if (wait > 0) return;
      wait = 1 / 14;
      const s = canvas.width / span;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.clearRect(0, 0, canvas.width, canvas.height);
      pen.setTransform(s, 0, 0, s, canvas.width / 2 - cx * s, canvas.height / 2 - cy * s);
      pen.drawImage(art.skins[character], 0, 0);
      pen.drawImage(stage.puppets[character].face, fx, fy, fw, fh);
    };
    draw(1);
    return stage.onFrame(draw);
  }, [stage, art, character, cat, crop]);

  return (
    <canvas
      ref={ref}
      className="portrait"
      width={width * 2}
      height={height * 2}
      style={character ? { background: `radial-gradient(circle at 50% 40%, ${CAST[character].color}55, #2a1238)` } : undefined}
    />
  );
}
