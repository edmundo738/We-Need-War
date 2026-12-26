// DESIRE WAR — tipos centrais
export type Suit = 'hearts' | 'diamonds' | 'clubs' | 'spades';
export type Rank = '2'|'3'|'4'|'5'|'6'|'7'|'8'|'9'|'10'|'J'|'Q'|'K'|'A';
export type HouseId = 'escarlate' | 'dourada' | 'selvagem' | 'veu';
export type Rarity = 'N'|'R'|'SR'|'SSR'|'UR'|'LR';

export interface Card {
  id: string;
  suit: Suit;
  rank: Rank;
  house: HouseId;
  character: string;
  rarity: Rarity;
}

export interface House {
  id: HouseId;
  name: string;
  suit: Suit;
  philosophy: string;
  colors: { primary: string; deep: string; glow: string };
  combat: string;
}

export interface CharacterDef {
  id: string;
  name: string;
  title: string;
  house: HouseId;
  rank: Rank;
  rarity: Rarity;
  personality: string;
  visual: string;
  combat: string;
  quote: string;
  color: string;
  hair: string;
}
