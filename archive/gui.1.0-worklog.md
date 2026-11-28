plan: gui.1.0
changed:
	hud.js — feature (dirty-checked #ui_panel sync, burn slider, R/G/B mix sliders, presets, restart)
	index.html — feature (compact dark HUD CSS, ui_* DOM controls, hud.js load order)
	controls.js — fix/feature (allow flight keys when range/button focused; wire KeyR onRestart)
	main.js — feature (wire hud.init, restartArena, and per-frame hud.sync)
	experiments/hud_smoke.js — feature (slider/preset, event isolation, and 0-churn sync verification)
validation: node --check + hud_smoke + engine_smoke + boot_smoke -> status=ok init_writes=19 steady_writes=0 scripts=6 ids=25
decisions: renamed #hud container to #ui_panel so all 24 HUD ids share ui_ prefix and avoid colliding with const hud; left mouseup unblocked on #ui_panel so canvas-started LMB holds release cleanly.
pitfalls: <input type="range"> retains activeElement after drag — excluded range/button in controls.isEditableTarget and blurred on change so -=[]\R stay responsive (see findings).
next: implement 0.3.0-plan.md (predict.js analytical wall-bounced trajectories and swept circle intersections).
