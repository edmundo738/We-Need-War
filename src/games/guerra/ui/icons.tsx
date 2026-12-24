import type { SVGProps } from 'react';

const PATHS = {
  play: 'M7 4.5v15l12.5-7.5z',
  book: 'M3 5.5C6 4 9.5 4 12 6c2.5-2 6-2 9-.5V19c-3-1.5-6.5-1.5-9 .5-2.5-2-6-2-9-.5zM12 6v13.5',
  duel: 'M4 4l11.5 11.5M4 4v3.5L13 16.5M20 4 8.5 15.5M20 4v3.5L11 16.5M13.5 17.5l4-4M10.5 17.5l-4-4M16 16l4 4M8 16l-4 4',
  flask: 'M9 3h6M10 3v6.5L4.8 18.2A1.9 1.9 0 0 0 6.5 21h11a1.9 1.9 0 0 0 1.7-2.8L14 9.5V3M7.5 15h9',
  clock: 'M12 21a9 9 0 1 0-8.7-6.7M3 9v5.5h5.5M12 7v5.5l3.5 2',
  gear: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19 13.3l2 1.5-2 3.4-2.3-.9-2.1 1.2-.4 2.5h-4l-.4-2.5-2.1-1.2-2.3.9-2-3.4 2-1.5v-2.6l-2-1.5 2-3.4 2.3.9 2.1-1.2.4-2.5h4l.4 2.5 2.1 1.2 2.3-.9 2 3.4-2 1.5z',
  crown: 'M4 18.5 2.5 7.5l5.2 3.8L12 4.5l4.3 6.8 5.2-3.8L20 18.5zM4.5 21.5h15',
  exit: 'M10 4H4v16h6M9.5 12H21M16.5 7.5 21 12l-4.5 4.5',
  fast: 'M4 5v14l8-7zM12.5 5v14l8-7z',
  hand: 'M8 12V5.5a1.5 1.5 0 0 1 3 0V11V3.8a1.5 1.5 0 0 1 3 0V11V5.5a1.5 1.5 0 0 1 3 0V14.5c0 4-2.5 6.5-6 6.5-3 0-4.5-1.5-6-4.5L3.3 13a1.5 1.5 0 0 1 2.6-1.5L8 14.5',
  sound: 'M4 9.5v5h3.5L12 19V5L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
  mute: 'M4 9.5v5h3.5L12 19V5L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, ...rest }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill={name === 'play' || name === 'fast' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" {...rest}>
      <path d={PATHS[name]} />
    </svg>
  );
}

/** Duas espadas cruzadas, para o botão de jogar. */
export function Swords() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className="swords">
      {[1, -1].map((side) => (
        <g key={side} transform={`translate(32 32) scale(${side} 1) rotate(45)`}>
          <path d="M-3.5 12V-24L0-31l3.5 7V12z" fill="#fff6e2" />
          <path d="M0-31l3.5 7V12H0z" fill="#d9b98a" />
          <path d="M-10 12h20v4.5h-20z" fill="#e8b85c" />
          <path d="M-2.6 16.5h5.2V26h-5.2z" fill="#8a3a22" />
          <circle cy="28" r="3.4" fill="#e8b85c" />
        </g>
      ))}
    </svg>
  );
}
