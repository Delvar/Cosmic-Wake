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
import { FactionRelationship } from '/src/core/faction.js';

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

        // Default all action flags to false, then compute the real values
        this.hasTakeOffAction = false;
        this.hasUndockAction = false;
        this.hasRepairAction = false;
        this.hasMiningAction = false;
        this.hasCaptureAction = false;
        this.hasTransferCommandAction = false;
        this.hasRepaintAction = false;
        this.repaintRequested = false;

        this.recalculateActions();
    }

    /**
     * Recomputes all action availability flags based on the current state of the context.
     * Can be called after the docked ships or their relationship changes.
     * @returns {void}
     */
    recalculateActions() {
        const target = this.target;
        const requester = this.requester;

        const targetIsShip = target instanceof Ship;
        const requesterIsShip = requester instanceof Ship;

        this.hasTakeOffAction = !targetIsShip;
        this.hasUndockAction = targetIsShip;
        this.hasRepairAction = target instanceof CelestialBody;
        this.hasRepaintAction = target instanceof CelestialBody;
        this.hasMiningAction = target instanceof Asteroid;
        this.hasCaptureAction = targetIsShip && target.state === 'Disabled';

        // Transfer is available when both sides are ships, both are landed, and they are allies
        if (requesterIsShip && targetIsShip) {
            if (requester.getRelationship(target) === FactionRelationship.Allied) {
                this.hasTransferCommandAction = true;
            }
        }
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

        // Transfer ownership and repair
        boardedShip.faction = this.requester.faction;
        boardedShip.hullIntegrity = boardedShip.disabledThreshold + 1.0;
        boardedShip.shield.activate();
        boardedShip.hostiles.length = 0;
        boardedShip.lastAttacker = null;

        // Keep the captured ship in the same docked state as a mutual escort dock
        // (Landed + shared active DockingContext)
        boardedShip.setState('Landed');
        boardedShip.dockingContext = this;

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
            // Both ships take off (captured ship will despawn later via its new job if applicable)
            this.undock();
        }

        // Re-evaluate all action flags now that the state has changed
        this.recalculateActions();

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

        const pilotA = this.requester.pilot; // pilot moving to target ship
        const pilotB = this.target.pilot;   // pilot moving to requester ship

        if (!pilotA || !pilotB) return false;

        // Clear pilots first to avoid the same pilot object being on two ships
        this.requester.pilot = null;
        this.target.pilot = null;

        // Propagate the new ship reference down the pilot/job/autopilot tree
        pilotA.transferToShip(this.target);
        pilotB.transferToShip(this.requester);

        // Re-assign via setPilot (handles name update)
        this.target.setPilot(pilotA);
        this.requester.setPilot(pilotB);

        const target = this.target;
        const requester = this.requester;
        this.requester = target;
        this.target = requester;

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