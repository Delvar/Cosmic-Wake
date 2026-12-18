// /src/ship/ship.js

import { Vector2D } from '/src/core/vector2d.js';
import { Trail } from '/src/ship/trail.js';
import { Colour } from '/src/core/colour.js';
import { GameObject, isValidTarget } from '/src/core/gameObject.js';
import { CelestialBody, JumpGate, Planet } from '/src/starSystem/celestialBody.js';
import { TWO_PI, clamp, remapClamp, normaliseAngle, randomBetween, removeAtIndexInPlace, removeObjectFromArrayInPlace, lerp, drawLightGlow } from '/src/core/utils.js';
import { Asteroid } from '/src/starSystem/asteroidBelt.js';
import { Shield } from '/src/ship/shield.js';
import { Turret } from '/src/weapon/turret.js';
import { FixedWeapon } from '/src/weapon/fixedWeapon.js';
import { AiPilot } from '/src/pilot/aiPilot.js';
import { Pilot } from '/src/pilot/pilot.js';
import { PlayerPilot } from '/src/pilot/playerPilot.js';
import { StarSystem } from '/src/starSystem/starSystem.js';
import { Camera } from '/src/camera/camera.js';
import { FlyToTargetAutopilot } from '/src/autopilot/flyToTargetAutopilot.js';
import { Faction, FactionRelationship } from '/src/core/faction.js';
import { CommodityType, Commodities } from '/src/core/commodity.js';
import { UiDomWindowLog } from '../ui/uiDomWindowLog.js';
import { DockingContext } from '/src/ship/dockingContext.js';
import { generateShipName } from '/src/ship/shipNameGenerator.js';

//Colours used for the lights
const colourRed = new Colour(1.0, 0.0, 0.0);
const colourGreen = new Colour(0.0, 1.0, 0.0);
const colourBlue = new Colour(0.0, 0.0, 1.0);
const colourWhite = new Colour(1.0, 1.0, 1.0);

/**
 * Checks if a target is still valid (not despawned and exists in the galaxy).
 * @param {Ship|null} source - The source game object to validate.
 * @param {Ship|null} target - The target game object to validate.
 * @param {boolean} includeDisabled - Whether to include disabled ships as valid targets.
 * @returns {boolean} True if the target is valid, false otherwise.
 */
export function isValidAttackTarget(source, target, includeDisabled = false) {
    if (!(source instanceof Ship)) return false;
    if (!(target instanceof Ship)) return false;
    if (!isValidTarget(source, target)) return false;
    if (target.state !== 'Flying' && (!includeDisabled || target.state !== 'Disabled')) return false;
    if (source.getRelationship(target) === FactionRelationship.Allied) return false;
    return true;
}

/**
 * Represents a spaceship that can navigate, land, and jump between star systems.
 * Extends GameObject to inherit position, velocity, and star system properties.
 * @augments GameObject
 */
export class Ship extends GameObject {

    static LANDING_SPEED = 10.0;

    /**
     * Creates a new Ship instance.
     * @param {number} x - Initial x-coordinate of the ship.
     * @param {number} y - Initial y-coordinate of the ship.
     * @param {StarSystem} starSystem - The star system the ship is in.
     * @param {Faction} faction - The faction the ship belongs to.
     */
    constructor(x, y, starSystem, faction) {
        super(new Vector2D(x, y), starSystem);

        /** @type {Faction} The faction the ship belongs to. */
        this.faction = faction;
        /** @type {Ship[]} List of hostile ships. */
        this.hostiles = [];
        /** @type {number} Rotation speed in radians per second. */
        this.rotationSpeed = Math.PI;
        /** @type {number} the radius in world units. */
        this.radius = 20.0;
        /** @type {number} Thrust acceleration in units per second squared. */
        this.thrust = 250.0;
        /** @type {number} Maximum velocity in units per second. */
        this.maxVelocity = 500.0;
        /** @type {number} Current rotation angle in radians. */
        this.angle = 0.0;
        /** @type {number} Desired rotation angle in radians. */
        this.targetAngle = 0.0;
        /** @type {boolean} Whether the ship is applying thrust. */
        this.isThrusting = false;
        /** @type {boolean} Whether the ship is braking. */
        this.isBraking = false;
        /** @type {number} Timestamp of the last hyperjump in milliseconds. */
        this.lastJumpTime = 0.0;
        /** @type {Pilot|null} The pilot controlling the ship, if any. */
        this.pilot = null;
        /**
         * Colours used for the different parts of the ship.
         * Populated in the constructor using random colour generation methods.
         * @type {{
         *   cockpit: Colour,
         *   wings: Colour,
         *   hull: Colour
         * }}
         */
        this.colours = {
            cockpit: this.generateRandomWindowColour(),
            wings: this.generateRandomColor(),
            hull: this.generateRandomGrey()
        };

        /** @type {boolean} Whether mining is enabled when landed on an asteroid. */
        this.miningEnabled = false;
        /** @type {number} Timer for mining intervals in seconds. */
        this.miningTimer = 0.0;

        /** @type {GameObject|null} Current target (e.g., planet, asteroid, ship). */
        this.target = null;
        /** @type {Ship|null} the last Ship to cause damage. */
        this.lastAttacker = null;
        /** @type {DockingContext|null} The DockingContext for the thing the ship is landed on/docked with. */
        this.dockingContext = null;
        /** @type {DockingContext|null} An outstanding (not yet promoted) ship-to-ship docking request. */
        this.pendingDockingContext = null;
        /** @type {JumpGate|null} Jump gate used for hyperjumping. */
        this.jumpGate = null;
        /** @type {string} Current state (e.g., 'Flying', 'Landing', 'Landed'). */
        this.state = 'Flying';
        /**
         * Map of ship state names to their bound update handler functions.
         * Used by the state machine in the main `update(deltaTime)` method.
         * @type {Record<string, (deltaTime: number) => void>}
         */
        this.stateHandlers = {
            'Flying': this.updateFlying.bind(this),
            'Landing': this.updateLanding.bind(this),
            'Landed': this.updateLanded.bind(this),
            'TakingOff': this.updateTakingOff.bind(this),
            'JumpingOut': this.updateJumpingOut.bind(this),
            'JumpingIn': this.updateJumpingIn.bind(this),
            'Disabled': this.updateDisabled.bind(this),
            'Exploding': this.updateExploding.bind(this)
        };
        /** @type {number} Scale factor for rendering (1 = normal size). */
        this.shipScale = 1.0;
        /** @type {number} Stretch factor for visual effects during jumps. */
        this.stretchFactor = 1.0;
        /** @type {number} Time elapsed in current animation in seconds. */
        this.animationTime = 0.0;
        /** @type {number} Duration of animations (landing, takeoff) in seconds. */
        this.animationLandingDuration = 2.0;
        /** @type {number} Duration of animations (jump in, jump out) in seconds. */
        this.animationJumpingDuration = 4.0;
        /** @type {number} Starting angle animations. */
        this.startAngle = 0.0;
        /** @type {Vector2D} Starting position animations. */
        this.startPosition = new Vector2D(0.0, 0.0);
        /** @type {Vector2D} Ending position animations. */
        this.endPosition = new Vector2D(0.0, 0.0);
        /** @type {number} Age of the ship in seconds, used for animations. */
        this.age = 0.0;
        /** @type {number} Thrust animation timer (0 to  1.0). */
        this.thrustTime = 0.0;
        /** @type {number} Y-position for trail rendering relative to ship. */
        this.trailPosition = 0.0;
        /** @type {Vector2D} Dimensions of the ship's bounding box. */
        this.boundingBox = new Vector2D(0.0, 0.0);
        /**
         * Feature points for visual and gameplay elements.
         * @type {{
         *   engines: Array<{x: number, y: number, radius: number}>,
         *   turrets: Array<{x: number, y: number, radius: number}>,
         *   fixedWeapons: Array<{x: number, y: number, radius: number}>,
         *   lights: Array<{x: number, y: number, radius: number}>
         * }}
         */
        this.featurePoints = {
            engines: [], // Engine positions for thrust effects
            turrets: [], // Turret positions
            fixedWeapons: [], // Fixed gun positions
            lights: []   // Light positions for visual indicators
        };
        /** @type {number} Angular velocity in radians per second for rotation. */
        this.angularVelocity = 0.0;
        /** @type {number} Maximum angular velocity in radians per second. */
        this.maxAngularVelocity = TWO_PI; // One full rotation per second
        /** @type {number} Time until next explosion in seconds. */
        this.explosionDelay = 0.0;
        /** @type {number} Base force magnitude for explosion impulses (units/s²). */
        this.explosionForce = 30.0;
        /** @type {number} Base torque for explosion impulses (rad/s). */
        this.explosionTorque = 30.0;
        /** @type {number} Time elapsed since last explosion (seconds). */
        this.explosionTime = 0.0;
        /** @type {Turret[]} Array of turrets. */
        this.turrets = [];
        /** @type {string} the mode of the turrets 'Full-auto', 'Auto-target', 'Target-only', 'Disabled'. */
        this.turretMode = 'Full-auto';
        /** @type {FixedWeapon[]} Array of fixed weapons. */
        this.fixedWeapons = [];
        /** @type {string} Current mode for the lights (e.g., 'Normal', 'Flicker', 'Disabled', 'Warden', 'Rescue'). */
        this.lightMode = 'Normal';
        /**
         * Particle trail for visual effects.
         * Guaranteed to be present on every ship after the constructor completes.
         * @type {Trail}
         */
        this.trail = /** @type {any} */ (null);   // placeholder – overwritten in setupTrail()

        // Initialize feature points and bounding box
        this.setupFeaturePoints();
        this.setupBoundingBox();
        this.setupTurrets();
        this.setupFixedWeapons();
        this.setupTrail();

        //Calculate hull and shields, bigger ships have higher hull and shields
        const area = (this.radius ** 2.0) * Math.PI * 0.1;
        /** @type {Shield} The ship's energy shield. */
        this.shield = new Shield(area * 2.0, 1.0, 10.0, area * 0.1, 4.0);
        /** @type {number} Maximum hull health. */
        this.maxHull = area;
        /** @type {number} Current hull health. */
        this.hullIntegrity = this.maxHull;
        /** @type {number} Hull hullIntegrity below which the ship becomes disabled. */
        this.disabledThreshold = this.maxHull * 0.1;
        /** @type {number} Time the ship becomes invulnerable. */
        this.protectionTime = 0.0;

        /** @type {number} Maximum cargo capacity in units. */
        this.cargoCapacity = 100;
        /** @type {{[key: string]: number}} Cargo storage as a map of commodity types to quantities. */
        this.cargo = {};
        /** @type {UiDomWindowLog|null} Optional UI log for displaying cargo pickup messages. */
        this._uiLog = null;

        /** @type {boolean} Whether automatic cargo container pickup is enabled. */
        this.isRetrievingCargo = false;

        /** @type {boolean} Whether the ship is jettisoning cargo. */
        this.isJettisoningCargo = false;
        /** @type {number} Time until next jettison event. */
        this.nextJettisonTime = 0.0;

        // Scratch vectors to avoid memory allocations in main loop
        /** @type {Vector2D} Temporary vector for thrust calculations. */
        this._scratchThrustVector = new Vector2D(0.0, 0.0);
        /** @type {Vector2D} Temporary vector for takeoff offset. */
        this._scratchTakeoffOffset = new Vector2D(0.0, 0.0);
        /** @type {Vector2D} Temporary vector for outward radial calculations. */
        this._scratchRadialOut = new Vector2D(0.0, 0.0);
        /** @type {Vector2D} Temporary vector for inward radial calculations. */
        this._scratchRadialIn = new Vector2D(0.0, 0.0);
        /** @type {Vector2D} Temporary vector for screen position. */
        this._scratchScreenPos = new Vector2D(0.0, 0.0);
        /** @type {Vector2D} Temporary vector for velocity end point. */
        this._scratchVelocityEnd = new Vector2D(0.0, 0.0);
        /** @type {Vector2D} Temporary vector for stopping point. */
        this._scratchStoppingPoint = new Vector2D(0.0, 0.0);
        /** @type {Vector2D} Temporary vector for velocity delta. */
        this._scratchVelocityDelta = new Vector2D(0.0, 0.0);
        /** @type {Vector2D} Temporary vector for distance to target. */
        this._scratchDistanceToTarget = new Vector2D(0.0, 0.0);
        /** @type {Vector2D} General-purpose temporary vector. */
        this._scratchTemp = new Vector2D(0.0, 0.0);
        /** @type {Vector2D} Temporary vector for explosion position. */
        this._scratchExplosionPos = new Vector2D(0.0, 0.0);
        /** @type {Vector2D} Temporary vector for explosion force. */
        this._scratchForce = new Vector2D(0.0, 0.0);
        /** @type {Colour} Temporary colour for cockpit. */
        this._scratchCockpitColour = new Colour(0.0, 0.0, 0.0);

        /**
         * Seals this instance if directly instantiated (`new Shield()`),
         * but skips for subclasses. Prevents adding/deleting properties.
         */
        if (new.target === Ship) Object.seal(this);
    }

    /**
     * Creates a new DockingContext for the given landed object, disposing any existing one.
     * @param {CelestialBody|Asteroid|Ship} landedObject - The object the ship is landing on or boarding.
     * @param {'pending'|'active'} [status] - Docking status.
     * @returns {void}
     */
    createDockingContext(landedObject, status = 'active') {
        if (this.dockingContext) {
            this.dockingContext.dispose();
        }
        this.dockingContext = new DockingContext(landedObject, this, status);
    }

    /**
     * Requests a mutual ship-to-ship docking.
     *
     * Outbound (called with a target Ship): creates a shared pending DockingContext,
     * asks the target to accept, and returns true only if accepted.
     *
     * Inbound (called with requester Ship + context): validates via the pilot and
     * returns true only if accepted.
     * @param {Ship} targetOrRequester - Target ship (outbound) or requesting ship (inbound).
     * @param {any} [context] - Shared docking context (inbound only).
     * @returns {boolean} True if the request was accepted.
     */
    requestDocking(targetOrRequester, context = null) {
        // Inbound acceptance path
        if (context) {
            const requester = targetOrRequester;
            if (!(requester instanceof Ship)) return false;
            if (!this.pilot) return false;
            const accepted = this.pilot.requestDocking(requester, context);
            if (!accepted) return false;
            this.pendingDockingContext = context;
            return true;
        }

        // Outbound initiation path
        const target = targetOrRequester;
        if (!(target instanceof Ship)) return false;
        if (this.dockingContext || target.dockingContext) return false;
        if (this.pendingDockingContext || target.pendingDockingContext) return false;

        const sharedContext = new DockingContext(target, this, 'pending');
        this.pendingDockingContext = sharedContext;

        const accepted = target.requestDocking(this, sharedContext);
        if (!accepted) {
            this.abortDocking();
            return false;
        }
        return true;
    }

    /**
     * Aborts an outstanding or active ship-to-ship docking request/context.
     * Clears pending and active contexts and notifies the pilot chain.
     * @returns {void}
     */
    abortDocking() {
        const context = this.pendingDockingContext || this.dockingContext;
        if (context) {
            context.status = 'aborted';
        }
        this.pendingDockingContext = null;
        if (this.dockingContext && this.dockingContext.target instanceof Ship) {
            this.dockingContext = null;
        }
        if (this.pilot && typeof this.pilot.abortDocking === 'function') {
            this.pilot.abortDocking();
        }
    }

    /**
     * Destroys the current DockingContext, disposing it and clearing the reference.
     * @returns {void}
     */
    destroyDockingContext() {
        if (this.dockingContext) {
            this.dockingContext.dispose();
            if (this.state == "Landed") {
                throw new TypeError('dockingContext is removed from on Landed ship');
            }
            if (this.state == "Flying" || this.state == "Disabled") {
                this.dockingContext = null;
            } else {
                throw new TypeError(`dockingContext is removed from on ship in state: ${this.state}`);
            }
        }
    }

    /**
     * Logs a message to the UI log if available.
     * @param {...any} messages - Values to log (same as console.log).
     * @returns {void}
     */
    uiLog(...messages) {
        if (this._uiLog) {
            this._uiLog.log(...messages);
        }
    }

    /**
     * Sets the UI log for this ship.
     * @param {UiDomWindowLog|null} uiLog - The UI log instance or null.
     * @returns {void}
     */
    setUiLog(uiLog) {
        this._uiLog = uiLog;
    }

    /**
     * Removes the UI log for this ship.
     * @returns {void}
     */
    removeUiLog() {
        this._uiLog = null;
    }

    /**
     * Total cargo currently stored (sum of all quantities).
     * Computed on request to avoid separate state tracking.
     * @returns {number} Total cargo units currently stored.
     */
    get cargoUsed() {
        let total = 0;
        for (const qty of Object.values(this.cargo)) {
            total += qty;
        }
        return total;
    }

    /**
     * Total available cargo space (capacity minus used).
     * Computed on request.
     * @returns {number} Cargo units available for storage.
     */
    get cargoAvailable() {
        return this.cargoCapacity - this.cargoUsed;
    }

    /**
     * Gets the ship's current hull integrity ratio.
     * @returns {number} Hull ratio from 0.0 (destroyed) to 1.0 (full health).
     */
    get hullRatio() {
        return this.hullIntegrity / this.maxHull;
    }

    /**
     * Gets the ship's current shield strength ratio.
     * @returns {number} Shield ratio from 0.0 (depleted) to 1.0 (full strength).
     */
    get shieldRatio() {
        return this.shield.strength / this.shield.maxStrength;
    }

    /**
     * Gets the ship's current cargo ratio.
     * @returns {number} Cargo ratio from 0.0 (empty) to 1.0 (full).
     */
    get cargoRatio() {
        return this.cargoCapacity > 0 ? this.cargoUsed / this.cargoCapacity : 0;
    }

    /**
     * Get how much of a given commodity is currently stored.
     * @param {string} type - CommodityType key
     * @returns {number} Quantity of the requested commodity in cargo.
     */
    getCargoAmount(type) {
        return this.cargo[type] || 0;
    }

    /**
     * Attempt to add cargo to this ship.
     * @param {string} type - CommodityType key
     * @param {number} amount - integer units to add
     * @returns {number} amount that could NOT be stored (leftover)
     */
    addCargo(type, amount) {
        amount = Math.max(0, Math.floor(amount));
        if (amount === 0) return 0;

        const available = Math.max(0, this.cargoCapacity - this.cargoUsed);
        const stored = Math.min(amount, available);
        if (stored > 0) {
            this.cargo[type] = (this.cargo[type] || 0) + stored;
            this.uiLog(`Picked Up ${Commodities[type].name} x ${stored}`);
        }
        return amount - stored;
    }

    /**
     * Remove cargo from this ship.
     * @param {string} type - CommodityType key
     * @param {number} amount - integer units to remove
     * @returns {number} amount actually removed
     */
    removeCargo(type, amount) {
        amount = Math.max(0, Math.floor(amount));
        if (amount === 0) return 0;

        const have = this.cargo[type] || 0;
        const removed = Math.min(amount, have);
        if (removed > 0) {
            const remaining = have - removed;
            if (remaining > 0) {
                this.cargo[type] = remaining;
            } else {
                delete this.cargo[type];
            }
        }
        return removed;
    }

    /**
     * Checks if the ship's cargo is at full capacity.
     * @returns {boolean} True if cargo is full, false otherwise.
     */
    isCargoFull() {
        return this.cargoUsed >= this.cargoCapacity;
    }

    /**
     * Starts retrieving cargo containers if cargo is not full.
     * @returns {boolean} True if started successfully.
     */
    startRetrievingCargo() {
        if (this.state !== 'Flying') {
            return false;
        }
        if (this.isRetrievingCargo == true) {
            this.uiLog('Retrieving cargo already started');
            return true;
        }
        if (this.isCargoFull()) {
            this.uiLog('Retrieving cargo aborted, no cargo room');
            return false;
        }
        this.stopJettison();
        this.isRetrievingCargo = true;
        this.uiLog('Retrieving cargo started');
        return true;
    }

    /**
     * Stops retrieving cargo containers.
     * @returns {boolean} True if stopped successfully.
     */
    stopRetrievingCargo() {
        if (this.isRetrievingCargo == false) {
            return false;
        }
        this.isRetrievingCargo = false;
        this.uiLog('Retrieving cargo stopped');
        return true;
    }

    /**
     * Gets the effective relationship with another ship, considering faction and hostiles list.
     * @param {Ship} otherShip - The other ship to check.
     * @returns {number} The relationship (FactionRelationship value).
     */
    getRelationship(otherShip) {
        if (!(otherShip instanceof Ship)) {
            return FactionRelationship.Neutral;
        }
        if (this.hostiles.includes(otherShip) || otherShip.hostiles.includes(this)) {
            return FactionRelationship.Hostile;
        }
        return this.faction.getRelationship(otherShip.faction);
    }

    /**
     * Sets up the ship's bounding box for collision detection.
     * @returns {void}
     */
    setupBoundingBox() {
        // Set a fixed bounding box size (20x20 units) and collision radius
        this.boundingBox.set(20, 20.0);
        this.radius = 20.0; // Used for broad-phase collision checks
    }

    /**
     * Initializes positions for engines, turrets, and lights.
     * @returns {void}
     */
    setupFeaturePoints() {
        // Initialize empty arrays for dynamic visual elements
        this.featurePoints = {
            engines: [], // Engine positions for thrust effects
            turrets: [], // Turret positions
            fixedWeapons: [], // Fixed gun positions
            lights: []   // Light positions for visual indicators
        };
    }

    /**
     * Configures the ship's particle trail based on the rearmost engine position.
     * Must be called after `setupFeaturePoints()`.
     * @returns {void}
     */
    setupTrail() {
        if (!this.featurePoints?.engines || this.featurePoints.engines.length === 0) {
            // Fallback for ships with no engines (should never happen)
            this.trail = new Trail(2, 1.0, 3.0);
            this.trailPosition = 0.0;
            return;
        }

        // Find the rearmost engine (most negative y)
        this.trailPosition = 0.0;
        for (let i = 0.0; i < this.featurePoints.engines.length; i++) {
            const engine = this.featurePoints.engines[i];
            if (engine.y > this.trailPosition || this.trailPosition === 0.0) {
                this.trailPosition = engine.y;
            }
        }

        // Create the trail using wing colour
        this.trail = new Trail(2, 1.0, 3.0, this.colours.wings.toRGBA(0.5));
    }

    /**
     * Sets up turrets from featurePoints.turrets.
     * @returns {void}
     */
    setupTurrets() {
        this.turrets = [];
        for (const feature of this.featurePoints.turrets) {
            const relativePosition = new Vector2D(feature.x, feature.y);
            this.turrets.push(new Turret(relativePosition, feature.radius));
        }
    }

    /**
     * Sets up fixed weapons from featurePoints.fixedWeapons.
     * @returns {void}
     */
    setupFixedWeapons() {
        this.fixedWeapons = this.featurePoints.fixedWeapons.map(feature =>
            new FixedWeapon(new Vector2D(feature.x, feature.y), feature.radius)
        );
    }

    /**
     * Marks the ship as despawned and removes it from the landed object.
     * @override
     * @returns {void}
     */
    despawn() {
        super.despawn();
        if (this.dockingContext?.target) {
            // Remove the ship from the landed object (e.g., planet) if applicable
            if (this.dockingContext.target instanceof CelestialBody) {
                this.dockingContext.target.removeLandedShip(this);
            }
        }
        console.log(`${this.constructor.name}: DESPAWN ${this.getName()}`);
    }

    /**
     * Generates a random blue shade for the cockpit.
     * @returns {Colour} A blue-tinted colour object.
     */
    generateRandomWindowColour() {
        const colours = [Colour.GreenBlue, Colour.Blue, Colour.BluePurple, Colour.GreenBlueLight, Colour.BlueLight, Colour.BluePurpleLight, Colour.GreenBlueDark, Colour.BlueDark, Colour.BluePurpleDark];
        return colours[Math.floor(Math.random() * colours.length)];
    }

    /**
     * Generates a fully random colour for the wings.
     * @returns {Colour} A random colour object.
     */
    generateRandomColor() {
        const colours = [Colour.Red, Colour.RedOrange, Colour.Orange, Colour.OrangeYellow, Colour.Yellow, Colour.YellowGreen, Colour.Green, Colour.GreenBlue, Colour.Blue, Colour.BluePurple, Colour.Purple, Colour.PurpleRed, Colour.RedLight, Colour.RedOrangeLight, Colour.OrangeLight, Colour.OrangeYellowLight, Colour.YellowLight, Colour.YellowGreenLight, Colour.GreenLight, Colour.GreenBlueLight, Colour.BlueLight, Colour.BluePurpleLight, Colour.PurpleLight, Colour.PurpleRedLight, Colour.RedDark, Colour.RedOrangeDark, Colour.OrangeDark, Colour.OrangeYellowDark, Colour.YellowDark, Colour.YellowGreenDark, Colour.GreenDark, Colour.GreenBlueDark, Colour.BlueDark, Colour.BluePurpleDark, Colour.PurpleDark, Colour.PurpleRedDark];
        return colours[Math.floor(Math.random() * colours.length)];
    }

    /**
     * Generates a random grey shade for the hull.
     * @returns {Colour} A grey colour object.
     */
    generateRandomGrey() {
        const colours = [
            //Colour.Red, Colour.RedOrange, Colour.Orange, Colour.OrangeYellow, Colour.Yellow, Colour.YellowGreen, Colour.Green, Colour.GreenBlue, Colour.Blue, Colour.BluePurple, Colour.Purple, Colour.PurpleRed, Colour.RedLight, Colour.RedOrangeLight, Colour.OrangeLight, Colour.OrangeYellowLight, Colour.YellowLight, Colour.YellowGreenLight, Colour.GreenLight, Colour.GreenBlueLight, Colour.BlueLight, Colour.BluePurpleLight, Colour.PurpleLight, Colour.PurpleRedLight, Colour.RedDark, Colour.RedOrangeDark, Colour.OrangeDark, Colour.OrangeYellowDark, Colour.YellowDark, Colour.YellowGreenDark, Colour.GreenDark, Colour.GreenBlueDark, Colour.BlueDark, Colour.BluePurpleDark, Colour.PurpleDark, Colour.PurpleRedDark,
            Colour.White, Colour.Grey, Colour.WhiteLight, Colour.GreyLight, Colour.BlackLight, Colour.WhiteDark, Colour.GreyDark,
            //Colour.Black, Colour.BlackDark
        ];
        return colours[Math.floor(Math.random() * colours.length)];
    }

    /**
     * @param {'cockpit'|'wings'|'hull'} component - The colour component.
     * @returns {Colour} The colour ref.
     */
    getColour(component) {
        return this.colours[component];
    }

    /**
     * @param {{cockpit: Colour, wings: Colour, hull: Colour}} newColours - The colours to apply.
     * @returns {void}
     */
    setColours(newColours) {
        if (this.colours.cockpit !== newColours.cockpit) {
            this.colours.cockpit = newColours.cockpit;
        }
        if (this.colours.hull !== newColours.hull) {
            this.colours.hull = newColours.hull;
        }
        if (this.colours.wings !== newColours.wings) {
            this.colours.wings = newColours.wings;
            this.trail.colour = this.colours.wings.toRGBA(0.5);
        }
    }

    /**
     * Sets the pilot for this ship.
     * @param {Pilot} pilot - The pilot to control the ship.
     * @returns {void}
     */
    setPilot(pilot) {
        this.pilot = pilot;
        this._ensureNameIsSet();
    }

    /**
     * Transitions the ship to a new state, resetting animation time.
     * @param {string} newState - The state to transition to (e.g., 'Flying', 'Landing').
     * @returns {void}
     */
    setState(newState) {
        const previousState = this.state;

        if (!this.stateHandlers[newState]) {
            console.warn(`Invalid state transition attempted: ${newState}`);
            return;
        }

        if (newState === 'Disabled' || newState === 'Exploding') {
            this.debugLog(() => console.log(`${this.constructor.name}: new state: ${newState}, light mode: Flicker, original light mode: ${this.lightMode}`));
            this.lightMode = 'Flicker';
        } else if ((previousState === 'Disabled' || previousState === 'Exploding') && this.lightMode === 'Flicker') {
            this.debugLog(() => console.log(`${this.constructor.name}: new state: ${newState}, light mode: Normal, original light mode: ${this.lightMode}`));
            this.lightMode = 'Normal';
        }

        this.state = newState;
        this.animationTime = 0.0; // Reset animation timer for new state

        if (previousState !== newState) {
            //     this.uiLog(`State: ${previousState} -> ${newState}`);
            this.debugLog(() => console.log(`${this.constructor.name}: State: ${previousState} -> ${newState}`));
        }

        // Ensure we stop Jettisoning or Pickup if we stop flying
        if (newState !== 'Flying') {
            if (this.isJettisoningCargo) {
                this.stopJettison();
            }
            if (this.isRetrievingCargo) {
                this.stopRetrievingCargo();
            }
        }
        if (newState !== 'Landed') this.miningEnabled = false;
    }

    /**
     * Sets the ship's current target.
     * @param {GameObject|null} target - The target object (e.g., planet, asteroid).
     * @returns {void}
     */
    setTarget(target) {
        this.target = target;
    }

    /**
     * Clears the ship's current target.
     * @returns {void}
     */
    clearTarget() {
        this.target = null;
    }

    /**
     * Sets the desired rotation angle for the ship.
     * @param {number} angle - The target angle in radians.
     * @returns {void}
     */
    setTargetAngle(angle) {
        this.targetAngle = normaliseAngle(angle);
    }

    /**
     * Toggles the ship's thrust state.
     * @param {boolean} thrusting - Whether to apply thrust.
     * @returns {void}
     */
    applyThrust(thrusting) {
        if (this.state === 'Flying') {
            this.isThrusting = thrusting == true;
        } else {
            this.isThrusting = false;
        }
    }

    /**
     * Toggles the ship's braking state.
     * @param {boolean} braking - Whether to apply brakes.
     * @returns {void}
     */
    applyBrakes(braking) {
        //When we stop breaking we also clear the turning
        if (this.isBraking && !braking) {
            this.setTargetAngle(this.angle);
        }
        this.isBraking = braking;
    }

    /**
     * Starts mining if conditions are met (landed on asteroid with cargo space).
     * @returns {boolean} True if started successfully.
     */
    startMining() {
        if (this.state === 'Landed' && this.dockingContext?.target instanceof Asteroid && !this.isCargoFull()) {
            this.miningEnabled = true;
            this.uiLog('Mining started');
            return true;
        }
        return false;
    }

    /**
     * Stops mining.
     * @returns {void}
     */
    stopMining() {
        if (this.miningEnabled) {
            this.miningEnabled = false;
            this.uiLog('Mining stopped');
        }
    }

    /**
     * Checks if the ship can land on a target (planet or asteroid).
     * @param {CelestialBody|Asteroid} target - The target to land on.
     * @returns {boolean} True if landing is possible, false otherwise.
     */
    canLand(target) {
        if (!target || !target.position || this.state !== 'Flying') return false;
        if (target instanceof Asteroid && target.dockingContext && target.dockingContext.status === 'active' && target.dockingContext.requester !== this) return false;

        // Calculate distance to target center
        this._scratchDistanceToTarget.set(this.position).subtractInPlace(target.position);
        const distanceToTargetCenter = this._scratchDistanceToTarget.magnitude();

        // Calculate relative speed to target
        this._scratchVelocityDelta.set(this.velocity).subtractInPlace(target.velocity || new Vector2D(0.0, 0.0));
        const relativeSpeed = this._scratchVelocityDelta.magnitude();

        // Check landing conditions based on target type
        if (target instanceof CelestialBody || target instanceof Asteroid) {
            return distanceToTargetCenter <= target.radius + 25 && relativeSpeed <= Ship.LANDING_SPEED * 1.1;
        }
        return false;
    }

    /**
     * Determines if this ship can board the target ship.
     * @param {Ship} targetShip - Ship being evaluated for boarding.
     * @returns {boolean} True if boarding is possible, false otherwise.
     */
    canBoard(targetShip) {
        if (!targetShip || !(targetShip instanceof Ship)) return false;
        if (targetShip.state !== 'Disabled') return false;
        if (targetShip.dockingContext && targetShip.dockingContext.status === 'active' && targetShip.dockingContext.requester !== this) return false;
        if (targetShip.position.distanceTo(this.position) > targetShip.radius) return false;
        return true;
    }

    /**
     * Determines if this ship can dock with the target ship.
     * @param {Ship} targetShip - Ship being evaluated for docking.
     * @returns {boolean} True if docking is possible, false otherwise.
     */
    canDock(targetShip) {
        if (!targetShip || !(targetShip instanceof Ship)) return false;
        if (targetShip.state !== 'Flying') return false;
        if (targetShip.dockingContext && targetShip.dockingContext.status === 'active' && targetShip.dockingContext !== this.dockingContext) return false;
        if (targetShip.position.distanceTo(this.position) > targetShip.radius) return false;
        return true;
    }

    /**
     * Initiates landing on a target, setting up animation and state.
     * @param {Planet|Asteroid} target - The target to land on.
     * @returns {boolean} True if landing is initiated, false otherwise.
     */
    initiateLanding(target) {
        if (this.canLand(target)) {
            if (this.dockingContext && this.dockingContext.target === target && this.dockingContext.status === 'pending') {
                this.dockingContext.status = 'active';
            } else {
                this.createDockingContext(target);
            }

            if (!this.dockingContext) {
                throw new TypeError('dockingContext is missing on Landed ship');
            }

            this.setState('Landing');
            this.startPosition.set(this.velocity).multiplyInPlace(1.0 / 60.0).addInPlace(this.position).subtractInPlace(this.dockingContext.target.position);
            if (this.dockingContext.target instanceof Planet) {
                this.endPosition.set(this.position)
                    .subtractInPlace(this.dockingContext.target.position)
                    .normaliseInPlace()
                    .multiplyInPlace(this.dockingContext.target.radius * randomBetween(-0.75, 0.75));
                if (this.trail) {
                    // Increase trail decay during landing
                    this.trail.decayMultiplier = 2.0;
                }
            } else if (this.dockingContext.target instanceof Asteroid) {
                this.endPosition.set(0.0, 0.0);
                this.startAngle = this.angle;
            }
            this.isThrusting = false;
            this.isBraking = false;
            this.uiLog(`Landing initiated on ${this.dockingContext.target.constructor.name} ${this.dockingContext.target.name || ''}`);
            return true;
        }
        this.uiLog('Landing aborted: cannot land on target');
        return false;
    }

    /**
     * Initiates landing on a target, setting up animation and state.
     * @param {Ship} target - The target to land on.
     * @returns {boolean} True if landing is initiated, false otherwise.
     */
    initiateBoarding(target) {
        if (this.canBoard(target)) {
            // Reuse existing pending context if present, otherwise create new active one
            if (this.dockingContext && this.dockingContext.target === target && this.dockingContext.status === 'pending') {
                this.dockingContext.status = 'active';
            } else {
                // Create a docking context for this boarded ship
                this.createDockingContext(target);
            }

            if (!this.dockingContext) {
                throw new TypeError('dockingContext is missing on Landed ship');
            }

            this.setState('Landing');
            this.startPosition.set(this.velocity).multiplyInPlace(1.0 / 60.0).addInPlace(this.position).subtractInPlace(this.dockingContext.target.position);
            this.endPosition.set(0.0, 0.0);
            this.startAngle = this.angle;
            this.isThrusting = false;
            this.isBraking = false;
            this.uiLog(`Boarding ${this.dockingContext.target.name || 'disabled ship'}`);
            return true;
        }
        this.uiLog('Boarding aborted: target not boardable');
        return false;
    }
    /**
     * Initiates docking to target, setting up animation and state.
     * @param {Ship} target - The target to dock with.
     * @returns {boolean} True if docking is initiated, false otherwise.
     */
    initiateDocking(target) {
        if (!this.dockingContext) {
            throw new TypeError('dockingContext is missing on Landed ship');
        }
        if (this.canDock(target)) {
            if (this.dockingContext.target === target) {
                if (this.dockingContext.status === 'pending') {
                    this.dockingContext.status = 'active';
                }
                if (target.state === 'Flying') {
                    target.dockingContext = this.dockingContext;
                    target.initiateDocking(this);
                }
            }

            this.setState('Landing');
            this.startPosition.set(this.velocity).multiplyInPlace(1.0 / 60.0).addInPlace(this.position).subtractInPlace(target.position);
            this.endPosition.set(0.0, 0.0);
            this.startAngle = this.angle;
            this.isThrusting = false;
            this.isBraking = false;
            this.uiLog(`Docking with ${target.name || 'unknown ship'}`);
            return true;
        }
        this.uiLog('Docking aborted: target not dockable');
        return false;
    }

    /**
     * Initiates takeoff from the landed object.
     * @returns {boolean} True if takeoff is initiated, false otherwise.
     */
    initiateTakeoff() {
        const landedObject = this.dockingContext?.target;

        if (this.state !== 'Landed' || !landedObject) {
            this.uiLog('Takeoff aborted: not landed on any object');
            return false;
        }

        this.setState('TakingOff');
        if (!(landedObject instanceof Ship)) {
            this.uiLog(`Takeoff initiated from ${landedObject.constructor.name} ${landedObject.name || ''}`);
        }

        if (this.target && this.target !== landedObject) {
            this.startPosition.set(this.position).subtractInPlace(landedObject.position);
            this.endPosition.set(this.target.position).subtractInPlace(landedObject.position).normaliseInPlace().multiplyInPlace(landedObject.radius * 1.5);
        } else {
            if (landedObject instanceof Asteroid || landedObject instanceof Ship) {
                this.endPosition.setFromPolar(1.0, this.angle).multiplyInPlace(landedObject.radius * 1.5);
            } else {
                this.endPosition.setFromPolar(1.0, randomBetween(-Math.PI, Math.PI)).multiplyInPlace(landedObject.radius * 1.5);
            }
            this.startPosition.set(this.position).subtractInPlace(landedObject.position);
        }

        this.targetAngle = this._scratchRadialOut.set(this.endPosition).subtractInPlace(this.startPosition).getAngle();
        if (landedObject instanceof Planet) {
            // Start in the right direction
            this.startAngle = this.angle = this.targetAngle;
            // Remove ship from planet's landed list if applicable
            landedObject.removeLandedShip(this);
            if (this.trail) {
                // Reset trail decay
                this.trail.decayMultiplier = 1.0;
                //Clear the trail so we do not get artifacts
                this.trail.clear();
            }
        } else {
            this.startAngle = this.targetAngle = this.angle;
        }

        return true;
    }

    /**
     * Initiates a hyperjump through a jump gate.
     * @param {JumpGate|null} gate - The jump gate to use; finds closest if null.
     * @returns {boolean} True if hyperjump is initiated, false otherwise.
     */
    initiateHyperjump(gate = null) {
        // Find closest jump gate if none provided
        if (!gate) {
            gate = this.starSystem.getClosestJumpGate(this, null);
            if (!gate) {
                return false;
            }
        }

        // Check if ship is within gate's overlap area
        if (!gate.overlapsPoint(this.position)) {
            this.uiLog('Hyperjump aborted: not inside gate');
            return false;
        }

        this.setState('JumpingOut');
        this.jumpGate = gate;
        this.startPosition.set(this.position);
        this.startAngle = this.angle;
        this.lastJumpTime = this.age;
        this.isThrusting = false;
        this.isBraking = false;

        this.uiLog(`Hyperjump initiated from ${gate.lane.source.name} to ${gate.lane.target.name}`);
        return true;
    }

    /**
     * Fires all the ship's weapons.
     * @returns {void}
     */
    fire() {
        if (this.state !== 'Flying') return;
        this.fireFixedWeapons();
        this.fireTurrets();
    }

    /**
     * Fires the ship's fixed weapons.
     * @returns {void}
     */
    fireFixedWeapons() {
        if (this.state !== 'Flying') return;
        for (const fixedWeapon of this.fixedWeapons) {
            fixedWeapon.fire(this, this.starSystem.projectileManager);
        }
    }

    /**
     * Fires the ship's turrets.
     * @returns {void}
     */
    fireTurrets() {
        if (this.state !== 'Flying') return;
        for (const turret of this.turrets) {
            turret.fire(this, this.starSystem.projectileManager);
        }
    }

    /**
     * Cycles the turret mode to the next available mode.
     * @returns {void}
     */
    cycleTurretMode() {
        const modes = ['Full-auto', 'Auto-target', 'Target-only', 'Disabled'];
        const currentIndex = modes.indexOf(this.turretMode);
        const nextIndex = (currentIndex + 1.0) % modes.length;
        this.turretMode = modes[nextIndex];
    }

    /**
     * Starts the jettison process if the ship is flying.
     * @returns {boolean} True if started successfully.
     */
    startJettison() {
        if (this.state !== 'Flying') {
            return false;
        }
        if (this.isJettisoningCargo == true) {
            this.uiLog('Jettison already started');
            return true;
        }
        if (this.cargoUsed == 0) {
            this.uiLog('Jettison aborted, no cargo');
            return false;
        }
        this.stopRetrievingCargo();
        this.isJettisoningCargo = true;
        this.nextJettisonTime = 0.0;
        this.uiLog('Jettison started');
        return true;
    }

    /**
     * Stops the jettison process.
     * @returns {boolean} True if stopped successfully.
     */
    stopJettison() {
        if (this.isJettisoningCargo == false) {
            return false;
        }
        this.isJettisoningCargo = false;
        this.uiLog('Jettison stopped');
        return true;
    }

    /**
     * Applies damage to the ship, processing through shields and hull.
     * @param {number} damage - Amount of damage to apply.
     * @param {Vector2D} hitPosition - World-space position of the hit.
     * @param {Ship} source - Ship causing damage.
     * @returns {void}
     */
    takeDamage(damage, hitPosition, source) {
        if (source instanceof Ship && isValidAttackTarget(this, source, false)) {
            this.lastAttacker = source;
            // Add to hostiles if Hostile or deliberately targeted (ensured by projectile logic)
            const relationship = this.getRelationship(source);
            if ((relationship === FactionRelationship.Hostile || source.target === this) && !this.hostiles.includes(source)) {
                this.hostiles.push(source);
            }
        }

        let excessDamage = damage;
        if (this.shield && this.shield.state == Shield.State.ACTIVE_UP) {
            excessDamage = this.shield.takeDamage(damage, hitPosition, this.position, this.age);
        }

        //if protection time is active or a Player take no hull damage
        //FIXME: remove player protection
        if (this.pilot instanceof PlayerPilot || (this.protectionTime > 0.0 && this !== source)) {
            excessDamage = 0.0;
        }

        if (excessDamage > 0.0) {
            if (this.hullIntegrity < 0.0) {
                excessDamage = 1.0;
            }
            this.hullIntegrity = Math.max(this.hullIntegrity - excessDamage, -50.0);
        }

        if (this.pilot instanceof AiPilot) {
            this.pilot.onDamage(damage, source);
        }
    }

    /**
     * Updates the ship's state and visuals each frame.
     * @param {number} deltaTime - Time elapsed since the last update in seconds.
     * @returns {void}
     */
    update(deltaTime) {
        if (this.despawned) return; // Skip updates for despawned ships

        this._ensureNameIsSet();

        this.age += deltaTime; // Increment ship age for animations

        if (this.protectionTime > 0.0) {
            this.protectionTime = Math.max(0.0, this.protectionTime - deltaTime);
        }

        // Log NaN position errors in debug mode
        if (isNaN(this.position.x)) {
            this.debugLog(() => console.log(`${this.constructor.name}: Position became NaN`));
        }

        // Remove despawned ships from hostiles without allocations
        for (let i = this.hostiles.length - 1.0; i >= 0.0; i--) {
            if (!isValidAttackTarget(this, this.hostiles[i], false)) {
                removeAtIndexInPlace(i, this.hostiles);
            }
        }

        if (this.lastAttacker && !isValidAttackTarget(this, this.lastAttacker, false)) {
            if (this.hostiles.length > 0.0) {
                this.lastAttacker = this.hostiles[0];
            } else {
                this.lastAttacker = null;
            }
        }

        if (this.target?.isDespawned()) {
            this.clearTarget();
        }

        // Update turrets and fixed weapons
        for (const turret of this.turrets) {
            turret.update(deltaTime, this);
        }
        for (const fixedWeapon of this.fixedWeapons) {
            fixedWeapon.update(deltaTime);
        }

        // Update shield
        if (this.shield) {
            this.shield.update(deltaTime, this.age);
        }

        // Ensure we stop Jettisoning or Pickup if we stop flying
        if (this.state != 'Flying') {
            if (this.isJettisoningCargo) {
                this.stopJettison();
            }
            if (this.isRetrievingCargo) {
                this.stopRetrievingCargo();
            }
        }

        // Call the appropriate state handler
        const handler = this.stateHandlers[this.state];
        if (handler) {
            handler(deltaTime);
        } else {
            console.warn(`No handler for state: ${this.state}`);
        }

        // Update trail position and visuals
        this._scratchThrustVector.set(-Math.sin(this.angle), Math.cos(this.angle))
            .multiplyInPlace(this.trailPosition * this.shipScale)
            .addInPlace(this.position);
        if (this.trail) {
            this.trail.update(deltaTime, this._scratchThrustVector, this.angle, this.debug);
        }

        // Update thrust animation timer
        if (this.isThrusting) {
            this.thrustTime += deltaTime * 2.0;
            this.thrustTime = Math.min(1, this.thrustTime);
        } else {
            this.thrustTime -= deltaTime;
            this.thrustTime = Math.max(0.0, this.thrustTime);
        }
    }

    /**
     * Jettisons up to `count` cargo containers from the ship's hold, starting from first available commodity type.
     * Each container holds 1-25 units (random). Stops early if no cargo remains.
     * @param {number} count - Maximum number of containers to dump.
     * @param {Vector2D|null} position - World position to spawn containers (defaults to `this.position`).
     * @returns {boolean} True if all `count` containers were successfully dumped, false if stopped early due to no cargo.
     */
    jettisonRandomCargoContainers(count = 1, position = null) {
        if (count <= 0) return false;
        if (!position) position = this.position;

        let dumped = false;
        for (let i = count; i > 0; i--) {
            for (const type of Object.keys(this.cargo)) {
                const amount = this.getCargoAmount(type);
                if (amount > 0) {
                    const maxDump = Math.min(10, amount);
                    const dumpAmount = Math.floor(Math.random() * maxDump) + 1;
                    const removed = this.removeCargo(type, dumpAmount);
                    if (removed > 0) {
                        this.starSystem.cargoContainerManager.spawn(position, this.velocity, type, removed);
                        this.uiLog(`Jettisoned ${Commodities[type].name} x ${removed}`);
                        dumped = true;
                    }
                    break;
                }
            }
            // Stop if no cargo left
            if (!dumped || this.cargoUsed === 0) {
                break;
            }
        }

        return dumped;
    }

    /**
     * Updates the ship in the 'Flying' state, handling rotation and movement.
     * @param {number} deltaTime - Time elapsed since the last update in seconds.
     * @returns {void}
     */
    updateFlying(deltaTime) {
        // Check for Disabled or Exploding state transitions
        if (this.hullIntegrity <= this.disabledThreshold) {
            this.setState('Disabled');
            this.hullIntegrity = this.disabledThreshold;
            this.isThrusting = false;
            this.isBraking = false;
            this.shield.deactivate();
            this.target = null;
            if (this.state == "Flying" || this.state == "Disabled") {
                this.dockingContext = null;
            } else {
                throw new TypeError(`dockingContext is removed from on ship in state: ${this.state}`);
            }
            this.protectionTime = 5.0;

            this._getRandomPointInBoundingBox(this._scratchExplosionPos);
            this._applyExplosionImpulse(this._scratchExplosionPos, this.explosionForce, this.explosionTorque);
            this.starSystem.particleManager.spawnExplosion(this._scratchExplosionPos, this.radius * 0.5, this.velocity);
            this.uiLog('Ship disabled!');
            return;
        }

        // Jettison cargo if process is active
        if (this.isJettisoningCargo) {
            this.nextJettisonTime += deltaTime;
            const JETTISON_INTERVAL = 0.5; // 5 containers per second
            if (this.nextJettisonTime >= JETTISON_INTERVAL) {
                this.nextJettisonTime -= JETTISON_INTERVAL;
                if (!this.jettisonRandomCargoContainers(1)) {
                    this.stopJettison();
                }
            }
        }


        if (this.isBraking) {
            // Align the desired facing with the opposite of the current velocity vector
            if (this.velocity.squareMagnitude() > 0.0) {
                const velAngle = Math.atan2(-this.velocity.x, this.velocity.y);
                this.setTargetAngle(velAngle);
            }
        }

        // Rotate towards target angle
        const angleDiff = normaliseAngle(this.targetAngle - this.angle);
        this.angle += Math.min(Math.max(angleDiff, -this.rotationSpeed * deltaTime), this.rotationSpeed * deltaTime);
        this.angle = normaliseAngle(this.angle);

        if (this.isBraking && Math.abs(angleDiff) < 0.01) {
            //If we are slower tan 1 frame of acceleration come to a complete stop
            if (this.velocity.squareMagnitude() < (((1.0 / 60.0) * this.thrust) ** 2)) {
                this.velocity.set(Vector2D.Zero);
            } else {
                this.isThrusting = true;
            }
        }

        if (this.isThrusting) {
            // Apply thrust in the direction the ship is facing
            this._scratchThrustVector.set(Math.sin(this.angle), -Math.cos(this.angle)).multiplyInPlace(this.thrust * deltaTime);
            this.velocity.addInPlace(this._scratchThrustVector);
        }

        // Cap velocity to maxVelocity
        const speedSquared = this.velocity.squareMagnitude();
        if (speedSquared > this.maxVelocity * this.maxVelocity) {
            const scale = this.maxVelocity / Math.sqrt(speedSquared);
            this.velocity.multiplyInPlace(scale);
        }

        // Update position based on velocity
        this._scratchVelocityDelta.set(this.velocity).multiplyInPlace(deltaTime);
        this.position.addInPlace(this._scratchVelocityDelta);

        // Auto-pickup cargo containers if enabled
        if (this.isRetrievingCargo) {
            const overlapping = this.starSystem.cargoContainerManager.getOverlappingContainers(this);
            for (const container of overlapping) {
                const availableSpace = this.cargoCapacity - this.cargoUsed;
                if (availableSpace > 0) {
                    const amountToTake = Math.min(container.amount, availableSpace);
                    if (this.starSystem.cargoContainerManager.pickupFromContainer(container, amountToTake)) {
                        this.addCargo(container.commodityType, amountToTake);
                    }
                }
            }
            if (this.isCargoFull()) {
                this.stopRetrievingCargo();
            }
        }
    }

    /**
     * Updates the ship in the 'Landing' state, animating the landing process.
     * @param {number} deltaTime - Time elapsed since the last update in seconds.
     * @returns {void}
     */
    updateLanding(deltaTime) {
        this.animationTime += deltaTime;
        const t = Math.min(this.animationTime / this.animationLandingDuration, 1.0);

        if (!this.dockingContext) {
            throw new TypeError('dockingContext is missing on Landed ship');
        }
        const target = this == this.dockingContext.target ? this.dockingContext.requester : this.dockingContext.target;
        // Adjust scale based on target type
        if (target instanceof Planet) {
            this.shipScale = 1.0 - t; // Shrink from 1.0 to 0.0 for planets
        } else if (target instanceof Asteroid) {
            this.shipScale = lerp(1.0, 0.8, t); // Shrink from 1.0 to 0.8 for asteroids
            // Rotate with asteroid's spin
            const currentAngularVelocity = t * target.spinSpeed;
            this.angle = normaliseAngle(this.angle + currentAngularVelocity * deltaTime);
        } else if (target instanceof Ship) {
            this.angle = normaliseAngle(lerp(this.startAngle, target.angle, t));
        }

        // Interpolate position
        this.position.lerpInPlace(this.startPosition, this.endPosition, t).addInPlace(target.position);

        // Complete landing when animation finishes
        if (t >= 1.0) {
            this.setState('Landed');
            //this.uiLog(`Landing complete on ${this.dockingContext.landedObject.constructor.name} ${this.dockingContext.landedObject.name || ''}`);
            if (target instanceof Planet) {
                this.shipScale = 0.0;
                target.addLandedShip(this);
                //FIXME: add a shield method to instant recharge.
                this.shield.state = Shield.State.ACTIVE_UP;
                this.shield.strength = this.shield.maxStrength;
                this.trail.clear();
            } else if (target instanceof Asteroid) {
                this.shipScale = 0.8;
                this.startAngle = normaliseAngle(this.angle - target.spin);
            } else if (target instanceof Ship) {
                if (target !== this) {
                    this.position.set(this.endPosition).addInPlace(target.position);
                    this.angle = target.angle;
                }
            }
        }
    }

    /**
     * Updates the ship in the 'Landed' state, keeping it attached to the target.
     * @param {number} deltaTime - Time elapsed since the last update in seconds.
     * @returns {void}
     */
    updateLanded(deltaTime) {
        if (this.dockingContext?.target instanceof Asteroid) {
            // Stay attached to asteroid, matching position, velocity, and rotation
            this.position.set(this.dockingContext.target.position);
            this.velocity.set(this.dockingContext.target.velocity);
            this.angle = this.dockingContext.target.spin + this.startAngle;
        } else if (this.dockingContext?.target instanceof Ship) {
            // The docked target (context.target) is the anchor and stays put; any other
            // ship (the requester) follows it to stay attached without snapping.
            const anchor = this.dockingContext.target;
            if (this !== anchor) {
                this.velocity.set(anchor.velocity);
                this.position.set(anchor.position);
                this.angle = anchor.angle;
            }
        }

        // Mining logic
        if (this.dockingContext?.target instanceof Asteroid && this.miningEnabled && !this.isCargoFull()) {
            this.miningTimer += deltaTime;
            if (this.miningTimer >= 1.0) {
                this.miningTimer = 0.0;
                const commodity = Math.random() < 0.5 ? CommodityType.METALLIC_ORES : CommodityType.WATER;
                const amount = Math.floor(Math.random() * 5) + 1;
                const leftover = this.addCargo(commodity, amount);
                if (leftover > 0) {
                    this.miningEnabled = false;
                }
            }
        } else if (this.miningEnabled) {
            this.miningEnabled = false;
        }
    }

    /**
     * Updates the ship in the 'TakingOff' state, animating the takeoff process.
     * @param {number} deltaTime - Time elapsed since the last update in seconds.
     * @returns {void}
     */
    updateTakingOff(deltaTime) {
        this.animationTime += deltaTime;

        if (!this.dockingContext) {
            throw new TypeError('dockingContext is missing on Landed ship');
        }
        const target = this == this.dockingContext.target ? this.dockingContext.requester : this.dockingContext.target;

        const t = Math.min(this.animationTime / this.animationLandingDuration, 1.0);

        // Adjust scale based on target type
        if (target instanceof Planet) {
            this.shipScale = t; // Grow from 0.0 to 1 for planets
        } else if (target instanceof Asteroid) {
            this.shipScale = lerp(0.8, 1.0, t); // Grow from 0.8 to 1 for asteroids
        } else if (target instanceof Ship) {
            //No animation for ships
            this.setState('Flying');
            this.shipScale = 1.0;
            this.destroyDockingContext();
        }

        // Interpolate position and angle
        this.position.lerpInPlace(this.startPosition, this.endPosition, t).addInPlace(target.position);
        this.angle = normaliseAngle(lerp(this.startAngle, this.targetAngle, t));

        // Complete takeoff when animation finishes
        if (t >= 1.0) {
            this.setState('Flying');
            //this.uiLog('Takeoff complete');
            this.setTargetAngle(this.angle);
            this.shipScale = 1.0;
            // Calculate takeoff velocity
            this._scratchVelocityDelta.set(this.endPosition)
                .subtractInPlace(this.startPosition)
                .divideInPlace(this.animationLandingDuration);
            this.velocity.set(target.velocity)
                .addInPlace(this._scratchVelocityDelta);
            this.destroyDockingContext();
        }
    }

    /**
     * Updates the ship in the 'JumpingOut' state, animating the exit jump.
     * @param {number} deltaTime - Time elapsed since the last update in seconds.
     * @returns {void}
     */
    updateJumpingOut(deltaTime) {
        this.animationTime += deltaTime;
        if (!this.jumpGate) {
            return;
        }
        const t = remapClamp(this.animationTime, 0.0, this.animationJumpingDuration, 0.0, 1.0);

        const landRatio = 0.25;

        if (t < landRatio) {
            const landTime = remapClamp(t, 0.0, landRatio, 0.0, 1.0);
            // First half: Shrink and move to gate
            this.shipScale = remapClamp(landTime, 0.0, 1.0, 1.0, 0.25);
            this.position.lerpInPlace(this.startPosition, this.jumpGate.position, landTime);
            this._scratchRadialOut.set(this.jumpGate.position).normaliseInPlace();
            const desiredAngle = Math.atan2(this._scratchRadialOut.x, -this._scratchRadialOut.y);
            this.angle = lerp(this.startAngle, desiredAngle, landTime);
            this.targetAngle = this.angle;
        } else {
            // Second half: Stretch and accelerate outward
            const easedT = remapClamp(t, landRatio, 1.0, 0.0, 1.0);
            const progress = easedT ** 2.0;
            this.stretchFactor = 1 + progress * 9.0;
            this._scratchRadialOut.set(this.jumpGate.position).normaliseInPlace();
            const maxDistance = 10000.0;
            this._scratchVelocityDelta.set(this._scratchRadialOut).multiplyInPlace(maxDistance * progress);
            this.position.set(this.jumpGate.position).addInPlace(this._scratchVelocityDelta);
        }

        // Transition to JumpingIn when animation completes
        if (t >= 1.0) {
            const oldSystem = this.starSystem;
            this.starSystem = this.jumpGate.lane.target;
            //this.uiLog(`Hyperjump completed from ${oldSystem.name} to ${this.starSystem.name}`);
            this.setState('JumpingIn');
            this.trail.clear();
            // Update star system ship lists
            removeObjectFromArrayInPlace(this, oldSystem.ships);
            this.starSystem.ships.push(this);
            this.jumpGate = this.jumpGate.lane.targetGate;
        }
    }

    /**
     * Updates the ship in the 'JumpingIn' state, animating the entry jump.
     * @param {number} deltaTime - Time elapsed since the last update in seconds.
     * @returns {void}
     */
    updateJumpingIn(deltaTime) {
        this.animationTime += deltaTime;
        if (!this.jumpGate) {
            return;
        }
        const t = remapClamp(this.animationTime, 0.0, this.animationJumpingDuration, 0.0, 1.0);

        const jumpInRatio = 0.75;
        if (t < jumpInRatio) {
            // First half: Stretched and decelerating
            const easedT = remapClamp(t, 0.0, jumpInRatio, 1.0, 0.0);
            const progress = easedT ** 2.0;
            this.stretchFactor = 1 + progress * 9.0;
            this._scratchRadialOut.set(this.jumpGate.position).normaliseInPlace();
            const maxDistance = 10000.0;
            this._scratchVelocityDelta.set(this._scratchRadialOut).multiplyInPlace(maxDistance * progress);
            this.position.set(this.jumpGate.position).addInPlace(this._scratchVelocityDelta);
        } else {
            const takeOffTime = remapClamp(t, jumpInRatio, 1.0, 0.0, 1.0);
            // Second half: Expand and stop
            this.shipScale = remapClamp(takeOffTime, 0.0, 1.0, 0.25, 1.0);
            this.stretchFactor = 1.0;
            this.velocity.set(0.0, 0.0);
            this.startPosition.set(this._scratchRadialOut).multiplyInPlace(this.jumpGate.radius * -1.0).addInPlace(this.jumpGate.position);
            this.position.lerpInPlace(this.jumpGate.position, this.startPosition, takeOffTime);
        }

        // Transition to Flying when animation completes
        if (t >= 1.0) {
            this.velocity.set(this._scratchRadialOut).multiplyInPlace(this.jumpGate.radius * -1.0);
            this.setState('Flying');
            //this.uiLog('Jump arrival complete');
            this.shipScale = 1.0;
            this.stretchFactor = 1.0;
            this.jumpGate = null;
            this.startAngle = 0.0;
        }
    }

    /**
     * Updates the ship in the 'Disabled' state, decelerating.
     * @param {number} deltaTime - Time elapsed since the last update in seconds.
     * @returns {void}
     */
    updateDisabled(deltaTime) {
        // Check for transition to Exploding
        if (this.hullIntegrity <= 0.0) {
            //this.uiLog('Ship disabled and entering explosion sequence');
            this.setState('Exploding');
            this.hullIntegrity = this.disabledThreshold;
            this.isThrusting = false;
            this.isBraking = false;
            this.shield.deactivate();
            this.target = null;
            // Initialize explosion timer
            this.explosionTime = 0.0;
            this.lightMode = 'Flicker';
            this._getRandomPointInBoundingBox(this._scratchExplosionPos);
            this._applyExplosionImpulse(this._scratchExplosionPos, this.explosionForce, this.explosionTorque);
            this.starSystem.particleManager.spawnExplosion(this._scratchExplosionPos, this.radius * 0.5, this.velocity);
            return;
        }

        // Decelerate: reduce velocity if significant
        if (this.velocity.squareMagnitude() > 1.0) {
            this.velocity.multiplyInPlace(1 - (0.1 * deltaTime)); // 10% loss per second
            // Update position based on velocity
            this._scratchVelocityDelta.set(this.velocity).multiplyInPlace(deltaTime);
            this.position.addInPlace(this._scratchVelocityDelta);
        } else {
            this.velocity.set(0.0, 0.0); // Dead stop
        }
    }

    /**
     * Updates the ship in the 'Exploding' state, triggering explosions based on hull integrity.
     * @param {number} deltaTime - Time elapsed since the last update in seconds.
     * @returns {void}
     */
    updateExploding(deltaTime) {
        this.velocity.multiplyInPlace(1.0 - (0.1 * deltaTime)); // 10% loss per second

        this.explosionTime += deltaTime;

        // Compute lerp factor based on hullIntegrity (0 at hull=0, 1 at hull=-50)
        const t = clamp(this.hullIntegrity / -50.0, 0.0, 1.0);

        // Check for final explosion and despawn
        if (this.hullIntegrity <= -50.0) {
            // Trigger large final explosion
            this._scratchExplosionPos.set(this.position);

            this.starSystem.particleManager.spawnExplosion(this._scratchExplosionPos, this.radius * 2.0, this.velocity);

            // Dump all remaining cargo before despawn
            while (this.cargoUsed > 0) {
                this.jettisonRandomCargoContainers(10);
            }

            // Despawn the ship
            this.despawn();
            this.uiLog(`Ship ${this.getName()} exploded!`);
            this.debugLog(() => console.log(`${this.constructor.name}: Ship ${this.getName()} despawned with final explosion at (${this._scratchExplosionPos.x.toFixed(2.0)}, ${this._scratchExplosionPos.y.toFixed(2.0)})`));
            return;
        }

        // Trigger explosion if time exceeds delay
        if (this.explosionTime >= this.explosionDelay) {
            const explosionSizeRatio = randomBetween(0.0, 1.0);

            //Get the size of the explosion
            const explosionRadius = clamp(this.radius * remapClamp(explosionSizeRatio, 0.0, 1.0, 0.01, 0.25), 1.0, 300.0);
            // Calculate next explosion time
            const baseInterval = remapClamp(1.0 - t, 0.0, 1.0, 0.1, 2.0);
            const nextExplosionTime = baseInterval * randomBetween(0.75, 1.25) * explosionSizeRatio;

            // Calculate scaled force and torque
            const currentForce = this.explosionForce * explosionSizeRatio;
            const currentTorque = this.explosionTorque * explosionSizeRatio;

            // Generate random explosion position within rotated bounding box
            this._getRandomPointInBoundingBox(this._scratchExplosionPos);
            this._applyExplosionImpulse(this._scratchExplosionPos, currentForce, currentTorque);

            // Spawn particles with scaled radius
            this.starSystem.particleManager.spawnExplosion(this._scratchExplosionPos, explosionRadius, this.velocity);

            // Jettison a cargo container on some explosion
            this.jettisonRandomCargoContainers((Math.random() < 0.1) ? 1 : 0, this._scratchExplosionPos);

            // Reduce hull integrity
            const hullReduction = 1.0 + (2.0 * explosionSizeRatio);
            this.hullIntegrity = Math.max(this.hullIntegrity - hullReduction, -50.0);

            // Update explosion delay
            this.explosionDelay = this.explosionTime + nextExplosionTime;

            this.debugLog(() => console.log(`${this.constructor.name}: Explosion at (${this._scratchExplosionPos.x.toFixed(2.0)}, ${this._scratchExplosionPos.y.toFixed(2.0)}), hullIntegrity: ${this.hullIntegrity.toFixed(2.0)}, nextExplosionTime: ${nextExplosionTime.toFixed(2.0)}s`));
        }

        // Update position based on velocity
        this._scratchVelocityDelta.set(this.velocity).multiplyInPlace(deltaTime);
        this.position.addInPlace(this._scratchVelocityDelta);

        // Update angle based on angular velocity
        this.angle += this.angularVelocity * deltaTime;
        this.angle = normaliseAngle(this.angle);

        // Cap angular velocity
        if (Math.abs(this.angularVelocity) > this.maxAngularVelocity) {
            this.angularVelocity = Math.sign(this.angularVelocity) * this.maxAngularVelocity;
        }
    }

    /**
     * Ensures the ship's name is set if not already, performing necessary validations.
     * @returns {void}
     */
    _ensureNameIsSet() {
        if (this.name !== null) return;
        if (!this.faction) return;
        if (!this.radius) return;
        if (!this.pilot) return;
        if (this.pilot instanceof AiPilot && !this.pilot.job) return;

        this.setName(generateShipName(this));
        // console.log(`${this.constructor.name}: SPAWN ${this.getName()}`);
    }

    /**
     * Generates a random point within the ship's rotated bounding box.
     * @param {Vector2D} out - The vector to store the world-space position.
     * @returns {void}
     */
    _getRandomPointInBoundingBox(out) {
        // Generate random point in unrotated bounding box, centred at (0.0,0)
        const halfWidth = this.boundingBox.x * 0.5;
        const halfHeight = this.boundingBox.y * 0.5;
        const x = randomBetween(-halfWidth, halfWidth);
        const y = randomBetween(-halfHeight, halfHeight);

        // Rotate point by ship angle
        const cosAngle = Math.cos(this.angle);
        const sinAngle = Math.sin(this.angle);
        const rotatedX = x * cosAngle - y * sinAngle;
        const rotatedY = x * sinAngle + y * cosAngle;

        // Translate to world position
        out.set(rotatedX, rotatedY).addInPlace(this.position);
    }

    /**
     * Applies a physics impulse from an explosion at the given world position.
     * Calculates randomised directional force and torque, then applies both to the ship.
     * Used by the explosion system during ship destruction / damage.
     * @param {Vector2D} explosionPos - World-space position of the explosion.
     * @param {number} currentForce - Magnitude of the linear force to apply.
     * @param {number} currentTorque - Magnitude of the angular impulse to apply.
     * @returns {void}
     */
    _applyExplosionImpulse(explosionPos, currentForce, currentTorque) {
        // Calculate force direction (randomized)
        const forceAngle = randomBetween(0.0, TWO_PI);
        this._scratchForce.setFromPolar(currentForce, forceAngle);

        // Apply linear force to velocity (scaled for 60 FPS)
        this.velocity.addInPlace(this._scratchForce.multiplyInPlace(1 / 60.0));

        // Calculate torque using 2D cross product: (explosionPos - shipPos) × force
        this._scratchTemp.set(explosionPos).subtractInPlace(this.position);
        const torque = this._scratchTemp.x * this._scratchForce.y - this._scratchTemp.y * this._scratchForce.x;
        this.angularVelocity += (torque / (this.radius * this.radius)) * currentTorque;

        // Debug log for torque
        this.debugLog(() => console.log(`${this.constructor.name}: Explosion at (${explosionPos.x.toFixed(2)}, ${explosionPos.y.toFixed(2)}), torque: ${torque.toFixed(2)}`));
    }

    /**
     * Renders the ship and its visual effects to the canvas.
     * @param {CanvasRenderingContext2D} ctx - The 2D rendering context.
     * @param {Camera} camera - The camera object for world-to-screen conversion.
     * @returns {void}
     */
    draw(ctx, camera) {
        // Draw trail if visible and scaled
        if (this.trail && this.shipScale > 0.0 && camera.isBoxInView(this.trail.boundsMin, this.trail.boundsMax, this.trail.startWidth)) {
            this.trail.draw(ctx, camera, this.shipScale);
        }

        // Skip rendering if fully scaled down (e.g., landed on planet)
        if (this.shipScale <= 0.0) {
            return;
        }

        const scale = camera.zoom * this.shipScale;

        // Render ship if within camera view
        if (camera.isInView(this.position, this.radius)) {
            ctx.save();
            camera.worldToScreen(this.position, this._scratchScreenPos);
            ctx.translate(this._scratchScreenPos.x, this._scratchScreenPos.y);
            ctx.rotate(this.angle);
            ctx.scale(scale, scale * this.stretchFactor);
            this.drawEngines(ctx, camera);
            // Set default stroke style and line width
            ctx.strokeStyle = Colour.Black.toRGB();
            ctx.lineWidth = 0.25;
            this.drawShip(ctx, camera);
            this.drawWindows(ctx, camera);
            this.drawTurrets(ctx, camera);
            this.drawLights(ctx, camera);
            ctx.restore();
        }

        // Draw shield effect and debug in untransformed context
        if (camera.isInView(this.position, this.radius)) {
            ctx.save();
            this.drawShieldEffect(ctx, camera);
            this.drawDebug(ctx, camera, scale);
            ctx.restore();
        }
    }

    /**
     * Draws the shield effect using the Shield class.
     * @param {CanvasRenderingContext2D} ctx - Canvas context.
     * @param {Camera} camera - Camera for world-to-screen transform.
     * @returns {void}
     */
    drawShieldEffect(ctx, camera) {
        this.shield.draw(ctx, camera, this.position, this.radius);
    }

    /**
     * Configures the path for the windows in the ctx, to be used in drawWindows
     * @param {CanvasRenderingContext2D} ctx - The 2D rendering context.
     * @param {Camera} _camera - The camera object.
     * @returns {void}
     */
    getWindowPath(ctx, _camera) {
        // Draw the cockpit
        ctx.beginPath();
        ctx.moveTo(0.0, 0.0);
        ctx.closePath();
    }

    /**
     * Draws the ship's main body
     * @param {CanvasRenderingContext2D} ctx - The 2D rendering context.
     * @param {Camera} camera - The camera object.
     * @returns {void}
     */
    drawShip(ctx, camera) {
        ctx.save();
        camera.worldToScreen(this.position, this._scratchScreenPos);
        ctx.translate(this._scratchScreenPos.x, this._scratchScreenPos.y);
        ctx.rotate(this.angle);

        const scale = camera.zoom * this.shipScale;
        ctx.scale(scale, scale * this.stretchFactor);

        // Draw ship body as a triangle
        ctx.fillStyle = this.colours.hull.toRGB();
        ctx.beginPath();
        ctx.moveTo(0.0, -15.0);
        ctx.lineTo(10, 10.0);
        ctx.lineTo(-10, 10.0);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
    }

    /**
     * Draws engine thrust effects if active.
     * @param {CanvasRenderingContext2D} ctx - The 2D rendering context.
     * @param {Camera} _camera - The camera object.
     * @returns {void}
     */
    drawEngines(ctx, _camera) {
        if (this.thrustTime <= 0.0) return; // Skip if no thrust effect
        ctx.save();
        ctx.globalCompositeOperation = "hard-light";
        // Draw layered thrust effects with varying colours and sizes
        ctx.fillStyle = new Colour(1, 0.0, 0.0, 0.5).toRGBA();
        ctx.beginPath();
        for (let i = 0.0; i < this.featurePoints.engines.length; i++) {
            const engine = this.featurePoints.engines[i];
            ctx.moveTo(engine.x - engine.radius, engine.y);
            ctx.lineTo(engine.x + engine.radius, engine.y);
            ctx.lineTo(engine.x, engine.y + (engine.radius * 15 + (Math.random() * engine.radius * 5.0)) * this.thrustTime);
            ctx.closePath();
        }
        ctx.fill();

        ctx.fillStyle = new Colour(1, 1.0, 0.0).toRGB();
        ctx.beginPath();
        for (let i = 0.0; i < this.featurePoints.engines.length; i++) {
            const engine = this.featurePoints.engines[i];
            ctx.moveTo(engine.x - engine.radius * 0.5, engine.y);
            ctx.lineTo(engine.x + engine.radius * 0.5, engine.y);
            ctx.lineTo(engine.x, engine.y + (engine.radius * 9 + (Math.random() * engine.radius * 2.0)) * this.thrustTime);
            ctx.closePath();
        }
        ctx.fill();

        ctx.fillStyle = new Colour(1, 1.0, 1.0).toRGB();
        ctx.beginPath();
        for (let i = 0.0; i < this.featurePoints.engines.length; i++) {
            const engine = this.featurePoints.engines[i];
            ctx.moveTo(engine.x - engine.radius * 0.25, engine.y);
            ctx.lineTo(engine.x + engine.radius * 0.25, engine.y);
            ctx.lineTo(engine.x, engine.y + (engine.radius * 4.5 + (Math.random() * engine.radius * 2.0)) * this.thrustTime);
            ctx.closePath();
        }
        ctx.fill();
        ctx.restore();
    }

    /**
     * Draws turrets as rectangles (base + barrel).
     * @param {CanvasRenderingContext2D} ctx - Canvas context.
     * @param {Camera} _camera - Camera for transform.
     * @returns {void}
     */
    drawTurrets(ctx, _camera) {
        if (!this.turrets || this.turrets.length == 0.0) return;

        ctx.save();
        // Set default stroke style and line width
        ctx.strokeStyle = Colour.Black.toRGB();
        ctx.lineWidth = 0.25;

        //Draw turret bases
        ctx.fillStyle = Colour.GreyLight.toRGB();
        for (const turret of this.turrets) {
            // Mount: Circle
            ctx.beginPath();
            ctx.arc(turret.relativePosition.x, turret.relativePosition.y, turret.radius, 0.0, TWO_PI);
            ctx.fill();
            ctx.stroke();
        }

        ctx.fillStyle = Colour.Grey.toRGB();
        //Draw turrets
        for (const turret of this.turrets) {
            ctx.save();
            ctx.translate(turret.relativePosition.x, turret.relativePosition.y);
            ctx.rotate(turret.direction);
            ctx.beginPath();
            // Base: 1.2 × 2 rectangle
            const baseWidth = turret.radius * 0.6;
            const baseLength = turret.radius;
            ctx.moveTo(-baseWidth, -baseLength);
            ctx.lineTo(baseWidth, -baseLength);
            ctx.lineTo(baseWidth, baseLength);
            ctx.lineTo(-baseWidth, baseLength);
            ctx.closePath();
            // Barrel: 0.2 × 2 rectangle
            const barrelWidth = turret.radius * 0.2;
            const barrelLength = baseLength + turret.radius * 2.0;
            ctx.moveTo(-barrelWidth, -barrelLength);
            ctx.lineTo(barrelWidth, -barrelLength);
            ctx.lineTo(barrelWidth, -baseLength);
            ctx.lineTo(-barrelWidth, -baseLength);
            ctx.closePath();

            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }
        ctx.restore();
    }

    /**
     * Draws blinking navigation lights.
     * @param {CanvasRenderingContext2D} ctx - The 2D rendering context.
     * @param {Camera} _camera - The camera object.
     * @returns {void}
     */
    drawLights(ctx, _camera) {
        if (this.state === 'Exploding') return;

        for (let i = 0.0; i < this.featurePoints.lights.length; i++) {
            const light = this.featurePoints.lights[i];
            let brightness = 1.0;
            let colour = colourWhite;

            if (this.lightMode === 'Flicker') {
                let blink = Math.abs(Math.sin(107 + i * 0.3 + this.age * 1.3) * Math.cos(113 + i * 0.2 + this.age * 1.5));
                blink = blink < 0.8 ? 0.0 : blink;
                brightness = Math.abs(Math.sin(109 + i * 2.0 + this.age * 13.0) * Math.cos(127 + i * 3.5 + this.age * 7.0));
                brightness = (brightness *= blink) > 0.50 ? 1 : brightness;
                brightness *= blink;
            } else if (this.lightMode === 'Warden') {
                // Cycle time for two full cycles per second (0.5s per cycle)
                const cycleTime = this.age % 0.5;
                // Each phase lasts 1/16s (0.0625s)
                const phaseDuration = 0.0625;
                // Determine which phase we're in (0 to  7.0)
                const phase = Math.floor(cycleTime / phaseDuration);

                if (light.x < -3.0) {
                    // Left side (red): On for phase 0.0 and  2.0, off for 1 and 3
                    brightness = (phase === 0.0 || phase === 2.0) ? 1 : 0.0;
                } else if (light.x > 3.0) {
                    // Right side (blue): On for phase 4 and  6.0, off for 5 and 7
                    brightness = (phase === 4 || phase === 6.0) ? 1 : 0.0;
                } else {
                    // Center lights: Off in Warden mode
                    brightness = 0.0;
                }
            } else if (this.lightMode === 'Rescue') {
                // Cycle time for two full cycles per second (0.5s per cycle)
                const cycleTime = this.age % 0.5;
                // Each phase lasts 1/16s (0.0625s)
                const phaseDuration = 0.0625;
                // Determine which phase we're in (0 to  7.0)
                const phase = Math.floor(cycleTime / phaseDuration);

                if (light.x < -3.0) {
                    // Left side (red): On for phase 0.0 and  2.0, off for 1 and 3
                    brightness = (phase === 0.0 || phase === 2.0) ? 1 : 0.0;
                } else if (light.x > 3.0) {
                    // Right side (blue): On for phase 4 and  6.0, off for 5 and 7
                    brightness = (phase === 4 || phase === 6.0) ? 1 : 0.0;
                } else {
                    // Center lights: Off in Warden mode
                    brightness = 0.0;
                }
            } else {
                const sinAge = Math.sin((this.age * 5.0) - (light.y / this.boundingBox.y));
                brightness = Math.max(0.0, sinAge) ** 8.0;
            }

            if (light.x < -3.0) {
                // Left: Red or Green
                if (this.lightMode === 'Rescue') {
                    colour = colourGreen;
                } else {
                    colour = colourRed;
                }
            } else if (light.x > 3.0) {
                // Right: Green or Blue
                if (this.lightMode === 'Warden') {
                    colour = colourBlue;
                } else {
                    colour = colourGreen;
                }
            } else {
                // Center: White
                colour = colourWhite;
            }

            const lightRadius = light.radius * (this.lightMode === 'Warden' || this.lightMode === 'Rescue' ? 20 : 5.0);// * brightness;

            drawLightGlow(ctx, light.x, light.y, lightRadius, colourWhite, colour, brightness);
        }
    }

    /**
     * Draws the ship's windows/cockpit.
     * @param {CanvasRenderingContext2D} ctx - The 2D rendering context.
     * @param {Camera} camera - The camera object.
     * @returns {void}
     */
    drawWindows(ctx, camera) {
        // Draw the cockpit
        ctx.save();
        let brightness = 1.0;
        /** @type {Colour} */
        let colour;

        if (this.state === 'Disabled') {
            let blink = Math.abs(Math.sin(this.age * 1.35) * Math.cos(this.age * 1.55));
            blink = blink < 0.8 ? 0.0 : blink;
            brightness = Math.abs(Math.sin(this.age * 13.0) * Math.cos(this.age * 7.0));
            brightness = (brightness *= blink) > 0.50 ? 1 : brightness;
            brightness *= blink;
            const multiplier = 0.2 + brightness * 0.8;
            this._scratchCockpitColour.set(this.colours.cockpit.r * multiplier, this.colours.cockpit.g * multiplier, this.colours.cockpit.b * multiplier);
            colour = this._scratchCockpitColour;
        } else if (this.state === 'Exploding') {
            this._scratchCockpitColour.set(this.colours.cockpit.r * 0.2, this.colours.cockpit.g * 0.2, this.colours.cockpit.b * 0.2);
            colour = this._scratchCockpitColour;
        } else {
            colour = this.colours.cockpit;
        }

        const colourString = colour.toRGB();
        ctx.fillStyle = colourString;
        this.getWindowPath(ctx, camera);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    /**
     * Draws debug information if enabled, including velocity, target, and autopilot data.
     * @param {CanvasRenderingContext2D} ctx - The 2D rendering context.
     * @param {Camera} camera - The camera object.
     * @param {number} scale - The current render scale.
     * @returns {void}
     */
    drawDebug(ctx, camera, scale) {
        if (!this.debug || !camera.debug) return;

        this.trail.drawDebug(ctx, camera);
        ctx.lineWidth = 2.0;

        // Convert world positions to screen coordinates
        camera.worldToScreen(this.position, this._scratchScreenPos);

        if (this.isThrusting) {
            ctx.beginPath();
            ctx.fillStyle = 'rgba(255,255,0.0,1.0)';
            ctx.arc(this._scratchScreenPos.x, this._scratchScreenPos.y, 10.0, 0.0, TWO_PI);
            ctx.closePath();
            ctx.fill();
        }

        // Draw velocity error if available
        let velocityError = null;
        if (this.pilot && this.pilot.autopilot && this.pilot.autopilot.subAutopilot && this.pilot.autopilot.subAutopilot.active && this.pilot.autopilot.subAutopilot._scratchVelocityError) {
            velocityError = this.pilot.autopilot.subAutopilot._scratchVelocityError;
        } else if (this.pilot && this.pilot.autopilot && this.pilot.autopilot.active && this.pilot.autopilot._scratchVelocityError) {
            velocityError = this.pilot.autopilot._scratchVelocityError;
        }

        if (velocityError) {
            this._scratchVelocityEnd.set(velocityError).addInPlace(this.position);
            camera.worldToScreen(this._scratchVelocityEnd, this._scratchVelocityEnd);
            ctx.strokeStyle = 'cyan';
            ctx.beginPath();
            ctx.moveTo(this._scratchScreenPos.x, this._scratchScreenPos.y);
            ctx.lineTo(this._scratchVelocityEnd.x, this._scratchVelocityEnd.y);
            ctx.stroke();
        }

        // Draw velocity vector
        this._scratchVelocityEnd.set(this.velocity).addInPlace(this.position);
        camera.worldToScreen(this._scratchVelocityEnd, this._scratchVelocityEnd);
        ctx.strokeStyle = 'red';
        ctx.beginPath();
        ctx.moveTo(this._scratchScreenPos.x, this._scratchScreenPos.y);
        ctx.lineTo(this._scratchVelocityEnd.x, this._scratchVelocityEnd.y);
        ctx.stroke();

        // Draw angle difference arc
        ctx.save();
        ctx.translate(this._scratchScreenPos.x, this._scratchScreenPos.y);
        ctx.rotate(this.angle - Math.PI * 0.5);
        const angleDiff = normaliseAngle(this.targetAngle - this.angle);
        ctx.fillStyle = 'rgba(255,0.0,255,0.25)';
        ctx.beginPath();
        ctx.moveTo(0.0, 0.0);
        ctx.arc(0.0, 0.0, 30 * scale, 0.0, angleDiff, angleDiff < 0.0);
        ctx.lineTo(0.0, 0.0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Draw stopping point based on velocity
        const currentSpeed = this.velocity.magnitude();
        if (currentSpeed > 0.0) {
            this._scratchStoppingPoint.set(this.velocity)
                .normaliseInPlace()
                .multiplyInPlace((currentSpeed * currentSpeed) / (2 * this.thrust))
                .addInPlace(this.position);
            camera.worldToScreen(this._scratchStoppingPoint, this._scratchStoppingPoint);
            ctx.strokeStyle = 'gray';
            ctx.beginPath();
            ctx.moveTo(this._scratchScreenPos.x, this._scratchScreenPos.y);
            ctx.lineTo(this._scratchStoppingPoint.x, this._scratchStoppingPoint.y);
            ctx.stroke();

            ctx.fillStyle = 'green';
            ctx.beginPath();
            ctx.arc(this._scratchStoppingPoint.x, this._scratchStoppingPoint.y, 3 * scale, 0.0, TWO_PI);
            ctx.fill();
        }

        if (this.target && this.target.position) {
            // Draw velocity error if available
            let closeApproachDistance = 0.0;
            let farApproachDistance = 0.0;
            let arrivalDistance = 0.0;
            let leadDirection = null;
            let leadPosition = null;

            if (this.pilot && this.pilot.autopilot && this.pilot.autopilot.subAutopilot instanceof FlyToTargetAutopilot && this.pilot.autopilot.subAutopilot.active && this.pilot.autopilot.subAutopilot.closeApproachDistance) {
                closeApproachDistance = this.pilot.autopilot.subAutopilot.closeApproachDistance;
                farApproachDistance = this.pilot.autopilot.subAutopilot.farApproachDistance;
                arrivalDistance = this.pilot.autopilot.subAutopilot.arrivalDistance;
                leadDirection = this.pilot.autopilot.subAutopilot._scratchLeadDirection;
                leadPosition = this.pilot.autopilot.subAutopilot._scratchLeadPosition;
            } else if (this.pilot && this.pilot.autopilot instanceof FlyToTargetAutopilot && this.pilot.autopilot.active && this.pilot.autopilot.closeApproachDistance) {
                closeApproachDistance = this.pilot.autopilot.closeApproachDistance;
                farApproachDistance = this.pilot.autopilot.farApproachDistance;
                arrivalDistance = this.pilot.autopilot.arrivalDistance;
                leadDirection = this.pilot.autopilot._scratchLeadDirection;
                leadPosition = this.pilot.autopilot._scratchLeadPosition;
            }

            if (farApproachDistance || closeApproachDistance || arrivalDistance) {
                camera.worldToScreen(this.target.position, this._scratchScreenPos);
            }

            if (farApproachDistance > 0.0) {
                ctx.beginPath();
                ctx.fillStyle = 'rgba(0.0,255,0.0,0.1)';
                ctx.arc(this._scratchScreenPos.x, this._scratchScreenPos.y, farApproachDistance * scale, 0.0, TWO_PI, false);
                ctx.fill();
            }

            if (closeApproachDistance > 0.0) {
                ctx.beginPath();
                ctx.fillStyle = 'rgba(255,255,0.0,0.2)';
                ctx.arc(this._scratchScreenPos.x, this._scratchScreenPos.y, closeApproachDistance * scale, 0.0, TWO_PI, false);
                ctx.fill();
            }

            if (arrivalDistance > 0.0) {
                ctx.beginPath();
                ctx.fillStyle = 'rgba(255,255,255,0.5)';
                ctx.arc(this._scratchScreenPos.x, this._scratchScreenPos.y, arrivalDistance * scale, 0.0, TWO_PI, false);
                ctx.fill();
            }

            if (leadDirection) {
                camera.worldToScreen(this.position, this._scratchScreenPos);
                this._scratchVelocityEnd.set(leadDirection).normaliseInPlace().multiplyInPlace(50.0).addInPlace(this.position);
                camera.worldToScreen(this._scratchVelocityEnd, this._scratchVelocityEnd);
                ctx.strokeStyle = 'orange';
                ctx.setLineDash([5, 3]);
                ctx.beginPath();
                ctx.moveTo(this._scratchScreenPos.x, this._scratchScreenPos.y);
                ctx.lineTo(this._scratchVelocityEnd.x, this._scratchVelocityEnd.y);
                ctx.stroke();
            }
            if (leadPosition) {
                camera.worldToScreen(leadPosition, this._scratchScreenPos);
                ctx.beginPath();
                ctx.fillStyle = 'orange';
                ctx.arc(this._scratchScreenPos.x, this._scratchScreenPos.y, 5.0 * scale, 0.0, TWO_PI, false);
                ctx.fill();
            }
        }


    }
}