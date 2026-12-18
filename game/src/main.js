// LANTERN DECK UI: instant duel (no splash, no tutorial wall), honest AI
// intent, attack previews on every station, draft + daily puzzle +
// 36-card collection, staged screenshot states via ?shot=.
import { ALL_CARDS, CARD_BY_ID, STATIONS, SUITS, AI_LEVELS } from './cards.js';
import {
  newDuel, playCard, endPlayerTurn, undoPlay, legalPlays, attackMath,
  litCount, cardCost, draftChoices, dailyPuzzle, validateContent,
} from './engine.js';
import { sfx, setMuted, isMuted } from './audio.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const problems = validateContent();
if (problems.length) console.error('content problems', problems);

let state = null;
let selected = null; // cardId in hand
let mode = 'duel';
let duelNumber = Number(localStorage.getItem('lantern-duels') || 0);
let wins = Number(localStorage.getItem('lantern-wins') || 0);
let ownedDeck = JSON.parse(localStorage.getItem('lantern-deck') || 'null');
let busy = false;

function saveProgress() {
  localStorage.setItem('lantern-duels', String(duelNumber));
  localStorage.setItem('lantern-wins', String(wins));
  if (ownedDeck) localStorage.setItem('lantern-deck', JSON.stringify(ownedDeck));
}

function startDuel(seed = (Date.now() % 900000) + 1000) {
  mode = 'duel';
  duelNumber += 1;
  const aiLevel = $('ai-level').value;
  state = newDuel({ seed, aiLevel, playerDeck: ownedDeck || undefined });
  selected = null;
  hideModal();
  render();
  hint('Your move! Pick a glowing card, then a station. First to light 5 wins.');
}

function startPuzzle() {
  mode = 'puzzle';
  const puzzle = dailyPuzzle();
  state = newDuel({ seed: puzzle.seed, aiLevel: 'flame', puzzle });
  selected = null;
  hideModal();
  render();
  hint(`🧩 Daily puzzle: ${puzzle.blurb}`);
}

function hint(text) { $('hint').textContent = text; $('status').textContent = text; }

function dots(count, filled, empty) {
  return Array.from({ length: 8 }, (_, i) => (i < count ? filled : empty)).join('');
}

function cardEl(card, { keyHint = '', playMe = false } = {}) {
  const el = document.createElement('button');
  el.className = `card ${card.suit}`;
  el.dataset.cardId = card.id;
  el.setAttribute('aria-label',
    `${card.name}, ${SUITS[card.suit].name}, cost ${card.cost} energy, power ${card.power}. ${card.text}.`);
  const suit = SUITS[card.suit];
  const beats = SUITS[suit.beats];
  el.innerHTML = `
    ${playMe ? '<span class="play-tag">▶ PLAY ME</span>' : ''}
    <span class="cost" title="Energy cost">${card.cost}</span>
    <span class="power" title="Power">⚔ ${card.power}</span>
    <div class="icon">${suit.icon}</div>
    <div class="cname">${card.name}</div>
    <div class="suit">${suit.name.toUpperCase()}</div>
    <div class="ctext">${card.text}</div>
    <div class="counter">${suit.icon} ${suit.verb} ${beats.icon} +3</div>
    ${keyHint ? `<span class="key-hint">[${keyHint}]</span>` : ''}
    <span class="rarity">${card.rarity.toUpperCase()}</span>`;
  return el;
}

function bestFirstPlay() {
  const plays = legalPlays(state, 'player')
    .filter((p) => p.wins && state.stations[p.station].owner !== 'player');
  if (!plays.length) return null;
  plays.sort((a, b) => (CARD_BY_ID[a.cardId].cost - CARD_BY_ID[b.cardId].cost)
    || (b.attack - a.attack));
  return plays[0];
}

function render() {
  const you = litCount(state, 'player');
  const rival = litCount(state, 'rival');
  $('you-dots').textContent = dots(you, '🏮', '⚪');
  $('rival-dots').textContent = dots(rival, '🏮', '⚪');
  $('you-count').textContent = `${you}/5`;
  $('rival-count').textContent = `${rival}/5`;
  $('turn-pill').textContent = mode === 'puzzle' ? '🧩 PUZZLE' : `TURN ${state.turn}/12`;
  $('energy-pill').textContent = `⚡ ${state.player.energy}/${state.player.maxEnergy}`;
  $('seed-pill').textContent = `SEED ${state.seed}`;
  const ai = AI_LEVELS.find((a) => a.id === state.aiLevel) || AI_LEVELS[1];
  $('rival-icon').textContent = ai.icon;
  $('rival-name').textContent = `${ai.name} Rival`;
  $('rival-blurb').textContent = ai.blurb;
  $('rival-hand').innerHTML = state.rival.hand.map(() => '<div class="card-back">🏮</div>').join('');
  $('intent').textContent = mode === 'puzzle'
    ? '🧩 Puzzle: light 3 stations before your energy runs out'
    : `🎯 ${state.intent ? state.intent.text : 'Rival is regrouping'} — intent is always honest`;
  $('log').innerHTML = state.log.slice(-3).map((e) =>
    `<div class="log-${e.side}">${e.side === 'player' ? 'YOU' : 'RIVAL'}: ${e.text}</div>`).join('');
  $('btn-undo').disabled = state.playsThisTurn.length === 0 || busy;
  $('btn-end').disabled = busy || !!state.winner;
  $('btn-end').textContent = mode === 'puzzle' ? 'CHECK PUZZLE ▶' : 'END TURN ▶';

  // Stations
  const wrap = $('stations');
  wrap.innerHTML = '';
  const selCard = selected ? CARD_BY_ID[selected] : null;
  state.stations.forEach((st, i) => {
    const meta = STATIONS[i];
    const el = document.createElement('div');
    el.className = 'station'
      + (st.owner === 'player' ? ' lit-you' : st.owner === 'rival' ? ' lit-rival' : '')
      + (state.intent && state.intent.station === i && mode === 'duel' ? ' aimed' : '')
      + (selCard ? ' targetable' : '');
    let preview = '';
    if (selCard) {
      const m = attackMath(state, 'player', selCard, i);
      preview = st.owner === 'player'
        ? `<span class="preview">REINFORCE ⚔${selCard.power}</span>`
        : m.wins
          ? `<span class="preview">LIGHT IT! ${m.attack} ≥ ${m.need}</span>`
          : `<span class="preview chip">CHIP GUARD ${m.attack} &lt; ${m.need}</span>`;
    }
    const defender = st.defender ? CARD_BY_ID[st.defender] : null;
    el.innerHTML = `${preview}
      <div class="lantern">🏮</div>
      <div class="sname">${meta.name}</div>
      <div class="srule">${meta.rule}</div>
      <span class="guard">${st.owner ? (st.owner === 'player' ? '🏮 YOURS' : '🏮 RIVAL') : '🛡 UNLIT'} · GUARD ${st.guard}</span>
      <div class="defender">${defender ? `Defender: ${SUITS[defender.suit].icon} ${defender.name} ⚔${defender.power}` : '— no defender —'}</div>`;
    el.addEventListener('click', () => onStation(i));
    wrap.appendChild(el);
  });

  // Hand
  const hand = $('hand');
  hand.innerHTML = '';
  const opener = state.playsThisTurn.length === 0 && mode === 'duel'
    && state.player.energy === state.player.maxEnergy ? bestFirstPlay() : null;
  state.player.hand.forEach((id, idx) => {
    const card = CARD_BY_ID[id];
    const el = cardEl(card, { keyHint: String(idx + 1), playMe: !!opener && opener.cardId === id });
    if (cardCost(state, 'player', card) > state.player.energy) el.classList.add('unaffordable');
    if (selected === id) el.classList.add('selected');
    if (opener && opener.cardId === id) el.classList.add('play-me');
    el.addEventListener('click', () => onCard(id));
    hand.appendChild(el);
  });
  if (state.player.hand.length === 0) {
    hand.innerHTML = '<div style="font-size:19px;font-weight:800;padding:34px">Hand empty — END TURN to draw 2 fresh cards</div>';
  }
}

function banner(text, sub = '', ms = 1400) {
  $('banner-text').textContent = text;
  $('banner-sub').textContent = sub;
  $('banner').classList.add('show');
  setTimeout(() => $('banner').classList.remove('show'), ms);
}

function onCard(id) {
  if (busy || state.winner) return;
  const card = CARD_BY_ID[id];
  if (cardCost(state, 'player', card) > state.player.energy) {
    hint(`Not enough energy for ${card.name} (costs ${card.cost}, you have ${state.player.energy}). Cheaper cards glow.`);
    return;
  }
  selected = selected === id ? null : id;
  sfx.click();
  render();
  if (selected) {
    const wins = legalPlays(state, 'player')
      .filter((p) => p.cardId === id && p.wins && state.stations[p.station].owner !== 'player')
      .map((p) => STATIONS[p.station].name);
    hint(wins.length
      ? `${card.name} can LIGHT: ${wins.join(', ')}. Click a station!`
      : `${card.name} cannot light a station yet — it will chip a guard down. Effects still trigger.`);
  }
}

function onStation(i) {
  if (busy || state.winner || !selected) {
    if (!selected) hint('Pick a card from your hand first — then click a station.');
    return;
  }
  const cardId = selected;
  selected = null;
  const ev = playCard(state, 'player', cardId, i);
  if (!ev) { render(); return; }
  const meta = STATIONS[i];
  if (ev.kind === 'lit') {
    sfx.lit(state.streak);
    banner('🏮 STATION LIT!', `${meta.name} is yours — ${litCount(state, 'player')}/5${state.streak > 1 ? ` · STREAK ×${state.streak}` : ''}`);
    hint(`${meta.name} lit! ${5 - litCount(state, 'player')} more to win. Play another card or END TURN.`);
  } else if (ev.kind === 'captured') {
    sfx.captured();
    banner('⚔ CAPTURED!', `${meta.name} flips to you — ${litCount(state, 'player')}/5`);
  } else if (ev.kind === 'reinforced') {
    sfx.play();
    hint(`${meta.name} reinforced with a stronger defender.`);
  } else {
    sfx.chipped();
    banner('💥 GUARD CHIPPED', `${meta.name} guard is now ${state.stations[i].guard} — finish it next card`, 1000);
    hint(`Chipped! ${meta.name} needs ${state.stations[i].guard} power now. No play is ever wasted.`);
  }
  render();
  document.querySelectorAll('.station')[i]?.classList.add('pop');
  if (state.winner) setTimeout(showResult, 900);
}

function onEndTurn() {
  if (busy || state.winner) return;
  if (mode === 'puzzle') {
    if (litCount(state, 'player') >= 3) { state.winner = 'player'; showResult(); }
    else hint(`Puzzle not solved yet: ${litCount(state, 'player')}/3 lit, ⚡${state.player.energy} left. Undo is free — try another line!`);
    return;
  }
  busy = true;
  selected = null;
  render();
  hint('Rival is playing… watch the stations.');
  setTimeout(() => {
    const events = endPlayerTurn(state);
    busy = false;
    const rivalLit = events.filter((e) => e.kind === 'lit' || e.kind === 'captured');
    if (rivalLit.length) {
      sfx.rival();
      banner('🌀 RIVAL LIGHTS ONE', `${STATIONS[rivalLit[0].station].name} — rival ${litCount(state, 'rival')}/5`, 1100);
    } else sfx.draw();
    render();
    if (state.winner) { setTimeout(showResult, 700); return; }
    hint(`Turn ${state.turn}. You ${litCount(state, 'player')}/5 · Rival ${litCount(state, 'rival')}/5. 🎯 ${state.intent.text}.`);
  }, 650);
}

function showModal(html) {
  $('modal-card').innerHTML = html;
  $('modal').hidden = false;
  $('modal-card').querySelector('button')?.focus();
}
function hideModal() { $('modal').hidden = true; }

function showResult() {
  const won = state.winner === 'player';
  const drew = state.winner === 'draw';
  if (won && mode === 'duel') { wins += 1; saveProgress(); }
  if (won) sfx.win(); else sfx.lose();
  const you = litCount(state, 'player');
  const rival = litCount(state, 'rival');
  showModal(`
    <h2>${won ? '🏆 FIVE LANTERNS LIT — YOU WIN!' : drew ? '🤝 DEAD HEAT — A TRUE DRAW' : '🌙 THE RIVAL LIGHTS FIVE FIRST'}</h2>
    <div class="big-lanterns">${dots(you, '🏮', '⚪')}</div>
    <p style="text-align:center;font-size:21px"><b>You ${you} — ${rival} Rival</b>
    ${mode === 'duel' ? `· best streak ×${Math.max(1, state.bestStreak)} · career wins ${wins}` : '· daily puzzle'}</p>
    <p>${won
      ? 'The night market glows because of your deck. Draft a new card into it, or duel a stronger rival.'
      : 'Fair loss, visible reasons: check the rival intent icon, counter its suit, and chip guards before the big card.'}</p>
    <div class="modal-actions">
      <button class="btn primary big" id="m-again">⚔ Duel again</button>
      <button class="btn big" id="m-draft">🃏 Draft a card</button>
      <button class="btn big" id="m-puzzle">🧩 Daily puzzle</button>
      <button class="btn big" id="m-close">Look at the board</button>
    </div>`);
  $('m-again').onclick = () => startDuel();
  $('m-draft').onclick = showDraft;
  $('m-puzzle').onclick = startPuzzle;
  $('m-close').onclick = hideModal;
  render();
}

function showDraft() {
  const owned = ownedDeck || [...new Set(ALL_CARDS.slice(0, 0).map((c) => c.id))];
  const deckIds = ownedDeck || null;
  const choices = draftChoices(duelNumber + wins + 7, deckIds || []);
  showModal(`
    <h2>🃏 DRAFT — pick 1 of 3</h2>
    <p>The pick joins your 24-card deck (your priciest card of that suit rotates out).
    All 36 cards are in the ledger — draft is how the other 12 reach your hand.</p>
    <div class="modal-grid" id="draft-grid"></div>
    <div class="modal-actions"><button class="btn" id="m-close">Skip draft</button></div>`);
  const grid = $('draft-grid');
  for (const id of choices) {
    const card = CARD_BY_ID[id];
    const el = cardEl(card);
    el.style.cursor = 'pointer';
    el.title = `Draft ${card.name}`;
    el.onclick = () => {
      const base = ownedDeck ? [...ownedDeck] : null;
      if (base) {
        const sameSuit = base.filter((x) => CARD_BY_ID[x].suit === card.suit)
          .sort((a, b) => CARD_BY_ID[b].cost - CARD_BY_ID[a].cost);
        const out = sameSuit[0];
        ownedDeck = base.map((x) => (x === out ? id : x));
        hint(`Drafted ${card.name}! ${CARD_BY_ID[out].name} rotates out. Deck saved.`);
      } else {
        ownedDeck = null;
        hint(`Drafted ${card.name} for your next duel deck.`);
        // First draft: build owned deck from starter + swap.
        import('./cards.js').then(({ STARTER_DECK }) => {
          const base2 = [...STARTER_DECK];
          const sameSuit = base2.filter((x) => CARD_BY_ID[x].suit === card.suit)
            .sort((a, b) => CARD_BY_ID[b].cost - CARD_BY_ID[a].cost);
          ownedDeck = base2.map((x) => (x === sameSuit[0] ? id : x));
          saveProgress();
        });
      }
      saveProgress();
      sfx.lit(3);
      banner('🃏 DRAFTED!', card.name, 1100);
      hideModal();
      render();
    };
    grid.appendChild(el);
  }
  $('m-close').onclick = hideModal;
  void owned;
}

function showCollection() {
  showModal(`
    <h2>📖 THE 36-CARD LEDGER</h2>
    <p>12 Ember 🔥 · 12 Gale 🌀 · 12 Station 🏮. Triangle on every card:
    <b>🔥 burns 🏮 (+3) · 🏮 locks 🌀 (+3) · 🌀 douses 🔥 (+3)</b>.
    Your duel deck holds 24; draft brings in the rest.</p>
    <div class="modal-grid" id="ledger"></div>
    <div class="modal-actions"><button class="btn primary" id="m-close">Back to the duel</button></div>`);
  const grid = $('ledger');
  for (const card of ALL_CARDS) grid.appendChild(cardEl(card));
  $('m-close').onclick = hideModal;
}

function showHelp() {
  showModal(`
    <h2>🏮 HOW TO WIN — light 5 of 8 stations</h2>
    <p><b>1.</b> Click a card, then a station. Green tag = it lights. Amber = it chips the guard down (never wasted).</p>
    <p><b>2.</b> Beat the guard number, or beat a rival defender: the guard + the defender power, minus your suit counter (+3).</p>
    <p><b>3.</b> Energy refills and grows each turn. Draw 2. Undo is free inside your turn. 12 turns max — most lanterns wins.</p>
    <div class="fair"><b>Fairness, printed:</b> seeded shuffle (seed in the HUD — same seed, same deal) ·
    pity draw swaps a dead hand for a playable card · the AI never sees your hand ·
    its 🎯 intent is always honest · both decks come from the same 24-card pool.</div>
    <p>Modes: <b>Duel</b> vs Spark/Flame/Aurora AI · <b>Draft</b> 1-of-3 into your deck ·
    <b>Daily Puzzle</b> (same seed for everyone today) · <b>36-Card Ledger</b>.</p>
    <p>Keys: 1–7 pick card · E end turn · U undo · M sound · Esc close dialog.</p>
    <div class="modal-actions"><button class="btn primary big" id="m-close">▶ Play</button></div>`);
  $('m-close').onclick = hideModal;
}

// Night sky: drifting lanterns + stars on canvas behind the table.
function drawSky() {
  const canvas = $('sky');
  const ctx = canvas.getContext('2d');
  const resize = () => { canvas.width = innerWidth; canvas.height = innerHeight; };
  resize();
  addEventListener('resize', resize);
  const stars = Array.from({ length: 130 }, (_, i) => ({
    x: (i * 137.5) % 1, y: (i * 89.3) % 0.75, r: 0.6 + (i % 3) * 0.5, p: i * 0.7,
  }));
  const lanterns = Array.from({ length: 14 }, (_, i) => ({
    x: (i * 0.173) % 1, y: 0.08 + ((i * 0.291) % 0.5), s: 10 + (i % 4) * 5, p: i * 1.3,
  }));
  function frame(t) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const s of stars) {
      ctx.globalAlpha = 0.35 + 0.3 * Math.sin(t / 900 + s.p);
      ctx.fillStyle = '#dfe6ff';
      ctx.beginPath();
      ctx.arc(s.x * canvas.width, s.y * canvas.height, s.r, 0, 7);
      ctx.fill();
    }
    for (const l of lanterns) {
      const x = l.x * canvas.width + Math.sin(t / 2400 + l.p) * 16;
      const y = l.y * canvas.height + Math.cos(t / 3100 + l.p) * 10;
      const glow = ctx.createRadialGradient(x, y, 2, x, y, l.s * 3.2);
      glow.addColorStop(0, 'rgba(255,190,80,.5)');
      glow.addColorStop(1, 'rgba(255,140,30,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y, l.s * 3.2, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffb03a';
      ctx.beginPath(); ctx.ellipse(x, y, l.s * 0.62, l.s * 0.8, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#7a2d08';
      ctx.fillRect(x - l.s * 0.4, y - l.s * 0.95, l.s * 0.8, 3);
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// Staged screenshot states: real renders of real game states.
function stageShot(kind) {
  if (kind === 'cover') {
    startDuel(20261218);
    // Payoff moment, staged honestly: 4 stations yours, 3 rival, streak ×2,
    // a playable hand with the best card pulsing PLAY ME.
    state.stations[0].owner = 'player'; state.stations[0].defender = 'gale-8';
    state.stations[1].owner = 'player'; state.stations[1].defender = 'ember-8';
    state.stations[2].owner = 'player'; state.stations[2].defender = 'station-8';
    state.stations[3].owner = 'player'; state.stations[3].defender = 'gale-7';
    state.stations[4].owner = 'rival'; state.stations[4].defender = 'station-5';
    state.stations[5].owner = 'rival'; state.stations[5].defender = 'ember-6';
    state.stations[6].owner = 'rival'; state.stations[6].defender = 'ember-7';
    state.turn = 7;
    state.player.energy = 4; state.player.maxEnergy = 4;
    state.streak = 2;
    render();
    banner('🏮 STATION LIT!', '4/5 — ONE LIGHT TO WIN · STREAK ×2', 60000);
    hint('4–3! One more station wins — pick the pulsing card!');
  } else if (kind === 'duel') {
    startDuel(777);
    state.stations[0].owner = 'player'; state.stations[0].defender = 'gale-9';
    state.stations[1].owner = 'player'; state.stations[1].defender = 'ember-8';
    state.stations[2].owner = 'rival'; state.stations[2].defender = 'station-8';
    state.stations[5].owner = 'rival'; state.stations[5].defender = 'ember-6';
    state.turn = 5;
    state.player.energy = 5; state.player.maxEnergy = 5;
    selected = state.player.hand[0];
    render();
    hint(`🎯 ${state.intent ? state.intent.text : 'Rival is regrouping'} — counter its suit! Green tag = LIGHT IT.`);
  } else if (kind === 'collection') {
    startDuel(4242);
    showCollection();
  } else if (kind === 'victory') {
    startDuel(20261218);
    [0, 1, 2, 3, 5].forEach((i, k) => {
      state.stations[i].owner = 'player';
      state.stations[i].defender = ['gale-9', 'ember-10', 'station-10', 'gale-8', 'ember-8'][k];
    });
    state.stations[4].owner = 'rival'; state.stations[4].defender = 'station-5';
    state.turn = 8;
    state.bestStreak = 3;
    state.winner = 'player';
    render();
    showResult();
  }
}

$('btn-duel').onclick = () => startDuel();
$('btn-draft').onclick = showDraft;
$('btn-puzzle').onclick = startPuzzle;
$('btn-collection').onclick = showCollection;
$('btn-help').onclick = showHelp;
$('btn-end').onclick = onEndTurn;
$('btn-undo').onclick = () => {
  if (busy || state.winner || !$('modal').hidden) return;
  if (undoPlay(state)) { selected = null; render(); hint('Undone. No cost, no shame — plan the better line.'); }
};
$('btn-sound').onclick = () => {
  setMuted(!isMuted());
  $('btn-sound').textContent = isMuted() ? '🔇' : '🔊';
  $('btn-sound').setAttribute('aria-pressed', String(isMuted()));
};
$('ai-level').onchange = () => startDuel();
$('modal').addEventListener('click', (e) => { if (e.target.id === 'modal') hideModal(); });
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'Escape') { hideModal(); return; }
  // While a dialog is open, game keys must not act on the board behind it.
  if (!$('modal').hidden) return;
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  if (e.key >= '1' && e.key <= '7') {
    const id = state.player.hand[Number(e.key) - 1];
    if (id) onCard(id);
  } else if (e.key === 'e' || e.key === 'E') onEndTurn();
  else if (e.key === 'u' || e.key === 'U') $('btn-undo').click();
  else if (e.key === 'm' || e.key === 'M') $('btn-sound').click();
});

drawSky();
const shot = params.get('shot');
if (shot) stageShot(shot);
else startDuel(params.get('seed') ? Number(params.get('seed')) : undefined);
