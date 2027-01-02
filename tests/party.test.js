import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { autoAdvanceByes, buildRounds } from '../src/bracket-logic.js';
import { decide, nextMatchup, progress, recap, undo, votesText } from '../src/party.js';
import { wrap } from '../src/plaque.js';

const bracket = (...names) => {
  const { rounds } = buildRounds(names, { shuffleTeams: false });
  autoAdvanceByes(rounds);
  return rounds;
};
const play = (rounds, ...votes) => votes.forEach((v) => decide(rounds, nextMatchup(rounds), v, 0));

describe('party night', () => {
  it('goes through the bracket one matchup at a time', () => {
    const rounds = bracket('A', 'B', 'C', 'D');
    const names = [];
    for (let now = nextMatchup(rounds); now; now = nextMatchup(rounds)) {
      names.push(`${now.matchup.top}-${now.matchup.bottom}`);
      decide(rounds, now, [1, 2]);
    }
    expect(names).toEqual(['A-B', 'C-D', 'B-D']);
    expect(rounds[1][0].winner).toBe('D');
  });

  it('skips byes, and leaves them out of the count', () => {
    const rounds = bracket('A', 'B', 'C');
    const now = nextMatchup(rounds);
    expect([now.matchup.top, now.matchup.bottom]).toEqual(['A', 'B']);
    expect(progress(rounds, now)).toEqual({ number: 1, of: 1, left: 2 });
  });

  it('needs a tie-break when votes are level', () => {
    const rounds = bracket('A', 'B');
    expect(decide(rounds, nextMatchup(rounds), [2, 2])).toBeNull();
    expect(rounds[0][0].winner).toBeNull();
    expect(decide(rounds, nextMatchup(rounds), [2, 2], 1)).toBe('B');
  });

  it('takes back the latest result only', () => {
    const rounds = bracket('A', 'B', 'C', 'D');
    play(rounds, [3, 1], [3, 1], [3, 1]);
    undo(rounds);
    expect(rounds[1][0]).toEqual({ top: 'A', bottom: 'C', winner: null });
    undo(rounds);
    expect(rounds[1][0].bottom).toBeNull();
    expect(rounds[0][0].winner).toBe('A');
    undo(rounds);
    expect(undo(rounds)).toBeNull();
  });

  it('sums up the night', () => {
    const rounds = bracket('A', 'B', 'C', 'D');
    play(rounds, [4, 3], [0, 7], [2, 5]);
    const night = recap(rounds);
    expect(night.champion).toBe('D');
    expect(night.path.map((s) => [s.loser, votesText(s)])).toEqual([['C', '7–0'], ['A', '5–2']]);
    expect(night.closest).toMatchObject({ winner: 'A', loser: 'B' });
    expect(night.biggest).toMatchObject({ winner: 'D', loser: 'C' });
  });

  it('has no closest vote when nobody counted', () => {
    const rounds = bracket('A', 'B');
    play(rounds, [0, 0]);
    expect(recap(rounds)).toMatchObject({ champion: 'A', closest: null, biggest: null });
    expect(votesText(recap(rounds).path[0])).toBe('');
  });
});

describe('facts', () => {
  it('has two short facts for every default athlete', () => {
    const names = Object.values(JSON.parse(readFileSync('teams.json', 'utf8'))).flat();
    const facts = JSON.parse(readFileSync('facts.json', 'utf8'));
    expect(Object.keys(facts).sort()).toEqual([...names].sort());
    for (const pair of Object.values(facts)) {
      expect(pair).toHaveLength(2);
      for (const fact of pair) expect(fact).toMatch(/^.{15,120}\.$/);
    }
  });
});

it('wraps plaque text by words', () => {
  expect(wrap('one two three', 7, (t) => t.length)).toEqual(['one two', 'three']);
  expect(wrap('', 7, (t) => t.length)).toEqual([]);
});
