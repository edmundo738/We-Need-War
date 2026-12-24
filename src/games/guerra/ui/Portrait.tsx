import { useEffect, useRef } from 'react';
import { CAST } from '../cast/characters.ts';
import type { Crop } from '../stage/actor.ts';
import { catEyes, drawCat } from '../stage/guest.ts';
import type { Sitter } from '../stage/seating.ts';
import type { Stage } from '../stage/stage.ts';

/** Retrato vivo: mostra a mesma cara que está sentada à mesa, com a expressão desse instante. */
export function Portrait({ stage, sitter, crop = 'face', width, height, rate = 14, bare = false }: {
  stage: Stage;
  sitter: Sitter | null;
  crop?: Crop;
  width: number;
  height: number;
  /** Quadros por segundo. */
  rate?: number;
  /** Sem fundo, só a figura recortada. */
  bare?: boolean;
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
    let wait = 0;
    const draw = (dt: number) => {
      wait -= dt;
      if (wait > 0) return;
      wait = 1 / rate;
      stage.portrait(character, crop, canvas);
    };
    draw(1);
    return stage.onFrame(draw);
  }, [stage, character, cat, crop, rate]);

  return (
    <canvas
      ref={ref}
      className="portrait"
      width={width * 2}
      height={height * 2}
      style={character && !bare ? { background: `radial-gradient(circle at 50% 40%, ${CAST[character].color}55, #2a1238)` } : undefined}
    />
  );
}
