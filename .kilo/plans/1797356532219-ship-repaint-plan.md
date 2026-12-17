# Ship Repaint Feature Plan

**Goal**: Add planet-only ship repaint via docking button → new UiDomWindowRepaint dialog (3 colour pickers + preview name/box + picker grid with tooltips + no scrollbar + live ship preview canvas using TargetCamera + temp ship + radius sizing + random/revert/save/cancel). Changes isolated until Save. Uses passive viewed-ship pattern.

**Files to change** (list before any edit):
- `src/core/colour.js` (getPaintableColours)
- `src/ship/dockingContext.js` (hasRepaintAction + repaintRequested flag)
- `src/ship/ship.js` (getColour, setColours + trail update)
- `index.html` (add #repaint-ui div + CSS rules + docking-ui_repaint button + preview canvas + tooltip styles)
- `src/ui/uiDomWindowRepaint.js` (new subclass with preview camera/ship, tooltip titles, no-scroll picker, live draw)
- `src/ui/uiDomWindowDocking.js` (add repaint button + handler that sets flag)
- `src/core/game.js` (instantiate repaint window; detect flag in updateDockingUI path to show/hide)
- `docs/atlas/modules/ship.md` (post-edit update, note passive sub-dialog pattern)

**Pre-edit checks**: `npm run check`

**Risks**:
- Trail sync, Colour list drift, viewed-ship state timing.
- New CSS/HTML must not break existing window layout.

**Ordered tasks**:
1. Colour: add private static #PAINTABLE = null; in getPaintableColours() if null build once by iterating Object.getOwnPropertyNames(Colour), filter key not in ['Allied','Neutral','Hostile','Disabled'] && value instanceof Colour, map to {name, colour}, freeze the array; return the static array every call (no per-call alloc).
2. Ship: add `getColour(component)` returning the static ref directly (no clone), `setColours(c)` (this.colours.cockpit = c.cockpit etc -- reference assign only static immutable Colour instances, never new Colour or .set; then if wings changed update trail).
3. DockingContext: add `hasRepaintAction = target instanceof CelestialBody`, `repaintRequested = false`; recalculateActions sets has*; button click sets requested=true.
4. index.html: add repaint button in #docking-ui; add full #repaint-ui structure (3 previews, 4 buttons, picker container, preview canvas) + CSS for swatches/picker (no overflow/scrollbar), tooltips on swatches/boxes, canvas size.
5. UiDomWindowDocking: add repaintButton, _lastDisplayed, state logic mirroring repairButton; onRepaint sets context.repaintRequested=true.
6. New UiDomWindowRepaint: ctor queries #repaint-ui children + creates TargetCamera + temp previewShip (same ctor as requester, copy visual state); setDockingContext stores ctx + refs (no new Colour); on any colour change or open: set previewShip.colours = current, clear canvas, size camera/zoom by requester.radius like target view, draw previewShip; picker swatches get title=name for tooltip, grid always visible (no scroll); random/revert/save as before.
7. game.js: new UiDomWindowRepaint(document.getElementById('repaint-ui')); extend updateDockingUI (or add parallel updateRepaintUI called from update) to also check if dockingContext?.repaintRequested then repaintWin.setDockingContext(ctx); repaintWin.show(); (flag cleared by dialog close); hide repaintWin if !shouldShow or flag cleared.
8. Run `npm run check`; manual test full flow on planet land (player ship only); verify no mutation on edit, trail updates, viewed other ships unaffected; test camera switch while dialog open.
9. Update ship.md atlas with passive repaintRequested pattern note.

**Validation**: `npm run check` clean; button only on planet; dialog holds only static Colour refs (zero new Colour allocations); tooltips show colour names on swatches and preview boxes; picker grid shows all colours with no scrollbar; preview canvas draws temp ship (same class) sized by radius like target view, updates live on colour change; setDockingContext reads refs from ctx.requester; previews update live but ship unchanged until Save; setColours does reference assign of statics only; getPaintableColours returns the pre-built static frozen array (no alloc/GC); dialog close + viewed-ship change both clear repaintRequested flag; Cancel/Random/Revert work; Save applies + visible after takeoff.

**Open questions**: none.

Plan file: `.kilo/plans/1797356532219-ship-repaint-plan.md`