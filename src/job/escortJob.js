// /src/job/escortJob.js

import { AttackAutopilot } from '/src/autopilot/attackAutopilot.js';
import { EscortAutopilot } from '/src/autopilot/escortAutopilot.js';
import { Faction } from '/src/core/faction.js';
import { GameManager } from '/src/core/game.js';
import { isValidTarget } from '/src/core/gameObject.js';
import { Job } from '/src/job/job.js';
import { AiPilot } from '/src/pilot/aiPilot.js';
import { Ship } from '/src/ship/ship.js';

/**
 * A job that makes a ship escort another, attacking threats if the escorted ship is attacked.
 * @augments Job
 */
export class EscortJob extends Job {
    /**
     * Creates a new EscortJob instance.
     * @param {Ship} ship - The ship to control.
     * @param {AiPilot} pilot - The pilot controlling the ship (optional).
     * @param {Ship} escortedShip - The ship to escort.
     */
    constructor(ship, pilot, escortedShip) {
        super(ship, pilot);
        /** @type {string} The current job state ('Starting', 'Escorting', 'Failed'). */
        this.state = 'Starting';
        /** @type {Ship} The ship to escort. */
        this.target = escortedShip;
        /** @type {{[key: string]: Function}} Map of state names to handler methods. */
        this.stateHandlers = {
            'Starting': this.updateStarting.bind(this),
            'Escorting': this.updateEscorting.bind(this),
            'Failed': () => { }
        };

        if (new.target === EscortJob) Object.seal(this);
    }

    /**
     * Transfers this job to a new ship.
     * @param {Ship} newShip - The new ship.
     * @returns {void}
     */
    transferToShip(newShip) {
        if (this.ship === newShip) return;
        //FIXME: need a better way to detect this change and swap over.
        if (this.target === newShip) {
            this.target = this.ship;
        }
        super.transferToShip(newShip);
    }

    /**
     * Updates the job's behavior by delegating to the current state handler.
     * @param {number} deltaTime - Time elapsed since last update (seconds).
     * @param {GameManager} gameManager - The game manager instance for context.
     * @returns {void}
     */
    update(deltaTime, gameManager) {
        const handler = this.stateHandlers[this.state];
        if (handler) {
            handler(deltaTime, gameManager);
        } else {
            this.debugLog(() => console.log(`${this.constructor.name}: Invalid state ${this.state}`));
            this.error = `Invalid state: ${this.state}`;
            this.state = 'Failed';
        }
        if (this.ship.state === 'Landed') {
            if (this.ship.colours.cockpit !== this.target.colours.cockpit) {
                this.ship.colours.cockpit = this.target.colours.cockpit;
            }
            if (this.ship.colours.wings !== this.target.colours.wings) {
                this.ship.colours.wings = this.target.colours.wings;
            }
            if (this.ship.colours.hull !== this.target.colours.hull) {
                this.ship.colours.hull = this.target.colours.hull;
            }
            if (this.ship.trail.colour !== this.target.trail.colour) {
                this.ship.trail.colour = this.target.trail.colour;
            }
        }
    }

    /**
     * Handles the 'Starting' state, validating the escorted ship and initializing escorting.
     * @param {number} _deltaTime - Time elapsed since last update (seconds).
     * @param {GameManager} _gameManager - The game manager instance for context.
     * @returns {void}
     */
    updateStarting(_deltaTime, _gameManager) {
        if (!this.target || this.target.isDespawned() || !(this.target instanceof Ship)) {
            this.debugLog(() => console.log(`${this.constructor.name}: Invalid or despawned escorted ship, failing job`));
            this.error = 'Invalid or despawned escorted ship';
            this.state = 'Failed';
            return;
        }
        this.state = 'Escorting';
    }

    /**
     * Handles the 'Escorting' state, monitoring for attacks and managing EscortAutopilot.
     * @param {number} _deltaTime - Time elapsed since last update (seconds).
     * @param {GameManager} _gameManager - The game manager instance for context.
     * @returns {void}
     */
    updateEscorting(_deltaTime, _gameManager) {
        if (!this.target || this.target.isDespawned()) {
            this.debugLog(() => console.log(`${this.constructor.name}: Escorted ship despawned, failing job`));
            this.error = 'Escorted ship despawned';
            this.state = 'Failed';
            return;
        }

        if (this.pilot.state !== 'Attack') {
            if (this.target.lastAttacker && isValidTarget(this.ship, this.target.lastAttacker)) {
                this.debugLog(() => console.log(`${this.constructor.name}: Escorted ship attacked by ${this.target?.lastAttacker?.name}, switching to Attack state`));
                this.pilot.changeState('Attack', new AttackAutopilot(this.ship, this.target.lastAttacker, true));
            } else if (!this.pilot.autopilot || !this.pilot.autopilot.active) {
                this.debugLog(() => console.log(`${this.constructor.name}: Reinstating EscortAutopilot for ${this.target.name}`));
                this.pilot.setAutopilot(new EscortAutopilot(this.ship, this.target));
                this.state = 'Escorting';
            }
        }
    }

    /**
     * Resumes the job, resetting to Starting state.
     * @returns {void}
     */
    resume() {
        super.resume();
        this.state = 'Starting';
        this.debugLog(() => console.log(`${this.constructor.name}: Resumed, transitioning to Starting`));
    }
}