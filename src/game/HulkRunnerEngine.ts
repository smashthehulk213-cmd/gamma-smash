import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import { HulkCharacter } from './hulkModel';
import { ActiveCollectible, ActiveObstacle, DebrisSystem, ObstacleFactory, ObstacleKind } from './obstacles';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import { ThanosCharacter } from './thanosModel';
import { GamePhase, HudSnapshot, LaneIndex } from './types';

const LANE_WIDTH = 2.85;
const CHUNK_LENGTH = 42;
const CHUNK_COUNT = 5;
const BASE_SPEED = 18.5;
const MAX_SPEED = 37;
const GRAVITY = -44;
const JUMP_VELOCITY = 16.5;
const BOOST_SCORE_STEP = 500;
const CAPSULE_OVERLOAD_STEP = 50;
const BEST_SCORE_KEY = 'hulk_gamma_run_best_score';

interface RoadChunk {
  group: THREE.Group;
  zCenter: number;
}

export class HulkRunnerEngine {
  private readonly container: HTMLElement;
  private readonly onHudUpdate: (snapshot: HudSnapshot) => void;
  private readonly sound = new SoundEngine();

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTextureSet;
  private hulk!: HulkCharacter;
  private thanos!: ThanosCharacter;
  private obstacleFactory!: ObstacleFactory;
  private debris!: DebrisSystem;

  private readonly chunks: RoadChunk[] = [];
  private readonly obstacles: ActiveObstacle[] = [];
  private readonly collectibles: ActiveCollectible[] = [];

  private isSoftwareGl = false;
  private frameId = 0;
  private disposed = false;
  private contextLost = false;
  private clock = new THREE.Clock();

  // Game state
  private phase: GamePhase = 'TITLE';
  private score = 0;
  private bestScore = 0;
  private isNewBest = false;
  private distance = 0;
  private speed = BASE_SPEED;
  private gammaCharge = 0;
  private gammaSurgeActive = false;
  private gammaSurgeTimer = 0;
  private energyBoostTimer = 0;
  private boostBannerTimer = 0;
  private boostBannerText: string | null = null;
  private nextBoostScore = BOOST_SCORE_STEP;
  private nextCapsuleOverload = CAPSULE_OVERLOAD_STEP;
  private survivalSeconds = 0;
  private thanosPursuing = false;
  private thanosPursuitTimer = 0;
  private thanosIntroTimer = 0;
  private stumbleInvulnTimer = 0;
  private stumbleSlowTimer = 0;
  private thanosLungeTimer = 0;
  private obstaclesSmashed = 0;
  private coresCollected = 0;

  // Silent hidden auto-play mode (toggled via A+P, zero UI visibility)
  private autoMode = false;
  private autoLaneCooldown = 0;
  private gammaPulseTimer = 0;

  // Player kinematics
  private targetLane: LaneIndex = 0;
  private hulkX = 0;
  private hulkY = 0;
  private hulkVelY = 0;
  private lateralVel = 0;
  private runCycle = 0;
  private jumpBufferTimer = 0;
  private duckTimer = 0;
  private fastSlamming = false;
  private crashTimer = 0;
  private cameraShake = 0;
  private nextSpawnDist = 28;

  // Thanos pursuer kinematics
  private thanosX = 0;
  private thanosY = 0;
  private thanosVelY = 0;
  private thanosZ = 3.4;
  private thanosLatVel = 0;
  private thanosDuckTimer = 0;

  private lastHudPushTime = 0;
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.bestScore = this.loadBestScore();

    this.initScene();
  }

  private loadBestScore(): number {
    try {
      const raw = localStorage.getItem(BEST_SCORE_KEY);
      return raw ? Math.max(0, parseInt(raw, 10) || 0) : 0;
    } catch {
      return 0;
    }
  }

  private saveBestScore(val: number): void {
    try {
      localStorage.setItem(BEST_SCORE_KEY, String(val));
    } catch {
      // Ignore storage failures
    }
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initScene(): void {
    this.isSoftwareGl = this.detectSoftwareGl();

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.pushHud('WebGL is unavailable in this browser.');
      return;
    }

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height);

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    this.container.appendChild(canvas);

    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    this.scene = new THREE.Scene();
    const skyColor = 0x101917;
    this.scene.background = new THREE.Color(skyColor);
    this.scene.fog = new THREE.FogExp2(skyColor, 0.0095);

    // Atmospheric sky dome
    const skyGeo = new THREE.SphereGeometry(185, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({
      map: this.textures.skyDome,
      side: THREE.BackSide,
      fog: false,
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(skyMesh);

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 240);
    this.camera.position.set(2.2, 3.1, 5.6);
    this.camera.lookAt(0, 1.65, -4);

    // Procedural Studio Environment Map (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Balanced 3-point + cool/warm lighting rig to sculpt Hulk's back muscles
    const hemi = new THREE.HemisphereLight(0xa3cbe8, 0x1b241e, 1.0);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff0d4, 2.35);
    keyLight.position.set(14, 24, 16);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 75;
    const d = 22;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    // Rim light from ahead & left to highlight traps, delts, and lats
    const rimLight = new THREE.DirectionalLight(0x6ee7b7, 0.85);
    rimLight.position.set(-10, 12, -22);
    this.scene.add(rimLight);

    this.obstacleFactory = new ObstacleFactory(this.textures);
    this.debris = new DebrisSystem(this.scene);

    this.buildStreetChunks();

    this.hulk = new HulkCharacter(this.textures);
    this.hulk.root.position.set(0, 0, 0);
    this.scene.add(this.hulk.root);

    this.thanos = new ThanosCharacter(this.textures);
    this.thanos.root.position.set(-1.1, 0, 2.8);
    this.scene.add(this.thanos.root);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('resize', this.handleResize);

    this.pushHud();
    this.clock.start();
    this.scheduleNextTick();
  }

  private buildStreetChunks(): void {
    const roadGeo = new THREE.PlaneGeometry(9.8, CHUNK_LENGTH);
    roadGeo.rotateX(-Math.PI / 2);
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.roadAlbedo,
      bumpMap: this.textures.roadBump,
      bumpScale: 0.035,
      roughnessMap: this.textures.roadRoughness,
      roughness: 0.88,
      metalness: 0.14,
    });

    const sidewalkGeo = new THREE.BoxGeometry(4.6, 0.3, CHUNK_LENGTH);
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: this.textures.sidewalkSlab,
      roughness: 0.9,
      metalness: 0.05,
    });

    const curbGeo = new THREE.BoxGeometry(0.28, 0.32, CHUNK_LENGTH);
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x525b61,
      roughness: 0.85,
    });

    const grassGroundGeo = new THREE.PlaneGeometry(90, CHUNK_LENGTH);
    grassGroundGeo.rotateX(-Math.PI / 2);
    const grassGroundMat = new THREE.MeshStandardMaterial({
      color: 0x0f1613,
      roughness: 0.96,
    });

    const buildingMatA = new THREE.MeshStandardMaterial({
      map: this.textures.buildingFacade,
      color: 0x9fb0c0,
      roughness: 0.68,
      metalness: 0.18,
    });
    const buildingMatB = new THREE.MeshStandardMaterial({
      map: this.textures.buildingFacade,
      color: 0x6b7c8e,
      roughness: 0.74,
      metalness: 0.2,
    });

    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x262d33,
      roughness: 0.4,
      metalness: 0.8,
    });
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: new THREE.Color(0xfde047),
      emissiveIntensity: 1.8,
    });
    const roofDetailMat = new THREE.MeshStandardMaterial({
      color: 0x333c44,
      roughness: 0.6,
      metalness: 0.5,
    });
    const neonBorderMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: new THREE.Color(0x22c55e),
      emissiveIntensity: 1.5,
      roughness: 0.25,
    });
    const neonBorderGeo = new THREE.BoxGeometry(0.14, 0.08, CHUNK_LENGTH);

    for (let i = 0; i < CHUNK_COUNT; i++) {
      const group = new THREE.Group();
      const zCenter = 12 - i * CHUNK_LENGTH;
      group.position.z = zCenter;

      const ground = new THREE.Mesh(grassGroundGeo, grassGroundMat);
      ground.position.y = -0.05;
      ground.receiveShadow = true;
      group.add(ground);

      const road = new THREE.Mesh(roadGeo, roadMat);
      road.position.y = 0;
      road.receiveShadow = true;
      group.add(road);

      for (const side of [-1, 1]) {
        const neonBorder = new THREE.Mesh(neonBorderGeo, neonBorderMat);
        neonBorder.position.set(side * 4.78, 0.04, 0);
        group.add(neonBorder);

        const curb = new THREE.Mesh(curbGeo, curbMat);
        curb.position.set(side * 4.95, 0.15, 0);
        curb.receiveShadow = true;
        group.add(curb);

        const sidewalk = new THREE.Mesh(sidewalkGeo, sidewalkMat);
        sidewalk.position.set(side * 7.3, 0.15, 0);
        sidewalk.receiveShadow = true;
        group.add(sidewalk);

        // Streetlights + roadside steel guard posts
        for (const zOff of [-CHUNK_LENGTH * 0.25, CHUNK_LENGTH * 0.25]) {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 5.4, 8), poleMat);
          pole.position.set(side * 5.25, 2.7, zOff);
          group.add(pole);

          const arm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 0.1), poleMat);
          arm.position.set(side * 4.75, 5.35, zOff);
          group.add(arm);

          const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.24), lampMat);
          lamp.position.set(side * 4.3, 5.27, zOff);
          group.add(lamp);
        }

        // City skyline buildings with rooftops & architectural setbacks
        for (let b = 0; b < 3; b++) {
          const bHeight = 16 + ((i * 7 + b * 13 + (side > 0 ? 5 : 0)) % 20);
          const bWidth = 6.8 + (b % 2) * 2.4;
          const bDepth = CHUNK_LENGTH / 3 - 1.1;
          const bX = side * (12.8 + bWidth * 0.5);
          const bZ = -CHUNK_LENGTH / 2 + (b + 0.5) * (CHUNK_LENGTH / 3);

          const bMesh = new THREE.Mesh(
            new THREE.BoxGeometry(bWidth, bHeight, bDepth),
            (b + i) % 2 === 0 ? buildingMatA : buildingMatB
          );
          bMesh.position.set(bX, bHeight * 0.5, bZ);
          group.add(bMesh);

          // Rooftop penthouse / HVAC block for realistic skyline silhouette
          const roofBox = new THREE.Mesh(
            new THREE.BoxGeometry(bWidth * 0.55, 2.1, bDepth * 0.45),
            roofDetailMat
          );
          roofBox.position.set(bX, bHeight + 1.05, bZ);
          group.add(roofBox);
        }
      }

      this.scene.add(group);
      this.chunks.push({ group, zCenter });
    }
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.pushHud('WebGL context paused. Restoring...');
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.pushHud(null);
  };

  private handleResize = (): void => {
    if (this.disposed || !this.renderer || !this.camera) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  // Public Game Actions
  public startGame(): void {
    this.sound.unlock();
    this.resetWorld();
    this.phase = 'PLAYING';
    this.clock.getDelta();
    this.pushHud();
  }

  public togglePause(): void {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.pushHud();
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.clock.getDelta();
      this.pushHud();
    }
  }

  public toggleAutoMode(): void {
    this.autoMode = !this.autoMode;
    this.autoLaneCooldown = 0;
  }

  public setMuted(muted: boolean): void {
    this.sound.setMuted(muted);
  }

  public isMuted(): boolean {
    return this.sound.isMuted();
  }

  public slideLeft(): void {
    if (this.phase !== 'PLAYING') return;
    this.sound.unlock();
    if (this.targetLane > -1) {
      this.targetLane = (this.targetLane - 1) as LaneIndex;
      this.sound.playSlide();
      if (this.hulkY <= 0.15) {
        this.debris.burst(this.hulkX, 0.1, 0, 'dust', 6);
      }
    }
  }

  public slideRight(): void {
    if (this.phase !== 'PLAYING') return;
    this.sound.unlock();
    if (this.targetLane < 1) {
      this.targetLane = (this.targetLane + 1) as LaneIndex;
      this.sound.playSlide();
      if (this.hulkY <= 0.15) {
        this.debris.burst(this.hulkX, 0.1, 0, 'dust', 6);
      }
    }
  }

  public jump(): void {
    if (this.phase !== 'PLAYING') return;
    this.sound.unlock();
    this.jumpBufferTimer = 0.16;
    this.tryConsumeJump();
  }

  public duckOrSlam(): void {
    if (this.phase !== 'PLAYING') return;
    this.sound.unlock();
    if (this.hulkY > 0.15) {
      this.hulkVelY = Math.min(this.hulkVelY, -34);
      this.fastSlamming = true;
      this.duckTimer = 0.36;
    } else {
      this.duckTimer = 0.72;
      this.sound.playSlide();
      this.debris.burst(this.hulkX, 0.12, 0.2, 'dust', 7);
    }
  }

  private tryConsumeJump(): void {
    if (this.jumpBufferTimer > 0 && this.hulkY <= 0.14 && this.hulkVelY <= 0.5) {
      this.jumpBufferTimer = 0;
      this.duckTimer = 0;
      this.fastSlamming = false;
      this.hulkY = 0;
      this.hulkVelY = JUMP_VELOCITY;
      this.sound.playJump();
      this.debris.burst(this.hulkX, 0.1, 0.1, 'dust', 8);
    }
  }

  private resetWorld(): void {
    for (const obs of this.obstacles) {
      this.scene.remove(obs.mesh);
    }
    this.obstacles.length = 0;

    for (const col of this.collectibles) {
      this.scene.remove(col.mesh);
    }
    this.collectibles.length = 0;

    this.debris.clear();

    this.score = 0;
    this.isNewBest = false;
    this.distance = 0;
    this.speed = BASE_SPEED;
    this.gammaCharge = 0;
    this.gammaSurgeActive = false;
    this.gammaSurgeTimer = 0;
    this.energyBoostTimer = 0;
    this.boostBannerTimer = 0;
    this.boostBannerText = null;
    this.nextBoostScore = BOOST_SCORE_STEP;
    this.nextCapsuleOverload = CAPSULE_OVERLOAD_STEP;
    this.survivalSeconds = 0;
    this.thanosPursuing = false;
    this.thanosPursuitTimer = 0;
    this.thanosIntroTimer = 2.2;
    this.stumbleInvulnTimer = 0;
    this.stumbleSlowTimer = 0;
    this.thanosLungeTimer = 0;
    this.obstaclesSmashed = 0;
    this.coresCollected = 0;

    this.targetLane = 0;
    this.hulkX = 0;
    this.hulkY = 0;
    this.hulkVelY = 0;
    this.lateralVel = 0;
    this.runCycle = 0;
    this.jumpBufferTimer = 0;
    this.duckTimer = 0;
    this.fastSlamming = false;
    this.crashTimer = 0;
    this.cameraShake = 0;
    this.autoLaneCooldown = 0;
    this.gammaPulseTimer = 0;
    this.nextSpawnDist = 26;

    this.hulk.root.position.set(0, 0, 0);
    this.thanosX = 0;
    this.thanosY = 0;
    this.thanosVelY = 0;
    this.thanosZ = 3.1;
    this.thanosLatVel = 0;
    this.thanosDuckTimer = 0;
    this.thanos.root.visible = true;
    this.thanos.root.position.set(0, 0, this.thanosZ);
    this.thanos.root.rotation.y = 0;

    for (let i = 0; i < this.chunks.length; i++) {
      this.chunks[i].zCenter = 12 - i * CHUNK_LENGTH;
      this.chunks[i].group.position.z = this.chunks[i].zCenter;
    }

    this.spawnWaveAt(-42);
    this.spawnWaveAt(-68);
    this.spawnWaveAt(-94);
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    const elapsed = this.clock.elapsedTime;

    if (!this.contextLost) {
      this.update(dt, elapsed);
      this.renderer.render(this.scene, this.camera);
    }

    this.scheduleNextTick();
  }

  private update(dt: number, elapsed: number): void {
    if (this.phase === 'TITLE') {
      this.hulk.root.position.set(0.75, 0, 0);
      this.hulk.updateAnimation({
        mode: 'idle',
        time: elapsed,
        runCycle: 0,
        lateralVelocity: 0,
        heightY: 0,
        gammaSurge: false,
        energyBoost: false,
      });

      this.thanos.root.visible = true;
      this.thanos.root.position.set(-1.05, 0, 2.75);
      this.thanos.root.rotation.y = -0.26;
      this.thanos.updateAnimation({
        mode: 'idle',
        time: elapsed,
        runCycle: 0,
        lateralVelocity: 0,
        heightY: 0,
      });

      this.camera.position.set(-2.2 + Math.sin(elapsed * 0.4) * 0.7, 2.95, 6.2);
      this.camera.lookAt(0.15, 1.55, -0.5);
      this.debris.update(dt);
      return;
    }

    if (this.phase === 'PAUSED') {
      return;
    }

    if (this.phase === 'GAME_OVER') {
      this.crashTimer += dt;
      this.hulk.updateAnimation({
        mode: 'crash',
        time: elapsed,
        runCycle: 0,
        lateralVelocity: 0,
        heightY: Math.max(0, this.hulkY),
        gammaSurge: false,
        energyBoost: false,
      });

      // Thanos surges right up behind Hulk and raises the Infinity Gauntlet!
      this.thanosZ = THREE.MathUtils.damp(this.thanosZ, 1.6, 8, dt);
      this.thanosX = THREE.MathUtils.damp(this.thanosX, this.hulkX - 0.65, 8, dt);
      this.thanosY = THREE.MathUtils.damp(this.thanosY, 0, 12, dt);
      this.thanos.root.position.set(this.thanosX, 0, this.thanosZ);
      this.thanos.root.rotation.y = -0.22;
      this.thanos.updateAnimation({
        mode: 'catch',
        time: elapsed,
        runCycle: 0,
        lateralVelocity: 0,
        heightY: this.thanosY,
      });

      this.debris.update(dt);
      if (this.cameraShake > 0) {
        this.cameraShake = Math.max(0, this.cameraShake - dt * 2.5);
      }
      const shakeX = (Math.random() - 0.5) * this.cameraShake * 0.45;
      const shakeY = (Math.random() - 0.5) * this.cameraShake * 0.45;
      this.camera.position.set(this.hulkX * 0.5 + 2.1 + shakeX, 3.3 + shakeY, 6.2);
      this.camera.lookAt(this.hulkX * 0.65, 1.55, 0.6);
      return;
    }

    // PLAYING PHASE
    this.survivalSeconds += dt;
    if (this.stumbleInvulnTimer > 0) {
      this.stumbleInvulnTimer = Math.max(0, this.stumbleInvulnTimer - dt);
    }
    if (this.stumbleSlowTimer > 0) {
      this.stumbleSlowTimer = Math.max(0, this.stumbleSlowTimer - dt);
    }
    if (this.thanosLungeTimer > 0) {
      this.thanosLungeTimer = Math.max(0, this.thanosLungeTimer - dt);
    }
    if (this.thanosIntroTimer > 0) {
      this.thanosIntroTimer = Math.max(0, this.thanosIntroTimer - dt);
    }
    if (this.thanosPursuing) {
      this.thanosPursuitTimer = Math.max(0, this.thanosPursuitTimer - dt);
      if (this.thanosPursuitTimer <= 0) {
        this.thanosPursuing = false;
        this.pushHud();
      }
    }

    if (this.autoMode) {
      this.runAutoPilot(dt);
    }

    const thirtySecTier = Math.floor(this.survivalSeconds / 30) * 2.2;
    const baseTargetSpeed = Math.min(MAX_SPEED, BASE_SPEED + this.distance * 0.012 + thirtySecTier);
    const surgeBonus = this.gammaSurgeActive ? 5.5 : 0;
    const milestoneBonus = this.energyBoostTimer > 0 ? 4.2 : 0;
    const stumbleFactor = this.stumbleSlowTimer > 0 ? 0.56 : 1.0;
    const targetSpeed = (baseTargetSpeed + surgeBonus + milestoneBonus) * stumbleFactor;
    this.speed = THREE.MathUtils.damp(this.speed, targetSpeed, this.stumbleSlowTimer > 0 ? 5.5 : 3.2, dt);

    const stepZ = this.speed * dt;
    this.distance += stepZ;
    this.score += stepZ * (this.gammaSurgeActive ? 3.0 : this.energyBoostTimer > 0 ? 2.2 : 1.5);

    // Check whole-score Energy Boost milestone (500, 1000, 1500, ...)
    if (this.score >= this.nextBoostScore) {
      const milestone = this.nextBoostScore;
      while (this.score >= this.nextBoostScore) {
        this.nextBoostScore += BOOST_SCORE_STEP;
      }
      this.triggerMilestoneEnergyBoost(milestone);
    }

    if (this.energyBoostTimer > 0) {
      this.energyBoostTimer = Math.max(0, this.energyBoostTimer - dt);
    }

    if (this.boostBannerTimer > 0) {
      this.boostBannerTimer = Math.max(0, this.boostBannerTimer - dt);
      if (this.boostBannerTimer <= 0) {
        this.boostBannerText = null;
      }
    }

    if (this.gammaSurgeActive) {
      this.gammaSurgeTimer -= dt;
      this.gammaPulseTimer -= dt;
      if (this.gammaPulseTimer <= 0) {
        this.gammaPulseTimer = 0.65;
        this.sound.playGammaSurgePulse();
      }
      this.gammaCharge = Math.max(0, (this.gammaSurgeTimer / 6.0) * 100);
      if (this.gammaSurgeTimer <= 0) {
        this.gammaSurgeActive = false;
        this.gammaSurgeTimer = 0;
        this.gammaCharge = 0;
      }
    }

    // Lateral slide kinematics
    const prevX = this.hulkX;
    const targetX = this.targetLane * LANE_WIDTH;
    this.hulkX = THREE.MathUtils.damp(this.hulkX, targetX, 20, dt);
    this.lateralVel = dt > 0 ? (this.hulkX - prevX) / dt : 0;

    // Jump & Gravity kinematics
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer -= dt;
      this.tryConsumeJump();
    }

    if (this.duckTimer > 0) {
      this.duckTimer -= dt;
    }

    const wasAirborne = this.hulkY > 0.02;
    this.hulkVelY += GRAVITY * dt;
    this.hulkY += this.hulkVelY * dt;

    if (this.hulkY <= 0) {
      this.hulkY = 0;
      if (wasAirborne) {
        this.sound.playFootstep(this.fastSlamming);
        this.debris.burst(
          this.hulkX,
          0.12,
          0,
          this.fastSlamming ? 'green' : 'dust',
          this.fastSlamming ? 14 : 7
        );
        if (this.fastSlamming) {
          this.cameraShake = 0.55;
        }
        this.fastSlamming = false;
      }
      this.hulkVelY = 0;
      this.tryConsumeJump();
    }

    this.hulk.root.position.set(this.hulkX, 0, 0);

    // Determine animation mode
    this.runCycle += dt * (this.speed * 0.62);
    const animMode =
      this.stumbleInvulnTimer > 1.05
        ? 'crash'
        : this.hulkY > 0.12
          ? 'jump'
          : this.duckTimer > 0
            ? 'duck'
            : 'run';

    this.hulk.updateAnimation({
      mode: animMode,
      time: elapsed,
      runCycle: this.runCycle,
      lateralVelocity: this.lateralVel,
      heightY: this.hulkY,
      gammaSurge: this.gammaSurgeActive,
      energyBoost: this.energyBoostTimer > 0,
      onFootstep: () => {
        this.sound.playFootstep(this.gammaSurgeActive || this.energyBoostTimer > 0);
      },
    });

    // Scroll infinite road chunks toward +Z
    for (const chunk of this.chunks) {
      chunk.zCenter += stepZ;
      if (chunk.zCenter > CHUNK_LENGTH * 0.9) {
        chunk.zCenter -= CHUNK_LENGTH * CHUNK_COUNT;
      }
      chunk.group.position.z = chunk.zCenter;
    }

    // Spawn ahead obstacle waves
    this.nextSpawnDist -= stepZ;
    if (this.nextSpawnDist <= 0) {
      this.spawnWaveAt(-118);
      const spacing = THREE.MathUtils.clamp(28 - (this.speed - BASE_SPEED) * 0.32, 20, 28);
      this.nextSpawnDist = spacing + Math.random() * 5.5;
    }

    // Update obstacles & check collisions
    const hulkHalfW = 0.44;
    const hulkHalfD = 0.34;
    const hulkTopY = this.hulkY + (this.duckTimer > 0 ? 1.12 : 2.3);
    const hulkBottomY = this.hulkY;

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      obs.mesh.position.z += stepZ;
      const obsZ = obs.mesh.position.z;

      if (obsZ > 16) {
        this.scene.remove(obs.mesh);
        this.obstacles.splice(i, 1);
        continue;
      }

      if (obs.smashed) continue;

      const obsX = obs.mesh.position.x;
      const overlapX = Math.abs(this.hulkX - obsX) < hulkHalfW + obs.halfWidth;
      const overlapZ = Math.abs(obsZ) < hulkHalfD + obs.halfDepth;
      const overlapY = hulkBottomY < obs.maxY - 0.08 && hulkTopY > obs.minY + 0.08;

      if (overlapX && overlapZ && overlapY) {
        if (this.stumbleInvulnTimer > 0) {
          // Brief grace period right after stumbling so overlapping props don't double-trigger
          obs.smashed = true;
          this.scene.remove(obs.mesh);
          this.debris.burst(obsX, 1.0, obsZ, 'debris', 10);
        } else if (this.thanosPursuing && !this.autoMode) {
          // Hit a 2nd obstacle while Thanos is still right behind Hulk -> Caught by Thanos!
          obs.smashed = true;
          this.scene.remove(obs.mesh);
          this.obstaclesSmashed += 1;
          this.gammaSurgeActive = false;
          this.gammaSurgeTimer = 0;
          this.gammaCharge = 0;
          this.energyBoostTimer = 0;
          this.debris.burst(obsX, 1.0, obsZ, 'debris', 16);
          this.triggerGameOver();
          break;
        } else {
          // 1st obstacle hit: Hulk stumbles & slows down, and Thanos lunges right behind him!
          obs.smashed = true;
          this.scene.remove(obs.mesh);
          this.obstaclesSmashed += 1;
          this.gammaSurgeActive = false;
          this.gammaSurgeTimer = 0;
          this.gammaCharge = 0;
          this.energyBoostTimer = 0;
          this.debris.burst(obsX, 1.0, obsZ, 'debris', 16);

          this.thanosPursuing = true;
          this.thanosPursuitTimer = 5.5;
          this.stumbleInvulnTimer = 0.85;
          this.stumbleSlowTimer = 1.65;
          this.speed = Math.max(9.5, this.speed * 0.52);
          this.thanosLungeTimer = 1.05;
          this.thanosIntroTimer = 0;
          if (this.thanosZ > 7.2) {
            this.thanosZ = 7.2;
          }
          this.thanos.root.visible = true;
          this.cameraShake = 0.82;
          this.sound.playCrash();
          this.boostBannerTimer = 2.4;
          this.boostBannerText = 'STUMBLE! THANOS IS ON YOUR HEELS';
          this.pushHud();
        }
      }
    }

    // Update collectibles & check pickup
    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const col = this.collectibles[i];
      col.mesh.position.z += stepZ;
      const cz = col.mesh.position.z;

      if (cz > 14) {
        this.scene.remove(col.mesh);
        this.collectibles.splice(i, 1);
        continue;
      }

      if (col.collected) continue;

      col.core.rotation.y += dt * 3.2;
      col.ringA.rotation.x += dt * 2.4;
      col.ringA.rotation.y += dt * 1.8;
      col.ringB.rotation.z += dt * 2.7;
      col.mesh.position.y = col.baseY + Math.sin(elapsed * 4.2 + col.id) * 0.14;

      const cx = col.mesh.position.x;
      const cy = col.mesh.position.y;
      if (
        Math.abs(this.hulkX - cx) < 1.18 &&
        Math.abs(cz) < 1.1 &&
        cy >= hulkBottomY - 0.35 &&
        cy <= hulkTopY + 0.55
      ) {
        col.collected = true;
        this.scene.remove(col.mesh);
        this.coresCollected += 1;
        this.score += 50;
        this.debris.burst(cx, cy, cz, 'green', 10);

        // Every 50 Gamma Capsules -> GAMMA OVERLOAD!
        if (this.coresCollected >= this.nextCapsuleOverload) {
          while (this.coresCollected >= this.nextCapsuleOverload) {
            this.nextCapsuleOverload += CAPSULE_OVERLOAD_STEP;
          }
          this.energyBoostTimer = 3.0;
          this.boostBannerTimer = 2.6;
          this.boostBannerText = 'GAMMA OVERLOAD!';
          this.activateGammaSurge();
        } else if (!this.gammaSurgeActive) {
          this.gammaCharge = Math.min(100, this.gammaCharge + 12.5);
          if (this.gammaCharge >= 100) {
            this.activateGammaSurge();
          } else {
            this.sound.playGammaPickup(this.coresCollected, this.gammaCharge);
          }
        } else {
          this.sound.playGammaPickup(this.coresCollected, 100);
        }
      }
    }

    // Update Thanos pursuer right behind Hulk
    this.updateThanosPursuit(dt, elapsed);

    this.debris.update(dt);

    // Elevated chase camera positioned behind Thanos & Hulk with zero occlusion
    const targetFov =
      58 +
      ((this.speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED)) * 10 +
      (this.gammaSurgeActive ? 4.5 : this.energyBoostTimer > 0 ? 3 : 0);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
    this.camera.updateProjectionMatrix();

    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 2.4);
    }
    const shakeX = (Math.random() - 0.5) * this.cameraShake * 0.45;
    const shakeY = (Math.random() - 0.5) * this.cameraShake * 0.45;

    const camTargetX = this.hulkX * 0.58 + 0.45;
    const camTargetY = 5.0 + this.hulkY * 0.4;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, camTargetX, 10, dt) + shakeX;
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, camTargetY, 10, dt) + shakeY;
    this.camera.position.z = 9.1;
    this.camera.lookAt(this.hulkX * 0.55, 1.68 + this.hulkY * 0.3, -12);

    if (elapsed - this.lastHudPushTime > 0.05) {
      this.lastHudPushTime = elapsed;
      this.pushHud();
    }
  }

  private updateThanosPursuit(dt: number, elapsed: number): void {
    const prevThanosX = this.thanosX;
    this.thanosX = THREE.MathUtils.damp(this.thanosX, this.hulkX, 7.8, dt);
    this.thanosLatVel = dt > 0 ? (this.thanosX - prevThanosX) / dt : 0;

    // When Hulk runs cleanly without hitting obstacles, Thanos falls far back behind the camera (off-screen).
    // When Hulk stumbles and slows down, Thanos rushes straight onto screen right behind Hulk!
    const showThanos = this.thanosPursuing || this.thanosIntroTimer > 0;
    let targetThanosZ: number;
    let zDampSpeed: number;

    if (!showThanos) {
      targetThanosZ = 15.0;
      zDampSpeed = 2.4;
    } else if (this.thanosLungeTimer > 0) {
      targetThanosZ = 1.65;
      zDampSpeed = 10.5;
    } else if (this.thanosPursuing) {
      targetThanosZ = this.thanosPursuitTimer < 1.35 ? 4.4 : 2.25;
      zDampSpeed = 4.6;
    } else {
      targetThanosZ = 3.2;
      zDampSpeed = 4.6;
    }

    this.thanosZ = THREE.MathUtils.damp(this.thanosZ, targetThanosZ, zDampSpeed, dt);
    this.thanos.root.visible = this.thanosZ < 10.6;

    if (!this.thanos.root.visible) {
      return;
    }

    if (this.thanosDuckTimer > 0) {
      this.thanosDuckTimer = Math.max(0, this.thanosDuckTimer - dt);
    }

    // Thanos reacts dynamically to obstacles in his path behind Hulk
    for (const obs of this.obstacles) {
      if (obs.smashed) continue;
      const dz = this.thanosZ - obs.mesh.position.z;
      const dx = Math.abs(this.thanosX - obs.mesh.position.x);
      if (dx < obs.halfWidth + 0.7 && dz > 0.6 && dz < 4.5) {
        if (obs.kind === 'overhead_gantry') {
          this.thanosDuckTimer = Math.max(this.thanosDuckTimer, 0.45);
        } else if (this.thanosY <= 0.05) {
          this.thanosVelY = 15.2;
        }
      }
    }

    this.thanosVelY += GRAVITY * dt;
    this.thanosY += this.thanosVelY * dt;
    if (this.thanosY <= 0) {
      this.thanosY = 0;
      this.thanosVelY = 0;
    }

    this.thanos.root.position.set(this.thanosX, 0, this.thanosZ);
    this.thanos.root.rotation.y = 0;

    const thanosMode =
      this.thanosLungeTimer > 0.25
        ? 'catch'
        : this.thanosY > 0.12
          ? 'jump'
          : this.thanosDuckTimer > 0
            ? 'duck'
            : 'run';

    this.thanos.updateAnimation({
      mode: thanosMode,
      time: elapsed,
      runCycle: this.runCycle - 1.1,
      lateralVelocity: this.thanosLatVel,
      heightY: this.thanosY,
    });
  }

  private triggerMilestoneEnergyBoost(milestoneScore: number): void {
    this.energyBoostTimer = 2.4;
    this.boostBannerTimer = 2.2;
    this.boostBannerText = `${milestoneScore.toLocaleString()} PTS · ENERGY BOOST`;
    this.hulk.triggerBoostShockwave();
    this.debris.burst(this.hulkX, 0.5, 0, 'green', 14);
    this.cameraShake = Math.max(this.cameraShake, 0.35);

    if (!this.gammaSurgeActive) {
      this.gammaCharge = Math.min(100, this.gammaCharge + 35);
      if (this.gammaCharge >= 100) {
        this.activateGammaSurge();
      } else {
        this.sound.playEnergyBoost();
      }
    } else {
      this.gammaSurgeTimer = Math.min(7.5, this.gammaSurgeTimer + 1.5);
      this.sound.playEnergyBoost();
    }
    this.pushHud();
  }

  private activateGammaSurge(): void {
    this.gammaSurgeActive = true;
    this.gammaSurgeTimer = 6.0;
    this.gammaPulseTimer = 0.65;
    this.cameraShake = 0.48;
    this.hulk.triggerBoostShockwave();
    this.sound.playGammaSurge();
  }

  private runAutoPilot(dt: number): void {
    if (this.autoLaneCooldown > 0) {
      this.autoLaneCooldown -= dt;
    }

    const lookaheadDist = Math.max(24, this.speed * 0.88);

    const getClearanceAhead = (lane: LaneIndex): number => {
      let minDist = 999;
      for (const obs of this.obstacles) {
        if (obs.smashed || obs.lane !== lane) continue;
        const frontZ = obs.mesh.position.z + obs.halfDepth;
        const backZ = obs.mesh.position.z - obs.halfDepth;
        if (frontZ > -lookaheadDist && backZ < 2.2) {
          const dist = Math.max(0, -frontZ);
          if (dist < minDist) minDist = dist;
        }
      }
      return minDist;
    };

    const isLaneSafeAt = (lane: LaneIndex, zMin: number, zMax: number): boolean => {
      for (const obs of this.obstacles) {
        if (obs.smashed || obs.lane !== lane) continue;
        const z = obs.mesh.position.z;
        if (z + obs.halfDepth > zMin && z - obs.halfDepth < zMax) {
          return false;
        }
      }
      return true;
    };

    const countCapsulesInLane = (lane: LaneIndex): number => {
      let count = 0;
      for (const col of this.collectibles) {
        if (col.collected || col.lane !== lane) continue;
        const cz = col.mesh.position.z;
        if (cz < 0 && cz > -24) count++;
      }
      return count;
    };

    // Find closest approaching obstacle in current target lane
    let nearestObs: ActiveObstacle | null = null;
    let nearestZ = -999;

    for (const obs of this.obstacles) {
      if (obs.smashed || obs.lane !== this.targetLane) continue;
      const frontZ = obs.mesh.position.z + obs.halfDepth;
      if (frontZ < 1.2 && obs.mesh.position.z > -lookaheadDist && obs.mesh.position.z > nearestZ) {
        nearestZ = obs.mesh.position.z;
        nearestObs = obs;
      }
    }

    if (nearestObs) {
      const distAhead = -(nearestObs.mesh.position.z + nearestObs.halfDepth);

      // Prefer switching to a completely clear adjacent lane when approaching an obstacle
      const candidates: LaneIndex[] = this.targetLane === 0 ? [-1, 1] : [0];
      const safeCandidates = candidates.filter((l) => isLaneSafeAt(l, -18, 2.2));

      if (
        safeCandidates.length > 0 &&
        this.autoLaneCooldown <= 0 &&
        distAhead < Math.max(17, this.speed * 0.56) &&
        (nearestObs.kind === 'armored_truck' ||
          nearestObs.kind === 'taxi_cab' ||
          getClearanceAhead(safeCandidates[0]) > 22)
      ) {
        safeCandidates.sort((a, b) => {
          const diff = getClearanceAhead(b) - getClearanceAhead(a);
          if (Math.abs(diff) > 4) return diff;
          return countCapsulesInLane(b) - countCapsulesInLane(a);
        });
        const chosen = safeCandidates[0];
        if (chosen < this.targetLane) this.slideLeft();
        else this.slideRight();
        this.autoLaneCooldown = 0.09;
        return;
      }

      // High laser gantry -> duck cleanly under
      if (
        nearestObs.kind === 'overhead_gantry' &&
        distAhead < Math.max(7.2, this.speed * 0.36) &&
        distAhead > -0.2 &&
        this.duckTimer <= 0.16
      ) {
        this.duckOrSlam();
        return;
      }

      // Low barriers -> jump cleanly if grounded and no overhead gantry sits immediately behind it
      if (
        (nearestObs.kind === 'concrete_barrier' || nearestObs.kind === 'destructible_crate') &&
        distAhead < Math.max(6.8, this.speed * 0.34) &&
        distAhead > 0.6 &&
        this.hulkY <= 0.14
      ) {
        const obsZ = nearestObs.mesh.position.z;
        const gantryRightBehind = this.obstacles.some(
          (o) =>
            !o.smashed &&
            o.lane === this.targetLane &&
            o.kind === 'overhead_gantry' &&
            o.mesh.position.z < obsZ &&
            o.mesh.position.z > obsZ - 11
        );
        if (!gantryRightBehind) {
          this.jump();
          return;
        }
      }

      // Staggered lane-change fallback (e.g. truck in -1, taxi in 0 -> step -1 -> 0 -> +1)
      const immediateSafe = candidates.filter((l) => isLaneSafeAt(l, -7.2, 2.2));
      if (immediateSafe.length > 0 && this.autoLaneCooldown <= 0 && distAhead < Math.max(12, this.speed * 0.45)) {
        immediateSafe.sort((a, b) => getClearanceAhead(b) - getClearanceAhead(a));
        const chosen = immediateSafe[0];
        if (chosen < this.targetLane) this.slideLeft();
        else this.slideRight();
        this.autoLaneCooldown = 0.09;
        return;
      }

      // Last-resort jump over taxi cab if no lane switch available
      if (
        nearestObs.kind === 'taxi_cab' &&
        distAhead < Math.max(8.2, this.speed * 0.38) &&
        distAhead > 0.8 &&
        this.hulkY <= 0.14
      ) {
        this.jump();
        return;
      }
    }

    // Only steer toward Gamma Capsules when current path is clear and Thanos isn't on our heels
    if (!nearestObs && !this.thanosPursuing && this.autoLaneCooldown <= 0 && this.hulkY <= 0.14) {
      for (const col of this.collectibles) {
        if (col.collected) continue;
        const cz = col.mesh.position.z;
        if (cz < -5 && cz > -18 && col.lane !== this.targetLane) {
          const stepLane = (this.targetLane + Math.sign(col.lane - this.targetLane)) as LaneIndex;
          if (isLaneSafeAt(stepLane, -28, 2.4)) {
            if (stepLane < this.targetLane) this.slideLeft();
            else this.slideRight();
            this.autoLaneCooldown = 0.25;
            break;
          }
        }
      }
    }
  }

  private spawnWaveAt(zPos: number): void {
    const lanes: LaneIndex[] = [-1, 0, 1];
    for (let i = lanes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }

    const pattern = Math.random();
    const kindsAll: ObstacleKind[] = [
      'concrete_barrier',
      'taxi_cab',
      'armored_truck',
      'overhead_gantry',
      'destructible_crate',
    ];

    if (pattern < 0.32) {
      const obsA = this.pickRandomKind(kindsAll);
      const obsB = this.pickRandomKind(['concrete_barrier', 'destructible_crate', 'taxi_cab']);
      this.addObstacle(obsA, lanes[0], zPos);
      this.addObstacle(obsB, lanes[1], zPos);

      // Line of 3 to 5 hexagonal Gamma Capsules in the open lane
      const capsuleCount = 3 + Math.floor(Math.random() * 3);
      for (let c = 0; c < capsuleCount; c++) {
        this.addCollectible(lanes[2], zPos - c * 2.5, 1.15);
      }
    } else if (pattern < 0.62) {
      const lane = lanes[0];
      const jumpKind: ObstacleKind = Math.random() > 0.45 ? 'concrete_barrier' : 'destructible_crate';
      this.addObstacle(jumpKind, lane, zPos);
      this.addCollectible(lane, zPos + 2.4, 1.35);
      this.addCollectible(lane, zPos, 2.35);
      this.addCollectible(lane, zPos - 2.4, 1.35);

      if (Math.random() > 0.4) {
        this.addObstacle('armored_truck', lanes[1], zPos - 1.5);
      }
      // Bonus capsule line in open lane
      const sideCaps = 3 + Math.floor(Math.random() * 2);
      for (let c = 0; c < sideCaps; c++) {
        this.addCollectible(lanes[2], zPos - c * 2.6, 1.15);
      }
    } else if (pattern < 0.82) {
      this.addObstacle('overhead_gantry', lanes[0], zPos);
      for (let c = 0; c < 3; c++) {
        this.addCollectible(lanes[0], zPos + 2.0 - c * 2.0, 0.72);
      }
      this.addObstacle('concrete_barrier', lanes[1], zPos);
    } else {
      this.addObstacle('armored_truck', lanes[0], zPos);
      this.addObstacle('taxi_cab', lanes[1], zPos - 8.5);
      const lineCount = 4;
      for (let c = 0; c < lineCount; c++) {
        this.addCollectible(lanes[2], zPos - c * 2.5, 1.15);
      }
    }
  }

  private pickRandomKind(pool: ObstacleKind[]): ObstacleKind {
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private addObstacle(kind: ObstacleKind, lane: LaneIndex, zPos: number): void {
    const obs = this.obstacleFactory.createObstacle(kind, lane, LANE_WIDTH, zPos);
    this.scene.add(obs.mesh);
    this.obstacles.push(obs);
  }

  private addCollectible(lane: LaneIndex, zPos: number, baseY: number): void {
    const col = this.obstacleFactory.createGammaCore(lane, LANE_WIDTH, zPos, baseY);
    this.scene.add(col.mesh);
    this.collectibles.push(col);
  }

  private triggerGameOver(): void {
    this.phase = 'GAME_OVER';
    this.crashTimer = 0;
    this.cameraShake = 0.9;
    this.thanos.root.visible = true;
    if (this.thanosZ > 5.4) {
      this.thanosZ = 5.4;
    }
    this.sound.playCaughtByThanos();
    this.debris.burst(this.hulkX, 1.2, 0, 'debris', 14);

    const finalScore = Math.floor(this.score);
    if (finalScore > this.bestScore) {
      this.bestScore = finalScore;
      this.isNewBest = true;
      this.saveBestScore(finalScore);
    }
    this.pushHud();
  }

  private pushHud(webglError: string | null = null): void {
    this.onHudUpdate({
      phase: this.phase,
      score: Math.floor(this.score),
      bestScore: Math.max(this.bestScore, Math.floor(this.score)),
      distance: Math.floor(this.distance),
      speedKmh: Math.round(this.speed * 3.4),
      thanosPursuing: this.thanosPursuing,
      stumbleActive: this.stumbleInvulnTimer > 0,
      gammaCharge: Math.round(this.gammaCharge),
      gammaSurgeActive: this.gammaSurgeActive,
      gammaSurgeRemaining: Number(this.gammaSurgeTimer.toFixed(1)),
      energyBoostActive: this.energyBoostTimer > 0,
      boostBannerText: this.boostBannerText,
      obstaclesSmashed: this.obstaclesSmashed,
      coresCollected: this.coresCollected,
      isNewBest: this.isNewBest,
      webglError,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();

    if (this.renderer) {
      const canvas = this.renderer.domElement;
      canvas.removeEventListener('webglcontextlost', this.handleContextLost);
      canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
      if (canvas.parentElement === this.container) {
        this.container.removeChild(canvas);
      }
      this.renderer.dispose();
    }

    this.hulk?.dispose();
    this.thanos?.dispose();
    this.obstacleFactory?.dispose();
    this.debris?.dispose();
    this.textures?.dispose();

    if (this.scene) {
      this.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else {
            mesh.material.dispose();
          }
        }
      });
    }
  }
}
