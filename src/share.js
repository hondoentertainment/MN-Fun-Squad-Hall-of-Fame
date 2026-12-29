import { applyPick, autoAdvanceByes, buildRounds } from './bracket-logic.js';

/**
 * A bracket as a link: `{ t: teams in bracket order, p: picks, n: name }`.
 * `p` has one character per matchup, round by round: 0 for the top athlete,
 * 1 for the bottom one and `-` for no pick yet.
 */

const picksOf = (rounds) =>
  rounds
    .flat()
    .map((m) => (m.winner == null ? '-' : m.winner === m.top ? '0' : '1'))
    .join('');

const teamsOf = (rounds) => rounds[0].flatMap((m) => [m.top, m.bottom]);

export function toShareData({ rounds, name = '' }) {
  return { t: teamsOf(rounds), p: picksOf(rounds), n: name };
}

/** Same matchups, no picks. */
export function toInviteData({ rounds }) {
  return { t: teamsOf(rounds), p: '', n: '' };
}

/** Rebuild a bracket from a link's data. Throws when it isn't a valid bracket. */
export function fromShareData(data) {
  // Older links held every round in full.
  if (Array.isArray(data?.rounds)) {
    return fromShareData(toShareData({ rounds: data.rounds }));
  }
  const { t, p, n } = data ?? {};
  const validTeams =
    Array.isArray(t) &&
    [2, 4, 8, 16, 32, 64].includes(t.length) &&
    t.every((name) => typeof name === 'string' && name && name.length <= 60) &&
    new Set(t).size === t.length;
  if (!validTeams || typeof p !== 'string') throw new Error('Not a bracket');

  const { rounds, roundNames, currentTeams } = buildRounds(t, { shuffleTeams: false });
  autoAdvanceByes(rounds);
  let i = 0;
  rounds.forEach((round, r) =>
    round.forEach((matchup, m) => {
      const pick = p[i++];
      if (matchup.winner != null) return;
      if (pick === '0' || pick === '1') applyPick(rounds, r, m, pick === '0' ? 'top' : 'bottom');
    }),
  );
  return { rounds, roundNames, currentTeams, name: typeof n === 'string' ? n.trim().slice(0, 40) : '' };
}

const pipe = (bytes, stream) => new Response(new Blob([bytes]).stream().pipeThrough(stream));

export async function encode(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const packed = new Uint8Array(await pipe(bytes, new CompressionStream('deflate')).arrayBuffer());
  return btoa(String.fromCharCode(...packed)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function decode(code) {
  const binary = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return JSON.parse(await pipe(bytes, new DecompressionStream('deflate')).text());
}

/** The code in a link (`#b=`, or `?b=` in older ones), or null. */
export function codeIn(text) {
  return text.match(/[#?&]b=([\w-]+)/)?.[1] ?? null;
}
