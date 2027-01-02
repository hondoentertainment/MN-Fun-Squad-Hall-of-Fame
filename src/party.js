import { applyPick, clearFromRound, isBye } from './bracket-logic.js';

/** Real matchups only: getting past a BYE needs no vote. */
const real = (m) => !isBye(m.top) && !isBye(m.bottom);

const each = (rounds) => rounds.flatMap((round, r) => round.map((matchup, m) => ({ r, m, matchup })));

/** The first matchup that still needs a vote, in bracket order, or null when there's a champion. */
export function nextMatchup(rounds) {
  return each(rounds).find(({ matchup }) => real(matchup) && matchup.top && matchup.bottom && !matchup.winner) ?? null;
}

/** Where a matchup stands in its round, and how many are left in the night. */
export function progress(rounds, { r, m }) {
  const inRound = rounds[r].filter(real);
  return {
    number: inRound.indexOf(rounds[r][m]) + 1,
    of: inRound.length,
    left: each(rounds).filter(({ matchup }) => real(matchup) && !matchup.winner).length,
  };
}

/** Settle a matchup by votes `[top, bottom]`. A tie needs `tieBreak`, 0 for the top athlete or 1 for the bottom. */
export function decide(rounds, { r, m }, votes, tieBreak = null) {
  const side = votes[0] === votes[1] ? tieBreak : votes[0] > votes[1] ? 0 : 1;
  if (side !== 0 && side !== 1) return null;
  const matchup = rounds[r][m];
  if (matchup.winner) clearFromRound(rounds, r, m);
  applyPick(rounds, r, m, side === 0 ? 'top' : 'bottom');
  matchup.votes = { [matchup.top]: votes[0], [matchup.bottom]: votes[1] };
  return matchup.winner;
}

/** Take back the latest vote, and everything that followed from it. Returns the matchup, or null. */
export function undo(rounds) {
  const last = each(rounds).findLast(({ matchup }) => real(matchup) && matchup.winner);
  if (!last) return null;
  clearFromRound(rounds, last.r, last.m);
  delete last.matchup.votes;
  return last;
}

/** Votes for the winner and the loser, or null if the matchup wasn't settled by this vote. */
function score({ top, bottom, winner, votes }) {
  const loser = winner === top ? bottom : top;
  if (!winner || !votes || !(top in votes) || !(bottom in votes) || votes[winner] < votes[loser]) return null;
  return { winner, loser, for: votes[winner], against: votes[loser] };
}

/** The champion's way through the bracket, and the closest and most one-sided votes of the night. */
export function recap(rounds) {
  const champion = rounds.at(-1)[0].winner;
  const scores = rounds.flat().filter(real).map(score).filter((s) => s && s.for > 0);
  const margin = (s) => s.for - s.against;
  const path = rounds
    .flat()
    .filter((m) => champion && real(m) && m.winner === champion)
    .map((m) => score(m) ?? { winner: champion, loser: m.top === champion ? m.bottom : m.top });
  const byMargin = [...scores].sort((a, b) => margin(a) - margin(b) || b.for - a.for);
  return { champion, path, closest: byMargin[0] ?? null, biggest: byMargin.length > 1 ? byMargin.at(-1) : null };
}

/** "5–3", or "" when nobody counted. */
export const votesText = (s) => (s?.for > 0 ? `${s.for}–${s.against}` : '');
