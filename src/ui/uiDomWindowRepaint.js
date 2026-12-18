import { UiDomWindow } from '/src/ui/uiDomWindow.js';
import { Colour } from '/src/core/colour.js';
import { DockingContext } from '/src/ship/dockingContext.js';
import { Camera } from '/src/camera/camera.js';
import { Ship } from '/src/ship/ship.js';
import { StarSystem } from '/src/starSystem/starSystem.js';
import { Vector2D } from '/src/core/vector2d.js';

/**
 * UiDomWindowRepaint manages the repaint dialog for player ships when landed on a planet.
 * Allows selecting from immutable Colour static instances only (no new Colour objects created).
 * @augments UiDomWindow
 */
export class UiDomWindowRepaint extends UiDomWindow {
    /**
     * Creates a new UiDomWindowRepaint instance.
     * @param {HTMLElement} element - The DOM element to manage.
     */
    constructor(element) {
        super(element);

        /** @type {HTMLElement} */
        this.cockpitName = /** @type {HTMLElement} */ (document.getElementById('repaint-ui_cockpit-name'));
        /** @type {HTMLElement} */
        this.cockpitBox = /** @type {HTMLElement} */ (document.getElementById('repaint-ui_cockpit-box'));
        /** @type {HTMLElement} */
        this.wingsName = /** @type {HTMLElement} */ (document.getElementById('repaint-ui_wings-name'));
        /** @type {HTMLElement} */
        this.wingsBox = /** @type {HTMLElement} */ (document.getElementById('repaint-ui_wings-box'));
        /** @type {HTMLElement} */
        this.hullName = /** @type {HTMLElement} */ (document.getElementById('repaint-ui_hull-name'));
        /** @type {HTMLElement} */
        this.hullBox = /** @type {HTMLElement} */ (document.getElementById('repaint-ui_hull-box'));
        /** @type {HTMLElement} */
        this.picker = /** @type {HTMLElement} */ (document.getElementById('repaint-ui_picker'));
        /** @type {HTMLButtonElement} */
        this.randomBtn = /** @type {HTMLButtonElement} */ (document.getElementById('repaint-ui_random'));
        /** @type {HTMLButtonElement} */
        this.revertBtn = /** @type {HTMLButtonElement} */ (document.getElementById('repaint-ui_revert'));
        /** @type {HTMLButtonElement} */
        this.saveBtn = /** @type {HTMLButtonElement} */ (document.getElementById('repaint-ui_save'));
        /** @type {HTMLButtonElement} */
        this.cancelBtn = /** @type {HTMLButtonElement} */ (document.getElementById('repaint-ui_cancel'));
        /** @type {HTMLCanvasElement} */
        this.previewBg = /** @type {HTMLCanvasElement} */ (document.getElementById('repaint-ui_preview-bg'));
        /** @type {HTMLCanvasElement} */
        this.previewFg = /** @type {HTMLCanvasElement} */ (document.getElementById('repaint-ui_preview-fg'));
        /** @type {HTMLCanvasElement} */
        this.previewHud = /** @type {HTMLCanvasElement} */ (document.getElementById('repaint-ui_preview-hud'));
        /** @type {CanvasRenderingContext2D} */
        this.previewCtx = /** @type {CanvasRenderingContext2D} */ (this.previewFg.getContext('2d'));

        if (!this.cockpitName || !this.cockpitBox || !this.wingsName || !this.wingsBox || !this.hullName || !this.hullBox || !this.picker || !this.randomBtn || !this.revertBtn || !this.saveBtn || !this.cancelBtn) {
            throw new TypeError('Missing required element!');
        }

        this.randomBtn.onclick = this.onRandom.bind(this);
        this.revertBtn.onclick = this.onRevert.bind(this);
        this.saveBtn.onclick = this.onSave.bind(this);
        this.cancelBtn.onclick = this.onCancel.bind(this);

        this.cockpitBox.onclick = () => this.showPicker('cockpit');
        this.wingsBox.onclick = () => this.showPicker('wings');
        this.hullBox.onclick = () => this.showPicker('hull');

        /** @type {DockingContext|null} */
        this.dockingContext = null;
        /** @type {{cockpit: Colour|null, wings: Colour|null, hull: Colour|null}} */
        this.originals = { cockpit: null, wings: null, hull: null };
        /** @type {{cockpit: Colour|null, wings: Colour|null, hull: Colour|null}} */
        this.current = { cockpit: null, wings: null, hull: null };
        /** @type {string|null} */
        this.currentPart = null;
        /** @type {StarSystem} */
        this.previewStarSystem = new StarSystem('Repaint-Preview', 'Repaint-Preview', Vector2D.Zero);
        /** @type {Camera} */
        this.previewCamera = new Camera(this.previewBg, this.previewFg, this.previewHud, this.previewHud);
        const w = this.previewFg.width;
        const h = this.previewFg.height;
        this.previewCamera.resize(w, h);
        this.previewCamera.position.set(0, 0);

        /** @type {Ship|null} */
        this.previewShip = null;

        this.buildPicker();

        if (new.target === UiDomWindowRepaint) Object.seal(this);
    }

    /**
     * Sets the docking context and initialises colour refs from the requester ship.
     * @param {DockingContext|null} dockingContext - The docking context.
     * @returns {void}
     */
    setDockingContext(dockingContext) {
        this.dockingContext = dockingContext;
        if (dockingContext && dockingContext.requester) {
            const ship = dockingContext.requester;
            this.originals.cockpit = ship.colours.cockpit;
            this.originals.wings = ship.colours.wings;
            this.originals.hull = ship.colours.hull;
            this.current.cockpit = this.originals.cockpit;
            this.current.wings = this.originals.wings;
            this.current.hull = this.originals.hull;

            const PreviewCtor = ship.constructor;
            this.previewShip = new /** @type {any} */(PreviewCtor)(0, 0, ship.starSystem, ship.faction);
            if (this.previewShip) {
                this.previewShip.state = 'Flying';
                this.previewShip.pilot = null;
                this.previewShip.position.set(0, 0);
                this.previewShip.shipScale = 1.0;
                this.previewShip.stretchFactor = 1.0;
                this.previewShip.angle = 0.0;
            }
            const w = this.previewFg.width;
            const h = this.previewFg.height;
            const size = Math.max(ship.radius * 3, 40);
            this.previewCamera.zoom = Math.min(w, h) / size;

            this.updatePreviews();
        }
        this.picker.style.visibility = 'hidden';
    }

    /**
     * Updates the three preview name+box elements from current refs.
     * @returns {void}
     */
    updatePreviews() {
        this.updatePreview('cockpit', this.cockpitName, this.cockpitBox);
        this.updatePreview('wings', this.wingsName, this.wingsBox);
        this.updatePreview('hull', this.hullName, this.hullBox);
        if (this.previewShip) {
            this.drawPreview();
        }
    }

    /**
     * Updates a single preview.
     * @param {string} part - The colour part key.
     * @param {HTMLElement} nameEl - The name span element.
     * @param {HTMLElement} boxEl - The colour box element.
     * @returns {void}
     */
    updatePreview(part, nameEl, boxEl) {
        const col = /** @type {any} */ (this.current)[part];
        const name = this.getColourName(col);
        nameEl.textContent = name;
        nameEl.title = name;
        boxEl.style.background = col.toRGB();
        boxEl.title = name;
    }

    /**
     * Returns the static name for a Colour ref.
     * @param {Colour} col - The colour instance.
     * @returns {string} The static property name.
     */
    getColourName(col) {
        const list = Colour.getPaintableColours() || [];
        for (const item of list) {
            if (item.colour === col) return item.name;
        }
        return 'Custom';
    }

    /**
     * Populates the picker grid once with swatches from static list.
     * @returns {void}
     */
    buildPicker() {
        const list = Colour.getPaintableColours() || [];
        for (const item of list) {
            const sw = document.createElement('div');
            sw.style.background = item.colour.toRGB();
            sw.title = item.name;
            sw.onclick = () => this.selectColour(item.colour);
            this.picker.appendChild(sw);
        }
    }

    /**
     * Shows the picker for the given part.
     * @param {string} part - The colour part key.
     * @returns {void}
     */
    showPicker(part) {
        this.currentPart = part;
        this.picker.style.visibility = 'visible';
    }

    /**
     * Selects a static colour for the current part and updates preview.
     * @param {Colour} col - The selected static colour.
     * @returns {void}
     */
    selectColour(col) {
        if (this.currentPart) {
            /** @type {any} */ (this.current)[this.currentPart] = col;
            this.updatePreviews();
        }
    }

    /**
     * Applies random colours using ship generators (static refs only).
     * @returns {void}
     */
    onRandom() {
        if (!this.dockingContext || !this.dockingContext.requester) return;
        const ship = this.dockingContext.requester;
        this.current.cockpit = ship.generateRandomWindowColour();
        this.current.wings = ship.generateRandomColor();
        this.current.hull = ship.generateRandomGrey();
        this.updatePreviews();
    }

    /**
     * Reverts current refs to the originals captured on open.
     * @returns {void}
     */
    onRevert() {
        this.current.cockpit = this.originals.cockpit;
        this.current.wings = this.originals.wings;
        this.current.hull = this.originals.hull;
        this.updatePreviews();
    }

    /**
     * Applies current refs to the ship via setColours and clears flag.
     * @returns {void}
     */
    onSave() {
        if (this.dockingContext && this.dockingContext.requester) {
            this.dockingContext.requester.setColours(/** @type {{cockpit: Colour, wings: Colour, hull: Colour}} */(this.current));
        }
        if (this.dockingContext) {
            this.dockingContext.repaintRequested = false;
        }
        this.hide();
    }

    /**
     * Cancels without applying and clears flag.
     * @returns {void}
     */
    onCancel() {
        if (this.dockingContext) {
            this.dockingContext.repaintRequested = false;
        }
        this.hide();
    }

    /**
     * Hides the dialog and ensures the flag is cleared.
     * @returns {void}
     */
    hide() {
        if (this.dockingContext) {
            this.dockingContext.repaintRequested = false;
        }
        super.hide();
    }

    /**
     * Draws the preview ship on the canvas using the current colours and radius-based sizing.
     * @returns {void}
     */
    drawPreview() {
        if (!this.previewShip || !this.previewCamera || !this.previewCtx) return;
        const ship = this.previewShip;
        if (this.current.cockpit) ship.colours.cockpit = this.current.cockpit;
        if (this.current.wings) ship.colours.wings = this.current.wings;
        if (this.current.hull) ship.colours.hull = this.current.hull;
        const ctx = this.previewCtx;
        const w = this.previewFg.width;
        const h = this.previewFg.height;
        ctx.clearRect(0, 0, w, h);
        // const size = Math.max(ship.radius * 3, 40);
        // this.previewCamera.zoom = Math.min(w, h) / size;
        ship.draw(ctx, this.previewCamera);
    }
}
