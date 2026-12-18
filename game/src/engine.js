// LANTERN DECK engine: pure, seeded, deterministic. No DOM here, so the
// same code runs the duel, the daily puzzle and the node self-test.
// Fairness contract (printed in-game): seeded shuffle shown to the player,
// pity draw so no hand is ever dead for 3 turns, the AI never sees your
// hand, its intent icon is always honest, undo is free inside your turn.

import { ALL_CARDS, CARD_BY_ID, STARTER_DECK, STATIONS } from './cards.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(ids, rng) {
  const out = [...ids];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// True counter cycle, +3 each: Ember burns Station, Station locks Gale,
// Gale douses Ember. Every suit has a prey and a predator — no safe suit.
export function suitBonus(attackerSuit, defenderSuit) {
  if (!defenderSuit) return 0;
  if (attackerSuit === 'ember' && defenderSuit === 'station') return 3;
  if (attackerSuit === 'station' && defenderSuit === 'gale') return 3;
  if (attackerSuit === 'gale' && defenderSuit === 'ember') return 3;
  return 0;
}

export function stationBonus(card, station) {
  let bonus = 0;
  if (card.suit === station.element) bonus += 2;
  if (station.name === 'Ferris Fair' && card.cost <= 2) bonus += 1;
  if (station.name === 'Festival Stage' && card.cost >= 4) bonus += 1;
  return bonus;
}

// What a card attacks with on a station, and what it must beat.
// Unowned: beat the guard. Owned by rival: beat guard/2 + defender power,
// reduced by your suit advantage over the defender.
export function attackMath(state, side, card, stationIdx) {
  const st = state.stations[stationIdx];
  const meta = STATIONS[stationIdx];
  const snipe = card.effect === 'snipe' ? 2 : 0;
  const attack = card.power + stationBonus(card, meta) + snipe;
  let need;
  if (!st.owner) need = st.guard;
  else if (st.owner === side) need = 0; // reinforcing your own station
  else need = st.guard + (st.defender ? CARD_BY_ID[st.defender].power : 0)
    - suitBonus(card.suit, st.defender ? CARD_BY_ID[st.defender].suit : null);
  return { attack, need, wins: attack >= need };
}

function freshSide(deckIds, rng) {
  const deck = shuffle(deckIds, rng);
  return { deck, hand: deck.splice(0, 5), discard: [], energy: 3, maxEnergy: 3, discount: 0, deadTurns: 0 };
}

export function newDuel({ seed = 1, aiLevel = 'flame', playerDeck = STARTER_DECK, puzzle = null } = {}) {
  const rng = mulberry32(seed);
  // Rival deck: same 24-card pool, seeded order — no hidden stronger deck.
  const rivalDeck = shuffle(playerDeck, mulberry32(seed ^ 0x9e3779b9));
  const state = {
    seed, aiLevel, turn: 1, phase: 'player', winner: null, log: [],
    stations: STATIONS.map((s) => ({ owner: null, guard: s.guard, defender: null })),
    player: freshSide(playerDeck, rng),
    rival: { deck: rivalDeck.slice(5), hand: rivalDeck.slice(0, 5), discard: [], energy: 3, maxEnergy: 3, discount: 0, deadTurns: 0 },
    streak: 0, bestStreak: 0, playsThisTurn: [], puzzle,
    intent: null,
  };
  if (puzzle) {
    state.player.hand = [...puzzle.hand];
    state.player.deck = [];
    state.player.energy = puzzle.energy;
    state.player.maxEnergy = puzzle.energy;
    for (const [idx, owner, defender] of puzzle.stations || []) {
      state.stations[idx].owner = owner;
      state.stations[idx].defender = defender;
    }
  }
  state.intent = planIntent(state);
  return state;
}

export function litCount(state, side) {
  return state.stations.filter((s) => s.owner === side).length;
}

export function cardCost(state, side, card) {
  return Math.max(0, card.cost - state[side].discount);
}

export function legalPlays(state, side) {
  const me = state[side];
  const plays = [];
  for (const id of me.hand) {
    const card = CARD_BY_ID[id];
    if (cardCost(state, side, card) > me.energy) continue;
    for (let i = 0; i < 8; i++) {
      if (state.stations[i].owner === side && state.stations[i].defender) {
        // Reinforcing only helps if the new defender is stronger.
        if (card.power <= CARD_BY_ID[state.stations[i].defender].power) continue;
      }
      plays.push({ cardId: id, station: i, ...attackMath(state, side, card, i) });
    }
  }
  return plays;
}

function drawCards(state, side, n, rng) {
  const me = state[side];
  for (let k = 0; k < n; k++) {
    if (me.deck.length === 0 && me.discard.length > 0) {
      me.deck = shuffle(me.discard, rng);
      me.discard = [];
    }
    if (me.deck.length === 0) return;
    if (me.hand.length >= 7) return;
    me.hand.push(me.deck.pop());
  }
}

// Pity draw: if nothing in hand is affordable, swap the priciest card for
// the cheapest card left in the deck. Visible in the log, never silent.
function pityDraw(state, side) {
  const me = state[side];
  const affordable = me.hand.some((id) => cardCost(state, side, CARD_BY_ID[id]) <= me.energy);
  if (affordable || me.deck.length === 0) { me.deadTurns = 0; return false; }
  me.deadTurns += 1;
  if (me.deadTurns < 1) return false;
  const cheapestIdx = me.deck.reduce((best, id, i) =>
    (CARD_BY_ID[id].cost < CARD_BY_ID[me.deck[best]].cost ? i : best), 0);
  const priciestIdx = me.hand.reduce((best, id, i) =>
    (CARD_BY_ID[id].cost > CARD_BY_ID[me.hand[best]].cost ? i : best), 0);
  [me.hand[priciestIdx], me.deck[cheapestIdx]] = [me.deck[cheapestIdx], me.hand[priciestIdx]];
  me.deadTurns = 0;
  state.log.push({ side, text: 'Pity draw: dead hand swapped for a playable card' });
  return true;
}

export function snapshot(state) {
  return JSON.stringify({
    stations: state.stations, player: state.player, rival: state.rival,
    streak: state.streak, log: state.log.length,
  });
}
export function restore(state, snap) {
  const data = JSON.parse(snap);
  state.stations = data.stations; state.player = data.player;
  state.rival = data.rival; state.streak = data.streak;
  state.log.length = data.log;
  state.winner = null;
}

// Play one card. Returns an event describing exactly what happened so the
// UI can banner it: lit / captured / chipped / reinforced.
export function playCard(state, side, cardId, stationIdx, rng = mulberry32(state.seed + state.turn * 131)) {
  const me = state[side];
  const card = CARD_BY_ID[cardId];
  const cost = cardCost(state, side, card);
  if (!me.hand.includes(cardId) || cost > me.energy) return null;
  if (side === 'player') state.playsThisTurn.push(snapshot(state));
  me.energy -= cost;
  me.discount = 0;
  me.hand = me.hand.filter((id) => id !== cardId);
  const st = state.stations[stationIdx];
  const meta = STATIONS[stationIdx];
  const { attack, need, wins } = attackMath(state, side, card, stationIdx);
  let kind;
  if (st.owner === side) {
    if (st.defender) me.discard.push(st.defender);
    st.defender = cardId;
    kind = 'reinforced';
  } else if (wins) {
    kind = st.owner ? 'captured' : 'lit';
    if (st.defender) state[st.owner].discard.push(st.defender);
    st.owner = side;
    st.defender = cardId;
    st.guard = meta.guard;
    if (side === 'player') {
      state.streak += 1;
      state.bestStreak = Math.max(state.bestStreak, state.streak);
    }
  } else {
    kind = 'chipped';
    const chip = 1 + (card.effect === 'chip' ? 1 : 0);
    st.guard = Math.max(1, st.guard - chip);
    me.discard.push(cardId);
    if (side === 'player') state.streak = 0;
  }
  if (card.effect === 'splash') {
    for (const n of [stationIdx - 1, stationIdx + 1]) {
      const nb = state.stations[n];
      if (nb && nb.owner !== side) nb.guard = Math.max(1, nb.guard - 1);
    }
  }
  // Card effects resolve whether the attack landed or not — no dead plays.
  if (card.effect === 'draw') drawCards(state, side, 1, rng);
  if (card.effect === 'energy') me.energy += 1;
  if (card.effect === 'shield') me.discount = 1;
  if (card.effect === 'revive' && me.discard.length > 0) {
    const best = me.discard.reduce((a, b) => (CARD_BY_ID[a].power >= CARD_BY_ID[b].power ? a : b));
    if (me.hand.length < 7) {
      me.discard = me.discard.filter((id) => id !== best);
      me.hand.push(best);
    }
  }
  if (card.effect === 'repair') {
    const mine = state.stations.find((s) => s.owner === side);
    if (mine) mine.guard += 1;
  }
  const event = { side, cardId, station: stationIdx, kind, attack, need,
    text: `${card.name} ${kind} ${meta.name} (${attack} vs ${need})` };
  state.log.push(event);
  checkWinner(state);
  return event;
}

export function checkWinner(state) {
  const target = state.puzzle ? state.puzzle.target : 5;
  if (litCount(state, 'player') >= target) state.winner = 'player';
  else if (litCount(state, 'rival') >= 5) state.winner = 'rival';
  else if (!state.puzzle && state.turn > 12) {
    const p = litCount(state, 'player');
    const r = litCount(state, 'rival');
    if (p !== r) state.winner = p > r ? 'player' : 'rival';
    else {
      const power = (side) => state.stations
        .filter((s) => s.owner === side && s.defender)
        .reduce((sum, s) => sum + CARD_BY_ID[s.defender].power, 0);
      state.winner = power('player') === power('rival') ? 'draw'
        : power('player') > power('rival') ? 'player' : 'rival';
    }
  }
  return state.winner;
}

export function undoPlay(state) {
  const snap = state.playsThisTurn.pop();
  if (!snap) return false;
  restore(state, snap);
  return true;
}

// Honest intent: computed from the rival's real hand, shown before it acts.
export function planIntent(state) {
  const plays = legalPlays(state, 'rival')
    .filter((p) => state.stations[p.station].owner !== 'rival');
  if (plays.length === 0) return { station: null, suit: null, text: 'Rival is regrouping' };
  const best = plays.sort((a, b) => (b.wins - a.wins) || (b.attack - a.attack))[0];
  const card = CARD_BY_ID[best.cardId];
  return {
    station: best.station, suit: card.suit, cardId: best.cardId,
    text: `Rival aims ${SUIT_ICON[card.suit]} at ${STATIONS[best.station].name}`,
  };
}
const SUIT_ICON = { ember: '🔥 Ember', gale: '🌀 Gale', station: '🏮 Station' };

// AI turn: greedy by (wins a station, captures, chips guard, cheap), with
// skill scaling how often it takes the best line vs a plausible one.
export function rivalTurn(state, skill = 0.7) {
  const rng = mulberry32(state.seed * 7919 + state.turn * 104729);
  const events = [];
  let guard = 0;
  while (!state.winner && guard++ < 6) {
    const plays = legalPlays(state, 'rival')
      .filter((p) => state.stations[p.station].owner !== 'rival' || p.wins);
    if (plays.length === 0) break;
    const score = (p) => {
      let s = 0;
      if (p.wins && state.stations[p.station].owner === 'player') s += 100;
      else if (p.wins) s += 80;
      else s += 10 + Math.min(6, p.attack);
      s -= CARD_BY_ID[p.cardId].cost * 2;
      if (state.intent && p.station === state.intent.station) s += 5;
      return s;
    };
    plays.sort((a, b) => score(b) - score(a));
    // Intent lock: the rival's first play is the exact telegraphed card on
    // the telegraphed station when still legal — the icon never lies, and
    // the rival keeps its strength because intent was its best line.
    if (events.length === 0 && state.intent && state.intent.cardId) {
      const aimed = plays.filter((p) => p.station === state.intent.station
        && p.cardId === state.intent.cardId && (p.wins || p.attack >= p.need - 2));
      if (aimed.length) plays.splice(0, plays.length, ...aimed);
      else if (state.intent.station !== null) {
        // You blocked the telegraphed line: the rival adapts, out loud.
        state.log.push({ side: 'rival', text: 'Rival abandons its aim — you blocked it!' });
      }
    }
    const pick = rng() < skill ? plays[0]
      : plays[Math.floor(rng() * Math.min(4, plays.length))];
    // A weak rival sometimes holds a winning card back — never cheats up.
    // But never the telegraphed intent card: the intent icon must not lie.
    const isIntentPlay = events.length === 0 && state.intent
      && pick.station === state.intent.station && pick.cardId === state.intent.cardId;
    if (skill < 0.5 && pick.wins && !isIntentPlay && rng() < 0.35) break;
    const ev = playCard(state, 'rival', pick.cardId, pick.station, rng);
    if (!ev) break;
    events.push(ev);
    if (state.rival.energy <= 0) break;
  }
  return events;
}

export function endPlayerTurn(state) {
  state.playsThisTurn = [];
  state.phase = 'rival';
  const skill = { spark: 0.35, flame: 0.7, aurora: 1.0 }[state.aiLevel] ?? 0.7;
  const events = rivalTurn(state, skill);
  state.turn += 1;
  for (const side of ['player', 'rival']) {
    const me = state[side];
    me.maxEnergy = Math.min(6, 3 + Math.floor((state.turn - 1) / 2));
    me.energy = me.maxEnergy;
    drawCards(state, side, side === 'player' ? 2 : 2, mulberry32(state.seed + state.turn * 31));
    pityDraw(state, side);
  }
  state.phase = 'player';
  state.intent = planIntent(state);
  checkWinner(state);
  return events;
}

// Draft: 3 choices seeded by duel number; picking swaps it into the deck.
export function draftChoices(seed, ownedIds) {
  const rng = mulberry32(seed * 2654435761);
  const pool = ALL_CARDS.map((c) => c.id).filter((id) => !ownedIds.includes(id));
  return shuffle(pool.length >= 3 ? pool : ALL_CARDS.map((c) => c.id), rng).slice(0, 3);
}

// Daily puzzle: same seed for everyone today, light 3 stations in 2 turns.
export function dailyPuzzle(date = new Date()) {
  const seed = date.getUTCFullYear() * 10000 + (date.getUTCMonth() + 1) * 100 + date.getUTCDate();
  return {
    seed,
    hand: ['ember-8', 'gale-8', 'station-8', 'ember-4', 'gale-4'],
    energy: 7,
    target: 3,
    stations: [[0, null, null], [1, null, null], [2, 'rival', 'gale-3']],
    blurb: 'Light 3 stations with 7 energy. Gale douses Ember — mind the defender.',
  };
}

export function validateContent() {
  const problems = [];
  if (ALL_CARDS.length !== 36) problems.push(`expected 36 cards, got ${ALL_CARDS.length}`);
  for (const suit of ['ember', 'gale', 'station']) {
    const n = ALL_CARDS.filter((c) => c.suit === suit).length;
    if (n !== 12) problems.push(`${suit} has ${n} cards, expected 12`);
  }
  if (STARTER_DECK.length !== 24) problems.push('starter deck must be 24');
  if (new Set(STARTER_DECK).size !== 24) problems.push('starter deck has duplicates');
  if (STATIONS.length !== 8) problems.push('expected 8 stations');
  for (const c of ALL_CARDS) {
    if (c.text.split(' ').length > 7) problems.push(`${c.id} text too long`);
    if (c.power <= 0 || c.cost <= 0) problems.push(`${c.id} bad numbers`);
  }
  return problems;
}
