# Plan gui.3.1 — Help Drawer Channel Bars, Animated Subtraction, Hue Wheel

## Problem

Rule diagrams drew plain orbs — the drawer said "annihilate" but never showed *which color left
which side*, and zone C's ±45° hue sectors existed only as text.

## Design (user-directed: animated color bars)

- Every orb becomes a **unit**: orb on top, three R/G/B channel bars under it, widths scaled by
	the row's max channel. Outcomes come from `world.relationIn` as before, but each example now
	carries explicit before → after channel arrays, so the drawer can animate the change.
- Opening the drawer adds a `play` class to `#ui_help` (encoded in `HELP_CLASS`), which runs
	one CSS pass, then freezes:
	- annihilation: both input units' bars drain to their unshared remainders simultaneously
		(staggered 0.18/0.26/0.34 s per channel — "subtracted from both sides"), orbs shrink and
		recolor to the remainder; the ✦ spark pops; remainder units fade in after;
	- absorption: loser bars drain to zero (unit goes `gone`), winner bars top up to the RGB sum
		and the orb recolors to the merged mix;
	- inert: no transition;
	- zone D burn row: bars loop a slow drain (`in loop`) — continuous burn, not a one-shot.
- Zone C gains a 4-sector SVG wheel (R/G/C/M sectors, glyph per sector, gray inert hub).
- Zone D blurb documents the 0.7.2 halo rule: each circle feeds one unit back; huddle or ride a
	quark cloud to stop the burn.

## File Ownership

- `help.js` — `helpUnit` (orb + bars with `--w0/--w1/--d0/--d1/--c0/--c1` custom properties),
	`helpShared`, `rowMaxOf`, wheel builder; `HELP_CLASS` gains the shared `play` state.
- `index.html` — `.unit/.cbar/.orb` CSS, `.play`-scoped transitions and keyframes, `.wheelrow`.

## Validation

- L1 `experiments/help_smoke.js`: every orb carries bars; ≥20 bar segments drain (both sides of
	each annihilation plus losers); exactly one looping burn row; wheel present; drawer class
	contains `play` only while open.
- L2 `boot_smoke`, `hud_smoke`.
- Manual pass: open drawer — annihilation drains both sides, absorption empties the loser into
	the winner, C wheel sectors read against the in-arena symbols, D burn row pulses.
