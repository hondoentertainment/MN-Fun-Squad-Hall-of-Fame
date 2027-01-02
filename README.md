# MN Fun Squad Hall of Fame Bracket

[![CI](https://github.com/hondoentertainment/MN-Fun-Squad-Hall-of-Fame/actions/workflows/ci.yml/badge.svg)](https://github.com/hondoentertainment/MN-Fun-Squad-Hall-of-Fame/actions/workflows/ci.yml)

Draw a bracket of up to 64 sports legends, send it to friends, and let everyone's picks decide who
joins the Hall of Fame. No accounts and no server: brackets travel in links.

**Live site:** https://mn-fun-squad-hall-of-fame.vercel.app

## Party night

Everyone in one room? Choose **Party night** on the Bracket tab and put it on the TV. It shows one
matchup at a time with two facts about each athlete. Argue, count the hands, and move on. A tie is a
coin toss. At the end you get the champion's path, the closest vote of the night, and a Hall of Fame
plaque to download. For a shorter night, draw 8, 16 or 32 athletes at random.

## How a round works

1. **Athletes.** Start from the 64 on the list, or add and remove your own. Then draw a bracket.
2. **Invite my group.** Copies a link with your matchups and no picks. Everyone picks the same bracket.
3. **Share my picks.** Each person adds their name and sends you their link.
4. **Group.** Paste the links. Each win is worth 1, 2, 4, 8, 16 or 32 points by round, and the athlete
   with the most points wins. If points are level, champion votes decide.
5. **Hall of Fame.** Put the winner in, and leave them out of the next bracket if you like.

Your bracket, your group's brackets and the Hall of Fame are saved in your browser only, so one person
should collect the links. Links from earlier versions of the site still open.

**Print or save PDF** fits a whole 64-athlete bracket on one page. It replaces the separate Python PDF
tool, which ran only on a local machine and drew most of a full bracket off the page.

## Run it

There is no build step, but the page needs a web server because it loads its code as modules:

```bash
npx serve .
```

Tests: `npm install`, then `npm test`.

## Files

| File | What it does |
| --- | --- |
| `index.html`, `styles.css` | The page |
| `src/app.js` | Buttons, tabs and saved state |
| `src/bracket-logic.js` | Drawing, picking and undoing |
| `src/share.js` | Turns a bracket into a link and back |
| `src/group.js` | Adds up everyone's brackets |
| `src/party.js` | Runs party night: whose turn, votes, undo and the recap |
| `src/plaque.js` | Draws the Hall of Fame plaque |
| `teams.json` | The default athletes, by sport |
| `facts.json` | Two facts about each default athlete |

`PRD.md` and `FEATURE-AUDIT.md` describe version 1, from February 2026.

Vercel deploys every push to `master`.
