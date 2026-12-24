import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type * as THREE from 'three';
import type { Bubble, Splash } from '../stage/director.ts';
import type { Stage, StageArt } from '../stage/stage.ts';
import { Portrait } from './Portrait.tsx';

/** Prende um elemento a um ponto da cena. Move-se com a câmara, sem passar pelo React. */
export function Anchored({ stage, point, className, children, margin = 8, align = 0.5, clamp = false }: {
  stage: Stage;
  point: () => THREE.Vector3;
  className: string;
  children: ReactNode;
  margin?: number;
  /** Parte do elemento que fica sobre o ponto, na horizontal: 0 é a ponta esquerda. */
  align?: number;
  /** Fica preso à borda quando o ponto sai do ecrã, em vez de desaparecer. */
  clamp?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef(point);
  latest.current = point;
  useLayoutEffect(() => {
    const element = ref.current!;
    const place = () => {
      const { x, y } = stage.project(latest.current());
      const { offsetWidth: w, offsetHeight: h, offsetParent } = element;
      const width = offsetParent?.clientWidth ?? innerWidth;
      const height = offsetParent?.clientHeight ?? innerHeight;
      const limitX = width - w - margin;
      const limitY = height - h - margin;
      if (!clamp) element.style.visibility = x < 0 || x > width || y < 0 || y > height ? 'hidden' : '';
      const left = Math.max(margin, Math.min(limitX, x - w * align));
      const top = Math.max(margin, Math.min(limitY, y));
      element.style.transform = `translate3d(${left}px, ${top}px, 0)`;
      element.style.setProperty('--tail', `${Math.max(14, Math.min(w - 14, x - left))}px`);
    };
    place();
    return stage.onFrame(place);
  }, [stage, margin, align, clamp]);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

export function Speech({ stage, bubble, anchor }: { stage: Stage; bubble: Bubble; anchor: () => THREE.Vector3 }) {
  return (
    <Anchored key={bubble.key} stage={stage} point={anchor} clamp className="speech-anchor">
      <p className="speech" style={{ '--who': bubble.color }}>
        <b>{bubble.name}</b>
        {bubble.text}
      </p>
    </Anchored>
  );
}

/** Títulos de impacto. Na guerra, os olhos de quem vai combater atravessam o ecrã. */
export function SplashView({ stage, art, splash }: { stage: Stage; art: StageArt; splash: Splash }) {
  const { kind, title, detail, faces, key } = splash;
  return (
    <div key={key} className="splash" data-kind={kind} aria-hidden="true">
      {kind === 'war' && (
        <div className="cutin" style={{ '--n': faces.length }}>
          {faces.map(({ id, sitter }, i) => (
            <div key={id} className="cutin-strip" style={{ '--i': i }}>
              {sitter ? <Portrait stage={stage} art={art} sitter={sitter} crop="eyes" width={520} height={150} /> : <span className="cutin-you">Tu</span>}
            </div>
          ))}
        </div>
      )}
      <div className="splash-words">
        {(kind === 'victory' || kind === 'out') && faces[0]?.sitter && (
          <div className="splash-face">
            <Portrait stage={stage} art={art} sitter={faces[0].sitter} width={110} height={110} />
          </div>
        )}
        <div>
          <h2>{title}</h2>
          <p>{detail}</p>
        </div>
      </div>
    </div>
  );
}
