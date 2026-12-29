# MN Fun Squad Hall of Fame Bracket

[![CI](https://github.com/hondoentertainment/MN-Fun-Squad-Hall-of-Fame/actions/workflows/ci.yml/badge.svg)](https://github.com/hondoentertainment/MN-Fun-Squad-Hall-of-Fame/actions/workflows/ci.yml)

Draw a bracket of up to 64 sports legends, send it to friends, and let everyone's picks decide who
joins the Hall of Fame. No accounts and no server: brackets travel in links.

**Live site:** https://mn-fun-squad-hall-of-fame.vercel.app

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
| `teams.json` | The default athletes, by sport |

`PRD.md` and `FEATURE-AUDIT.md` describe version 1, from February 2026.

Vercel deploys every push to `master`.
