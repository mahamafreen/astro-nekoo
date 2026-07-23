# AstroNeko Version 4: Performance and World-Design Notes

## Performance contract

Version 4 targets smooth 60 FPS gameplay on a modern desktop browser without changing game rules when visual quality is reduced. The fixed simulation remains 60 Hz in every quality mode. Automatic quality may reduce decorative particle density, ambient emitters, star count, a small number of screen streaks, and the Canvas backing resolution. The logical viewport remains 1200×700 at every backing scale, so it never changes movement speed, gravity, enemy timing, hazard timing, collision geometry, objectives, score, input, camera coverage, or level progression.

### Frame-pacing safeguards

1. Physics runs at a fixed 1/60-second step.
2. The renderer interpolates between the previous and current physics state.
3. A maximum of five catch-up steps is allowed per animation frame.
4. Excess backlog from a stalled tab or unusually long frame is discarded instead of causing a continuing update spiral.
5. Active gameplay renders on each browser animation callback; static menus are intentionally limited to 30 FPS to avoid wasting CPU/GPU time.
6. The Canvas context requests desynchronized presentation where supported.

### Rendering safeguards

- Auto mode starts at a 0.86 backing scale, promotes to 1.0 only after sustained headroom, and may fall to 0.72 on slow devices. CSS presentation keeps the same layout and aspect ratio.
- World objects are rejected before drawing when outside the camera margin.
- Static gradients and star/nebula layers are cached in off-screen canvases.
- Large original sprites are never decoded for normal gameplay; compact runtime versions are loaded instead.
- Environment and effect art is packed into two atlases.
- The hot path avoids `shadowBlur`, CSS-style canvas filters, and per-object gradient construction.
- VFX particles are pooled and capped; drawing budgets vary by decorative quality.
- Environmental emitters run only near the camera.

## Placement rules

New objects are not placed as arbitrary decoration. Each must serve one of these roles:

- **Teach:** arrows, hints, safe consoles, and beacons introduce a mechanic before it is required.
- **Warn:** hazard signs appear before spike groups; laser emitters show where a gate begins and ends; turrets visibly charge before firing.
- **Control:** security terminals are positioned before their linked gate and permanently disable that gate.
- **Reward:** breakable supply crates contain declared score, health, speed, or shield loot.
- **Explain:** supports connect floating platforms, machinery explains moving/energy sections, prison cells explain rescue locations, and portal housings explain exits.
- **Landmark:** reactors, airlocks, banners, cargo, star maps, and rescue beacons identify level zones and help navigation.
- **Feedback:** state-linked props visually change when a checkpoint activates, prisoner is rescued, terminal is used, enemy dies, or portal becomes available.

Every level is split into three named mission zones. The zone subtitle communicates the immediate objective and the asset theme changes with the mission context: training deck, cargo run, foundry, citadel, and royal vault.

## New visual language

The environment atlas contains 32 reusable sci-fi objects. The VFX atlas contains 16 reusable effects. Combined with pooled particles and screen-space overlays, these support:

- dash trails and slash arcs
- impact sparks and debris
- jump/landing dust
- shield hexes and shield-hit feedback
- pickup rings and color-coded flashes
- damage vignette and low-health pulse
- portal wash and level-transition feedback
- smoke/steam and machinery sparks
- projectile glows and turret charge telegraphs

Reduced-motion mode removes or softens camera shake, large motion streaks, and aggressive screen movement while retaining essential gameplay feedback.
