// /src/ship/dockingContext.js

import { Ship } from '/src/ship/ship.js';
import { Asteroid } from '/src/starSystem/asteroidBelt.js';
import { CelestialBody } from '/src/starSystem/celestialBody.js';
import { PlayerPilot } from '/src/pilot/playerPilot.js';
import { AiPilot } from '/src/pilot/aiPilot.js';
import { OfficerAiPilot } from '/src/pilot/officerAiPilot.js';
import { CivilianAiPilot } from '/src/pilot/civilianAiPilot.js';
import { EscortJob } from '/src/job/escortJob.js';
import { DespawnJob } from '/src/job/despawnJob.js';
import { LandOnPlanetDespawnAutopilot } from '/src/autopilot/landOnPlanetDespawnAutopilot.js';

/**
 * DockingContext represents the in-game context for a landed or docked ship.
 * It is created when a ship touches down on a celestial body, asteroid, or docks with another ship.
 * This class centralises the available actions and permission checks for the docking UI and AI.
 *
 * Available actions: take off, repair hull (on planet), start mining/stop mining (on asteroids),
 * capture (on disabled ships), undock (on disabled ships).
 */
export class DockingContext {
    /**
     * Creates a new docking context.
     * @param {CelestialBody|Asteroid|Ship} target - The object that the ship is landed on or docked with.
     * @param {Ship} requester - The ship that initiated the docking request.
     * @param {'pending'|'active'} [status] - Docking status.
     */
    constructor(target, requester, status = 'active') {
        /** @type {CelestialBody|Asteroid|Ship} */
        this.target = target;

        /** @type {Ship} The ship that requested/initiated the docking. */
        this.requester = requester;

        /** @type {Ship|null} The target ship (for ship-to-ship docking). */
        //this.target = target;

        /** @type {'pending'|'active'|'aborted'} */
        this.status = status;

        /** @type {boolean} Whether the ship is allowed to take off. */
        this.hasTakeOffAction = !(this.target instanceof Ship);

        /** @type {boolean} Whether undock action is available (only when boarding disabled ships). */
        this.hasUndockAction = this.target instanceof Ship;

        /** @type {boolean} Whether hull repair is available, only on celestial bodies. */
        this.hasRepairAction = this.target instanceof CelestialBody;

        /** @type {boolean} Whether the ship can start mining (only on asteroids). */
        this.hasMiningAction = this.target instanceof Asteroid;

        /** @type {boolean} Whether capture action is available (only when boarding disabled ships). */
        this.hasCaptureAction = this.target instanceof Ship && this.target.state === 'Disabled';

        /** @type {boolean} Whether transfer command action is available post-capture. */
        this.hasTransferCommandAction = false;

    }

    /**
     * Debug log helper that delegates to the ship's debug logger.
     * The callback is only evaluated when ship debug logging is enabled.
     * @param {() => void} callback - A function to execute only when debug logging is active.
     * @returns {void}
     */
    debugLog(callback) {
        if (this.requester) {
            this.requester.debugLog(callback);
        }
    }

    /**
     * Initiates take off from the current platform and transitions the ship out of docked state.
     * Validates current state and capability, logs errors for invalid calls.
     * @returns {boolean} True when take off was successfully requested, false otherwise.
     */
    takeOff() {
        if (!this.requester || !this.target) {
            return false;
        }
        if (!this.hasTakeOffAction && !this.hasUndockAction) {
            console.error(`${this.constructor.name}: takeOff Not Valid`);
            return false;
        }
        this.debugLog(() => console.log(`${this.constructor.name}: takeOff`));

        this.requester.initiateTakeoff();
        // Mutual ship-to-ship undock: the target ship also takes off when docked with another ship
        if (this.target instanceof Ship && this.target.state === 'Landed') {
            this.target.initiateTakeoff();
        }
        return true;
    }

    /**
     * Repairs the ship's hull to maximum when landed on a repair-capable celestial body.
     * Updates context capability to prevent repeated repair in the same docking session.
     * @returns {boolean} True if repair was performed, false if invalid.
     */
    repairHull() {
        if (!this.requester || !this.target) {
            return false;
        }
        if (!this.hasRepairAction) {
            console.error(`${this.constructor.name}: repairHull Not Valid`);
            return false;
        }
        this.debugLog(() => console.log(`${this.constructor.name}: repairHull`));
        this.requester.hullIntegrity = this.requester.maxHull;
        return true;
    }

    /**
     * Starts mining operations when docked on an asteroid.
     * Ensures the ship is not already mining before toggling.
     * @returns {boolean} True if mining start was successful, false otherwise.
     */
    startMining() {
        if (!this.requester || !this.target) {
            return false;
        }
        if (!this.hasMiningAction) {
            console.error(`${this.constructor.name}: startMining Not Valid`);
            return false;
        }
        this.debugLog(() => console.log(`${this.constructor.name}: startMining`));
        if (!this.requester.miningEnabled) {
            this.requester.startMining();
        }
        return true;
    }

    /**
     * Stops mining operations when docked on an asteroid.
     * Safely handles already-stopped mining state.
     * @returns {boolean} True if mining stop was successful, false otherwise.
     */
    stopMining() {
        if (!this.requester || !this.target) {
            return false;
        }
        if (!this.hasMiningAction) {
            console.error(`${this.constructor.name}: stopMining Not Valid`);
            return false;
        }
        this.debugLog(() => console.log(`${this.constructor.name}: stopMining`));
        if (this.requester.miningEnabled) {
            this.requester.stopMining();
        }
        return true;
    }

    /**
     * Captures a disabled ship when boarding, transferring ownership and repairing it.
     * Only available when boarding disabled ships.
     * @returns {boolean} True if capture was performed, false if invalid.
     */
    capture() {
        if (!this.requester || !this.target) {
            return false;
        }
        if (!this.hasCaptureAction) {
            console.error(`${this.constructor.name}: capture Not Valid`);
            return false;
        }
        if (!(this.target instanceof Ship)) {
            console.error(`${this.constructor.name}: not a Ship`);
            return false;
        }

        this.debugLog(() => console.log(`${this.constructor.name}: capture`));

        /** @type {Ship} */
        const boardedShip = this.target;
        // Transfer ownership
        boardedShip.faction = this.requester.faction;
        // Repair the ship
        boardedShip.hullIntegrity = boardedShip.disabledThreshold + 1.0;
        // Activate shield
        boardedShip.shield.activate();
        // Set to flying state
        boardedShip.setState('Flying');
        // Clear hostiles
        boardedShip.hostiles.length = 0;
        boardedShip.lastAttacker = null;

        // Clear the capture docking context from the captured ship so it can land on a planet for despawn
        if (boardedShip.state == "Flying" || boardedShip.state == "Disabled") {
            boardedShip.dockingContext = null;
        } else {
            throw new TypeError(`dockingContext is removed from on ship in state: ${boardedShip.state}`);
        }

        // Assign new pilot based on captor's pilot type
        if (this.requester.pilot instanceof PlayerPilot) {
            const pilot = new OfficerAiPilot(boardedShip);
            pilot.setJob(new EscortJob(boardedShip, pilot, this.requester));
            boardedShip.setPilot(pilot);
        } else if (this.requester.pilot instanceof AiPilot) {
            const pilot = new CivilianAiPilot(boardedShip);
            pilot.setJob(new DespawnJob(boardedShip, pilot));
            pilot.changeState('Despawning', new LandOnPlanetDespawnAutopilot(boardedShip));
            boardedShip.setPilot(pilot);
        }

        // Take off from the captured ship
        this.takeOff();
        this.hasTransferCommandAction = true;
        return true;
    }

    /**
     * Transfers command by swapping pilots with the docked ship.
     * Keeps context open for continued UI.
     * @returns {boolean} True if transfer performed.
     */
    transferCommand() {
        if (!this.requester || !this.target || !(this.target instanceof Ship)) return false;
        if (!this.hasTransferCommandAction) return false;
        const other = this.target;
        const tmp = this.requester.pilot;
        this.requester.pilot = other.pilot;
        other.pilot = tmp;
        // Update UI binding would be external
        return true;
    }

    /**
     * Undocks from a boarded disabled ship without capturing it.
     * Only available when boarding disabled ships.
     * @returns {boolean} True if undock was performed, false if invalid.
     */
    undock() {
        // Undock is just take off with different naming
        return this.takeOff();
    }

    /**
     * Aborts this docking context, chaining to the requester and target ships'
     * abortDocking methods so pilots/screens can be notified.
     * @returns {void}
     */
    abort() {
        if (this.requester && typeof this.requester.abortDocking === 'function') {
            this.requester.abortDocking();
        }
        if (this.target instanceof Ship && this.target !== this.requester && typeof this.target.abortDocking === 'function') {
            this.target.abortDocking();
        }
    }
    clearFromShips() {
        // Only clear if this is a ship-to-ship docking context (target is a Ship)
        if (!(this.target instanceof Ship)) return;

        //Clear any pending contexts
        if (this.requester && this.requester.pendingDockingContext === this) {
            this.requester.pendingDockingContext = null;
        }

        if (this.requester && this.requester.dockingContext === this) {
            if (this.requester.state === 'Flying' || this.requester.state === 'Disabled') {
                this.requester.dockingContext = null;
                // Promote any pending ship-to-ship docking request
                if (this.requester.pendingDockingContext) {
                    this.requester.dockingContext = this.requester.pendingDockingContext;
                    this.requester.pendingDockingContext = null;
                }
            }
        }

        if (this.target && this.target.pendingDockingContext === this) {
            this.target.pendingDockingContext = null;
        }

        if (this.target && this.target.dockingContext === this) {
            if (this.target.state === 'Flying' || this.target.state === 'Disabled') {
                this.target.dockingContext = null;
                if (this.target.pendingDockingContext) {
                    this.target.dockingContext = this.target.pendingDockingContext;
                    this.target.pendingDockingContext = null;
                }
            }
        }
    }

    /**
     * Dispose of this context when docking interactions are complete.
     * Clears references to help garbage collection and avoid accidental reuse.
     * @returns {void}
     */
    dispose() {
        this.debugLog(() => console.log(`${this.constructor.name}: dispose called for requester:`, this.requester?.getName(), 'target:', this.target?.getName(), 'landedObject:', this.target?.getName()));
        this.clearFromShips();
        this.hasTakeOffAction = false;
        this.hasUndockAction = false;
        this.hasRepairAction = false;
        this.hasMiningAction = false;
        this.hasCaptureAction = false;
    }
}
