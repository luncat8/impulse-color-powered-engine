plan: gui.3.0
changed:
	world.js — refactor (zone-indexed relationIn/symIn, ruleZoneAt, ZONE_D; relationFor/symFor delegate, no behavior change)
	help.js — feature (new: #ui_help drawer, rule diagrams from relationIn)
	hud.js — feature (zone chip, panel zone class, help wiring)
	index.html — feature (zone palette, chip/drawer CSS + markup, help.js tag; zone legend rows removed from FLUX section)
	main.js — feature (help.init wiring)
	experiments/help_smoke.js — feature (new L1 smoke)
validation: help_smoke ok rules=13 sparks=6 bounces=1; boot_smoke ok scripts=9 ids=35; hud_smoke ok steady_writes=0; zones/world/predict smoke ok unchanged numbers
decisions: drawer outcomes computed from world.relationIn so help cannot drift from physics; zone names owned by help.js, hud reads via helpRef; static FLUX legend removed as duplicate of the drawer.
pitfalls: #id custom-property default overrode .zN classes (findings).
next: pause/slow game while drawer open (shared with 0.9.0 tech-tree slow motion); browser manual pass.
