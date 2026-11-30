# Module: Camera

## Responsibility

Camera, canvas HUD, and the background starfield. This is not the DOM window layer. DOM windows live in `src/ui/`.

## Main files

- `src/camera/camera.js` — main view and the target camera.
- `src/camera/headsUpDisplay.js` — canvas HUD drawn with the camera.
- `src/camera/starField.js` — starfield rendering.
- `src/camera/starFieldWorker.js` and `starFieldWorkerWrapper.js` — worker path when the browser allows it.

## Existing patterns

- `Game` in `src/core/game.js` owns the cameras, HUDs, and starfield. Do not create a second owner.
- Starfield drawing can run on a worker. Keep the main-thread fallback working.
- Canvas state must be saved and restored around HUD or starfield draws.

## Things to avoid

- Allocating vectors or gradients inside the starfield or HUD draw path.
- Mixing DOM window logic into `headsUpDisplay.js`.

## Tests

No automated coverage. Check zoom, the target window, and the starfield in the browser.

## Change guidance

Input that moves or zooms the camera is wired from `src/core/game.js`. Ship-following behaviour depends on the camera target, not on `Ship` drawing itself.
