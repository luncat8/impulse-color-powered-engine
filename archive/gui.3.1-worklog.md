plan: gui.3.1
changed:
	help.js — feature (helpUnit: orb + R/G/B channel bars with --w0/--w1/--d0/--d1/--c0/--c1; explicit after-states per example; wheel SVG for zone C; HELP_CLASS gains shared 'play'; D blurb documents halo rule)
	index.html — feature (.unit/.cbar CSS, .play-scoped drain/grow/recolor transitions with per-channel stagger, spark pop, out/gone/loop unit states, .wheelrow)
	experiments/help_smoke.js — feature (bars-per-orb parity, ≥20 draining segments, single loop row, wheel present, play class only while open)
validation: help_smoke=ok rules=13 sparks=6 bounces=1 drains>=20 bars=orbs; boot_smoke ok scripts=9 ids=35; hud_smoke steady_writes=0
decisions: animation is one CSS pass on drawer open (class 'play' in HELP_CLASS, no per-frame JS) and freezes on the end state — the drawer must not churn while the game runs; bar widths scale per row max so relative channel amounts read within one equation; zone C wheel encodes the ±45° sector geometry that text blurb could not show.
pitfalls: animating from --w0 to --w1 needs both on the element inline (custom properties do not transition unless both ends are set at transition start).
next: pause/slow game while drawer open (shared with 0.9.0 slow motion); react to user manual pass on animation timing.
