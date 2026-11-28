# Findings, Pitfalls & Skills

- **`OPPOSITE` table sentinel for `SYM_NONE`**: Store `OPPOSITE` as signed `Int8Array` with `OPPOSITE[0] = -1` while circle symbols live in `Uint8Array`. `OPPOSITE[sym[i]] === sym[j]` then rejects `(SYM_NONE, SYM_NONE)` in a single lookup with no extra branch.
- **Continuous overlap tail-snap**: In Osmos-style per-frame transfers with a deactivation floor `MIN_MASS`, snap `dm = mLose` whenever `mLose - dm < MIN_MASS` (and `ds = sTot` when `sTot - ds < MIN_MASS`). Without tail-snapping, deactivating at `< MIN_MASS` leaks up to `MIN_MASS` in RGB and momentum invariants.
- **Sizzle recoil vs complete channel annihilation**: Keep reactive annihilation recoil (`SIZZLE_SPEED = 28`) below typical approach momentum per unit shared mass; overly stiff recoil (`> 100`) bounces head-on opposite pairs apart before shared channels finish annihilating.
- **Directional wall velocity flip**: When `x < rad` (or `x > arenaW - rad`), negate `vx` only if `vx < 0` (or `vx > 0`). Circles that grow `rad` via absorption adjacent to a wall otherwise reverse inward into the wall.
- **`window[id]` collision check in Node VM**: Pre-bind `sandbox[id]` from `/\bid="([^"]+)"/g` in `index.html` before `vm.runInContext` so top-level `const`/`let` collisions with DOM ids fail immediately during Node smoke checks.
