// /src/job/pirateJob.js

import { Job } from '/src/job/job.js';
import { AttackAutopilot } from '/src/autopilot/attackAutopilot.js';
import { isValidAttackTarget, Ship } from '/src/ship/ship.js';
import { AiPilot } from '/src/pilot/aiPilot.js';
import { PirateAiPilot } from '/src/pilot/pirateAiPilot.js';
import { GameManager } from '/src/core/game.js';
import { FactionRelationship } from '/src/core/faction.js';

/**
 * Job for pirate ships to take off and attack non-pirate targets.
 * @augments Job
 */
export class PirateJob extends Job {
    /**
     * Creates a new PirateJob instance.
     * @param {Ship} ship - The ship to control.
     * @param {AiPilot} pilot - The pilot controlling the ship (optional).
     * @param {boolean} attackDisabledShips - Whether to attack ships that are disabled.
     */
    constructor(ship, pilot, attackDisabledShips = false) {
        super(ship, pilot);
        /** @type {boolean} Whether to attack a ship that is disabled. */
        this.attackDisabledShips = attackDisabledShips;
        /** @type {string} The current job state ('Starting', 'Hunting', 'Failed'). */
        this.state = 'Starting';
        /** @type {{[key: string]: Function}} Map of state names to handler methods. */
        this.stateHandlers = {
            'Starting': this.updateStarting.bind(this),
            'Hunting': this.updateHunting.bind(this),
            'Failed': () => { }
        };
        /** @type {number} Interval (seconds) between target scans in Hunting state. */
        this.targetScanInterval = 1.0;
        /** @type {number} Ship age (seconds) when the next target scan is due. */
        this.nextTargetScan = 0.0;

        if (new.target === PirateJob) Object.seal(this);
    }

    /**
     * Updates the job's behavior by delegating to the current state handler.
     * @param {number} deltaTime - Time elapsed since last update (seconds).
     * @param {GameManager} gameManager - The game manager instance for context.
     * @returns {void}
     */
    update(deltaTime, gameManager) {
        if (this.ship.isCargoFull()) {
            this.pilot.changeState('Despawning');
        }
        const handler = this.stateHandlers[this.state];
        if (handler) {
            handler(deltaTime, gameManager);
        } else {
            this.debugLog(() => console.log(`${this.constructor.name}: Invalid state ${this.state}`));
        }
    }

    /**
     * Handles the 'Starting' state, initiating takeoff if landed.
     * @param {number} _deltaTime - Time elapsed since last update (seconds).
     * @param {GameManager} _gameManager - The game manager instance for context.
     * @returns {void}
     */
    updateStarting(_deltaTime, _gameManager) {
        if (this.ship.state === 'Landed') {
            if (!this.ship.dockingContext) {
                throw new TypeError('dockingContext is missing on Landed ship', {cause: this});
            }
            this.debugLog(() => console.log(`${this.constructor.name}: Initial start, initiating takeoff`));
            this.ship.dockingContext.takeOff();
        } else if (this.ship.state === 'Flying') {
            this.debugLog(() => console.log(`${this.constructor.name}: Ship flying, transitioning to Hunting`));
            this.state = 'Hunting';
        }
    }

    /**
     * Handles the 'Hunting' state, scanning for targets to attack.
     * @param {number} _deltaTime - Time elapsed since last update (seconds).
     * @param {GameManager} _gameManager - The game manager instance for context.
     * @returns {void}
     */
    updateHunting(_deltaTime, _gameManager) {
        if (this.ship.state !== 'Flying') {
            this.state = 'Starting';
            return;
        }

        if (this.pilot.state === 'Attack') {
            // Already attacking, let PirateAiPilot handle
            return;
        }

        if (this.ship.age >= this.nextTargetScan) {
            this.nextTargetScan = this.ship.age + this.targetScanInterval;

            // Prioritize hostiles
            let target = this.ship.hostiles.find(s => this.ship.getRelationship(s) === FactionRelationship.Hostile && isValidAttackTarget(this.ship, s, this.attackDisabledShips));

            // Fallback to ship with most cargo
            if (!target) {
                let maxCargo = 0;
                for (const s of this.ship.starSystem.ships) {
                    if (PirateJob.isValidPirateTarget(this.ship, s) && s.cargoUsed > maxCargo) {
                        target = s;
                        maxCargo = s.cargoUsed;
                    }
                }
            }

            if (target) {
                this.ship.target = target;
                this.pilot.changeState('Attack', new AttackAutopilot(this.ship, target, !this.attackDisabledShips));
                this.debugLog(() => console.log(`${this.constructor.name}: Found target ${target.name}, initiating Attack`));
            } else {
                this.debugLog(() => console.log(`${this.constructor.name}: No valid target found`));
            }
        }
    }

    /**
     * Checks if a target is valid: not Pirate, not Allied, and passes isValidAttackTarget.
     * @static
     * @param {Ship} source - The source ship.
     * @param {Ship} target - The target ship.
     * @returns {boolean} True if the target is valid, false otherwise.
     */
    static isValidPirateTarget(source, target) {
        if (!isValidAttackTarget(source, target, true)) return false;
        if (target instanceof Ship && target.pilot instanceof PirateAiPilot) return false;
        if (target instanceof Ship && source.getRelationship(target) === FactionRelationship.Allied) return false;
        return true;
    }
}