# Release Verification — AstroNeko 4.0.0

## Automated checks

- **Regression suite:** 38 tests passed, 0 failed.
- **JSDoc/JavaScript type check:** all gameplay modules passed TypeScript `checkJs` validation.
- **Syntax validation:** source modules, the dependency-free static server, and the included static release modules parse successfully.
- **Level integrity:** all five original campaign blueprints and their original objectives remain unchanged.
- **Asset integrity:** all 21 original media files remain present and byte-identical across `assets/` and `public/assets/`.
- **Runtime optimization:** compact gameplay sprites, a 32-object environment atlas, and a 16-effect VFX atlas are present in both runtime asset trees.
- **Placement logic:** tests require explicit prop purposes, three coherent zones per level, real rewards in supply crates, and valid terminal-to-gate links.
- **Performance safeguards:** tests cover interpolation, bounded catch-up, adaptive quality, backing resolution, particle pooling, runtime sprite size, culling-oriented render code, and the absence of hot-path shadow blur.

## Final browser smoke test

The included `dist/` snapshot was served through the dependency-free Node server and exercised in Chromium at a 1200×700 viewport.

| Measurement | Result |
|---|---:|
| Blank-page browser animation baseline | 60.21 FPS |
| AstroNeko browser animation rate | 60.30 FPS |
| Engine smoothed FPS median | 60.00 FPS |
| Browser-rate retention versus baseline | 100.16% |
| Measured render submission median | 0.25 ms |
| Measured render submission maximum | 0.30 ms |
| Dropped simulation backlog | 0 seconds |
| Console errors | 0 |
| Asset-load failures | 0 |

Auto quality settled at **Balanced**, using a 1032×602 Canvas backing store while preserving the full 1200×700 logical game world. Movement, dash, jump, asset loading, VFX/prop rendering, the level state, and player survival were exercised.

The smoke report is stored at `docs/browser-smoke-report.json`, with a gameplay capture at `docs/previews/gameplay-v4-smoke.png`. Real-world frame rate still depends on the browser, GPU/driver, display refresh rate, other open applications, and power-saving settings; Auto quality can reduce visual workload further without changing gameplay.

## Re-run locally

### Play the included build without installing packages

```bash
node tools/static-server.mjs
```

Then open `http://localhost:4173/`. On Windows, double-click `PLAY_GAME.bat`.

### Test and rebuild the editable source

```bash
npm install
npm test
npm run build
npm run preview
```

For a single source-release command:

```bash
npm run verify
```

Manual play-testing is still recommended on the exact browsers, phones, and gamepads intended for use.
