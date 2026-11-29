plan: gui.1.1
changed:
	hud.js — feature (hud.gameSpeed, speed slider/readout/reset, clamped sync)
	index.html — feature (SPEED section)
	main.js — feature (scaled accumulator; controls.step on wall time)
	experiments/hud_smoke.js — feature/fix (speed tests; re-indented misindented seek block from gui.1.0/0.4.0 review)
validation: hud_smoke ok init_writes=21 steady_writes=0; boot_smoke ok scripts=8 ids=29 draw_ops=563; engine_smoke ok; camera_smoke ok
decisions: speed lives on hud (control owner) and main only reads it; controls moved out of the substep loop so gestures don't scale with speed.
pitfalls: none.
next: hotkeys for speed (e.g. , . and space for pause) once gui.2.0 settings land.
