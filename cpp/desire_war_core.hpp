// DESIRE WAR — core C++ (espelho do motor TS em src/game/engine.ts)
// Uso: nativo (CMake) ou WASM (Emscripten). Regras idênticas ao TS.
#pragma once
#include <string>
#include <vector>
#include <algorithm>

namespace desirewar {

enum class Suit { Hearts, Diamonds, Clubs, Spades };
enum class Rank { R2, R3, R4, R5, R6, R7, R8, R9, R10, J, Q, K, A };
enum class House { Escarlate, Dourada, Selvagem, Veu };

struct Card {
  Suit suit;
  Rank rank;
  House house;
  std::string character;
  std::string rarity;
};

inline int rankStrength(Rank r) {
  // Ás > 7 > K > Q > J > 10 > 9 > 8 > 6 > 5 > 4 > 3 > 2
  switch (r) {
    case Rank::A: return 12;
    case Rank::R7: return 11;
    case Rank::K: return 10;
    case Rank::Q: return 9;
    case Rank::J: return 8;
    case Rank::R10: return 7;
    case Rank::R9: return 6;
    case Rank::R8: return 5;
    case Rank::R6: return 4;
    case Rank::R5: return 3;
    case Rank::R4: return 2;
    case Rank::R3: return 1;
    case Rank::R2: return 0;
  }
  return -1;
}

inline int normalPoints(const Card& c) {
  switch (c.rank) {
    case Rank::J: return 11;
    case Rank::Q: return 12;
    case Rank::K: return 13;
    default: return static_cast<int>(c.rank) - static_cast<int>(Rank::R2) + 2;
  }
}

struct Combination {
  Card visible;
  const Card* hidden = nullptr;
  int aces = 0;
  int sevens = 0;
  int familyBonus = 0; // Ressonância de Desejo +8
  int points = 0;
};

inline Combination evaluateCombination(const Card& visible, const Card* hidden) {
  Combination out;
  out.visible = visible;
  out.hidden = hidden;
  std::vector<Card> cards{visible};
  if (hidden) cards.push_back(*hidden);
  int sum = 0;
  for (auto& c : cards) {
    if (c.rank == Rank::A) out.aces++;
    else if (c.rank == Rank::R7) out.sevens++;
    else sum += normalPoints(c);
  }
  if (hidden && hidden->suit == visible.suit) out.familyBonus = 8;
  out.points = sum + out.familyBonus;
  return out;
}

inline int compareCombinations(const Combination& a, const Combination& b) {
  if (a.aces != b.aces) return a.aces - b.aces;
  if (a.sevens != b.sevens) return a.sevens - b.sevens;
  return a.points - b.points;
}

inline bool isPair(const Card& a, const Card& b) { return a.house == b.house; }

} // namespace desirewar
