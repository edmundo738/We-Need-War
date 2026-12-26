import type { CharacterDef, Rank } from './types';

// Elenco inicial — direcção criativa do Documento-Mestre §6
export const CAST: CharacterDef[] = [
  {
    id: 'lyra', name: 'Lyra', title: 'A Sede Escarlate', house: 'escarlate', rank: 'K', rarity: 'SSR',
    personality: 'intensa, emocional, confiante e imprevisível',
    visual: 'cabelo vermelho profundo, tecidos fluidos, acessórios escarlates',
    combat: 'movimentos expressivos, energia pulsante, dança entre agressividade e elegância',
    quote: 'A paixão é uma força que poucos conseguem controlar.',
    color: '#e52b50', hair: '#8b1028',
  },
  {
    id: 'kael', name: 'Kael', title: 'O Senhor das Correntes', house: 'dourada', rank: 'A', rarity: 'UR',
    personality: 'calculista, autoritário, paciente e extremamente ambicioso',
    visual: 'armadura dourada, correntes ornamentais, tecidos negros, presença monumental',
    combat: 'controlo do espaço, movimentos precisos, energia dourada',
    quote: 'Tudo tem um preço. Até a liberdade.',
    color: '#e8b85c', hair: '#2a2a33',
  },
  {
    id: 'rhea', name: 'Rhea', title: 'A Tempestade Selvagem', house: 'selvagem', rank: '7', rarity: 'SR',
    personality: 'impulsiva, independente, competitiva e indomável',
    visual: 'cabelo volumoso, vestuário orgânico, cicatrizes de batalha, elementos naturais',
    combat: 'velocidade, movimentos imprevisíveis, ataques explosivos',
    quote: 'Não nasci para obedecer.',
    color: '#4caf7d', hair: '#3a2a1a',
  },
  {
    id: 'soren', name: 'Soren', title: 'A Lâmina de Gelo', house: 'veu', rank: 'Q', rarity: 'SSR',
    personality: 'disciplinada, reservada, inteligente e observadora',
    visual: 'vestuário aristocrático, tecidos escuros, detalhes prateados, lâmina elegante',
    combat: 'precisão, controlo, movimentos mínimos de grande impacto',
    quote: 'Um único movimento pode decidir tudo.',
    color: '#7a8cff', hair: '#d8dde8',
  },
];

// Nomes para as restantes cartas (identidade própria, mesmo em N/R)
const NAMES: Record<string, string[]> = {
  escarlate: ['Vesper','Mira','Celia','Odette','Selene','Noor','Iris','Lia','Mara','Tessa','Runa','Elba','Nia'],
  dourada: ['Aurel','Basil','Cato','Dario','Enzo','Faust','Gideon','Hugo','Ivo','Jasper','Kian','Loren','Milo'],
  selvagem: ['Ash','Briar','Cinder','Dune','Ember','Fern','Gale','Hazel','Ivy','Juniper','Koda','Lark','Moss'],
  veu: ['Astra','Blair','Ciel','Dusk','Eira','Frost','Giselle','Hana','Isolde','Jade','Kira','Lune','Mina'],
};

export function characterFor(suitHouse: string, rank: Rank, index: number): string {
  const list = NAMES[suitHouse] ?? NAMES.escarlate;
  const castHit = CAST.find((c) => c.house === suitHouse && c.rank === rank);
  if (castHit) return castHit.name;
  return list[index % list.length];
}

export function rarityFor(rank: Rank, house: string): 'N'|'R'|'SR'|'SSR'|'UR'|'LR' {
  const castHit = CAST.find((c) => c.house === house && c.rank === rank);
  if (castHit) return castHit.rarity;
  if (rank === 'A' || rank === 'K') return 'R';
  if (rank === 'Q' || rank === 'J' || rank === '7') return 'SR';
  return 'N';
}
