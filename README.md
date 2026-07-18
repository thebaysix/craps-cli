# craps-cli

A browser-based craps simulator that wears a terminal: a monospace console with
dice that tumble across the line before they settle. It's less a game than a
training tool for learning how each bet actually resolves.

**[▶ Play it here](https://lukewhitest.one/craps/)** — runs in your browser, no install.

## Modes

- **Player** — place bets, roll, and win or lose against your bankroll.
- **Dealer** — the CPU places the bets and *you* calculate the correct payout for
  each as it resolves. This is the distinguishing idea: working out the house's
  payouts, rather than just placing your own bets, turns out to be a far better
  way to actually learn the table.
- **Free** — pick any bet and any dice result you like; the CPU shows the payout.

## Stack

TypeScript, bundled with [esbuild](https://esbuild.github.io/) into a single IIFE.
No framework — just the DOM and a hand-rolled console UI.

## Develop

```bash
npm install
npm run dev      # esbuild dev server with live reload
npm run build    # bundle to dist/bundle.js
npm run watch    # rebuild on change
```

The page is plain static HTML (`index.html`) plus the bundled script, so it can be
served from any static host.
