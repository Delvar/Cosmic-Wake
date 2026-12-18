// /src/core/game.js

import { remapClamp, TWO_PI } from '/src/core/utils.js';
import { Vector2D } from '/src/core/vector2d.js';
import { Camera, TargetCamera } from '/src/camera/camera.js';
import { Ship } from '/src/ship/ship.js';
import { createRandomShip, createRandomFastShip, StarBarge, Freighter, Boxwing, Interceptor, Fighter } from '/src/ship/shipTypes.js';
import { StarField } from '/src/camera/starField.js';
import { HeadsUpDisplay } from '/src/camera/headsUpDisplay.js';
import { PlayerPilot } from '/src/pilot/playerPilot.js';
import { createGalaxy } from '/src/core/galaxy.js';
import { isValidTarget } from '/src/core/gameObject.js';
import { AiPilot } from '/src/pilot/aiPilot.js';
import { OfficerAiPilot } from '/src/pilot/officerAiPilot.js';
import { PirateAiPilot } from '/src/pilot/pirateAiPilot.js';
import { AttackAutopilot } from '/src/autopilot/attackAutopilot.js';
import { WandererJob } from '/src/job/wandererJob.js';
import { MinerJob } from '/src/job/minerJob.js';
import { PirateJob } from '/src/job/pirateJob.js';
import { OfficerJob } from '/src/job/officerJob.js';
import { Planet } from '/src/starSystem/celestialBody.js';
import { StarSystem } from '/src/starSystem/starSystem.js';
import { EscortJob } from '/src/job/escortJob.js';
import { FactionManager, FactionRelationship } from '/src/core/faction.js';
import { Colour } from '/src/core/colour.js';
import { CommodityType } from '/src/core/commodity.js';
import { UiDomWindowLog } from '../ui/uiDomWindowLog.js';
import { CivilianAiPilot } from '/src/pilot/civilianAiPilot.js';
import { UiDomWindowDocking } from '../ui/uiDomWindowDocking.js';
import { UiDomWindowRepaint } from '../ui/uiDomWindowRepaint.js';
import { UiDomWindowTarget } from '/src/ui/uiDomWindowTarget.js';
import { UiDomWindowStats } from '/src/ui/uiDomWindowStats.js';

/**
 * Handles the game loop, rendering, and updates for the game.
 */
export class Game {
    /**
     * Creates a new Game instance.
     * @param {GameManager} manager - The game manager providing game state.
     */
    constructor(manager) {
        /** @type {GameManager} The game manager providing access to game state. */
        this.manager = manager;
        /** @type {Camera} The main camera for the game, managed by the game manager. */
        this.mainCamera = manager.mainCamera;
        /** @type {HeadsUpDisplay} The HUD for displaying game information, managed by the game manager. */
        this.mainHud = manager.mainHud;
        /** @type {TargetCamera} The camera for the target view, managed by the game manager. */
        this.targetCamera = manager.targetCamera;
        /** @type {HeadsUpDisplay} The HUD for displaying game information, managed by the game manager. */
        this.targetHud = manager.targetHud;
        /** @type {StarField} The starfield for rendering background stars, managed by the game manager. */
        this.starField = manager.starField;
        /** @type {number} The timestamp of the last frame, used for timing calculations. */
        this.lastTime = performance.now();
        /** @type {number} The number of frames rendered since the last FPS update. */
        this.frameCount = 0.0;
        /** @type {number} The calculated frames per second (FPS) for the game. */
        this.fps = 0.0;
        /** @type {number} The timestamp of the last FPS update. */
        this.lastFpsUpdate = performance.now();
        /** @type {number} Target frame rate for game logic. */
        this.targetFps = 60.0;
        /** @type {number} Approximately 0.01667 seconds (16.67 ms) */
        this.fixedDeltaTime = 1 / this.targetFps;
        /** @type {number} Accumulator to track elapsed time (in seconds) */
        this.timeAccumulator = 0.0;
        /** @type {number} Timer for controlling zoom text display duration. */
        this.zoomTextTimer = 0.0;
        /** @type {Function} The bound game loop function for rendering and updating the game. */
        this.gameLoop = this.gameLoop.bind(this);

        // Initialize canvas size
        this.resizeMainCamera();
        this.resizeTargetCamera();
        if (new.target === Game) Object.seal(this);
    }

    /**
     * Resizes the main camera and its canvas and updates related components when the window size changes.
     */
    resizeMainCamera() {
        this.mainCamera.resize(window.innerWidth, window.innerHeight);
        this.mainHud.resize(window.innerWidth, window.innerHeight);
        this.starField.resize('main', window.innerWidth, window.innerHeight);
    }

    /**
     * Resizes the main camera and its canvas and updates related components when the window size changes.
     */
    resizeTargetCamera() {
        const parent = this.targetCamera.foregroundCanvas.parentElement;
        if (!parent) {
            throw new TypeError('No parent element on this.targetCamera.foregroundCanvas');
        }
        this.targetCamera.resize(parent.clientWidth, parent.clientHeight);
        this.targetHud.resize(parent.clientWidth, parent.clientHeight);
        this.starField.resize('target', parent.clientWidth, parent.clientHeight);
    }

    /**
     * The main game loop
     * @param {number} currentTime - The current time from requestAnimationFrame.
     */
    gameLoop(currentTime) {
        // Initialize lastTime if not set
        if (!this.lastTime) {
            this.lastTime = currentTime;
        }

        const deltaTime = (currentTime - this.lastTime) / 1000.0;
        this.lastTime = currentTime;
        let renderStarfield = false;

        // Clamp deltaTime to prevent large jumps
        const maxDeltaTime = 0.1;
        this.timeAccumulator += Math.min(deltaTime, maxDeltaTime);

        // Update game logic and render starfield at fixed 60 FPS
        while (this.timeAccumulator >= this.fixedDeltaTime) {
            this.update(this.fixedDeltaTime);
            renderStarfield = true;
            this.timeAccumulator -= this.fixedDeltaTime;
        }

        if (renderStarfield && this.starField) {
            let fadeout = 1.0;
            let white = 0.0;
            const target = this.manager.cameraTarget;
            // Render starfield to background canvas
            if (target instanceof Ship && (
                target.state === 'JumpingOut' ||
                target.state === 'JumpingIn'
            )) {
                if (target.state === 'JumpingOut') {
                    fadeout = remapClamp(target.animationTime, target.animationJumpingDuration * 0.1, target.animationJumpingDuration, 1.0, 0.1);
                    white = remapClamp(target.animationTime, target.animationJumpingDuration * 0.95, target.animationJumpingDuration, 0.0, 1.0);
                } else if (target.state === 'JumpingIn') {
                    fadeout = remapClamp(target.animationTime, 0.0, target.animationJumpingDuration * 0.9, 0.1, 1.0);
                    white = remapClamp(target.animationTime, 0.0, target.animationJumpingDuration * 0.05, 1.0, 0.0);
                }
            }
            // Draw starfield for main camera
            this.starField.draw('main', this.mainCamera, fadeout, white);
        }
        if (renderStarfield && this.starField && this.targetCamera && !this.manager.uiDomWindowTarget.isHidden) {
            let fadeout = 1.0;
            let white = 0.0;
            const target = this.manager.cameraTarget.target;
            // Render starfield to background canvas
            if (target instanceof Ship && (
                target.state === 'JumpingOut' ||
                target.state === 'JumpingIn'
            )) {
                if (target.state === 'JumpingOut') {
                    fadeout = remapClamp(target.animationTime, target.animationJumpingDuration * 0.1, target.animationJumpingDuration, 1.0, 0.1);
                    white = remapClamp(target.animationTime, target.animationJumpingDuration * 0.95, target.animationJumpingDuration, 0.0, 1.0);
                } else if (target.state === 'JumpingIn') {
                    fadeout = remapClamp(target.animationTime, 0.0, target.animationJumpingDuration * 0.9, 0.1, 1.0);
                    white = remapClamp(target.animationTime, 0.0, target.animationJumpingDuration * 0.05, 1.0, 0.0);
                }
            }
            // Draw starfield for target camera (if visible)
            this.starField.draw('target', this.targetCamera, fadeout, white);
        }

        // Render game to foreground canvas at variable frame rate
        this.render(deltaTime);

        requestAnimationFrame(this.gameLoop);
    }

    /**
     * Starts the game loop, which continuously updates and renders the game.
     */
    start() {
        requestAnimationFrame(this.gameLoop);
    }

    /**
     * Updates the game state based on the elapsed time.
     * @param {number} deltaTime - Time elapsed since the last update in milliseconds.
     */
    update(deltaTime) {
        if (!this.manager.isFocused) return;

        this.manager.update(deltaTime);
        if (this.manager.cameraTarget && !this.manager.cameraTarget.despawned) {
            this.mainCamera.update(this.manager.cameraTarget.starSystem, this.manager.cameraTarget.position);
        }

        if (this.manager.zoomTextTimer > 0.0) {
            this.manager.zoomTextTimer -= deltaTime;
        }

        if (this.manager.cameraTarget instanceof Ship && this.manager.cameraTarget.target) {
            this.targetCamera.updateTarget(this.manager.cameraTarget.target);
        }
    }
    /**
     * Renders the main camera view
     */
    renderMainView() {
        const camera = this.mainCamera;
        const ctx = camera.foregroundCtx;

        ctx.save();
        ctx.clearRect(0.0, 0.0, camera.screenSize.width, camera.screenSize.height);

        const cameraTarget = this.manager.cameraTarget;
        //TODO: FIXME: what to do when the cameraTarget goes away
        // if (!cameraTarget || cameraTarget.despawned) {
        //     this.manager.cameraTarget = null;
        // }

        const starSystem = camera.starSystem;
        if (!starSystem) {
            //throw new Error('No starSystem on this.camera');
            return;
        }
        if (starSystem.asteroidBelt) starSystem.asteroidBelt.draw(ctx, this.mainCamera);
        for (let i = 0.0; i < starSystem.stars.length; i++) {
            starSystem.stars[i].draw(ctx, camera);
        }
        for (let i = 0.0; i < starSystem.planets.length; i++) {
            starSystem.planets[i].draw(ctx, camera);
        }
        for (let i = 0.0; i < starSystem.jumpGates.length; i++) {
            starSystem.jumpGates[i].draw(ctx, camera);
        }
        starSystem.cargoContainerManager.draw(ctx, camera);
        for (let i = 0.0; i < starSystem.ships.length; i++) {
            starSystem.ships[i].draw(ctx, camera);
        }
        starSystem.projectileManager.draw(ctx, camera);
        starSystem.particleManager.draw(ctx, camera);



        if (this.manager.zoomTextTimer > 0.0) {
            ctx.save();
            ctx.fillStyle = Colour.White.toRGB();
            ctx.textAlign = 'right';
            const zoomPercent = Math.round(camera.zoom * 100.0);
            ctx.strokeText(`${zoomPercent}%`, camera.screenSize.width - 20.0, 20.0);
            ctx.fillText(`${zoomPercent}%`, camera.screenSize.width - 20.0, 20.0);
            ctx.restore();
        }

        this.mainHud.draw(cameraTarget);
    }
    /**
     * Renders the game state to the canvas.
     * @param {number} deltaTime - Time elapsed since the last render in seconds.
     */
    render(deltaTime) {

        const currentTime = performance.now();
        if (currentTime - this.lastFpsUpdate >= 1000.0) {
            this.fps = Math.round(this.frameCount * 1000 / (currentTime - this.lastFpsUpdate));
            this.frameCount = 0.0;
            this.lastFpsUpdate = currentTime;
        }
        this.frameCount++;

        this.renderMainView();
        this.renderTargetView();

        const ctx = this.mainCamera.foregroundCtx;
        ctx.save();
        ctx.fillStyle = Colour.White.toRGB();
        ctx.strokeStyle = Colour.Black.toRGB();
        ctx.textAlign = 'left';
        ctx.strokeText(`FPS: ${this.fps}`, 20.0, 20.0);
        ctx.fillText(`FPS: ${this.fps}`, 20.0, 20.0);
        // 144 FPS = 0.00694 s
        // 120 FPS = 0.00833 s
        // 72 FPS =  0.01389 s
        // 60 FPS =  0.01667 s
        // 36 FPS =  0.02778 s
        // 30 FPS =  0.03333 s
        const maxFrameTime = 0.03333;
        const barWidth = Math.min(deltaTime / maxFrameTime, 1.0) * 150.0;
        ctx.fillStyle =
            deltaTime > 0.03333 ? Colour.RedDark.toRGB() :
                deltaTime > 0.02778 ? Colour.Red.toRGB() :
                    deltaTime > 0.01667 ? Colour.RedLight.toRGB() :
                        deltaTime > 0.01389 ? Colour.Yellow.toRGB() :
                            deltaTime > 0.00833 ? Colour.Orange.toRGB() :
                                Colour.Green.toRGB();
        ctx.fillRect(10, 25.0, barWidth, 10.0);
        ctx.restore();
    }

    /**
     * Renders the target view in the target canvas if a valid target is selected.
     */
    renderTargetView() {
        //Ensure target is valid, if not hide the window
        let target = null;
        if (
            this.manager.cameraTarget &&
            this.manager.cameraTarget instanceof Ship &&
            isValidTarget(this.manager.cameraTarget, this.manager.cameraTarget.target)) {
            target = this.manager.cameraTarget.target;
        };

        const camera = this.targetCamera;
        const ctx = camera.foregroundCtx;
        const targetWindow = this.manager.uiDomWindowTarget;

        if (!target) {
            targetWindow.hide();
            return;
        } else {
            targetWindow.show();
            targetWindow.update();
        }

        // if (this.manager.cameraTarget.target instanceof Ship) {
        //     targetWindow.setTintFromRelationship(this.manager.cameraTarget.getRelationship(this.manager.cameraTarget.target));
        // } else {
        //     targetWindow.setTintFromRelationship(FactionRelationship.Neutral);
        // }

        ctx.clearRect(0.0, 0.0, camera.screenSize.width, camera.screenSize.height);

        const starSystem = target.starSystem;
        if (starSystem.asteroidBelt) starSystem.asteroidBelt.draw(ctx, this.targetCamera);
        for (let i = 0.0; i < starSystem.stars.length; i++) {
            starSystem.stars[i].draw(ctx, camera);
        }
        for (let i = 0.0; i < starSystem.planets.length; i++) {
            starSystem.planets[i].draw(ctx, camera);
        }
        for (let i = 0.0; i < starSystem.jumpGates.length; i++) {
            starSystem.jumpGates[i].draw(ctx, camera);
        }
        starSystem.cargoContainerManager.draw(ctx, camera);
        for (let i = 0.0; i < starSystem.ships.length; i++) {
            starSystem.ships[i].draw(ctx, camera);
        }
        starSystem.projectileManager.draw(ctx, camera);
        starSystem.particleManager.draw(ctx, camera);

        if (this.manager.cameraTarget.target) {
            this.targetHud.draw(this.manager.cameraTarget.target);
        }
    }
}

/**
 * Manages the overall game state, including initialization, event handling, and updates.
 */
export class GameManager {
    /**
     * Creates a new GameManager instance.
     */
    constructor() {
        /** @type {boolean} Enables or disables debug mode for the game. */
        this.debug = false;

        const mainCameraForegroundCanvas = /** @type {HTMLCanvasElement} */ (document.getElementById('mainCameraForeground'));
        if (!mainCameraForegroundCanvas) {
            throw new TypeError('Unable to find element mainCameraForeground');
        }
        const mainCameraBackgroundCanvas = /** @type {HTMLCanvasElement} */ (document.getElementById('mainCameraBackground'));
        if (!mainCameraBackgroundCanvas) {
            throw new TypeError('Unable to find element mainCameraBackground');
        }
        const mainCameraHudCanvas = /** @type {HTMLCanvasElement} */ (document.getElementById('mainCameraHud'));
        if (!mainCameraHudCanvas) {
            throw new TypeError('Unable to find element mainCameraHud');
        }
        const mainCameraHudOutlineCanvas = /** @type {HTMLCanvasElement} */ (document.getElementById('mainCameraHudOutline'));
        if (!mainCameraHudOutlineCanvas) {
            throw new TypeError('Unable to find element mainCameraHudOutline');
        }
        const targetCameraForegroundCanvas = /** @type {HTMLCanvasElement} */ (document.getElementById('targetCameraForeground'));
        if (!targetCameraForegroundCanvas) {
            throw new TypeError('Unable to find element targetCameraForeground');
        }
        const targetCameraBackgroundCanvas = /** @type {HTMLCanvasElement} */ (document.getElementById('targetCameraBackground'));
        if (!targetCameraBackgroundCanvas) {
            throw new TypeError('Unable to find element targetCameraBackground');
        }
        const targetCameraHudCanvas = /** @type {HTMLCanvasElement} */ (document.getElementById('targetCameraHud'));
        if (!targetCameraHudCanvas) {
            throw new TypeError('Unable to find element targetCameraHud');
        }
        const targetCameraHudOutlineCanvas = /** @type {HTMLCanvasElement} */ (document.getElementById('targetCameraHudOutline'));
        if (!targetCameraHudOutlineCanvas) {
            throw new TypeError('Unable to find element targetCameraHudOutline');
        }

        /** @type {Camera} The main camera tracking the player's ship. */
        this.mainCamera = new Camera(mainCameraForegroundCanvas, mainCameraBackgroundCanvas, mainCameraHudCanvas, mainCameraHudOutlineCanvas, 1.0);
        /** @type {HeadsUpDisplay} The HUD for displaying game information. */
        this.mainHud = new HeadsUpDisplay(this, this.mainCamera, true);
        /** @type {TargetCamera} The camera for the target view, rendering a secondary perspective. */
        this.targetCamera = new TargetCamera(targetCameraForegroundCanvas, targetCameraBackgroundCanvas, targetCameraHudCanvas, targetCameraHudOutlineCanvas, 1.0);
        /** @type {HeadsUpDisplay} The HUD for displaying game information. */
        this.targetHud = new HeadsUpDisplay(this, this.targetCamera, true);
        this.targetHud.showNavigationRings = false;
        this.targetHud.showAutopilotStatus = false;
        this.targetHud.showCameraTargetName = false;
        /** @type {Ship} The current target for the camera, typically the player's ship. */
        this.cameraTarget = /** @type {any} */ (null);
        /** @type {StarField} The starfield for rendering background stars. */
        this.starField = new StarField(10, 1000.0, 10.0, true, 10.0);
        this.starField.addCanvas('main', mainCameraBackgroundCanvas);
        this.starField.addCanvas('target', targetCameraBackgroundCanvas);

        const logUI = document.getElementById('log-ui');
        if (logUI) {
            /** @type {UiDomWindowLog} The logging class that displayed on screen */
            this.uiDomWindowLog = new UiDomWindowLog(logUI);
        }

        const dockingUI = document.getElementById('docking-ui');
        if (dockingUI) {
            /** @type {UiDomWindowDocking} The controller for docking UI interactions. */
            this.uiDomWindowDocking = new UiDomWindowDocking(dockingUI);
        }

        const repaintUI = document.getElementById('repaint-ui');
        if (repaintUI) {
            /** @type {UiDomWindowRepaint} The controller for ship repaint dialog. */
            this.uiDomWindowRepaint = new UiDomWindowRepaint(repaintUI);
        }

        const targetUi = document.getElementById('target-ui');
        if (targetUi) {
            /** @type {UiDomWindowTarget} Initialize UiDomWindowTarget for handling target window resizing */
            this.uiDomWindowTarget = new UiDomWindowTarget(targetUi, this.targetCamera, this.targetHud, this.starField, this);
        }

        const statusUi = document.getElementById('stats-ui');
        if (statusUi) {
            /** @type {UiDomWindowStats} Initialize UiDomWindowStats for handling target window resizing */
            this.uiDomWindowStats = new UiDomWindowStats(statusUi, this);
        }

        /** @type {{[key: string]: boolean}} Tracks the current state of keyboard inputs. */
        this.keys = {};
        /** @type {{[key: string]: boolean}} Tracks the previous state of keyboard inputs for detecting changes. */
        this.lastKeys = {};
        /** @type {boolean} Indicates whether the game window is currently focused. */
        this.isFocused = true;
        /** @type {Array.<StarSystem>} The galaxy containing star systems for the game. */
        this.galaxy = createGalaxy();
        // The planet to spawn the player at
        const spawnPlanet = this.galaxy[0].planets[2];
        /** @type {FactionManager} The faction manager instance. */
        this.factionManager = new FactionManager();
        this.initializeFactions();
        const playerFaction = this.factionManager.getFaction('Player');
        if (!playerFaction) {
            throw new TypeError('Unable to find playerFaction');
        }
        /** @type {Ship} The player's ship, positioned relative to a planet. */
        this.playerShip = new Interceptor(spawnPlanet.position.x + spawnPlanet.radius * 1.5, spawnPlanet.position.y, this.galaxy[0], playerFaction);
        this.playerShip.setUiLog(this.uiDomWindowLog);

        //FIXME: Hack to test cargo space and jettisoning
        // const commodities = Object.values(CommodityType);
        // while (this.playerShip.cargoUsed < this.playerShip.cargoCapacity) {
        //     const type = commodities[Math.floor(Math.random() * commodities.length)];
        //     const remaining = this.playerShip.cargoCapacity - this.playerShip.cargoUsed;
        //     const amount = Math.floor(Math.random() * remaining) + 1;
        //     this.playerShip.addCargo(type, amount);
        // }
        /** @type {PlayerPilot} The pilot controlling the player's ship. */
        this.playerPilot = new PlayerPilot(this.playerShip);
        this.cameraTarget = this.playerShip;
        /** @type {number} Timer for controlling zoom text display duration. */
        this.zoomTextTimer = 0.0;
        /** @type {number} Timestamp of the last AI ship spawn. */
        this.lastSpawnTime = performance.now();
        /** @type {number} Interval between AI ship spawns, randomized for variety. */
        this.spawnInterval = this.randomSpawnInterval();
        /** @type {Game} The game instance managing rendering and updates. */
        this.game = new Game(this);

        // Temporary scratch values to avoid allocations
        /** @type {Vector2D} Scratch vector for calculating spawn positions in spawnAiShips. */
        this._scratchSpawnPos = new Vector2D(0.0, 0.0);
        /** @type {Vector2D} Scratch vector for overlap push calculations. */
        this._scratchAB = new Vector2D(0.0, 0.0);
        /** @type {Vector2D} Scratch vector for perpendicular calculations. */
        this._scratchPerp1 = new Vector2D(0.0, 0.0);
        /** @type {Vector2D} Scratch vector for perpendicular calculations. */
        this._scratchPerp2 = new Vector2D(0.0, 0.0);
        /** @type {Vector2D} Scratch vector for perpendicular calculations for ship B. */
        this._scratchPerp1B = new Vector2D(0.0, 0.0);
        /** @type {Vector2D} Scratch vector for perpendicular calculations for ship B. */
        this._scratchPerp2B = new Vector2D(0.0, 0.0);
        /** @type {Vector2D} Scratch vector for away direction for ship B. */
        this._scratchAwayB = new Vector2D(0.0, 0.0);

        // Initialize escort ship with AI pilot and matching colours
        //const escort01 = new Interceptor(spawnPlanet.position.x - spawnPlanet.radius * 1.0, spawnPlanet.position.y, this.galaxy[0], this.playerShip.faction);
        const escort01 = new Freighter(spawnPlanet.position.x - spawnPlanet.radius * 1.0, spawnPlanet.position.y, this.galaxy[0], this.playerShip.faction);
        const pilot01 = new OfficerAiPilot(escort01);
        pilot01.setJob(new EscortJob(escort01, pilot01, this.playerShip));
        escort01.setPilot(pilot01);
        escort01.colours.cockpit = this.playerShip.colours.cockpit;
        escort01.colours.wings = this.playerShip.colours.wings;
        escort01.colours.hull = this.playerShip.colours.hull;
        escort01.trail.colour = this.playerShip.trail.colour;
        this.galaxy[0].addGameObject(escort01);
        this.playerShip.turretMode = 'Target-only';

        // Set player pilot
        this.playerShip.setPilot(this.playerPilot);
        this.galaxy[0].ships.push(this.playerShip);

        // Initialize game systems
        this.spawnAiShips();
        this.setupEventListeners();
        this.game.start();
        if (new.target === GameManager) Object.seal(this);
    }

    /**
     * Updates the game state, including ships and asteroid belts, and handles AI spawning.
     * @param {number} deltaTime - Time elapsed since the last update in seconds.
     */
    update(deltaTime) {
        if (this.playerShip.pilot !== this.playerPilot) {
            this.playerShip = this.playerPilot.ship;
            this.cameraTarget = this.playerShip;
        }
        const currentTime = performance.now();
        this.updateGalaxy(deltaTime);
        this.spawnAiShipsIfNeeded(currentTime);
        this.updateDockingUI();
        this.uiDomWindowStats.update();
    }

    /**
     * Updates all ships and asteroids in the galaxy.
     * @param {number} deltaTime - Time elapsed since the last update in seconds.
     */
    updateGalaxy(deltaTime) {
        for (let galaxyIndex = 0.0, galaxyLength = this.galaxy.length; galaxyIndex < galaxyLength; ++galaxyIndex) {
            const starSystem = this.galaxy[galaxyIndex];
            for (let shipIndex = 0.0, shipLength = starSystem.ships.length; shipIndex < shipLength; ++shipIndex) {
                const ship = starSystem.ships[shipIndex];
                if (!ship) {
                    continue;
                }
                if (ship.pilot) {
                    ship.pilot.update(deltaTime, this);
                }
                ship.update(deltaTime);
            }
            // Prevent ship overlaps by pushing positions apart, cap push to 25.0 units per second, do not push players.
            // Push amount is modulated by ship radii: larger ships push smaller ones more, smaller ships push larger ones less.
            for (let i = 0.0; i < starSystem.ships.length - 1; ++i) {
                const shipA = starSystem.ships[i];
                if (!shipA || shipA.state !== 'Flying') continue;
                for (let j = i + 1; j < starSystem.ships.length; ++j) {
                    const shipB = starSystem.ships[j];
                    if (!shipB || shipB.state !== 'Flying') continue;
                    // Exclude ships trying to dock together.
                    if (shipA.dockingContext && shipB.dockingContext && shipA.dockingContext === shipB.dockingContext) continue;
                    const dist = shipA.position.distanceTo(shipB.position);
                    const minDist = shipA.radius + shipB.radius;
                    if (dist < minDist && dist > 0.0) {
                        const closestCelestialBody = starSystem.getClosestJumpGatePlanet(shipA, null);
                        let forceModulation = 1.0;
                        if (closestCelestialBody) {
                            const celestialBodyDistance = shipA.position.distanceSquaredTo(closestCelestialBody?.position);
                            if (celestialBodyDistance < (20.0 * 20.0)) {
                                continue;
                            } else {
                                forceModulation = remapClamp(celestialBodyDistance, 20.0 * 20.0, 150.0 * 150.0, 0.0, 1.0);
                            }
                        }
                        const overlap = minDist - dist;
                        const totalRadius = shipA.radius + shipB.radius;
                        const pushB = (shipA.radius / totalRadius) * Math.min(overlap, 25.0 * deltaTime) * forceModulation;
                        const pushA = (shipB.radius / totalRadius) * Math.min(overlap, 25.0 * deltaTime) * forceModulation;
                        // Vector from A to B
                        this._scratchAB.set(shipB.position).subtractInPlace(shipA.position);
                        this._scratchAB.normaliseInPlace();
                        // Push shipB away from shipA
                        if (!(shipB.pilot instanceof PlayerPilot)) {
                            this._scratchAB.multiplyInPlace(pushB);
                            shipB.position.addInPlace(this._scratchAB);
                            this._scratchAB.multiplyInPlace(1.0 / pushB); // Reset to normalised vector
                        }
                        // Push shipA away from shipB
                        if (!(shipA.pilot instanceof PlayerPilot)) {
                            this._scratchAB.multiplyInPlace(-pushA);
                            shipA.position.addInPlace(this._scratchAB);
                        }
                    }
                }
            }
            if (starSystem.asteroidBelt) {
                starSystem.asteroidBelt.update(deltaTime);
            }
            starSystem.projectileManager.update(deltaTime);
            starSystem.particleManager.update(deltaTime);
            starSystem.cargoContainerManager.update(deltaTime);
        }
        Object.assign(this.lastKeys, this.keys);
    }

    /**
     * Updates the docking UI based on the current camera target.
     */
    updateDockingUI() {
        const shouldShow = this.cameraTarget instanceof Ship && this.cameraTarget.pilot instanceof PlayerPilot && this.cameraTarget.dockingContext && this.cameraTarget.state == 'Landed';
        if (shouldShow) {
            if (this.uiDomWindowDocking.isHidden) {
                this.uiDomWindowDocking.setDockingContext(this.cameraTarget.dockingContext);
                this.uiDomWindowDocking.show();
            }
            this.uiDomWindowDocking.update();
            if (this.cameraTarget.dockingContext && this.cameraTarget.dockingContext.repaintRequested && this.uiDomWindowRepaint) {
                if (this.uiDomWindowRepaint.element.classList.contains('hidden')) {
                    this.uiDomWindowRepaint.setDockingContext(this.cameraTarget.dockingContext);
                    this.uiDomWindowRepaint.show();
                }
            }
        } else {
            if (!this.uiDomWindowDocking.isHidden) {
                this.uiDomWindowDocking.hide();
            }
            if (this.uiDomWindowRepaint && !this.uiDomWindowRepaint.element.classList.contains('hidden')) {
                this.uiDomWindowRepaint.hide();
            }
        }
    }

    /**
     * initialises the factions and faction relationships
     */
    initializeFactions() {
        this.factionManager.addFaction('Player');
        this.factionManager.addFaction('Civilian');
        this.factionManager.addFaction('Officer');
        this.factionManager.addFaction('Pirate');

        this.factionManager.setRelationship('Player', 'Civilian', FactionRelationship.Neutral);
        this.factionManager.setRelationship('Player', 'Officer', FactionRelationship.Neutral);
        this.factionManager.setRelationship('Player', 'Pirate', FactionRelationship.Hostile);
        this.factionManager.setRelationship('Player', 'Player', FactionRelationship.Allied);

        this.factionManager.setRelationship('Civilian', 'Officer', FactionRelationship.Allied);
        this.factionManager.setRelationship('Civilian', 'Pirate', FactionRelationship.Hostile);
        this.factionManager.setRelationship('Civilian', 'Civilian', FactionRelationship.Allied);

        this.factionManager.setRelationship('Officer', 'Pirate', FactionRelationship.Hostile);
        this.factionManager.setRelationship('Officer', 'Officer', FactionRelationship.Allied);
    }

    /**
     * Spawn or despawn AI ships based on system limits and timing.
     * @param {number} currentTime - Current time in milliseconds.
     */
    spawnAiShipsIfNeeded(currentTime) {
        if (currentTime != 0.0 && (currentTime - this.lastSpawnTime < this.spawnInterval)) return;
        // return;
        // Quick hack to test cargo containers by dropping them from the player
        //this.playerShip.starSystem.cargoManager.spawn(this.playerShip.position, this.playerShip.velocity, CommodityType.FOOD, 1);

        // Get total number of ships, ensure we do not have too many galaxy wide.
        let totalShipCount = 0;
        let totalMaxAiShips = 0;
        this.galaxy.forEach(system => {
            totalShipCount += system.ships.length;
            totalMaxAiShips += system.maxAiShips;
        });

        if (totalShipCount >= totalMaxAiShips) {
            if (this.debug) {
                console.log(`spawnAiShipsIfNeeded : totalShipCount : ${totalShipCount} of ${totalMaxAiShips}`);
            }
            this.lastSpawnTime = currentTime;
            this.spawnInterval = this.randomSpawnInterval();
            return;
        }

        this.galaxy.forEach(system => {
            let systemShipsLength = system.ships.length;
            let aiCount = 0.0;
            let _playerCount = 0.0;
            let _civilianCount = 0.0;
            let pirateCount = 0.0;
            let officerCount = 0.0;
            let officerAliveCount = 0.0;
            let disabledCount = 0.0;

            const playerFaction = this.factionManager.getFaction('Player');
            if (!playerFaction) {
                throw new TypeError('Unable to find playerFaction');
            }
            const civilianFaction = this.factionManager.getFaction('Civilian');
            if (!civilianFaction) {
                throw new TypeError('Unable to find civilianFaction');
            }
            const pirateFaction = this.factionManager.getFaction('Pirate');
            if (!pirateFaction) {
                throw new TypeError('Unable to find pirateFaction');
            }
            const officerFaction = this.factionManager.getFaction('Officer');
            if (!officerFaction) {
                throw new TypeError('Unable to find officerFaction');
            }

            for (let i = 0.0; i < systemShipsLength; i++) {
                const ship = system.ships[i];
                if (ship.pilot instanceof AiPilot) {
                    aiCount++;
                    if (ship.faction === playerFaction) {
                        _playerCount++;
                    } else if (ship.faction === civilianFaction) {
                        _civilianCount++;
                    } else if (ship.faction === pirateFaction) {
                        pirateCount++;
                    } else if (ship.faction === officerFaction) {
                        officerCount++;
                        if (ship.state != 'Disabled' && ship.state != 'Exploding') {
                            officerAliveCount++;
                        }
                    }
                    if (ship.state == 'Disabled') {
                        disabledCount++;
                    }
                } else if ((ship.pilot instanceof PlayerPilot)) {
                    _playerCount++;
                }
            }

            //Despawn landed ships if there are too many in the system
            if (aiCount > system.maxAiShips * 2.0) {
                let excessCount = aiCount - system.maxAiShips;
                for (let i = 0.0; i < systemShipsLength && excessCount > 0.0; i++) {
                    const ship = system.ships[i];
                    if (ship.pilot instanceof AiPilot && ship.state === 'Landed' && ship.dockingContext?.target instanceof Planet) {
                        let despawn = false;
                        if (ship.faction === civilianFaction) {
                            _civilianCount--;
                            despawn = true;
                        } else if (ship.faction === pirateFaction) {
                            pirateCount--;
                            despawn = true;
                        } else if (ship.faction === officerFaction) {
                            if (officerCount > 1.0) {
                                officerCount--;
                                officerAliveCount--;
                                despawn = true;
                            }
                        }
                        if (despawn) {
                            ship.despawn();
                            aiCount--;
                            systemShipsLength--;
                            excessCount--;
                            i--;
                        }
                    }
                }
            }

            if (officerAliveCount == 0 && (disabledCount > 0 || pirateCount > 0)) {
                //spawn officer to rescue other ships
                const spawnPlanet = system.getRandomPlanet();
                if (spawnPlanet) {
                    //spawn officer
                    const aiShip = new Fighter(spawnPlanet.position.x, spawnPlanet.position.y, system, officerFaction);
                    const pilot = new OfficerAiPilot(aiShip);
                    pilot.setJob(new OfficerJob(aiShip, pilot, false));
                    aiShip.setPilot(pilot);
                    aiShip.colours.wings = Colour.BlueDark;
                    aiShip.colours.hull = Colour.WhiteLight;
                    aiShip.trail.colour = aiShip.colours.wings.toRGBA(0.5);
                    aiShip.setState('Landed');
                    aiShip.shipScale = 0.0;
                    aiShip.velocity.set(0.0, 0.0);
                    aiShip.createDockingContext(spawnPlanet);
                    spawnPlanet.addLandedShip(aiShip);
                    system.addGameObject(aiShip);
                    officerCount++;
                    officerAliveCount++;
                }
            }

            do {
                if (aiCount < system.maxAiShips) {
                    let aiShip = null;
                    const spawnPlanet = system.getRandomPlanet();
                    if (!spawnPlanet) {
                        console.warn(`${this.constructor.name}: spawnAiShipsIfNeeded: ${system.name}: No spawnPlanet found!`);
                        return;
                    }
                    if (officerCount < 2.0) {
                        //spawn officer
                        aiShip = new Fighter(spawnPlanet.position.x, spawnPlanet.position.y, system, officerFaction);
                        const pilot = new OfficerAiPilot(aiShip);
                        pilot.setJob(new OfficerJob(aiShip, pilot, false));
                        aiShip.setPilot(pilot);
                        aiShip.colours.wings = Colour.BlueDark;
                        aiShip.colours.hull = Colour.WhiteLight;
                        officerCount++;
                    } else if (pirateCount < 4.0 && Math.random() < 0.25) {
                        //spawn pirate
                        aiShip = createRandomFastShip(spawnPlanet.position.x, spawnPlanet.position.y, system, pirateFaction);
                        const pilot = new PirateAiPilot(aiShip);
                        pilot.setJob(new PirateJob(aiShip, pilot, true));
                        aiShip.setPilot(pilot);
                        aiShip.colours.wings = Colour.RedDark;
                        aiShip.colours.hull = Colour.GreyDark;
                        pirateCount++;
                    } else {
                        //spawn civilian
                        aiShip = createRandomShip(spawnPlanet.position.x, spawnPlanet.position.y, system, civilianFaction);
                        if (aiShip instanceof Boxwing) {
                            const pilot = new CivilianAiPilot(aiShip);
                            pilot.setJob(new MinerJob(aiShip, pilot, spawnPlanet));
                            aiShip.setPilot(pilot);
                        } else {
                            const pilot = new CivilianAiPilot(aiShip);
                            pilot.setJob(new WandererJob(aiShip, pilot));
                            aiShip.setPilot(pilot);
                        }
                        _civilianCount++;
                        if (!(aiShip instanceof Freighter || aiShip instanceof StarBarge)) {
                            const commodities = Object.values(CommodityType);
                            const type = commodities[Math.floor(Math.random() * commodities.length)];
                            const amount = Math.min(10, aiShip.cargoAvailable);
                            if (amount > 0) {
                                aiShip.addCargo(type, amount);
                            }
                        }
                    }
                    aiShip.trail.colour = aiShip.colours.wings.toRGBA(0.5);
                    aiShip.setState('Landed');
                    aiShip.shipScale = 0.0;
                    aiShip.velocity.set(0.0, 0.0);
                    aiShip.createDockingContext(spawnPlanet);
                    spawnPlanet.addLandedShip(aiShip);
                    system.addGameObject(aiShip);

                    //spawn escorts and load with cargo
                    if (aiShip instanceof Freighter || aiShip instanceof StarBarge) {
                        // Fill cargo randomly
                        const commodities = Object.values(CommodityType);
                        while (aiShip.cargoAvailable > 0) {
                            const type = commodities[Math.floor(Math.random() * commodities.length)];
                            const remaining = aiShip.cargoAvailable;
                            const amount = Math.floor(Math.random() * remaining) + 1;
                            aiShip.addCargo(type, amount);
                        }
                        const escortCount = Math.round(Math.random() * (aiShip instanceof Freighter ? 4 : 2.0));
                        for (let i = 0.0; i < escortCount; i++) {
                            /** @type {Ship} */
                            const escortShip = new Fighter(spawnPlanet.position.x, spawnPlanet.position.y, system, aiShip.faction);
                            const pilot = new OfficerAiPilot(escortShip);
                            pilot.setJob(new EscortJob(escortShip, pilot, aiShip));
                            escortShip.setPilot(pilot);
                            escortShip.colours.cockpit = aiShip.colours.cockpit;
                            escortShip.colours.wings = aiShip.colours.wings;
                            escortShip.colours.hull = aiShip.colours.hull;
                            escortShip.trail.colour = aiShip.trail.colour;
                            escortShip.setState('Landed');
                            escortShip.shipScale = 0.0;
                            escortShip.velocity.set(0.0, 0.0);
                            escortShip.createDockingContext(spawnPlanet);
                            spawnPlanet.addLandedShip(escortShip);
                            system.addGameObject(escortShip);
                            if (escortShip.faction === civilianFaction) {
                                _civilianCount++;
                            } else if (escortShip.faction === pirateFaction) {
                                pirateCount++;
                            } else if (escortShip.faction === officerFaction) {
                                officerCount++;
                            }
                            aiCount++;
                        }
                    }
                }
            } while (system.ships.length < system.maxAiShips * 0.5);
        });

        this.lastSpawnTime = currentTime;
        //this.spawnInterval = this.randomSpawnInterval();
    }

    /**
     * Generates a random interval for spawning AI ships.
     * @returns {number} A random interval in milliseconds between 2000 and 10000.
     */
    randomSpawnInterval() {
        return 2000 + Math.random() * 8000.0;
    }

    /**
     * Spawns a pirate ship that immediately attacks the specified target.
     * @param {Ship} target - The target ship for the pirate to attack.
     */
    spawnPirateAttacker(target) {
        console.log(`spawnPirateAttacker`);

        if (!target || !target.starSystem) {
            console.log(`spawnPirateAttacker (!target || !target.starSystem)`);
            return;
        }
        const system = target.starSystem;
        const pirateFaction = this.factionManager.getFaction('Pirate');
        if (!pirateFaction) {
            console.log(`spawnPirateAttacker (!pirateFaction)`);
            return;
        }
        // Create the pirate ship
        const aiShip = createRandomFastShip(0.0, 0.0, system, pirateFaction);
        aiShip.position.setFromPolar(1000.0, TWO_PI * Math.random());
        aiShip.position.addInPlace(target.position);
        const pilot = new PirateAiPilot(aiShip);
        pilot.setJob(new PirateJob(aiShip, pilot, true));
        aiShip.setPilot(pilot);
        aiShip.colours.wings = Colour.RedDark;
        aiShip.colours.hull = Colour.GreyDark;
        aiShip.trail.colour = aiShip.colours.wings.toRGBA(0.5);
        aiShip.setState('Flying');
        aiShip.velocity.set(0.0, 0.0);

        // Add to system
        system.addGameObject(aiShip);

        // Set target and attack
        aiShip.target = target;
        pilot.changeState('Attack', new AttackAutopilot(aiShip, target, true));
    }

    /**
     * Spawns initial AI ships in each star system up to a limit of 10.
     */
    spawnAiShips() {
        this.spawnAiShipsIfNeeded(0);
    }

    /**
     * Cycles to the next AI-controlled ship in the current star system.
     */
    cycleNextAiShip() {
        if (this.cameraTarget) {
            this.cameraTarget.debug = false;
            this.cameraTarget.removeUiLog();
        }
        const ships = this.mainCamera.starSystem.ships;
        if (ships.length === 0.0) return;
        const currentIndex = ships.indexOf(this.cameraTarget);
        const nextIndex = (currentIndex + 1.0) % ships.length;
        this.cameraTarget = ships[nextIndex];
        this.cameraTarget.debug = this.debug;
        this.cameraTarget.setUiLog(this.uiDomWindowLog);
    }

    /**
     * Sets up event listeners for user input and window events.
     */
    setupEventListeners() {
        window.addEventListener('resize', () => { this.game.resizeMainCamera(); });

        window.addEventListener('keydown', (e) => {
            this.keys[e.key] = true;
            if (e.key === 'Tab') {
                e.preventDefault();
                this.cycleNextAiShip();
            }
            if (e.key === 'q') {
                if (this.cameraTarget) {
                    this.cameraTarget.debug = false;
                    this.cameraTarget.removeUiLog();
                }
                this.cameraTarget = this.playerShip;
                this.cameraTarget.setUiLog(this.uiDomWindowLog);
            }
            if (e.key === 'D') {
                this.debug = !this.debug;
                if (this.cameraTarget) {
                    this.cameraTarget.debug = this.debug;
                }
                if (this.mainCamera) {
                    this.mainCamera.debug = this.debug;
                }
                console.log("DEBUG: ", this.debug);
            }

            if (e.key === '=' || e.key === '+') {
                this.mainCamera.setZoom(this.mainCamera.zoom + 0.1);
                this.zoomTextTimer = 120.0;
            }

            if (e.key === '-' || e.key === '_') {
                this.mainCamera.setZoom(this.mainCamera.zoom - 0.1);
                this.zoomTextTimer = 120.0;
            }

            if (e.key === 'h' || e.key === 'H') {
                this.mainHud.useLayeredRendering = this.targetHud.useLayeredRendering = !this.mainHud.useLayeredRendering;
                if (this.mainHud.useLayeredRendering) {
                    document.body.classList.add('layered-hud-mode');
                } else {
                    document.body.classList.remove('layered-hud-mode');
                }
                console.log("Layered HUD Rendering: ", this.mainHud.useLayeredRendering);
            }

            if (e.key === 'k') {
                const killTarget = this.cameraTarget;
                if (killTarget instanceof Ship) {
                    killTarget.takeDamage(
                        killTarget.shield.strength > 0.0 ? killTarget.shield.strength : killTarget.hullIntegrity,
                        killTarget.position, killTarget);
                }
            }

            if (e.key === 'K') {
                const killTarget = this.cameraTarget?.target;
                if (killTarget instanceof Ship) {
                    killTarget.takeDamage(
                        killTarget.shield.strength > 0.0 ? killTarget.shield.strength : killTarget.hullIntegrity,
                        killTarget.position, killTarget);
                }
            }

            if (e.key === 'X') {
                this.spawnPirateAttacker(this.cameraTarget);
            }

        });

        window.addEventListener('keyup', (e) => { this.keys[e.key] = false; });

        window.addEventListener('wheel', (e) => {
            const zoomStep = 0.1;
            this.mainCamera.setZoom(this.mainCamera.zoom + (e.deltaY < 0.0 ? zoomStep : -zoomStep));
            this.zoomTextTimer = 120.0;
        });
    }
}

// Initialize the game manager and expose it to the window object
// @ts-ignore
window.gameManager = new GameManager();