# AstroNeko: Ninja of the Stars

AstroNeko is a browser-based action platformer built with React, Vite, and the HTML5 Canvas API. Version 4 keeps the original five-level campaign and all original media while rebuilding the hot gameplay path for stable frame pacing. It adds interpolated fixed-step rendering, camera/object culling, optimized runtime sprites, adaptive VFX quality, authored environmental storytelling, meaningful interactive props, expanded screen effects, and the complete platformer/proposal feature set introduced in Version 3.

## Requirements

- Node.js 18 or newer (Node.js 20 LTS recommended)
- npm 9 or newer
- A modern browser with Canvas and ES module support

## Quick start

### Play the finished prebuilt release on Windows

Extract the ZIP and double-click **`PLAY_GAME.bat`**. It uses the included browser-tested `dist/` build and does **not** run `npm install`. Node.js 18 or newer is the only requirement. Your browser opens at `http://localhost:4173/`; close the terminal window to stop the local game server.

### Run the editable source project

Open a terminal **in the folder that directly contains `package.json`**, then run:

```bash
npm install
npm run dev
```

Vite will print a local address, normally `http://localhost:3000/`.

On Windows, **`START_GAME.bat`** performs those development steps automatically. **`VERIFY_GAME.bat`** runs the regression suite and creates a fresh Vite production build.

### Windows PowerShell check

```powershell
Get-ChildItem package.json
npm install
npm run dev
```

If `Get-ChildItem package.json` says the file is missing, move into the inner project folder first. The supplied release archive is packed with `package.json` at its root to avoid that problem.

## Controls

| Action | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Move | `A` / `D` or arrow keys | Left stick | Left/right buttons |
| Jump / double-jump | `W` or Up Arrow | A / D-pad Up | Up button |
| Dash | Space or Shift | B, X, or Right Bumper | Diamond button |
| Pause / resume | `P` or Escape | Menu/Start | `Ⅱ` button, then Resume |
| Restart level | `R` | — | Pause-menu button |
| Mute | `M` | — | Settings button |
| Debug collision view | `F3`, backtick, or `Ctrl+D` | — | — |

The game also supports coyote time, jump buffering, variable jump height, wall sliding, wall jumping, and a mid-air double-jump.

## Mission rules

Every campaign level keeps its original objectives:

1. Collect every energy orb.
2. Rescue every prisoner; the final stage includes the queen.
3. Reach the portal after it activates.

The player loses health from enemies, projectiles, spikes, and active energy gates. Falling into the void is fatal. Defeated levels unlock the next level and save records locally in the browser.

## Major features

### Smooth 60 FPS target and rendering efficiency

- Fixed 60 Hz simulation with interpolation between physics states, eliminating the visible 60 Hz micro-jitter that can occur on higher-refresh displays
- Catch-up-step cap that discards excessive backlog after a stalled tab or long frame instead of creating a continuing “spiral of death”
- Camera culling for platforms, props, enemies, hazards, pickups, projectiles, and particles outside the visible play area
- Optimized gameplay-sized sprite copies; the original high-resolution art remains untouched for editing and archival purposes
- Two compact atlases for environment art and VFX, reducing image switching and decoded texture memory
- Pre-rendered star fields, nebulae, and screen vignettes instead of rebuilding expensive gradients during every frame
- Object-pooled particles with hard budgets, atlas-based glows, and no hot-path shadow-blur/filter work
- Automatic effects quality that scales decorative density and canvas backing resolution when sustained frame rate falls, while logical resolution, physics, controls, objectives, and collision behavior remain identical
- Full effects-quality selector: Auto, Performance, Balanced, and High

### Meaningful world design and feedback

- Every level is divided into named mission zones with a clear route and environmental identity
- Supply crates have explicit loot and can be broken by dash or stomp
- Security terminals permanently disable only their linked energy gates
- Warning signs are placed before spike runs; emitters explain laser origins; turret bases support mounted enemies
- Rescue cells/plinths frame captives, checkpoints have save terminals, and portal machinery surrounds the exit
- Structural supports visually connect elevated platforms instead of leaving them floating without context
- Industrial steam/spark emitters, route beacons, cargo, reactors, conduits, banners, airlocks, and navigation equipment are placed according to each zone’s gameplay role
- Screen-space dash streaks, pickup flashes, damage vignette, low-health pulse, portal wash, shield hexes, impacts, sparks, smoke, dust, rings, and camera shake
- Enemy telegraphing and turret charge feedback make attacks readable before they happen

See [`PERFORMANCE_AND_WORLD_DESIGN.md`](PERFORMANCE_AND_WORLD_DESIGN.md) for the design rules and optimization details.

### Platforming and combat

- Smoother acceleration, air control, friction, and fixed-step physics
- Coyote time and buffered jumps for more forgiving controls
- Variable-height jump, double-jump, wall slide, and wall jump
- Directional dash with cooldown and temporary dash protection
- Enemy defeat by stomp, plus dash attacks where the original campaign permits them
- Moving platforms, bounce pads, unstable platforms, timed energy gates, checkpoints, and projectiles
- Stationary, patrol, chaser, flying, and turret enemy behaviors

### Power-ups

- **Star Shield:** blocks the next non-fatal hit
- **Velocity Core:** temporarily increases movement speed
- **Vitality Core:** restores one health point
- **Starlight Multiplier:** temporarily doubles score rewards

### Progression and replayability

- Five original campaign levels, preserved in their original order
- Level-select screen with unlock progression
- Per-level best score and fastest completion time
- Three-star ratings: completion, target time, and no-damage clear
- Persistent achievements and lifetime statistics
- Checkpoint restarts that preserve protected objectives and score
- Safe progress reset that keeps audio/accessibility settings

### User experience and accessibility

- Start-screen mission and control guide
- Pause, game-over, level-transition, and victory screens
- Responsive HUD with health, objectives, score, time, dash status, checkpoints, and active power-ups
- Master volume slider and mute shortcut
- Reduced-motion, high-contrast, and assist modes
- Responsive touch controls and standard gamepad support
- Fullscreen mode, focus management, automatic pause when the tab is hidden, and media fallbacks

## Project structure

```text
astro-neko/
├── PLAY_GAME.bat            # Runs the included build without npm install
├── game.js                  # Thin browser bootstrap
├── index.html               # Vite entry document
├── src/
│   ├── App.jsx              # React UI and screen structure
│   ├── main.jsx             # React mount point
│   └── game/
│       ├── assets.js        # Image/audio manifests, loading, and audio control
│       ├── constants.js     # Tunable gameplay values and save defaults
│       ├── engine.js        # Simulation, progression, collisions, and coordination
│       ├── input.js         # Keyboard, pointer/touch, and gamepad input
│       ├── levels.js        # Original level blueprints plus additive enhancements
│       ├── performance.js   # Frame monitoring and adaptive decorative quality
│       ├── renderer.js      # Interpolated/culling-aware Canvas renderer and HUD
│       ├── state.js         # Lightweight game-state manager
│       ├── vfx.js           # Pooled world particles and screen feedback
│       ├── storage.js       # Versioned local save data
│       └── utils.js         # Shared helpers
├── styles/style.css         # Main responsive game styling
├── public/assets/           # Runtime media copied by Vite
│   └── runtime/             # Optimized sprites plus environment/VFX atlases
├── assets/                  # Preserved source copy of original media
├── tests/                   # Node regression suite
├── tools/static-server.mjs  # Dependency-free local server for the prebuilt game
├── dist/                    # Included verified static release snapshot
└── .github/workflows/       # GitHub Pages deployment workflow
```

All JavaScript gameplay modules opt into `// @ts-check` and use JSDoc where useful, allowing editors with the TypeScript language service to report type errors without converting the project to TypeScript.

## Commands

```bash
npm run dev       # Start the development server
npm run play:built # Serve the included prebuilt release without Vite
npm test          # Run the regression suite
npm run build     # Create a fresh production build in dist/
npm run preview   # Preview the production build locally
npm run verify    # Run tests, then create a production build
```

The included `dist/` directory is a verified static snapshot of this release. Running `npm run build` replaces it with a fresh optimized Vite build.

The original proposal-to-code mapping is available in [`IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md).

## Deployment

### GitHub Pages

A workflow is included at `.github/workflows/deploy.yml`.

1. Push the project to a GitHub repository whose default branch is `main`.
2. In the repository settings, set Pages deployment to **GitHub Actions**.
3. Push to `main` or manually run the workflow.

The Vite configuration uses relative asset paths by default, so the game can run under a repository subdirectory. A custom base can be supplied during build:

```bash
VITE_BASE_PATH=/repository-name/ npm run build
```

In Windows PowerShell:

```powershell
$env:VITE_BASE_PATH='/repository-name/'
npm run build
```

The generated `dist/` folder can also be uploaded to any static host such as Netlify, Cloudflare Pages, or a conventional web server.

## Save data

Progress is stored locally in the browser under the versioned key `astroneko-save-v2`. It includes settings, level unlocks, records, stars, achievements, and lifetime counters. The game continues with a temporary in-memory save if browser storage is unavailable.

## Testing and validation

The automated suite checks:

- Exact preservation of all five original level blueprints
- Presence and byte equality of all 21 original image/audio assets in both source trees
- Movement/input edge cases, including simultaneous alternate keys and multi-touch release behavior
- Level progression, star ratings, final victory, restart/checkpoint behavior, fatal falls, and update ordering
- Save normalization, high scores, best times, stars, achievements, and protected reset behavior
- UI hooks, modular architecture, and relative production paths
- Interpolated render loop, adaptive quality behavior, particle-pool limits, runtime asset sizing, object placement purpose, crate loot, and terminal-to-gate links

A browser smoke test was also performed against the release UI and simulation flow. At a 1200×700 test viewport, Auto quality held a 60.00 FPS engine median and 60.30 browser animation rate, matching the 60.21 FPS blank-page baseline, with a 0.25 ms median measured render submission time and no console errors. See [`VERIFICATION.md`](VERIFICATION.md) for the release checklist.

## Asset licensing

No third-party license metadata was included with the original project archive. The assets have been preserved rather than replaced. Review [`ASSET_LICENSES.md`](ASSET_LICENSES.md) before any public or commercial distribution.

## Contribution notes

- Keep original campaign coordinates and media intact unless a deliberate level revision is approved.
- Add new mechanics through focused modules rather than expanding the bootstrap file.
- Put tunable values in `constants.js` and level-specific content in `levels.js`.
- Run `npm test` before committing and `npm run verify` before releasing.
- Avoid committing `node_modules`; install dependencies separately on each operating system.

## Release history

See [`CHANGELOG.md`](CHANGELOG.md). Third-party software notices are listed in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
#   a s t r o - n e k o o  
 