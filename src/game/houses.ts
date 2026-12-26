import type { House, HouseId, Suit } from './types';

export const HOUSES: Record<HouseId, House> = {
  escarlate: {
    id: 'escarlate',
    name: 'Casa Escarlate',
    suit: 'hearts',
    philosophy: 'Emoção, paixão, vitalidade e desejo',
    colors: { primary: '#e52b50', deep: '#7a0f2b', glow: '#ff7a95' },
    combat: 'movimentos expressivos, energia pulsante',
  },
  dourada: {
    id: 'dourada',
    name: 'Casa Dourada',
    suit: 'diamonds',
    philosophy: 'Poder, riqueza, controlo e ambição',
    colors: { primary: '#e8b85c', deep: '#17101f', glow: '#ffe9a8' },
    combat: 'controlo do espaço, movimentos precisos',
  },
  selvagem: {
    id: 'selvagem',
    name: 'Casa Selvagem',
    suit: 'clubs',
    philosophy: 'Instinto, liberdade, natureza e sobrevivência',
    colors: { primary: '#4caf7d', deep: '#1d3a2a', glow: '#9be8c0' },
    combat: 'velocidade, imprevisibilidade, explosão',
  },
  veu: {
    id: 'veu',
    name: 'Casa do Véu',
    suit: 'spades',
    philosophy: 'Disciplina, precisão, inteligência e sacrifício',
    colors: { primary: '#7a8cff', deep: '#101a3a', glow: '#c3ccff' },
    combat: 'precisão, controlo, impacto mínimo',
  },
};

export const SUIT_TO_HOUSE: Record<Suit, HouseId> = {
  hearts: 'escarlate',
  diamonds: 'dourada',
  clubs: 'selvagem',
  spades: 'veu',
};

export const HOUSE_ORDER: HouseId[] = ['escarlate', 'dourada', 'selvagem', 'veu'];
