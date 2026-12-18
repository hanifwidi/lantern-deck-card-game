// LANTERN DECK card pool: 36 unique cards, 12 per suit.
// Every card reads in one glance: one icon, one power number, at most six
// words of effect. The triangle is printed on every card:
//   Ember burns Station  ·  Station locks Gale  ·  Gale douses Ember
// A true cycle: every suit has a prey and a predator, none is safe.

export const SUITS = {
  ember:   { name: 'Ember',   icon: '🔥', color: '#ff7a2f', deep: '#7a2d08', beats: 'station', verb: 'burns' },
  gale:    { name: 'Gale',    icon: '🌀', color: '#39c2d7', deep: '#0b4a5a', beats: 'ember',   verb: 'douses' },
  station: { name: 'Station', icon: '🏮', color: '#ffc53d', deep: '#6e4a00', beats: 'gale',    verb: 'locks' },
};

// [name, cost, power, effectKind, effectText]
const EMBER = [
  ['Spark Pupil',    1, 2, 'none',    'Raw ember power, no trick'],
  ['Cinder Fox',     1, 3, 'chip',    'Failed attack chips guard 2'],
  ['Coal Porter',    2, 4, 'none',    'Raw ember power, no trick'],
  ['Flame Dancer',   2, 4, 'draw',    'Draw a card when played'],
  ['Kiln Keeper',    2, 5, 'none',    'Raw ember power, no trick'],
  ['Ember Archer',   3, 6, 'snipe',   '+2 attack against any guard'],
  ['Forge Matron',   3, 6, 'energy',  'Gain 1 energy back'],
  ['Blaze Runner',   3, 7, 'none',    'Raw ember power, no trick'],
  ['Phoenix Herald', 4, 8, 'revive',  'Returns strongest discarded card'],
  ['Sun Smith',      4, 9, 'none',    'Raw ember power, no trick'],
  ['Dragon Lantern', 5, 11, 'splash', 'Neighbours lose 1 guard'],
  ['First Sunrise',  6, 13, 'none',    'Raw ember power, no trick'],
];
const GALE = [
  ['Pond Breeze',    1, 2, 'draw',    'Draw a card when played'],
  ['Kite Runner',    1, 3, 'none',    'Raw gale power, no trick'],
  ['Rain Caller',    2, 4, 'chip',    'Failed attack chips guard 2'],
  ['Mist Weaver',    2, 4, 'shield',  'Your next card costs 1 less'],
  ['Storm Auntie',   2, 5, 'none',    'Raw gale power, no trick'],
  ['Typhoon Tailor', 3, 6, 'energy',  'Gain 1 energy back'],
  ['Cloud Shepherd', 3, 6, 'draw',    'Draw a card when played'],
  ['Gale Falcon',    3, 7, 'snipe',   '+2 attack against any guard'],
  ['Monsoon Drum',   4, 8, 'splash',  'Neighbours lose 1 guard'],
  ['Aurora Wind',    4, 9, 'none',    'Raw gale power, no trick'],
  ['Cyclone Queen',  5, 11, 'none',    'Raw gale power, no trick'],
  ['Breath of Dawn', 6, 13, 'revive', 'Returns strongest discarded card'],
];
const STATION = [
  ['Tea Stall',      1, 2, 'energy',  'Gain 1 energy back'],
  ['Night Porter',   1, 3, 'none',    'Raw station power, no trick'],
  ['Ticket Keeper',  2, 4, 'draw',    'Draw a card when played'],
  ['Lantern Mender', 2, 4, 'repair',  'Owned station guard +1'],
  ['Signal Master',  2, 5, 'none',    'Raw station power, no trick'],
  ['Harbor Bell',    3, 6, 'chip',    'Failed attack chips guard 2'],
  ['Tram Conductor', 3, 6, 'shield',  'Your next card costs 1 less'],
  ['Observatory',    3, 7, 'snipe',   '+2 attack against any guard'],
  ['Festival Stage', 4, 8, 'splash',  'Neighbours lose 1 guard'],
  ['Grand Terminus', 4, 9, 'none',    'Raw station power, no trick'],
  ['Aurora Rooftop', 5, 11, 'none',    'Raw station power, no trick'],
  ['Eighth Station', 6, 13, 'energy', 'Gain 1 energy back'],
];

function build(suit, rows) {
  return rows.map(([name, cost, power, effect, text], i) => ({
    id: `${suit}-${i + 1}`, suit, name, cost, power, effect, text,
    rarity: cost >= 5 ? 'legend' : cost >= 3 ? 'rare' : 'common',
  }));
}

export const ALL_CARDS = [
  ...build('ember', EMBER),
  ...build('gale', GALE),
  ...build('station', STATION),
];
export const CARD_BY_ID = Object.fromEntries(ALL_CARDS.map((c) => [c.id, c]));

// The starter duel deck: 24 cards, 8 per suit, one legend per suit included
// so the biggest cards actually reach the table. Draft rotates the rest in.
export const STARTER_DECK = [
  'ember-3', 'ember-4', 'ember-5', 'ember-6', 'ember-7', 'ember-8', 'ember-10', 'ember-11',
  'gale-3', 'gale-5', 'gale-6', 'gale-7', 'gale-8', 'gale-9', 'gale-10', 'gale-11',
  'station-3', 'station-5', 'station-6', 'station-7', 'station-8', 'station-9', 'station-10', 'station-11',
];

// Eight stations, strongest visual first. Guard = power needed to light it
// while unowned; element = suit that gets +2 there; rule = one light twist.
export const STATIONS = [
  { name: 'Aurora Rooftops', element: 'gale',    guard: 6, rule: 'Gale cards +2 here',        hue: '#39c2d7' },
  { name: 'Lantern Harbor',  element: 'ember',   guard: 5, rule: 'Ember cards +2 here',       hue: '#ff7a2f' },
  { name: 'Tram Crossing',   element: 'station', guard: 5, rule: 'Station cards +2 here',       hue: '#ffc53d' },
  { name: 'Ferris Fair',     element: 'gale',    guard: 4, rule: 'Cost 2 or less: +1',        hue: '#b388ff' },
  { name: 'Tea Garden',      element: 'station', guard: 4, rule: 'Station cards +2 here',     hue: '#7dd87d' },
  { name: 'Fish Market',     element: 'ember',   guard: 4, rule: 'Ember cards +2 here',       hue: '#ff9e57' },
  { name: 'Festival Stage',  element: 'ember',   guard: 6, rule: 'Cost 4 or more: +1',         hue: '#ff5d8f' },
  { name: 'Observatory',     element: 'gale',    guard: 7, rule: 'Gale cards +2 here',   hue: '#8fb7ff' },
];

export const AI_LEVELS = [
  { id: 'spark',  name: 'Spark',  icon: '✦', blurb: 'Gentle rival, learns with you', skill: 0.35 },
  { id: 'flame',  name: 'Flame',  icon: '🔥', blurb: 'A fair, sharp duelist',        skill: 0.7 },
  { id: 'aurora', name: 'Aurora', icon: '🌌', blurb: 'Reads the whole board',        skill: 1.0 },
];
