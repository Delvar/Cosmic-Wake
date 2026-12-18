// /src/job/pirateJob.js

import { Job } from '/src/job/job.js';
import { AttackAutopilot } from '/src/autopilot/attackAutopilot.js';
import { isValidAttackTarget } from '/src/ship/ship.js';
import { AiPilot } from '/src/pilot/aiPilot.js';
import { LandOnPlanetAutopilot } from '/src/autopilot/landOnPlanetAutopilot.js';
import { Ship } from '/src/ship/ship.js';
import { GameManager } from '/src/core/game.js';
import { isValidTarget } from '/src/core/gameObject.js';
import { FactionRelationship } from '/src/core/faction.js';
import { Planet } from '/src/starSystem/celestialBody.js';
import { BoardShipAutopilot } from '/src/autopilot/boardShipAutopilot.js';

/**
 * Job for officer ships to attack hostile ships, board disabled ships, and land on planets.
 * @augments Job
 */
export class OfficerJob extends Job {
    /**
     * Creates a new OfficerJob instance.
     * @param {Ship} ship - The ship to control.
     * @param {AiPilot} pilot - The pilot controlling the ship (optional).
     * @param {boolean} attackDisabledShips - Whether to attack disabled ships.
     */
    constructor(ship, pilot, attackDisabledShips = true) {
        super(ship, pilot);
        /** @type {boolean} Whether to attack a ship that is disabled. */
        this.attackDisabledShips = attackDisabledShips;
        /** @type {string} The current job state. */
        this.state = 'Starting';
        /** @type {{[key: string]: Function}} Map of state names to handler methods. */
        this.stateHandlers = {
            'Starting': this.updateStarting.bind(this),
            'Hunting': this.updateHunting.bind(this),
            'Boarding': this.updateBoarding.bind(this),
            'Boarded': this.updateBoarded.bind(this),
            'Landing': this.updateLanding.bind(this),
            'Landed': this.updateLanded.bind(this),
            'Waiting': this.updateWaiting.bind(this),
            'Failed': () => { }
        };
        /** @type {number} Interval (seconds) between target scans in Hunting state. */
        this.targetScanInterval = 1.0;
        /** @type {number} Ship age (seconds) when the next target scan is due. */
        this.nextTargetScan = 0.0;

        if (new.target === OfficerJob) Object.seal(this);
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
            this.debugLog(() => console.log(`${this.constructor.name}: Landed, transitioning to Waiting`));
            this.state = 'Waiting';
            return;
        }
        if (this.ship.state === 'Flying') {
            this.debugLog(() => console.log(`${this.constructor.name}: Flying, transitioning to Hunting`));
            this.state = 'Hunting';
            this.nextTargetScan = this.ship.age;
        }
    }

    /**
     * Handles the 'Hunting' state, scanning for hostile or disabled targets.
     * @param {number} _deltaTime - Time elapsed since last update (seconds).
     * @param {GameManager} _gameManager - The game manager instance for context.
     * @returns {void}
     */
    updateHunting(_deltaTime, _gameManager) {
        if (this.ship.state !== 'Flying') {
            this.state = 'Starting';
            this.debugLog(() => console.log(`${this.constructor.name}: Not flying in hunting state, transitioning to Starting`));
            return;
        }

        if (this.pilot.state === 'Attack') {
            // Already attacking, let pilot handle
            return;
        }
        if (this.pilot.autopilot instanceof BoardShipAutopilot) {
            // Boarding autopilot active, transition to Boarding state
            this.state = 'Boarding';
            this.debugLog(() => console.log(`${this.constructor.name}: BoardShipAutopilot active, transitioning to Boarding`));
            return;
        }

        if (this.ship.age >= this.nextTargetScan) {
            this.nextTargetScan = this.ship.age + this.targetScanInterval;

            // Prioritize hostiles
            const hostile = this.ship.starSystem.getRandomShip(this.ship, null, OfficerJob.isValidHostileTarget);
            /** @type {Ship|null} */
            let target = null;

            // Fallback to random hostile ship
            if (hostile) {
                target = hostile;
            }

            if (target) {
                this.ship.target = target;
                this.pilot.changeState('Attack', new AttackAutopilot(this.ship, target, true));
                this.debugLog(() => console.log(`${this.constructor.name}: Found hostile target ${target?.name}, initiating Attack`));
                return;
            }

            // No hostiles, look for disabled ships to board
            target = this.ship.starSystem.getRandomShip(this.ship, null, OfficerJob.isValidBoardingTarget);
            if (target) {
                this.ship.target = target;
                this.pilot.setAutopilot(new BoardShipAutopilot(this.ship, target));
                this.state = 'Boarding';
                this.debugLog(() => console.log(`${this.constructor.name}: Found disabled target ${target.name}, initiating Boarding`));
                return;
            }

            // No hostiles or disabled ships, land on closest planet
            const targetPlanet = this.ship.starSystem.getClosestPlanet(this.ship);
            if (targetPlanet) {
                this.ship.target = targetPlanet;
                this.pilot.setAutopilot(new LandOnPlanetAutopilot(this.ship, targetPlanet));
                this.state = 'Landing';
                this.debugLog(() => console.log(`${this.constructor.name}: No targets, transitioning to Landing`));
            } else {
                this.debugLog(() => console.log(`${this.constructor.name}: No hostile, disabled, or planet targets found`));
            }
        }
    }

    /**
     * Handles the 'Boarding' state, managing boarding of disabled ships.
     * @param {number} _deltaTime - Time elapsed since last update (seconds).
     * @param {GameManager} _gameManager - The game manager instance for context.
     * @returns {void}
     */
    updateBoarding(_deltaTime, _gameManager) {
        if (this.ship.state === 'Landed' && this.ship.dockingContext?.target instanceof Ship) {
            // Boarding complete, transition to Boarded
            this.state = 'Boarded';
            this.debugLog(() => console.log(`${this.constructor.name}: Boarding complete, transitioning to Boarded`));
            return;
        }
        if (!this.pilot.autopilot || !(this.pilot.autopilot instanceof BoardShipAutopilot)) {
            // Autopilot stopped or failed, try hunting again
            this.state = 'Hunting';
            this.nextTargetScan = this.ship.age;
            this.debugLog(() => console.log(`${this.constructor.name}: Boarding autopilot stopped, transitioning to Hunting`));
        }
    }

    /**
     * Handles the 'Boarded' state, transitioning to landing on a planet.
     * @param {number} _deltaTime - Time elapsed since last update (seconds).
     * @param {GameManager} _gameManager - The game manager instance for context.
     * @returns {void}
     */
    updateBoarded(_deltaTime, _gameManager) {
        const dockingContext = this.ship.dockingContext;
        if (!dockingContext) {
            this.state = 'Hunting';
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
                this.state = 'Hunting';
            }
            return;
        }
    }

    /**
     * Handles the 'Landing' state, managing planet landing.
     * @param {number} _deltaTime - Time elapsed since last update (seconds).
     * @param {GameManager} _gameManager - The game manager instance for context.
     * @returns {void}
     */
    updateLanding(_deltaTime, _gameManager) {
        if (this.ship.state === 'Landed' && this.ship.dockingContext?.target instanceof Planet) {
            // Landed on planet, transition to Landed
            this.state = 'Landed';
            this.debugLog(() => console.log(`${this.constructor.name}: Landed on planet, transitioning to Landed`));
            return;
        }
        if (!this.pilot.autopilot || !(this.pilot.autopilot instanceof LandOnPlanetAutopilot)) {
            // Autopilot stopped or failed, try hunting again
            this.state = 'Hunting';
            this.nextTargetScan = this.ship.age;
            this.debugLog(() => console.log(`${this.constructor.name}: Landing autopilot stopped, transitioning to Hunting`));
        }
    }

    /**
     * Handles the 'Landed' state, transitioning to Waiting.
     * @param {number} _deltaTime - Time elapsed since last update (seconds).
     * @param {GameManager} _gameManager - The game manager instance for context.
     * @returns {void}
     */
    updateLanded(_deltaTime, _gameManager) {
        if (this.ship.state === 'Landed') {
            this.state = 'Waiting';
            this.debugLog(() => console.log(`${this.constructor.name}: Landed, transitioning to Waiting`));
        } else {
            this.state = 'Starting';
            this.debugLog(() => console.log(`${this.constructor.name}: Not landed, transitioning to Starting`));
        }
    }

    /**
     * Handles the 'Waiting' state, scanning for targets while landed.
     * @param {number} _deltaTime - Time elapsed since last update (seconds).
     * @param {GameManager} _gameManager - The game manager instance for context.
     * @returns {void}
     */
    updateWaiting(_deltaTime, _gameManager) {
        if (this.ship.state !== 'Landed') {
            this.debugLog(() => console.log(`${this.constructor.name}: Not landed, transitioning to Starting`));
            this.state = 'Starting';
            return;
        }

        if (!this.ship.dockingContext) {
            throw new TypeError('dockingContext is missing on Landed ship');
        }

        // Check for hostiles first
        let target = this.ship.starSystem.getRandomShip(this.ship, null, OfficerJob.isValidHostileTarget);
        if (target) {
            this.ship.target = target;
            this.pilot.changeState('Attack', new AttackAutopilot(this.ship, target, true));
            this.ship.dockingContext.takeOff();
            this.debugLog(() => console.log(`${this.constructor.name}: Found hostile target ${target?.name}, initiating takeoff and Attack`));
            return;
        }

        // Check for disabled ships to board
        target = this.ship.starSystem.getRandomShip(this.ship, null, OfficerJob.isValidBoardingTarget);
        if (target) {
            this.ship.target = target;
            this.pilot.setAutopilot(new BoardShipAutopilot(this.ship, target));
            this.ship.dockingContext.takeOff();
            this.state = 'Boarding';
            this.debugLog(() => console.log(`${this.constructor.name}: Found disabled target ${target.name}, initiating takeoff and Boarding`));
        }
    }

    /**
     * Checks if a target is valid: Hostile relationship and passes isValidAttackTarget.
     * @static
     * @param {Ship} source - The source ship.
     * @param {Ship} target - The target ship.
     * @returns {boolean} True if the target is valid, false otherwise.
     */
    static isValidHostileTarget(source, target) {
        if (!isValidAttackTarget(source, target, false)) return false;
        if (source.getRelationship(target) === FactionRelationship.Hostile) return true;
        if (target instanceof Ship && target.hostiles.some(s => source.getRelationship(s) === FactionRelationship.Allied)) return true;
        return false;
    }

    /**
     * Checks if a target is valid for boarding: Disabled and in the same system.
     * @static
     * @param {Ship} source - The source ship.
     * @param {Ship} target - The target ship.
     * @returns {boolean} True if the target is valid for boarding, false otherwise.
     */
    static isValidBoardingTarget(source, target) {
        if (!(target instanceof Ship)) return false;
        if (!isValidTarget(source, target)) return false;
        if (target.state !== 'Disabled') return false;
        return true;
    }
}