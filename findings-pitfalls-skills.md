# findings, pitfalls, skills

- canvas style strings are the hidden per-frame alloc: ctx.font and fillStyle need
  strings every call. fix: precompute FONTS[85] font strings and CKEYS[4096] rgb()
  strings at boot, indexed by quantized size / 4-bit-per-channel color. the frame
  loop then only does lookups.
- swap-remove with a pinned player: keep the player in slot 0 and let compact()
  scan only i > 0 — removals can never move the player index mid-frame.
- "launch on double click" vs "reset mass on press" order: detect the double press
  BEFORE calling aim-reset, or the launch always throws base mass. window is
  release-to-next-press (0.45 s), which also makes hold-grow-then-tap fire heavy shots.
- headless smoke pattern: derive script list from index.html, run each with
  vm.runInContext in one shared context (top-level const is visible across scripts,
  but not on the sandbox object — assert via runInContext, not sandbox.x). a proxy
  ctx stub whose get returns a no-op function absorbs the whole canvas api.
- frame-step accumulation floats: rAF timestamps make acc float-drift against
  STEP, so stepped-sim tests get ~2% fewer steps than nominal. assert with windows,
  not exact equality, on anything time-integrated.
