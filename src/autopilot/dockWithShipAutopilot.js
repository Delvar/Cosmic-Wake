// /src/autopilot/dockWithShipAutopilot.js

import { Autopilot } from '/src/autopilot/autopilot.js';
import { FlyToTargetAutopilot } from '/src/autopilot/flyToTargetAutopilot.js';
import { Ship } from '/src/ship/ship.js';
import { isValidTarget } from '/src/core/gameObject.js';
import { GameManager } from '/src/core/game.js';
import { DockingContext } from '/src/ship/dockingContext.js';
import { Vector2D } from '/src/core/vector2d.js';

/**
 * Autopilot that flies a ship to a flying target ship and docks with it.
 *
 * State machine:
 *  - Approaching : fly toward the other ship (requester uses a smooth decelerating
 *                  approach; the target ship approaches and, once within 2 * LANDING_SPEED,
 *                  brakes to a standstill).
 *  - Braking     : target ship only - apply brakes until at a standstill, then wait.
 *  - Waiting     : target ship only - hold position until the requester docks.
 *  - Docking     : requester only - landing animation onto the target.
 *  - Docked      : both ships landed; autopilot completes and is removed.
 *
 * Both ships share a single DockingContext owned by the requester.
 * @augments {Autopilot<Ship>}
 */
export class DockWithShipAutopilot extends Autopilot {
    /**
     * Creates a new DockWithShipAutopilot instance.
     * @param {Ship} ship - The ship to control.
     * @param {Ship} target - The flying target ship to dock with.
     * @param {DockingContext} context - The shared docking context.
     */
    constructor(ship, target, context) {
        super(ship, target);
        /** @type {FlyToTargetAutopilot|null} Sub-autopilot for the approach phase. */
        this.subAutopilot = null;
        /** @type {boolean} Whether this ship is the requester/owner of the shared docking context. */
        this._isRequester = (context.requester === this.ship);
        /** @type {DockingContext} The docking context this autopilot owns. */
        this._ownedDockingContext = context;

        /** @type {number} How close to get before switching state from Approaching. */
        this.arrivalDistance = Ship.LANDING_SPEED * 5.0;
        /** @type {number} How fast do we want to be on Arrival. */
        this.arrivalSpeed = Ship.LANDING_SPEED;

        this.state = 'Approaching';
        this.stateHandlers = {
            'Approaching': this.updateApproaching.bind(this),
            'Braking': this.updateBraking.bind(this),
            'Waiting': this.updateWaiting.bind(this),
            'Docking': this.updateDocking.bind(this),
            'Docked': this.updateDocked.bind(this),
        };

        /** @type {Vector2D} Pre-allocated scratch vector for the relative position (delta) between ship and target. */
        this._scratchDeltaPosition = new Vector2D(0.0, 0.0);

        if (new.target === DockWithShipAutopilot) Object.seal(this);
    }

    /**
     * Starts the docking behaviour, validating the target ship and beginning the approach phase.
     * @returns {void}
     */
    start() {
        super.start();

        if (!this.target) {
            this.error = 'No target';
            this.active = false;
            return;
        }
        if (!(this.target instanceof Ship)) {
            this.error = 'Target is not a ship';
            this.active = false;
            return;
        }
        if (!isValidTarget(this.ship, this.target)) {
            this.error = 'Target not in same system';
            this.active = false;
            return;
        }
        if (this.target.state !== 'Flying') {
            this.error = 'Target ship is not flying';
            this.active = false;
            return;
        }
        if (this.ship.state !== 'Flying') {
            this.error = 'Ship is not flying';
            this.active = false;
            return;
        }
        // Reject if either ship already has an active docking context that is not shared
        if (this.ship.dockingContext && this.ship.dockingContext.status === 'active') {
            this.error = 'Ship is already docked';
            this.active = false;
            return;
        }
        if (this.target.dockingContext && this.target.dockingContext.status === 'active' &&
            this.target.dockingContext !== this.ship.dockingContext) {
            this.error = 'Target is already docked';
            this.active = false;
            return;
        }


        this._isRequester = (this._ownedDockingContext && this._ownedDockingContext.requester === this.ship);

        // Requester docks onto the target (arrival at target radius); the target ship
        this.arrivalDistance = this._isRequester ? (Ship.LANDING_SPEED * 2.0) : (this.ship.maxVelocity * 2.0);
        this.arrivalSpeed = this._isRequester ? Ship.LANDING_SPEED : 0.0;

        // Initialise sub-autopilot to approach the target ship
        this.subAutopilot = new FlyToTargetAutopilot(this.ship, this.target, this.arrivalDistance, this.arrivalSpeed);
        this.subAutopilot.start();
        this.state = 'Approaching';
    }
    /**
     * Updates the autopilot, executing the current state's handler.
     * @param {number} deltaTime - Time elapsed in seconds.
     * @param {GameManager} gameManager - The game manager instance for context.
     * @throws {Error} If the current state is invalid.
     */
    update(deltaTime, gameManager) {
        if (!this.active) return;
        if (!this.target || this.target.isDespawned() || !(this.target instanceof Ship) || this.target.state === 'Exploding' || this.target.state === 'Disabled') {
            this.error = 'Target ship is no longer valid';
            this.stop();
            return;
        }
        // Is the other ship still docking with us?
        if ((this.target.dockingContext !== this._ownedDockingContext) &&
            (this.target.pendingDockingContext !== this._ownedDockingContext)) {
            this.error = 'Target ship is no longer docking - no matching DockingContext';
            this.stop();
            return;
        }
        // Promote the pendingDockingContext if we can
        if (this.ship.state === 'Flying' && this.ship.dockingContext !== this._ownedDockingContext) {
            this.ship.dockingContext = this._ownedDockingContext;
            this.ship.pendingDockingContext = null;
        }
        // Check if we are too far away, switch to approaching.
        if (this.state !== 'Approaching') {
            const distanceSquared = this.ship.position.distanceSquaredTo(this.target.position);
            // We are too far away, get a bit closer.
            if (distanceSquared > this.arrivalDistance * this.arrivalDistance * 2.0) {
                // Initialise sub-autopilot to approach the target ship
                this.subAutopilot = new FlyToTargetAutopilot(this.ship, this.target, this.arrivalDistance, this.arrivalSpeed);
                this.subAutopilot.start();
                this.state = 'Approaching';
            }
        }
        super.update(deltaTime, gameManager);
    }

    /**
     * Approaching state: fly toward the other ship using the sub-autopilot.
     * @param {number} deltaTime - Time elapsed since the last update, in seconds.
     * @param {GameManager} gameManager - The game manager instance for coordinate and entity context.
     * @returns {void}
     */
    updateApproaching(deltaTime, gameManager) {
        if (!this.target) {
            this.error = 'Target ship is no longer valid';
            this.stop();
            return;
        }
        if (this.subAutopilot && this.subAutopilot.active) {
            this.subAutopilot.update(deltaTime, gameManager);
            if (this.subAutopilot.isComplete()) {
                if (this.subAutopilot.error) {
                    this.error = this.subAutopilot.error;
                    this.stop();
                    return;
                }
                this.subAutopilot = null;
            }
        } else {
            // We must have arrived within breaking or docking distance.
            this.state = 'Braking';
            return;
        }
    }

    /**
     * Braking state: brake to a complete stop, then wait.
     * @param {number} _deltaTime - Time elapsed since the last update, in seconds.
     * @param {GameManager} _gameManager - The game manager instance for coordinate and entity context.
     * @returns {void}
     */
    updateBraking(_deltaTime, _gameManager) {
        const targetVelocityMagnitude = this._ownedDockingContext.target.velocity.squareMagnitude();

        //The target breaks to stop, the requester waits.
        if (targetVelocityMagnitude > 0.0) {
            this.ship.applyThrust(false);
            this.ship.applyBrakes(true);
            return;
        }

        if (this._isRequester) {
            //Requester needs to move closer and dock.
            this.state = 'Docking';
            return;
        } else {
            //Target is stopped and needs to wait
            this.state = 'Waiting';
            return;
        }
    }

    /**
     * Waiting state (target ship only): hold position until the requester docks.
     * @param {number} _deltaTime - Time elapsed since the last update, in seconds.
     * @param {GameManager} _gameManager - The game manager instance for coordinate and entity context.
     * @returns {void}
     */
    updateWaiting(_deltaTime, _gameManager) {
        this.ship.applyThrust(false);
        this.ship.applyBrakes(true);

        if (this.ship.dockingContext && this.ship.dockingContext.status === 'active') {
            this.state = 'Docked';
        }
        return;
    }

    /**
     * Docking state: landing animation onto the target.
     * @param {number} _deltaTime - Time elapsed since the last update, in seconds.
     * @param {GameManager} _gameManager - The game manager instance for coordinate and entity context.
     * @returns {void}
     */
    updateDocking(_deltaTime, _gameManager) {
        if (!this.target) {
            this.error = 'Target ship is no longer valid';
            this.stop();
            return;
        }

        if (this.ship.state === 'Flying') {
            if (this.ship.canDock(this.target) && this.ship.dockingContext?.status !== 'active') {
                this.initiateDocking();
            }
            // Ensure we are at a stop while docking.
            if (!this._isRequester) {
                this.ship.applyThrust(false);
                this.ship.applyBrakes(true);
            }
        } else if (this.ship.state === 'Landing') {
            // Wait for the landing animation to complete
            return;
        } else if (this.ship.state === 'Landed') {
            this.state = 'Docked';
            return;
        } else {
            this.error = `Unexpected ship state during docking: ${this.ship.state}`;
            this.stop();
        }
    }

    /**
     * Docked state: mark complete and stop so the autopilot is removed.
     * @param {number} _deltaTime - Time elapsed since the last update, in seconds.
     * @param {GameManager} _gameManager - The game manager instance for coordinate and entity context.
     * @returns {void}
     */
    updateDocked(_deltaTime, _gameManager) {
        if (this.ship.state === 'Landed') {
            this.completed = true;
            this.stop();
        } else {
            this.error = `Unexpected ship state while docked: ${this.ship.state}`;
            this.stop();
        }
    }

    /**
     * Activates the shared docking context and, for the requester, sets up the landing
     * animation onto the target. Called when the approach sub-autopilot completes.
     * @returns {void}
     * @private
     */
    initiateDocking() {
        if (!this.target) {
            throw new Error('this.target not set!');
        }
        this.ship.initiateDocking(this.target);
    }

    /**
     * Stops the docking autopilot and any active approach sub-autopilot.
     * Only the requester owns and disposes the shared docking context.
     * @returns {void}
     */
    stop() {
        if (this.subAutopilot) {
            this.subAutopilot.stop();
            this.subAutopilot = null;
        }
        // Recover: if stuck landed with a docking context, trigger undock before clearing
        if (!this.completed && this.ship.dockingContext && this.ship.state === 'Landed') {
            this.ship.dockingContext.takeOff();
        }
        // Remove docking context from the ships and if we are flying or disabled also remove
        if (!this.completed && this._ownedDockingContext) {
            this._ownedDockingContext.clearFromShips();
            if (this.ship.state === 'Flying' || this.ship.state === 'Disabled') {
                this.ship.dockingContext = null;
            }
        }
        this.ship.applyThrust(false);
        this.ship.applyBrakes(false);
        super.stop();
    }
}
