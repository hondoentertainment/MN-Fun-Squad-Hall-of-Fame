import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyPick, autoAdvanceByes, buildRounds, isBye } from '../src/bracket-logic.js';
import { addBallot, ballotProblem, isComplete, tally } from '../src/group.js';
import { codeIn, decode, encode, fromShareData, toInviteData, toShareData } from '../src/share.js';

const roster = Object.values(JSON.parse(readFileSync('teams.json', 'utf8'))).flat();

/** A bracket with every matchup picked by `choose(top, bottom)`. */
function filled(teams, choose = () => 'top', shuffleTeams = false) {
  const built = buildRounds(teams, { shuffleTeams });
  autoAdvanceByes(built.rounds);
  built.rounds.forEach((round, r) =>
    round.forEach((m, i) => m.winner ?? applyPick(built.rounds, r, i, choose(m.top, m.bottom))),
  );
  return built;
}
const random = () => (Math.random() < 0.5 ? 'top' : 'bottom');
const names = (n) => Array.from({ length: n }, (_, i) => `P${i + 1}`);

describe('drawing', () => {
  it('has 64 different athletes to start with', () => expect(new Set(roster).size).toBe(64));

  it('never pairs two empty places, for any number of athletes', () => {
    for (let n = 2; n <= 64; n++) {
      const { rounds } = buildRounds(names(n));
      expect(rounds[0].some((m) => isBye(m.top) && isBye(m.bottom)), `${n} athletes`).toBe(false);
      expect(rounds[0].flatMap((m) => [m.top, m.bottom]).filter((t) => !isBye(t)).sort()).toEqual(names(n).sort());
    }
  });
});

describe('links', () => {
  it.each([2, 3, 11, 33, 64])('bring back a finished bracket of %i exactly', async (n) => {
    const { rounds } = filled(names(n), random, true);
    const code = await encode(toShareData({ rounds, name: 'Kim' }));
    const back = fromShareData(await decode(codeIn(`https://example.com/#b=${code}`)));
    expect(back.name).toBe('Kim');
    expect(back.rounds).toEqual(rounds);
  });

  it('stay short enough to send with the full roster', async () => {
    const { rounds } = filled(roster, random, true);
    expect((await encode(toShareData({ rounds, name: 'Kim' }))).length).toBeLessThan(1500);
  });

  it('invite with the same matchups and no picks', () => {
    const { rounds } = filled(names(8), random, true);
    const back = fromShareData(toInviteData({ rounds }));
    expect(back.rounds[0].map((m) => [m.top, m.bottom])).toEqual(rounds[0].map((m) => [m.top, m.bottom]));
    expect(back.rounds.flat().every((m) => m.winner === null)).toBe(true);
  });

  it('still open when made by the first version of the site', () => {
    const built = filled(names(8), random, true);
    expect(fromShareData(structuredClone(built)).rounds).toEqual(built.rounds);
  });

  it.each([null, {}, { t: ['A'], p: '' }, { t: ['A', 'A'], p: '' }, { t: ['A', 7], p: '' }, { t: ['A', 'B'] }])(
    'refuse %j',
    (data) => expect(() => fromShareData(data)).toThrow(),
  );
});

describe('group results', () => {
  const ballot = (name, choose) => ({ name, rounds: filled(names(4), choose).rounds });

  it('adds up points by round and counts champion votes', () => {
    const favor = (who) => (top, bottom) => (bottom === who ? 'bottom' : 'top');
    const ranking = tally([ballot('A', favor('P1')), ballot('B', favor('P1')), ballot('C', favor('P3'))]);
    // P1 wins round 1 three times (1 point each) and two finals (2 each).
    expect(ranking[0]).toEqual({ rank: 1, name: 'P1', points: 7, titles: 2 });
    expect(ranking[1]).toEqual({ rank: 2, name: 'P3', points: 5, titles: 1 });
  });

  it('gives nothing for getting past an empty place', () => {
    const { rounds } = filled(['A', 'B', 'C'], () => 'top');
    expect(tally([{ name: 'X', rounds }]).find((a) => a.name === 'C').points).toBe(0);
  });

  it('shares a rank when points and votes are level', () => {
    const { rounds } = filled(['A', 'B']);
    const { rounds: other } = filled(['A', 'B'], () => 'bottom');
    expect(tally([{ name: 'X', rounds }, { name: 'Y', rounds: other }]).map((a) => a.rank)).toEqual([1, 1]);
  });

  it('only takes finished, named brackets with the same matchups', () => {
    const a = ballot('A');
    expect(ballotProblem(a, [])).toBeNull();
    expect(ballotProblem({ ...a, name: '' }, [])).toMatch(/no name/);
    const { rounds } = buildRounds(names(4), { shuffleTeams: false });
    expect(isComplete(rounds)).toBe(false);
    expect(ballotProblem({ name: 'B', rounds }, [])).toMatch(/isn't finished/);
    expect(ballotProblem({ name: 'B', rounds: filled(['X', 'Y']).rounds }, [a])).toMatch(/different matchups/);
  });

  it('replaces an earlier bracket from the same person', () => {
    const list = addBallot(addBallot([], ballot('Kim')), ballot('Sam'));
    const again = addBallot(list, ballot('kim', () => 'bottom'));
    expect(again).toHaveLength(2);
    expect(again[0].rounds[1][0].winner).toBe('P4');
  });
});
