// /src/autopilot/landOnPlanetAutopilot.js

import { Autopilot } from './autopilot.js';
import { Vector2D } from '/src/core/vector2d.js';
import { Ship } from '/src/ship/ship.js';
import { Planet } from '/src/starSystem/celestialBody.js';
import { isValidTarget } from '/src/core/gameObject.js';
import { normaliseAngle } from '/src/core/utils.js';
import { GameManager } from '/src/core/game.js';
import { FlyToTargetAutopilot } from '/src/autopilot/flyToTargetAutopilot.js';
import { DockingContext } from '/src/ship/dockingContext.js';

/**
 * Autopilot that approaches a planet and transitions into the ship's landing sequence.
 * @augments {Autopilot<Planet>}
 */
export class LandOnPlanetAutopilot extends Autopilot {
    /**
     * Creates a new LandOnPlanetAutopilot instance.
     * @param {Ship} ship - The ship to control.
     * @param {Planet} planet - The planet to land on.
     */
    constructor(ship, planet) {
        super(ship, planet);
        /** @type {Vector2D} Distance vector from ship to target planet. */
        this._scratchDistanceToTarget = new Vector2D(0.0, 0.0);
        /** @type {DockingContext|null} The docking context this autopilot owns. */
        this._ownedDockingContext = null;

        if (new.target === LandOnPlanetAutopilot) Object.seal(this);
    }

    /**
     * Starts the landing behaviour after validating the planet target and system membership.
     * It creates a FlyToTargetAutopilot for the approach phase.
     * @returns {void}
     */
    start() {
        super.start();

        if (!(this.target instanceof Planet)) {
            this.error = 'Target is not a planet';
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

        this.subAutopilot = new FlyToTargetAutopilot(this.ship, this.target, this.target.radius, Ship.LANDING_SPEED);
        this.subAutopilot.start();
    }

    /**
     * Updates the approach and landing sequence.
     * Delegates to the approach sub-autopilot, initiates landing when in range,
     * and handles landing completion or unexpected ship states.
     * @param {number} deltaTime - Time elapsed since the last update, in seconds.
     * @param {GameManager} gameManager - The game manager instance for coordinate and entity context.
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
            // Delegate to sub-pilot for approaching the planet
            this.subAutopilot.update(deltaTime, gameManager);
            if (this.subAutopilot.isComplete()) {
                if (this.subAutopilot.error) {
                    this.error = this.subAutopilot.error;
                    this.stop();
                    return;
                }
                this.subAutopilot = null; // Sub-pilot done, proceed to landing check
            }
        } else if (this.ship.state === 'TakingOff') {
            return;

        } else if (this.ship.state === 'Flying') {
            this._scratchDistanceToTarget.set(this.ship.position).subtractInPlace(this.target.position);
            const distanceToPlanetCenter = this._scratchDistanceToTarget.magnitude();

            if (distanceToPlanetCenter <= this.target.radius) {
                if (this.target instanceof Planet && this.ship.canLand(this.target)) {
                    this.ship.initiateLanding(this.target);
                } else {
                    this.ship.velocity.multiplyInPlace(1 - (0.5 * deltaTime));
                    this.ship.position.addInPlace(this._scratchTemp.set(this._scratchDistanceToTarget).multiplyInPlace(-0.5 * deltaTime));
                    this._scratchVelocityError.set(-this.ship.velocity.x, -this.ship.velocity.y);
                    const desiredAngle = Math.atan2(this._scratchVelocityError.x, -this._scratchVelocityError.y);
                    const angleToDesired = normaliseAngle(desiredAngle - this.ship.angle);
                    this.ship.setTargetAngle(this.ship.angle + angleToDesired);
                    this.ship.applyThrust(Math.abs(angleToDesired) < Math.PI / 12.0);
                    this.ship.applyBrakes(false);
                }
            } else {
                this.subAutopilot = new FlyToTargetAutopilot(this.ship, this.target, this.target.radius, Ship.LANDING_SPEED);
                this.subAutopilot.start();
            }
        } else if (this.ship.state === 'Landing') {
            // Wait for landing animation to complete
        } else if (this.ship.state === 'Landed') {
            this.completed = true;
            this.stop();
        } else {
            this.error = `Unexpected ship state during landing: ${this.ship.state}`;
            this.stop();
        }
    }

    /**
     * Stops this landing autopilot and any active approach sub-autopilot.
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