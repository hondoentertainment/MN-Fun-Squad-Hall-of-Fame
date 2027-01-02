import {
  applyPick,
  autoAdvanceByes,
  buildRounds,
  isBye,
  resetPicks,
} from './bracket-logic.js';
import { decide, nextMatchup, progress, recap, undo, votesText } from './party.js';
import { plaqueImage } from './plaque.js';
import { addBallot, ballotProblem, isComplete, tally } from './group.js';
import { codeIn, decode, encode, fromShareData, toInviteData, toShareData } from './share.js';

const $ = (id) => document.getElementById(id);

const SPORT_LABELS = {
  baseball: 'Baseball',
  basketball: 'Basketball',
  football: 'Football',
  hockey: 'Hockey',
  soccer: 'Soccer',
  other: 'Other',
};

/* ── Saved state ───────────────────────────────────────── */
const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));

let athletes = [];
let sportOf = new Map();
/** Two facts for each default athlete. */
let facts = {};
/** This person's own bracket. */
let bracket = null;
/** A bracket opened from a link, shown instead of `bracket` until they choose what to do with it. */
let shared = null;
/** Brackets collected for the group, as `{ name, rounds }`. */
let ballots = read('mnfs_ballots', []);
let hall = read('mnfs_hall', []);

const saveBracket = () => write('mnfs_bracket', bracket);
const saveAthletes = () => write('mnfs_athletes', athletes);

/* ── Small helpers ─────────────────────────────────────── */
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null));
  return node;
}

function button(text, onclick, className = '') {
  return el('button', { type: 'button', textContent: text, className, onclick });
}

function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $('toast').classList.remove('show'), 3500);
}

function badge(name) {
  const sport = sportOf.get(name) ?? 'other';
  return el('span', { className: `sport-badge sport-${sport}`, textContent: SPORT_LABELS[sport] });
}

/* ── Tabs ──────────────────────────────────────────────── */
const tabs = [...document.querySelectorAll('.tab-btn')];

function showTab(name) {
  for (const tab of tabs) {
    const active = tab.dataset.tab === name;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    $(`panel-${tab.dataset.tab}`).classList.toggle('active', active);
  }
}

tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => showTab(tab.dataset.tab));
  tab.addEventListener('keydown', (e) => {
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = tabs.at(to % tabs.length);
    next.focus();
    showTab(next.dataset.tab);
  });
});

/* ── Athletes ──────────────────────────────────────────── */
function renderAthletes() {
  $('athlete-count').textContent = `${athletes.length} / 64`;
  $('btn-generate-bracket').disabled = athletes.length < 2;
  $('btn-resume-bracket').hidden = !bracket;
  $('athletes-list').replaceChildren(
    ...athletes.map((name, i) => {
      const remove = button('×', () => removeAthlete(name), 'athlete-remove');
      remove.setAttribute('aria-label', `Remove ${name}`);
      return el(
        'li',
        { className: 'athlete-item' },
        el('div', { className: 'athlete-number', textContent: i + 1 }),
        el('div', { className: 'athlete-name', textContent: name }),
        el('div', { className: 'athlete-meta' }, badge(name), remove),
      );
    }),
  );
  if (!athletes.length) {
    $('athletes-list').append(
      el('li', { className: 'empty-state', textContent: 'No athletes yet. Type a name above and choose Add.' }),
    );
  }
}

function setAthletes(next) {
  athletes = next;
  saveAthletes();
  renderAthletes();
}

const removeAthlete = (name) => setAthletes(athletes.filter((a) => a !== name));

function addAthlete() {
  const name = $('athlete-input').value.trim();
  if (!name) return;
  if (athletes.length >= 64) return toast('A bracket holds 64 athletes at most.');
  if (isBye(name)) return toast('That name is used for empty places in the bracket.');
  if (athletes.some((a) => a.toLowerCase() === name.toLowerCase())) return toast(`${name} is already on the list.`);
  setAthletes([...athletes, name]);
  $('athlete-input').value = '';
}

$('btn-add-athlete').addEventListener('click', addAthlete);
$('athlete-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') addAthlete();
});
$('btn-clear-all').addEventListener('click', () => {
  if (athletes.length && confirm('Remove all athletes from the list?')) setAthletes([]);
});
$('btn-generate-bracket').addEventListener('click', newDraw);
$('btn-resume-bracket').addEventListener('click', () => {
  shared = null;
  renderBracket();
  showTab('bracket');
});

/* ── Bracket ───────────────────────────────────────────── */
/** Anything picked beyond the BYEs, which advance by themselves. */
const hasPicks = (rounds) =>
  rounds.some((round) => round.some((m) => m.winner != null && !isBye(m.top) && !isBye(m.bottom)));

const mayReplace = () =>
  !bracket || !hasPicks(bracket.rounds) || confirm('This replaces your current bracket and its picks. Continue?');

function newDraw() {
  if (athletes.length < 2) return toast('Add at least 2 athletes first.');
  if (!mayReplace()) return;
  const size = Number($('draw-size').value);
  const entrants = athletes.length > size ? [...athletes].sort(() => Math.random() - 0.5).slice(0, size) : athletes;
  bracket = buildRounds(entrants);
  autoAdvanceByes(bracket.rounds);
  shared = null;
  saveBracket();
  renderBracket();
  renderAthletes();
  showTab('bracket');
}

function slot(matchup, position, onPick) {
  const name = matchup[position];
  if (!name) return el('div', { className: 'team-slot empty', textContent: '—' });
  const picked = matchup.winner === name;
  const seed = matchup[`${position}Seed`];
  const node = el(
    'button',
    { type: 'button', className: 'team-slot', disabled: !onPick || isBye(name) },
    seed ? el('span', { className: 'seed', textContent: seed }) : null,
    el('span', { className: 'slot-name', textContent: name }),
    isBye(name) ? null : badge(name),
  );
  node.setAttribute('aria-pressed', String(picked));
  if (picked) node.classList.add('winner');
  else if (matchup.winner) node.classList.add('loser');
  if (onPick) node.addEventListener('click', onPick);
  return node;
}

function renderBracket() {
  const shown = shared ?? bracket;
  renderNotice();
  $('bracket-toolbar').hidden = !bracket || !!shared;
  if (!shown) {
    $('bracket-container').replaceChildren(
      el('p', { className: 'empty-state', textContent: 'No bracket yet. Draw one from the Athletes tab.' }),
    );
    $('champion-banner').classList.remove('visible');
    return;
  }
  const { rounds, roundNames } = shown;
  $('bracket-container').replaceChildren(
    ...rounds.map((round, r) =>
      el(
        'div',
        { className: 'round' },
        el('h3', { className: 'round-label', textContent: roundNames[r] ?? `Round ${r + 1}` }),
        el(
          'div',
          { className: 'matchups' },
          ...round.map((m, i) => {
            const pick = (position) => (shared ? null : () => pickWinner(r, i, position));
            const node = el('div', { className: 'matchup' }, slot(m, 'top', pick('top')), slot(m, 'bottom', pick('bottom')));
            node.setAttribute('role', 'group');
            node.setAttribute('aria-label', `${roundNames[r]}, matchup ${i + 1}`);
            node.dataset.matchup = `${r}-${i}`;
            return node;
          }),
        ),
      ),
    ),
  );
  const champion = rounds.at(-1)[0].winner;
  $('champion-name').textContent = champion ?? '';
  $('champion-banner').classList.toggle('visible', !!champion);
  const all = rounds.flat();
  $('pick-count').textContent = `${all.filter((m) => m.winner).length} of ${all.length} decided`;
}

function pickWinner(round, matchup, position) {
  applyPick(bracket.rounds, round, matchup, position);
  saveBracket();
  renderBracket();
  // Drawing the bracket again drops the focus, so give it back for keyboard use.
  const buttons = document.querySelector(`[data-matchup="${round}-${matchup}"]`).children;
  buttons[position === 'top' ? 0 : 1].focus({ preventScroll: true });
}

$('btn-randomize').addEventListener('click', newDraw);
$('btn-reset-picks').addEventListener('click', () => {
  if (!confirm('Clear all picks but keep these matchups?')) return;
  resetPicks(bracket.rounds);
  saveBracket();
  renderBracket();
});
$('btn-print').addEventListener('click', () => window.print());
$('btn-export-json').addEventListener('click', () => {
  const picks = bracket.rounds.map((round, r) => ({
    round: bracket.roundNames[r],
    matchups: round.map(({ top, bottom, winner }) => ({ top, bottom, winner })),
  }));
  const url = URL.createObjectURL(new Blob([JSON.stringify(picks, null, 2)], { type: 'application/json' }));
  el('a', { href: url, download: 'bracket_picks.json' }).click();
  URL.revokeObjectURL(url);
});

/* ── Party night ───────────────────────────────────────── */
/** Votes counted so far for the matchup on screen. */
let votes = [0, 0];
/** What the coin decided, shown above the next matchup. */
let coinNote = '';

$('btn-party').addEventListener('click', () => {
  votes = [0, 0];
  coinNote = '';
  renderParty();
  $('party').showModal();
  // Filling the screen is a bonus: some browsers don't allow it.
  $('party').requestFullscreen?.().catch(() => {});
});
$('party').addEventListener('close', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  renderBracket();
});

function vote(side, by) {
  votes[side] = Math.max(0, votes[side] + by);
  coinNote = '';
  renderParty(side);
}

function settle(tieBreak) {
  const now = nextMatchup(bracket.rounds);
  if (!now) return;
  const tied = votes[0] === votes[1];
  const winner = decide(bracket.rounds, now, votes, tieBreak);
  if (!winner) return;
  coinNote = tied ? `The coin says ${winner}. ` : '';
  votes = [0, 0];
  saveBracket();
  renderParty();
}

const settleVote = () => settle(votes[0] === votes[1] ? Math.round(Math.random()) : null);

function takeBack() {
  if (!undo(bracket.rounds)) return;
  votes = [0, 0];
  coinNote = '';
  saveBracket();
  renderParty();
}

$('party').addEventListener('keydown', (e) => {
  if (!nextMatchup(bracket.rounds)) return;
  if (e.key === 'ArrowLeft') vote(0, e.shiftKey ? -1 : 1);
  else if (e.key === 'ArrowRight') vote(1, e.shiftKey ? -1 : 1);
  else return;
  e.preventDefault();
});

function corner(name, side) {
  const add = button('', () => vote(side, 1), 'party-vote');
  add.append(el('strong', { textContent: votes[side] }), el('span', { textContent: votes[side] === 1 ? 'vote' : 'votes' }));
  add.setAttribute('aria-label', `Add a vote for ${name}. ${votes[side]} so far.`);
  const less = button('−1', () => vote(side, -1));
  less.disabled = !votes[side];
  less.setAttribute('aria-label', `Take a vote from ${name}`);
  return el(
    'section',
    { className: `party-corner${votes[side] > votes[1 - side] ? ' ahead' : ''}` },
    el('h3', { textContent: name }),
    badge(name),
    el('ul', {}, ...(facts[name] ?? []).map((textContent) => el('li', { textContent }))),
    add,
    less,
  );
}

/** Draw the matchup on screen, or the champion. `focus` is the side whose vote button keeps the focus. */
function renderParty(focus = null) {
  const now = nextMatchup(bracket.rounds);
  const close = button('Close', () => $('party').close());
  const back = button('Undo last result', takeBack);
  back.disabled = !bracket.rounds.some((round) => round.some((m) => m.winner && !isBye(m.top) && !isBye(m.bottom)));
  if (!now) return renderPartyEnd(back, close);

  const { top, bottom } = now.matchup;
  const { number, of, left } = progress(bracket.rounds, now);
  const tied = votes[0] === votes[1];
  const counted = votes[0] + votes[1] > 0;
  const next = button(tied ? (counted ? 'Tied: toss a coin' : 'Skip the vote: toss a coin') : `${votes[0] > votes[1] ? top : bottom} wins. Next`, settleVote, 'primary party-next');
  $('party-body').replaceChildren(
    el('header', {}, el('h2', { id: 'party-title', textContent: bracket.roundNames[now.r] }), el('p', { role: 'status', textContent: `${coinNote}Matchup ${number} of ${of}. ${left} left tonight.` })),
    el('div', { className: 'party-corners' }, corner(top, 0), el('p', { className: 'party-vs', textContent: 'vs' }), corner(bottom, 1)),
    el('footer', {}, next, el('div', { className: 'row' }, back, close), el('p', { className: 'hint party-keys', textContent: 'Left and right arrow keys add votes. Hold Shift to take one away.' })),
  );
  const target = focus === null ? next : $('party-body').querySelectorAll('.party-vote')[focus];
  target.focus();
}

function renderPartyEnd(back, close) {
  const { champion, path, closest, biggest } = recap(bracket.rounds);
  const line = (label, s) =>
    s && el('li', {}, el('strong', { textContent: `${label}: ` }), `${s.winner} beat ${s.loser} ${votesText(s)}`);
  $('party-body').replaceChildren(
    el('div', { className: 'party-end' },
      el('p', { className: 'trophy', textContent: '🏆' }),
      el('h2', { id: 'party-title', textContent: champion }),
      el('p', { textContent: 'joins the MN Fun Squad Hall of Fame' }),
      el('ol', { className: 'party-path' }, ...path.map((s) => el('li', { textContent: `Beat ${s.loser} ${votesText(s)}`.trim() }))),
      el('ul', { className: 'party-votes' }, line('Closest vote', closest), line('Biggest win', biggest)),
      el('div', { className: 'row' },
        button('Put in the Hall of Fame', () => {
          $('party').close();
          inductFromParty(champion, path);
        }, 'primary'),
        back,
        close,
      ),
    ),
  );
  $('party-body').querySelector('.primary').focus();
}

/* ── Sharing ───────────────────────────────────────────── */
$('voter-name').value = read('mnfs_name', '');
$('voter-name').addEventListener('input', () => write('mnfs_name', $('voter-name').value.trim()));

async function copyLink(data, message) {
  const url = `${location.origin}${location.pathname}#b=${await encode(data)}`;
  try {
    await navigator.clipboard.writeText(url);
    toast(message);
  } catch {
    prompt('Copy this link:', url);
  }
}

$('btn-invite').addEventListener('click', () =>
  copyLink(toInviteData(bracket), 'Invite link copied. Everyone who opens it gets these matchups.'),
);
$('btn-share-picks').addEventListener('click', () => {
  const name = $('voter-name').value.trim();
  if (!name) {
    $('voter-name').focus();
    return toast('Add your name first, so people know whose picks these are.');
  }
  copyLink(toShareData({ ...bracket, name }), 'Link to your picks copied.');
});

function closeShared() {
  shared = null;
  renderBracket();
}

function pickShared() {
  if (!mayReplace()) return;
  const data = toInviteData(shared);
  bracket = fromShareData(data);
  saveBracket();
  renderAthletes();
  closeShared();
}

function renderNotice() {
  const notice = $('shared-notice');
  notice.hidden = !shared;
  if (!shared) return;
  const invite = !hasPicks(shared.rounds);
  notice.replaceChildren(
    el('p', {
      textContent: invite
        ? 'You’re invited to fill in this bracket.'
        : `You’re looking at ${shared.name ? `${shared.name}’s` : 'someone’s'} picks.`,
    }),
    button(invite ? 'Start picking' : 'Pick this bracket myself', pickShared, 'primary'),
    invite ? '' : button('Add to my group results', () => {
      const problem = include(shared);
      if (problem) return toast(problem);
      closeShared();
      showTab('group');
    }),
    bracket ? button('Back to my bracket', closeShared) : '',
  );
}

async function openLink() {
  const code = codeIn(location.hash) ?? codeIn(location.search);
  if (!code) return;
  history.replaceState(null, '', location.pathname);
  try {
    shared = fromShareData(await decode(code));
  } catch {
    return toast('That link is incomplete. Ask for it again.');
  }
  renderBracket();
  showTab('bracket');
}
window.addEventListener('hashchange', openLink);

/* ── Group results ─────────────────────────────────────── */
/** Add a bracket to the group. Returns what is wrong with it, or null. */
function include({ name, rounds }) {
  const problem = ballotProblem({ name, rounds }, ballots);
  if (problem) return problem;
  ballots = addBallot(ballots, { name, rounds });
  write('mnfs_ballots', ballots);
  renderGroup();
  return null;
}

$('btn-add-ballots').addEventListener('click', async () => {
  const failed = [];
  const problems = [];
  for (const line of $('ballot-links').value.split('\n').filter((l) => l.trim())) {
    let problem;
    try {
      problem = include(fromShareData(await decode(codeIn(line))));
    } catch {
      problem = 'One of the links is incomplete.';
    }
    if (problem) {
      failed.push(line);
      problems.push(problem);
    }
  }
  $('ballot-links').value = failed.join('\n');
  if (problems.length) toast(problems.join(' '));
});

$('btn-add-mine').addEventListener('click', () => {
  if (!bracket) return toast('Draw a bracket first.');
  const name = $('voter-name').value.trim();
  if (!name) return toast('Add your name on the Bracket tab first.');
  if (!isComplete(bracket.rounds)) return toast('Finish your own bracket first.');
  const problem = include({ name, rounds: structuredClone(bracket.rounds) });
  if (problem) toast(problem);
});

function removeBallot(ballot) {
  ballots = ballots.filter((b) => b !== ballot);
  write('mnfs_ballots', ballots);
  renderGroup();
}

function renderGroup() {
  if (!ballots.length) {
    $('group-results').replaceChildren(el('p', { className: 'empty-state', textContent: 'No brackets added yet.' }));
    return;
  }
  const ranking = tally(ballots);
  const winners = ranking.filter((a) => a.rank === 1);
  const rows = ranking.slice(0, 16).map((a) =>
    el(
      'tr',
      {},
      el('td', { textContent: a.rank }),
      el('td', {}, a.name, ' ', badge(a.name)),
      el('td', { textContent: a.titles }),
      el('td', { textContent: a.points }),
    ),
  );
  const people = ballots.map((b) => {
    const remove = button('×', () => removeBallot(b), 'athlete-remove');
    remove.setAttribute('aria-label', `Remove ${b.name}'s bracket`);
    return el('li', {}, el('span', {}, el('strong', { textContent: b.name }), ` picked ${b.rounds.at(-1)[0].winner}`), remove);
  });
  const head = ['#', 'Athlete', 'Champion votes', 'Points'].map((text) => el('th', { textContent: text, scope: 'col' }));

  $('group-results').replaceChildren(
    el(
      'div',
      { className: 'group-winner' },
      el('p', { textContent: winners.length > 1 ? 'Tied for first' : 'The group’s pick' }),
      el('strong', { textContent: winners.map((w) => w.name).join(' and ') }),
      button('Put in the Hall of Fame', () => induct(winners), 'primary'),
    ),
    el('table', {}, el('thead', {}, el('tr', {}, ...head)), el('tbody', {}, ...rows)),
    el('h3', { textContent: `${ballots.length} ${ballots.length === 1 ? 'bracket' : 'brackets'}` }),
    el('ul', { className: 'ballot-list' }, ...people),
    button('Start a new group', () => {
      if (!confirm('Remove every bracket from the group? The Hall of Fame stays.')) return;
      ballots = [];
      write('mnfs_ballots', ballots);
      renderGroup();
    }, 'danger'),
  );
}

/* ── Hall of Fame ──────────────────────────────────────── */
function setHall(next) {
  hall = next;
  write('mnfs_hall', hall);
  renderHall();
}

function induct(winners) {
  const added = winners.filter((w) => !hall.some((h) => h.name === w.name));
  if (!added.length) return toast('Already in the Hall of Fame.');
  const date = new Date().toISOString();
  setHall([...added.map(({ name, points, titles }) => ({ name, points, titles, voters: ballots.length, date })), ...hall]);
  showTab('hall');
}

function inductFromParty(name, path) {
  showTab('hall');
  if (hall.some((h) => h.name === name)) return toast('Already in the Hall of Fame.');
  const final = path.at(-1);
  const won = `Won a bracket of ${bracket.rounds[0].flatMap((m) => [m.top, m.bottom]).filter((n) => !isBye(n)).length} on party night, beating ${final.loser} ${votesText(final)}`.trim();
  setHall([{ name, line: `${won} in the final.`, date: new Date().toISOString() }, ...hall]);
}

const hallLine = (h) =>
  h.line ?? `${h.points} points from ${h.voters} ${h.voters === 1 ? 'bracket' : 'brackets'}, ${h.titles} as champion.`;
const hallDate = (h) =>
  new Date(h.date).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

async function downloadPlaque(h) {
  const blob = await plaqueImage({
    name: h.name,
    sport: sportOf.has(h.name) ? SPORT_LABELS[sportOf.get(h.name)] : 'Legend',
    lines: [...(facts[h.name] ?? []), hallLine(h)],
    footer: `Inducted ${hallDate(h)}`,
  });
  const url = URL.createObjectURL(blob);
  el('a', { href: url, download: `${h.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')}-plaque.png` }).click();
  URL.revokeObjectURL(url);
}

function renderHall() {
  if (!hall.length) {
    $('hall-list').replaceChildren(
      el('li', { className: 'empty-state', textContent: 'Nobody yet. Crown someone on party night, or add your group’s brackets on the Group tab.' }),
    );
    return;
  }
  $('hall-list').replaceChildren(
    ...hall.map((h) => {
      const remove = button('Remove', () => {
        if (confirm(`Take ${h.name} out of the Hall of Fame?`)) setHall(hall.filter((x) => x !== h));
      }, 'danger');
      return el(
        'li',
        {},
        el('div', {}, el('strong', { textContent: h.name }), ' ', badge(h.name)),
        el('p', {
          className: 'hint',
          textContent: `${hallDate(h)}. ${hallLine(h)}`,
        }),
        el(
          'div',
          { className: 'row' },
          button('Download plaque', () => downloadPlaque(h), 'primary'),
          athletes.includes(h.name)
            ? button('Leave out of the next bracket', () => {
                removeAthlete(h.name);
                renderHall();
              })
            : null,
          remove,
        ),
      );
    }),
  );
}

/* ── Theme ─────────────────────────────────────────────── */
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem('mnfs_theme', theme);
  $('btn-theme-toggle').textContent = theme === 'light' ? '☾' : '☀';
}
$('btn-theme-toggle').addEventListener('click', () =>
  setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'),
);

/* ── Start ─────────────────────────────────────────────── */
setTheme(localStorage.getItem('mnfs_theme') === 'light' ? 'light' : 'dark');
showTab('athletes');

const load = (file) =>
  fetch(file)
    .then((res) => (res.ok ? res.json() : {}))
    .catch(() => ({}));
const [roster, loadedFacts] = await Promise.all([load('teams.json'), load('facts.json')]);
facts = loadedFacts;
sportOf = new Map(Object.entries(roster).flatMap(([sport, names]) => names.map((name) => [name, sport])));

const savedBracket = read('mnfs_bracket', null);
if (savedBracket?.rounds?.length) bracket = savedBracket;
athletes = read('mnfs_athletes', null) ?? [...sportOf.keys()];
if (!sportOf.size) toast('Couldn’t load the default athletes. You can still add your own.');

renderAthletes();
renderBracket();
renderGroup();
renderHall();
await openLink();
