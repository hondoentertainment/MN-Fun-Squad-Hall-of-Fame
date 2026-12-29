import { isBye } from './bracket-logic.js';

const teamsKey = (rounds) => JSON.stringify(rounds[0].map((m) => [m.top, m.bottom]));

export const isComplete = (rounds) => rounds.every((round) => round.every((m) => m.winner != null));

/** Why a bracket can't join the group, in words for the organiser, or null. */
export function ballotProblem(ballot, ballots) {
  if (!ballot.name) return 'A bracket has no name on it. Ask for it again with a name.';
  if (!isComplete(ballot.rounds)) return `${ballot.name}'s bracket isn't finished.`;
  if (ballots.length && teamsKey(ballots[0].rounds) !== teamsKey(ballot.rounds)) {
    return `${ballot.name}'s bracket has different matchups from the rest of the group.`;
  }
  return null;
}

/** Add a bracket, replacing an earlier one from the same person. */
export function addBallot(ballots, ballot) {
  const same = (b) => b.name.toLowerCase() === ballot.name.toLowerCase();
  return ballots.some(same) ? ballots.map((b) => (same(b) ? ballot : b)) : [...ballots, ballot];
}

/**
 * Every athlete's points across the group, best first. Level points go to whoever
 * more people picked as champion, and a tie on both shares the rank.
 */
export function tally(ballots) {
  const totals = new Map();
  for (const { rounds } of ballots) {
    for (const { top, bottom } of rounds[0]) {
      for (const name of [top, bottom]) {
        if (!isBye(name) && !totals.has(name)) totals.set(name, { name, points: 0, titles: 0 });
      }
    }
    rounds.forEach((round, r) =>
      round.forEach((m) => {
        // Getting past a BYE isn't a vote for anyone.
        if (isBye(m.top) || isBye(m.bottom)) return;
        const entry = totals.get(m.winner);
        entry.points += 2 ** r;
        if (r === rounds.length - 1) entry.titles += 1;
      }),
    );
  }
  const sorted = [...totals.values()].sort(
    (a, b) => b.points - a.points || b.titles - a.titles || a.name.localeCompare(b.name),
  );
  return sorted.map((e) => ({
    ...e,
    rank: sorted.findIndex((x) => x.points === e.points && x.titles === e.titles) + 1,
  }));
}
