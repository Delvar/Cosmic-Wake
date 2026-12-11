// /src/autopilot/landOnAsteroidAutopilot.js

import { Autopilot } from '/src/autopilot/autopilot.js';
import { Vector2D } from '/src/core/vector2d.js';
import { Ship } from '/src/ship/ship.js';
import { Asteroid } from '/src/starSystem/asteroidBelt.js';
import { isValidTarget } from '/src/core/gameObject.js';
import { FlyToTargetAutopilot } from '/src/autopilot/flyToTargetAutopilot.js';
import { normaliseAngle } from '/src/core/utils.js';
import { GameManager } from '/src/core/game.js';
import { DockingContext } from '/src/ship/dockingContext.js';

/**
 * Autopilot that approaches an asteroid and transitions the ship into a landing/mining action.
 * It uses a FlyToTargetAutopilot for the approach phase and initiates landing when the ship is ready.
 * @augments {Autopilot<Asteroid>}
 */
export class LandOnAsteroidAutopilot extends Autopilot {
    /**
     * Creates a new LandOnAsteroidAutopilot instance.
     * @param {Ship} ship - The ship to control.
     * @param {Asteroid} asteroid - The asteroid to land on and mine.
     */
    constructor(ship, asteroid) {
        super(ship, asteroid);
        /** @type {Vector2D} Pre-allocated scratch vector for the relative position (delta) between ship and target. */
        this._scratchDeltaPosition = new Vector2D(0.0, 0.0);
        /** @type {DockingContext|null} The docking context this autopilot owns. */
        this._ownedDockingContext = null;

        if (new.target === LandOnAsteroidAutopilot) Object.seal(this);
    }

    /**
     * Starts the asteroid landing behaviour, validating that the assigned target is a valid asteroid in the same system.
     * @override
     * @returns {void}
     */
    start() {
        super.start();

        if (!(this.target instanceof Asteroid)) {
            this.error = 'Target is not an Asteroid';
            this.active = false;
            return;
        }

        if (!this.target) {
            this.error = 'No target';
            this.active = false;
            return;
        }

        if (!isValidTarget(this.ship, this.target)) {
            this.error = 'Target not in same system';
            this.active = false;
            return;
        }

        // Abort early if target already has an active docking context by another ship
        if (this.target.dockingContext && this.target.dockingContext.status === 'active' && this.target.dockingContext.requester !== this.ship) {
            this.error = 'Dock already claimed by another ship';
            this.active = false;
            return;
        }

        this.subAutopilot = new FlyToTargetAutopilot(this.ship, this.target, this.target.radius, Ship.LANDING_SPEED);
        this.subAutopilot.start();
    }

    /**
     * Updates the landing/mining sequence each frame, delegating to the approach sub-autopilot,
     * initiating landing when in range, and recovering if the ship overshoots the asteroid.
     * @param {number} deltaTime - Time elapsed since the last update, in seconds.
     * @param {GameManager} gameManager - The game manager instance for coordinate and entity context.
     * @override
     * @returns {void}
     */
    update(deltaTime, gameManager) {
        if (!this.active) return;
        if (!this.target) {
            throw new TypeError('target is missing');
        }
        if (this.ship.state === 'Flying') {
            if (!this.ship.dockingContext) {
                this.ship.createDockingContext(this.target, 'pending');
                this._ownedDockingContext = this.ship.dockingContext;
            }
            if (this.ship.dockingContext && this.ship.dockingContext !== this._ownedDockingContext) {
                this.error = 'Foreign docking context present; aborting landing';
                this.stop();
                return;
            }
        }
        if (this.subAutopilot && this.subAutopilot.active) {
            // Delegate to sub-pilot for approaching the asteroid
            this.subAutopilot.update(deltaTime, gameManager);
            if (this.subAutopilot.isComplete()) {
                if (this.subAutopilot.error) {
                    this.error = this.subAutopilot.error;
                    this.stop();
                    return;
                }
                this.subAutopilot = null; // Sub-pilot done, proceed to mining check
            }
        } else if (this.ship.state === 'TakingOff') {
            return;
        } else if (this.ship.state === 'Flying') {
            if (this.target.dockingContext && this.target.dockingContext.status === 'active' && this.target.dockingContext.requester !== this.ship) {
                this.error = 'Dock already claimed by another ship';
                this.stop();
                return;
            }
            this._scratchDeltaPosition.set(this.ship.position).subtractInPlace(this.target.position);
            const distanceToAsteroidCenter = this._scratchDeltaPosition.magnitude();

            if (distanceToAsteroidCenter <= this.target.radius) {
                if (this.ship.canLand(this.target)) {
                    if (!this.target.dockingContext) {
                        if (!this.ship.dockingContext) {
                            this.ship.createDockingContext(this.target, 'pending');
                        }
                        this.target.dockingContext = this.ship.dockingContext;
                        if (this.ship.dockingContext != null) {
                            this.ship.dockingContext.status = 'active';
                        }
                    }
                    this.ship.initiateLanding(this.target);
                    return;
                } else {
                    this._scratchVelocityError.set(this.target.velocity).subtractInPlace(this.ship.velocity);
                    const desiredAngle = Math.atan2(this._scratchVelocityError.x, -this._scratchVelocityError.y);
                    const angleToDesired = normaliseAngle(desiredAngle - this.ship.angle);
                    this.ship.setTargetAngle(this.ship.angle + angleToDesired);
                    const velocityErrorMagnitude = this._scratchVelocityError.magnitude();
                    if (velocityErrorMagnitude > 1.0) {
                        this.ship.applyThrust(Math.abs(angleToDesired) < Math.PI / 12.0);
                        this.ship.applyBrakes(false);
                    }
                }
            } else {
                this.subAutopilot = new FlyToTargetAutopilot(
                    this.ship,
                    this.target,
                    this.target.radius,
                    Ship.LANDING_SPEED,
                );
                this.subAutopilot.start();
            }
        } else if (this.ship.state === 'Landing') {
            // Wait for landing animation to complete
        } else if (this.ship.state === 'Landed') {
            this.completed = true;
            this.stop();
        } else {
            this.error = `Unexpected ship state during mining: ${this.ship.state}`;
            this.stop();
        }
    }

    /**
     * Stops the asteroid landing autopilot and any active approach sub-autopilot.
     * @override
     * @returns {void}
     */
    stop() {
        if (this.subAutopilot) this.subAutopilot.stop();
        if (this.ship.dockingContext && this.ship.dockingContext === this._ownedDockingContext) {
            if (!this.completed) {
                this.ship.dockingContext.clearFromShips();
                if (this.ship.state == "Flying" || this.ship.state == "Disabled") {
                    this.ship.dockingContext = null;
                }
            }
            this._ownedDockingContext = null;
        }
        super.stop();
    }
}