# Changelog

All notable changes to AstroNeko are documented here.

## 4.0.0 — Smooth Performance & World Logic

### Performance and frame pacing

- Added interpolation between fixed 60 Hz simulation snapshots for smooth visual motion on 60/90/120/144 Hz displays.
- Limited physics catch-up steps and safely discarded excessive backlog after long frames or tab suspension.
- Added broad camera culling across world geometry, props, hazards, actors, projectiles, collectibles, and particles.
- Added automatic visual-workload scaling (decorative density plus backing resolution) that never alters logical coordinates, gameplay timing, controls, collisions, or objectives.
- Added explicit Auto, Performance, Balanced, and High effects settings.
- Cached star fields, nebulae, and screen vignettes outside the hot render path.
- Removed per-frame shadow-blur/filter work and capped world-particle drawing by quality tier.
- Added object-pooled VFX and hard particle limits.
- Added optimized gameplay-sized versions of large sprites while preserving every original master asset byte-for-byte.
- Added compact environment and VFX atlases to reduce decoded texture memory and draw-state changes.
- Reduced non-gameplay menu rendering to 30 FPS while keeping active gameplay rendering synchronized with `requestAnimationFrame`.

### World logic and new art

- Added a 32-object sci-fi environment atlas and a 16-effect VFX atlas created specifically for this release.
- Authored three named mission zones for each level, with zone-entry banners and coherent environmental themes.
- Added purposeful supply crates with score, health, speed, or shield loot.
- Added security terminals that permanently disable only explicitly linked energy gates.
- Added warning signs before hazard runs, checkpoint terminals, prison cells, royal plinths, portal housings, laser emitters, turret mounts, platform supports, deck lamps, reactors, conduits, airlocks, cargo, beacons, and navigation props.
- Added environmental steam and spark emitters with visibility and quality gating.
- Added turret charge telegraphs and readable hazard feedback.

### Visual feedback

- Added atlas-driven glows, smoke, sparks, dust, impacts, slash arcs, rings, shield hexes, projectiles, and speed streaks.
- Added pickup flashes, damage vignette, low-health pulse, portal wash, dash screen streaks, camera shake, and reduced-motion-safe alternatives.
- Added authored foreground/background layering and prop state changes tied to prisoners, checkpoints, terminals, gates, enemies, and the portal.

### Validation

- Expanded the automated suite to 38 tests covering performance controls, VFX pooling, runtime asset optimization, meaningful placement, crate rewards, switch/gate relationships, interpolation, and hot-path rendering safeguards.
- Fixed JSDoc/TypeScript checking issues in the optimized renderer.

## 3.0.0 — Platformer Edition

### Preserved

- Kept all five original campaign level blueprints and their original progression order.
- Kept all 21 original image and audio assets in byte-identical source copies.
- Retained the original orb, prisoner, queen, portal, score, health, double-jump, dash, enemy, spike, audio, particle, and screen systems.

### Added

- Modular game architecture: assets/audio, constants, engine, input, levels, renderer, state, storage, and utilities.
- JavaScript type checking through `// @ts-check` and JSDoc annotations.
- Fixed-step simulation for consistent physics across display refresh rates.
- Acceleration, friction, air control, coyote time, jump buffering, variable jump height, wall slide, and wall jump.
- Checkpoints with protected level state and checkpoint restarts.
- Moving platforms, bounce pads, crumble platforms, and timed laser hazards.
- Chaser, flying, and turret enemy variants with enemy projectiles.
- Shield, speed, health, and score-multiplier power-ups.
- Level select, local save progression, per-level high scores, best times, and three-star ratings.
- Achievement records, lifetime statistics, and a protected progress-reset flow.
- Master volume, mute, reduced motion, high contrast, assist mode, and touch-control settings.
- Keyboard, pointer/touch, standard gamepad, and fullscreen support.
- Responsive menus, focus handling, tab-hidden auto-pause, achievement/power-up notifications, and media fallbacks.
- GitHub Pages workflow, relative Vite base-path handling, README, asset-license record, and verification report.
- Root-level Windows launch and verification helpers to prevent incorrect working-directory errors.
- Automated regression coverage for source integrity, input, saves, level data, and critical engine behavior.

### Fixed

- Malformed package metadata and root-folder packaging problems.
- Score resets between levels and incorrect checkpoint score restoration.
- Dash-kill state disappearing in later levels.
- Final victory attempting to load a nonexistent sixth level.
- Play Again failing to start a fully clean run.
- Held jump/dash keys repeatedly consuming actions.
- Keyboard repeat rapidly toggling pause/debug mode.
- Simultaneous alternate movement keys cancelling incorrectly when one was released.
- Multi-touch actions releasing while a second pointer was still held.
- Duplicate animation loops after repeated starts/restarts.
- Initial spawn/reset inconsistencies and airborne animation regressions.
- Left-facing sprite offset from the collision body.
- Fatal falls being blocked by dash invulnerability or shields.
- Collectibles being awarded after a fatal collision in the same simulation step.
- Checkpoints activating from unrelated platforms with a similar horizontal position.
- Duplicate asset completion events and media-load stalls.
- Unsafe rendering calls when optional media is unavailable.

## 2.0.0 — Stability Repair

- Repaired the original project so it could install, start, progress through all levels, and restart reliably.
- Added the initial regression suite while retaining the original game content.

## 1.0.0 — Original Semester Project

- Initial React/Vite canvas platformer with five levels, collectible and rescue objectives, enemies, portals, UI screens, music, and sound effects.
