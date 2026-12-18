// /src/pilot/aiPilot.js

import { Pilot } from '/src/pilot/pilot.js';
import { Ship, isValidAttackTarget } from '/src/ship/ship.js';
import { Vector2D } from '/src/core/vector2d.js';
import { Autopilot } from '/src/autopilot/autopilot.js';
import { FleeAutopilot } from '/src/autopilot/fleeAutopilot.js';
import { LandOnPlanetDespawnAutopilot } from '/src/autopilot/landOnPlanetDespawnAutopilot.js';
import { DockWithShipAutopilot } from '/src/autopilot/dockWithShipAutopilot.js';
import { AvoidAutopilot } from '/src/autopilot/avoidAutopilot.js';
import { AttackAutopilot } from '/src/autopilot/attackAutopilot.js';
import { CargoCollectorAutopilot } from '/src/autopilot/cargoCollectorAutopilot.js';
import { Job } from '/src/job/job.js';
import { GameManager } from '/src/core/game.js';
import { FactionRelationship } from '/src/core/faction.js';

/**
 * Base AI pilot with common states and reaction handling.
 * @augments Pilot
 */
export class AiPilot extends Pilot {
    /**
     * Creates a new AiPilot instance.
     * @param {Ship} ship - The ship to control.
     * @param {boolean} attackDisabledShips - Whether to attack ships that are disabled.
     */
    constructor(ship, attackDisabledShips = false) {
        super(ship);
        /** @type {Job|null} The job instance controlling high-level behavior (e.g., WandererJob). */
        this._job = null;
        /** @type {boolean} Whether to attack ships that are disabled. */
        this.attackDisabledShips = attackDisabledShips;
        /** @type {string} The current state ('Job', 'Flee', 'Avoid', 'Attack'). */
        this.state = 'Disabled';
        /** @type {{[key: string]: Function}} Map of state names to handler methods. */
        this.stateHandlers = {
            'Disabled': this.updateDisabled.bind(this),
            'Job': this.updateJob.bind(this),
            'Flee': this.updateFlee.bind(this),
            'Avoid': this.updateAvoid.bind(this),
            'Attack': this.updateAttack.bind(this),
            'Collecting': this.updateCollecting.bind(this),
            'Despawning': this.updateDespawning.bind(this),
            'Docking': this.updateDocking.bind(this)
        };
        /** @type {number} Time (seconds) the ship has been safe from threats. */
        this.safeTime = 0.0;
        /** @type {Vector2D} Temporary vector for distance calculations. */
        this._scratchDistance = new Vector2D();

        //this._creationStack = new Error().stack || 'Stack capture failed';
        if (new.target === AiPilot) Object.seal(this);
    }


    /**
     * Called when we detect a pilot without a job.
     * Throws a descriptive error including the original creation stack.
     */
    // _throwNoJobError() {
    //     let msg = `Pilot on ship "${this.ship?.name || 'unnamed'}" has no job.`;

    //     if (this._creationStack) {
    //         msg += `\n\nPilot was created here:\n${this._creationStack}`;
    //     } else {
    //         msg += `\n\nCreation stack not captured (production build).`;
    //     }

    //     throw new Error(msg);
    // }

    /**
     * Current `Job` assigned to this pilot.
     * @returns {Job|null} The active job, or null if none has been assigned.
     */
    get job() {
        return this._job;
    }

    /**
     * Sets the current `Job` for this pilot.
     * @param {Job} value - The job to assign.
     * @returns {void}
     */
    set job(value) {
        if (value === null) {
            // Trap the exact bug you reported
            const error = new Error(
                'Pilot.job cannot be set to null.\n' +
                'This is a bug in job state machine, autopilot, or despawn logic.\n' +
                'Full stack trace:'
            );
            console.error(error.stack);   // visible even if caught higher up
            throw error;
        }
        this._job = value;
    }

    /**
     * Sets the job for this pilot.
     * @param {Job} job - The new job to set.
     * @returns {void}
     */
    setJob(job) {
        job.pilot = this;
        this.job = job;
        if (this.state == 'Disabled') {
            this.state = 'Job';
        }
    }

    /**
     * Logs a message to the console if debug mode is enabled.
     * If a callback is passed, it is executed only when debug is true, so the console frame
     * is attributed to the caller location.
     * @param {Function} callback - Callback executed when debug logging is enabled.
     * @returns {void}
     */
    debugLog(callback) {
        this.ship.debugLog(callback);
    }

    /**
     * Updates the AI pilot's behavior based on the current state.
     * @param {number} deltaTime - Time elapsed since last update (seconds).
     * @param {GameManager} gameManager - The game manager instance for context.
     * @returns {void}
     */
    update(deltaTime, gameManager) {
        // Skip if ship is in animation or non-functional states
        if (this.ship.state === 'Landing' || this.ship.state === 'TakingOff' ||
            this.ship.state === 'JumpingOut' || this.ship.state === 'JumpingIn' ||
            this.ship.state === 'Disabled' || this.ship.state === 'Exploding') {
            return;
        }

        if (this.isSafe()) {
            this.safeTime += deltaTime;
        } else {
            this.safeTime = 0.0;
        }

        // Run state handler
        const handler = this.stateHandlers[this.state];
        if (handler) {
            handler(deltaTime, gameManager);
        }
    }

    /**
     * Handles the 'Disabled' state, we do nothing!
     * @param {number} _deltaTime - Time elapsed since last update (seconds).
     * @param {GameManager} _gameManager - The game manager instance for context.
     * @returns {void}
     */
    updateDisabled(_deltaTime, _gameManager) {
        //this._throwNoJobError();
        console.warn(`${this.constructor.name}: Update while Disabled!`);
        return;
    }

    /**
     * Handles the 'Job' state, running the job and checking reactions.
     * @param {number} deltaTime - Time elapsed since last update (seconds).
     * @param {GameManager} gameManager - The game manager instance for context.
     * @returns {void}
     */
    updateJob(deltaTime, gameManager) {
        if (!this.job) {
            throw new TypeError(`${this.constructor.name}: In job state but no job set`);
        }

        if (this.job.state === 'Failed') {
            this.debugLog(() => console.log(`${this.constructor.name}: Job failed, transitioning to Despawning`));
            this.changeState('Despawning', new LandOnPlanetDespawnAutopilot(this.ship));
            return;
        }

        // Execute active autopilot
        if (this.autopilot && !this.autopilot.isComplete()) {
            this.autopilot.update(deltaTime, gameManager);
        }

        // Run job to set next autopilot
        if (this.ship.state === 'Landed' || this.ship.state === 'Flying') {
            this.job.update(deltaTime, gameManager);
        }

        if (this.ship.state === 'Landed' &&
            this.ship.dockingContext &&
            this.ship.dockingContext.hasRepairAction &&
            this.ship.hullIntegrity !== this.ship.maxHull) {
            if (this.ship.dockingContext.hasRepairAction && this.ship.hullIntegrity != this.ship.maxHull) {
                this.debugLog(() => console.log(`${this.constructor.name}: auto-repairing hull via dockingContext`));
                this.ship.dockingContext.repairHull();
            }
        }

        // If autopilot is complete null it, this ensures Job gets to see the complete autopilot first
        if (this.autopilot) {
            if (this.autopilot.error) {
                this.debugLog(() => console.log(`${this.constructor.name}: autopilot ${this.autopilot?.constructor.name} has an error: ${this.autopilot?.error}`));
            }
            if (this.autopilot.isComplete()) {
                this.debugLog(() => console.log(`${this.constructor.name}: ${this.autopilot?.constructor.name} is complete, setting to null`));
                this.setAutopilot(null);
            }
        }
    }

    /**
     * Handles the 'Avoid' state, managing avoidance behavior and reactions.
     * @param {number} deltaTime - Time elapsed since last update (seconds).
     * @param {GameManager} gameManager - The game manager instance for context.
     * @returns {void}
     */
    updateAvoid(deltaTime, gameManager) {
        // Select a target from hostiles
        const target = this.ship.hostiles.find(s => this.ship.getRelationship(s) === FactionRelationship.Hostile && isValidAttackTarget(this.ship, s, this.attackDisabledShips));
        if (!target || this.safeTime > 5.0) {
            this.ship.target = null;
            this.changeState('Job');
            return;
        }

        // Ensure correct autopilot
        if (!(this.autopilot instanceof AvoidAutopilot) && this.ship.state === 'Flying') {
            this.debugLog(() => console.log(`${this.constructor.name}: Avoid: Incorrect autopilot, setting AvoidAutopilot`));
            this.changeState('Avoid', new AvoidAutopilot(this.ship, target));
        }

        // Execute autopilot
        if (this.autopilot && !this.autopilot.isComplete()) {
            this.autopilot.update(deltaTime, gameManager);
            if (this.autopilot.isComplete()) {
                this.ship.target = null;
                this.changeState('Job');
            }
        }
    }

    /**
     * Handles the 'Flee' state, managing flee behavior and reactions.
     * @param {number} deltaTime - Time elapsed since last update (seconds).
     * @param {GameManager} gameManager - The game manager instance for context.
     * @returns {void}
     */
    updateFlee(deltaTime, gameManager) {
        // Select a target from hostiles
        const target = this.ship.hostiles.find(s => this.ship.getRelationship(s) === FactionRelationship.Hostile && isValidAttackTarget(this.ship, s, this.attackDisabledShips));
        if (!target || this.safeTime > 5.0) {
            this.ship.target = null;
            this.changeState('Job');
            return;
        }

        // Ensure correct autopilot
        if (!(this.autopilot instanceof FleeAutopilot) && this.ship.state === 'Flying') {
            this.debugLog(() => console.log(`${this.constructor.name}: Flee: Setting FleeAutopilot`));
            this.setAutopilot(new FleeAutopilot(this.ship, target));
        }

        // Execute autopilot
        if (this.autopilot && !this.autopilot.isComplete()) {
            this.autopilot.update(deltaTime, gameManager);
            if (this.autopilot.isComplete()) {
                this.ship.target = null;
                this.changeState('Job');
            }
        }
    }

    /**
     * Handles the 'Attack' state, managing attack behavior.
     * @param {number} deltaTime - Time elapsed in seconds.
     * @param {GameManager} gameManager - The game manager instance for context.
     * @returns {void}
     */
    updateAttack(deltaTime, gameManager) {
        if (this.ship.state !== 'Flying') {
            this.debugLog(() => console.log(`${this.constructor.name}: Not Flying (${this.ship.state}), reverting to Job`));
            this.changeState('Job');
            return;
        }

        if (this.autopilot && this.autopilot.active && this.autopilot instanceof AttackAutopilot && !this.autopilot?.error) {
            this.autopilot.update(deltaTime, gameManager);
        } else {
            // Log error if present
            if (this.autopilot && this.autopilot.error) {
                this.debugLog(() => console.log(`${this.constructor.name}: AttackAutopilot error: ${this.autopilot?.error}`));
            }

            // Select a target from hostiles
            const target = this.ship.hostiles.find(s => this.ship.getRelationship(s) === FactionRelationship.Hostile && isValidAttackTarget(this.ship, s, this.attackDisabledShips));
            if (!target) {
                this.debugLog(() => console.log(`${this.constructor.name}: No valid hostile target, reverting to Job`));
                this.ship.target = null;
                this.changeState('Job');
                return;
            }

            this.debugLog(() => console.log(`${this.constructor.name}: Setting AttackAutopilot for target ${target.name}`));
            this.ship.target = target; // Set for turret firing
            this.setAutopilot(new AttackAutopilot(this.ship, target, true));
        }
    }

    /**
     * Handles the 'Collecting' state, collecting cargo using CargoCollectorAutopilot.
     * @param {number} deltaTime - Time elapsed in seconds.
     * @param {GameManager} gameManager - The game manager instance for context.
     * @returns {void}
     */
    updateCollecting(deltaTime, gameManager) {
        // Use CargoCollectorAutopilot
        if (!this.autopilot || !(this.autopilot instanceof CargoCollectorAutopilot)) {
            this.setAutopilot(new CargoCollectorAutopilot(this.ship));
        }

        // Did the autopilot complete? Either no cargo room left or no cargo containers available.
        if (this.autopilot && this.autopilot.isComplete()) {
            this.debugLog(() => console.log(`${this.constructor.name}: Collecting complete, back to Job`));
            this.ship.target = null;
            this.changeState('Job');
            return;
        }

        if (this.ship.state !== 'Flying') {
            this.debugLog(() => console.log(`${this.constructor.name}: Not Flying (${this.ship.state}), reverting to Job`));
            this.changeState('Job');
            return;
        }

        if (this.autopilot && this.autopilot.active) {
            this.autopilot.update(deltaTime, gameManager);
        }
    }

    /**
     * Handles the 'Despawning' state, landing on the closest planet and despawning.
     * @param {number} deltaTime - Time elapsed in seconds.
     * @param {GameManager} gameManager - The game manager instance for context.
     * @returns {void}
     */
    updateDespawning(deltaTime, gameManager) {
        if (!(this.autopilot instanceof LandOnPlanetDespawnAutopilot)) {
            this.setAutopilot(new LandOnPlanetDespawnAutopilot(this.ship));
        }
        if (this.autopilot && !this.autopilot.isComplete()) {
            this.autopilot.update(deltaTime, gameManager);
            if (this.autopilot.isComplete()) {
                this.setAutopilot(null);
            }
        }
        if (this.autopilot?.error) {
            this.debugLog(() => console.log(`${this.constructor.name}: Despawn failed: ${this.autopilot?.error}`));
            this.ship.despawn();
            this.setAutopilot(null);
        }
    }

    /**
     * Handles the 'Docking' state, keeping the ship docked with another ship until the
     * shared DockingContext is cleared (undock). While in this state the job is paused so
     * it cannot clobber the docking autopilot.
     * @param {number} deltaTime - Time elapsed since last update (seconds).
     * @param {GameManager} gameManager - The game manager instance for context.
     * @returns {void}
     */
    updateDocking(deltaTime, gameManager) {
        const dockingContext = this.ship.dockingContext;
        // Undocked: docking context cleared, return to normal job behaviour
        if (!dockingContext) {
            this.changeState('Job');
            return;
        }

        if (this.ship.state === 'Landed') {
            if (this.ship !== dockingContext.requester) {
                // Docked: hold until the context is cleared by an undock
                return;
            } else if (dockingContext.hasCaptureAction) {
                dockingContext.capture();
            } else {
                dockingContext.undock();
            }
            return;
        }
        // Run the docking autopilot while approaching the other ship
        if (this.autopilot && !this.autopilot.isComplete()) {
            this.autopilot.update(deltaTime, gameManager);
            return;
        }
        // Autopilot finished or failed before docking: return to job
        if (this.autopilot) {
            if (this.autopilot.error) {
                this.debugLog(() => console.log(`${this.constructor.name}: docking autopilot error: ${this.autopilot?.error}`));
            }
            this.setAutopilot(null);
        }
        this.changeState('Job');
    }

    /**
     * Transfers this pilot (and its job/autopilot tree) to a new ship.
     * Updates the ship reference on the pilot, job, and all autopilots.
     * @param {Ship} newShip - The ship this pilot is now controlling.
     * @returns {void}
     */
    transferToShip(newShip) {
        if (this.ship === newShip) return;
        if (this.job) {
            this.job.transferToShip(newShip);
        }
        super.transferToShip(newShip);
    }

    /**
     * Accepts a docking request from another ship: enter Docking state and start
     * the mutual-dock autopilot using the shared context.
     * @param {Ship} requester - The ship requesting docking.
     * @param {any} _context - The shared docking context.
     * @returns {boolean} True if the request was accepted.
     */
    requestDocking(requester, _context) {
        if (!this.ship || this.ship.state !== 'Flying') return false;
        if (this.ship.getRelationship(requester) !== FactionRelationship.Allied) return false;
        this.changeState('Docking', new DockWithShipAutopilot(this.ship, requester, _context));
        return true;
    }

    /**
     * Notified when a docking request/context is aborted.
     * @returns {void}
     */
    abortDocking() {
        if (this.state === 'Docking') {
            this.setAutopilot(null);
            this.changeState('Job');
        }
    }
    /**
     * @returns {boolean} True if safe.
     */
    isSafe() {
        if (this.ship.state === 'Landed') return true;
        for (const hostile of this.ship.hostiles) {
            if (!isValidAttackTarget(this.ship, hostile, false)) continue;
            const distanceSq = this.ship.position.distanceSquaredTo(hostile.position);
            const threatSpeed = hostile.maxVelocity * 5.0; // Safe distance is 5 seconds away
            if (distanceSq <= threatSpeed * threatSpeed) {
                return false;
            }
        }
        return true;
    }

    /**
     * Notified when the ship takes damage.
     * @param {number} _damage - Amount of damage received.
     * @param {Ship} _source - Ship causing damage.
     * @returns {void}
     */
    onDamage(_damage, _source) {

    }

    /**
     * Changes state and autopilot, handling cleanup.
     * @param {string} newState - The new state ('Job', 'Flee', 'Avoid', 'Attack', 'Collecting', 'Despawning').
     * @param {Autopilot<any>|null} newAutopilot - The new autopilot, if any.
     * @returns {void}
     */
    changeState(newState, newAutopilot = null) {
        this.debugLog(() => console.log(`${this.constructor.name}: changeState(${newState}, ${newAutopilot?.constructor.name}) : this.state ${this.state}`));
        if (this.state === newState) return;
        // Pause job only when leaving Job state
        if (this.state === 'Job' && this.job) {
            this.job.pause();
        }

        // Resume the job when entering Job state
        if (newState === 'Job') {
            if (!this.job) {
                this.debugLog(() => console.warn(`${this.constructor.name}: changeState('Job') without job, routing to Despawning`));
                this.changeState('Despawning', new LandOnPlanetDespawnAutopilot(this.ship));
                return;
            }
            this.job.resume();
        } else {
            // Set the new Autopilot if not in a Job
            this.setAutopilot(newAutopilot);
        }

        // Set new state
        this.state = newState;
        this.debugLog(() => console.log(`${this.constructor.name}: State changed to ${newState}`));
    }

    /**
     * Returns the action name by processing the class name, removing 'Pilot' and adding spaces before capital letters.
     * @returns {string} The action name.
     */
    getActionName() {
        const className = this.constructor.name;
        if (className.endsWith('Pilot')) {
            const baseName = className.slice(0.0, -5.0); // Remove 'Pilot'
            // Insert space before each capital letter (except first) and trim
            return baseName.replace(/([A-Z])/g, ' $1').trim();
        }
        return className; // Fallback if no 'Pilot' suffix
    }

    /**
     * Returns the current status of the pilot for HUD display.
     * @returns {string} A descriptive status string.
     */
    getStatus() {
        if (this.state === 'Job') {
            if (this.autopilot?.active) {
                return `${this.getActionName()}: ${this.job?.getStatus()}: ${this.autopilot.getStatus()}`;
            } else {
                return `${this.getActionName()}: ${this.job?.getStatus()}`;
            }
        } else if (this.autopilot?.active) {
            return `${this.getActionName()}: ${this.autopilot.getStatus()}`;
        } else {
            return `${this.getActionName()}: Idle`;
        }
    }
}