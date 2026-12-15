// /src/pilot/pilot.js

import { Ship } from '/src/ship/ship.js';
import { Autopilot } from '/src/autopilot/autopilot.js';
import { GameManager } from '/src/core/game.js';

/**
 * Base class for AI and player pilots, providing a common interface for ship control.
 * @abstract
 */
export class Pilot {
    /**
     * Creates a new Pilot instance.
     * @param {Ship} ship - The ship this pilot controls.
     */
    constructor(ship) {
        /** @type {Ship} The ship controlled by this pilot. */
        this.ship = ship;
        /** @type {{transferToShip: Function} & Autopilot<any>|null} The active autopilot controlling ship navigation (e.g., FlyToTargetAutopilot). */
        this.autopilot = null;

        /**
         * Seals this instance if directly instantiated (`new Shield()`),
         * but skips for subclasses. Prevents adding/deleting properties.
         */
        if (new.target === Pilot) Object.seal(this);
    }

    /**
     * Logs a message to the console if debug mode is enabled.
     * If a callback is passed, it is executed only when debug is true, so the console frame
     * is attributed to the caller location.
     * @param {Function} callback - Callback function
     * @returns {void}
     */
    debugLog(callback) {
        if (this.ship) {
            this.ship.debugLog(callback);
        }
    }

    /**
     * Updates the pilot's behavior based on the current game state.
     * @param {number} _deltaTime - Time elapsed since the last update in seconds.
     * @param {GameManager} _gameManager - The game manager instance providing input and context.
     * @throws {Error} Must be implemented by subclasses.
     */
    update(_deltaTime, _gameManager) {
        throw new Error("update() must be implemented by subclass");
    }

    /**
     * Returns the current status of the player pilot for HUD display.
     * @returns {string} A descriptive status string.
     */
    getStatus() {
        if (this.autopilot?.active) {
            return this.autopilot.getStatus();
        }
        return 'Unknown';
    }

    /**
     * Transfers this pilot (and its job/autopilot tree) to a new ship.
     * Updates the ship reference on the pilot, job, and all autopilots.
     * @param {Ship} newShip - The ship this pilot is now controlling.
     * @returns {void}
     */
    transferToShip(newShip) {
        if (this.ship === newShip) return;
        this.ship = newShip;
        const ap = /** @type {any} */ (this.autopilot);
        if (ap) {
            ap.transferToShip(newShip);
        }
    }

    /**
     * Sets a new autopilot, stopping and cleaning up the current one.
     * @param {Autopilot<any>|null} newAutopilot - The new autopilot to set, or null to clear.
     * @returns {void}
     */
    setAutopilot(newAutopilot = null) {
        this.debugLog(() => console.log(`${this.constructor.name}: setAutopilot ${this.ship.name}: ${this.autopilot?.constructor?.name} >> ${newAutopilot?.constructor?.name}`));
        if (this.autopilot) {
            this.autopilot.stop();
            this.autopilot = null;
        }
        this.autopilot = newAutopilot;
        if (this.autopilot) {
            this.autopilot.start();
        }
    }

    /**
     * Called when another ship requests to dock with this ship. Default: no-op.
     * @param {Ship} _requester - The ship requesting docking.
     * @param {any} _context - The shared docking context.
     * @returns {boolean} True if the request was accepted.
     */
    requestDocking(_requester, _context) { return false; }

    /**
     * Called when a docking request/context is aborted. Default: no-op.
     * @returns {void}
     */
    abortDocking() { }
}