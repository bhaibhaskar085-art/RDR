import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  BiomeId,
  DialogueState,
  GameMode,
  HorseGait,
  HudSnapshot,
  InteractPrompt,
  MinimapBlip,
  OutfitId,
  ProvisionId,
  SaveData,
  ScreenMarker,
  WeaponId,
  WeatherMode,
} from './types';
import { BIOME_META, OUTFITS, PROVISIONS, WEAPONS } from './types';
import {
  MERCHANT_LOCATIONS,
  PLAYABLE_RADIUS,
  SHRINE_LOCATIONS,
  TERRAIN_SIZE,
  WATER_LEVEL,
  getBiomeAt,
  getSurfaceType,
  getTemperatureC,
  groundHeightAt,
  isWaterAt,
  walkHeightAt,
} from './worldMath';
import { TrailMap, createProceduralTextures, type ProceduralTextureSet } from './textures';
import { FusionAudioEngine } from './audio';
import {
  applyOutfitToRig,
  buildHeroRig,
  buildHorseRig,
  buildNpcModel,
  buildShrineBrazier,
  buildWildlifeModel,
  type CharacterRig,
  type HorseRig,
} from './models';
import { buildWorldEnvironment, type BuiltEnvironment } from './environment';

const SAVE_KEY = 'dharma_bushido_save_v1';

// Module-scope reusable math helpers (zero GC inside render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _cSkyTop = new THREE.Color();
const _cSkyHorizon = new THREE.Color();
const _cFog = new THREE.Color();
const _cSun = new THREE.Color();
const _cHemiSky = new THREE.Color();
const _cHemiGround = new THREE.Color();

interface NpcEntity {
  id: string;
  name: string;
  role: 'pilgrim' | 'merchant' | 'boatman' | 'watchman' | 'bandit';
  region: 'india' | 'japan';
  mesh: THREE.Group;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  shelterX: number;
  shelterZ: number;
  yaw: number;
  hp: number;
  maxHp: number;
  posture: number;
  alive: boolean;
  hostile: boolean;
  attackTimer: number;
  telegraphTimer: number;
  staggerTimer: number;
  collapseT: number;
  patrolPhase: number;
  moodOffset: number;
}

interface WildlifeEntity {
  id: string;
  kind: 'deer' | 'tiger' | 'elephant' | 'macaque';
  mesh: THREE.Group;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  state: 'wander' | 'flee' | 'stalk' | 'dead';
  timer: number;
  hitByGun: boolean;
  collapseT: number;
}

interface PeltDrop {
  id: string;
  kind: string;
  stars: number;
  x: number;
  z: number;
  mesh: THREE.Mesh;
}

interface ShrineEntity {
  id: string;
  name: string;
  x: number;
  z: number;
  lit: boolean;
  flame: THREE.Mesh;
  light: THREE.PointLight;
  beacon: THREE.Mesh;
}

interface Projectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  damage: number;
  isArrow: boolean;
  fromPlayer: boolean;
}

interface FxBurst {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface DeadEyeTag {
  entityId: string;
  isWildlife: boolean;
  pos: THREE.Vector3;
  localOffsetY: number;
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly onSnapshot: (snap: HudSnapshot) => void;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly textures: ProceduralTextureSet;
  private readonly trailMap: TrailMap;
  private readonly env: BuiltEnvironment;
  private readonly audio: FusionAudioEngine;

  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly hero: CharacterRig;
  private readonly horse: HorseRig;

  private readonly npcs: NpcEntity[] = [];
  private readonly wildlife: WildlifeEntity[] = [];
  private readonly shrines: ShrineEntity[] = [];
  private readonly peltDrops: PeltDrop[] = [];
  private readonly projectiles: Projectile[] = [];
  private readonly fxBursts: FxBurst[] = [];
  private readonly eagleRibbons: THREE.Line[] = [];
  private readonly slashArc: THREE.Mesh;

  // Game State
  private mode: GameMode = 'title';
  private hasSave = false;
  private clockTime = 0;
  private timeOfDay = 16.4; // Warm golden hour at launch!
  private weather: WeatherMode = 'clear';
  private weatherTimer = 55;
  private wetness = 0.08;
  private windAngleRad = 0.65;

  // Player Physics
  private playerX = 0;
  private playerZ = 24;
  private playerY = 2;
  private playerVx = 0;
  private playerVz = 0;
  private playerVy = 0;
  private playerYaw = Math.PI; // Facing north toward bridge, river ghats, Kyoto & Fuji!
  private grounded = true;
  private stridePhase = 0;
  private footstepTimer = 0;
  private trailTimer = 0;

  // Camera
  private camYaw = Math.PI;
  private camPitch = 0.24;
  private camPos = new THREE.Vector3(0, 7.5, 36);
  private camLook = new THREE.Vector3(0, 3.0, 12);
  private cinematicMode = false;
  private cinematicCutTimer = 0;
  private cinematicCutIdx = 0;
  private pointerLocked = false;
  private isDragging = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private shakeAmp = 0;

  // Horse State
  private horseX = -4.2;
  private horseZ = 21.5;
  private horseY = 2;
  private horseYaw = Math.PI * 0.92;
  private horseSpeed = 0;
  private horseGaitIdx = 0; // 0 Walk, 1 Trot, 2 Canter, 3 Gallop
  private horseStamina = 100;
  private horseBondXp = 0;
  private horseSummoning = false;
  private horseRearT = 0;
  private mounted = false;

  // Survival Cores & Progression
  private health = 100;
  private healthCore = 92;
  private stamina = 100;
  private staminaCore = 95;
  private deadEye = 100;
  private deadEyeCore = 90;
  private outfit: OutfitId = 'frontier';
  private weapon: WeaponId = 'revolver';
  private ammo: Record<WeaponId, number> = { revolver: 6, rifle: 5, bow: 1, katana: 0 };
  private reloadTimer = 0;
  private fireCooldown = 0;
  private bowCharge = 0;
  private isDrawingBow = false;
  private katanaSwingT = 0;
  private parryWindowT = 0;
  private reticleBloom = 0;
  private hitMarkerAlpha = 0;
  private damageFlashAlpha = 0;
  private parryFlashAlpha = 0;

  // Modes & Abilities
  private deadEyeActive = false;
  private deadEyeBurstQueue: DeadEyeTag[] = [];
  private deadEyeBurstTimer = 0;
  private deadEyeTags: DeadEyeTag[] = [];
  private eagleEyeActive = false;
  private weaponWheelOpen = false;
  private aiming = false;

  // RPG / Economy / Honor
  private provisions: Record<ProvisionId, number> = {
    flatbread: 3,
    lentils: 3,
    onigiri: 2,
    tea: 3,
  };
  private pelts = 0;
  private peltQualitySum = 0;
  private coin = 35;
  private honor = 15;
  private honorToast = '';
  private honorToastTimer = 0;
  private playerToast = '';
  private playerToastTimer = 0;
  private banditsDefeated = 0;
  private realmsVisited = new Set<BiomeId>(['varanasi']);
  private currentBiome: BiomeId = 'varanasi';
  private biomeBannerText = '';
  private biomeBannerSub = '';
  private biomeBannerAlpha = 0;
  private dialogue: DialogueState | null = null;
  private combatIntensity = 0;

  // Input State
  private keys = new Set<string>();
  private lastShiftTapTime = 0;
  private lastSnapshotTime = 0;
  private disposed = false;
  private frameId = 0;
  private lastFrameMs = 0;
  private physicsAccum = 0;
  private readonly fixedDt = 1 / 60;

  constructor(container: HTMLElement, onSnapshot: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.isSoftwareGl = detectSoftwareGl();

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xd8b184, 0.0052);

    this.camera = new THREE.PerspectiveCamera(
      56,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.2,
      520
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // Mandatory Studio Environment Reflection for metallic PBR surfaces
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Balanced 3-point outdoor lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x88adc7, 0x5c4632, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffcf8f, 2.35);
    this.sunLight.position.set(55, 42, -62);
    this.sunLight.castShadow = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.sunLight.shadow.camera.near = 10;
      this.sunLight.shadow.camera.far = 220;
      const d = 68;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.04;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x7ba4c7, 0.55);
    this.rimLight.position.set(-45, 22, 48);
    this.scene.add(this.rimLight);

    // Procedural Textures & World Environment
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.trailMap = new TrailMap(TERRAIN_SIZE);
    this.env = buildWorldEnvironment(this.scene, this.textures, this.trailMap, this.isSoftwareGl);
    this.audio = new FusionAudioEngine();

    // Hero & Horse
    this.hero = buildHeroRig(this.textures, this.outfit);
    this.playerY = walkHeightAt(this.playerX, this.playerZ);
    this.hero.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.scene.add(this.hero.root);

    this.horse = buildHorseRig(this.textures, 0x5c3621);
    this.horseY = walkHeightAt(this.horseX, this.horseZ);
    this.horse.root.position.set(this.horseX, this.horseY, this.horseZ);
    this.scene.add(this.horse.root);

    // Katana slash arc mesh
    this.slashArc = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.08, 6, 18, Math.PI * 0.9),
      new THREE.MeshBasicMaterial({ color: 0xf7e7c4, transparent: true, opacity: 0.0, side: THREE.DoubleSide })
    );
    this.slashArc.rotation.x = Math.PI / 2;
    this.hero.root.add(this.slashArc);

    // Check existing localStorage save
    this.hasSave = !!localStorage.getItem(SAVE_KEY);

    // Populate Living World
    this.spawnShrines();
    this.spawnNpcs();
    this.spawnWildlife();
    this.initEagleRibbons();
    this.syncEquippedWeaponVisual();
    this.applyLightingForTime(0.016);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastFrameMs = performance.now();
    this.loop(this.lastFrameMs);
  }

  private spawnShrines(): void {
    SHRINE_LOCATIONS.forEach((loc) => {
      const { group, flame, light } = buildShrineBrazier(false);
      const y = walkHeightAt(loc.x, loc.z);
      group.position.set(loc.x, y, loc.z);
      this.scene.add(group);

      // Subtle vertical golden beacon column visible when unlit
      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.55, 22, 8, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xe6b050,
          transparent: true,
          opacity: 0.12,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      beacon.position.set(loc.x, y + 11, loc.z);
      this.scene.add(beacon);

      this.shrines.push({ id: loc.id, name: loc.name, x: loc.x, z: loc.z, lit: false, flame, light, beacon });
    });
  }

  private spawnNpcs(): void {
    const specs: Array<{
      id: string;
      name: string;
      role: NpcEntity['role'];
      region: 'india' | 'japan';
      x: number;
      z: number;
      shelterX: number;
      shelterZ: number;
      hostile?: boolean;
    }> = [
      // Varanasi
      { id: 'npc_boatman', name: 'Kabir the Boatman', role: 'boatman', region: 'india', x: 6, z: 18, shelterX: 16, shelterZ: 23 },
      { id: 'npc_pilgrim_v', name: 'Meera the Pilgrim', role: 'pilgrim', region: 'india', x: -8, z: 22, shelterX: -14, shelterZ: 24 },
      // Rajasthan Merchant & Bandits
      { id: 'npc_merchant_r', name: 'Vikram the Trader', role: 'merchant', region: 'india', x: MERCHANT_LOCATIONS[0].x, z: MERCHANT_LOCATIONS[0].z, shelterX: -48, shelterZ: 40 },
      { id: 'bandit_r1', name: 'Fort Raider', role: 'bandit', region: 'india', x: -55, z: 48, shelterX: -55, shelterZ: 48, hostile: true },
      { id: 'bandit_r2', name: 'Dune Outlaw', role: 'bandit', region: 'india', x: -62, z: 58, shelterX: -62, shelterZ: 58, hostile: true },
      { id: 'bandit_r3', name: 'Desert Scout', role: 'bandit', region: 'india', x: -49, z: 62, shelterX: -49, shelterZ: 62, hostile: true },
      // Kyoto
      { id: 'npc_merchant_k', name: 'Kenji the Tea Seller', role: 'merchant', region: 'japan', x: MERCHANT_LOCATIONS[1].x, z: MERCHANT_LOCATIONS[1].z, shelterX: 29, shelterZ: -36 },
      { id: 'npc_watchman_k', name: 'Night Watchman', role: 'watchman', region: 'japan', x: 38, z: -30, shelterX: 43, shelterZ: -34 },
      { id: 'npc_pilgrim_k', name: 'Aoi the Monk', role: 'pilgrim', region: 'japan', x: -12, z: -15, shelterX: -18, shelterZ: -18 },
      // Bandits near Western Ghats & Bamboo Crossroads
      { id: 'bandit_g1', name: 'Jungle Brigand', role: 'bandit', region: 'india', x: 46, z: 40, shelterX: 46, shelterZ: 40, hostile: true },
      { id: 'bandit_b1', name: 'Ronin Bandit', role: 'bandit', region: 'japan', x: 64, z: -24, shelterX: 64, shelterZ: -24, hostile: true },
    ];

    specs.forEach((s, idx) => {
      const mesh = buildNpcModel(s.role, s.region);
      const y = walkHeightAt(s.x, s.z);
      mesh.position.set(s.x, y, s.z);
      this.scene.add(mesh);
      this.npcs.push({
        id: s.id,
        name: s.name,
        role: s.role,
        region: s.region,
        mesh,
        x: s.x,
        z: s.z,
        homeX: s.x,
        homeZ: s.z,
        shelterX: s.shelterX,
        shelterZ: s.shelterZ,
        yaw: idx * 1.1,
        hp: s.hostile ? 95 : 100,
        maxHp: s.hostile ? 95 : 100,
        posture: 100,
        alive: true,
        hostile: !!s.hostile,
        attackTimer: 1.5 + Math.random(),
        telegraphTimer: 0,
        staggerTimer: 0,
        collapseT: 0,
        patrolPhase: idx * 1.7,
        moodOffset: 0,
      });
    });
  }

  private spawnWildlife(): void {
    const specs: Array<{ kind: WildlifeEntity['kind']; x: number; z: number; hp: number }> = [
      { kind: 'deer', x: 52, z: 32, hp: 55 },
      { kind: 'deer', x: 62, z: 46, hp: 55 },
      { kind: 'deer', x: 74, z: -18, hp: 55 },
      { kind: 'tiger', x: 78, z: 62, hp: 120 },
      { kind: 'elephant', x: 42, z: 24, hp: 280 },
      { kind: 'elephant', x: 48, z: 28, hp: 280 },
      { kind: 'macaque', x: -34, z: -34, hp: 40 },
      { kind: 'macaque', x: -42, z: -44, hp: 40 },
    ];
    specs.forEach((s, idx) => {
      const mesh = buildWildlifeModel(s.kind);
      mesh.position.set(s.x, walkHeightAt(s.x, s.z), s.z);
      this.scene.add(mesh);
      this.wildlife.push({
        id: `wild_${s.kind}_${idx}`,
        kind: s.kind,
        mesh,
        x: s.x,
        z: s.z,
        homeX: s.x,
        homeZ: s.z,
        yaw: idx * 0.9,
        hp: s.hp,
        maxHp: s.hp,
        alive: true,
        state: 'wander',
        timer: 2 + Math.random() * 3,
        hitByGun: false,
        collapseT: 0,
      });
    });
  }

  private initEagleRibbons(): void {
    for (let i = 0; i < 6; i++) {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 1, 0),
      ]);
      const mat = new THREE.LineBasicMaterial({
        color: i < 3 ? 0xf2c96b : 0x74d4e6,
        transparent: true,
        opacity: 0,
      });
      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      this.scene.add(line);
      this.eagleRibbons.push(line);
    }
  }

  // ---- Public API for React Shell ----
  public startGame(loadExisting: boolean): void {
    this.audio.start();
    if (loadExisting) {
      this.loadSave();
    }
    this.mode = 'playing';
    this.camYaw = Math.PI;
    this.camPitch = 0.2;
    this.triggerBiomeBanner(getBiomeAt(this.playerX, this.playerZ));
    this.emitSnapshot(true);
  }

  public restartGame(): void {
    this.health = 100;
    this.healthCore = 95;
    this.stamina = 100;
    this.staminaCore = 95;
    this.deadEye = 100;
    this.deadEyeCore = 92;
    this.playerX = 0;
    this.playerZ = 24;
    this.playerY = walkHeightAt(0, 24);
    this.playerVx = 0;
    this.playerVz = 0;
    this.mounted = false;
    this.horseX = -4.2;
    this.horseZ = 21.5;
    this.horseY = walkHeightAt(this.horseX, this.horseZ);
    this.mode = 'playing';
    this.emitSnapshot(true);
  }

  public toggleMute(): void {
    this.audio.start();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitSnapshot(true);
  }

  public setWeather(w: WeatherMode): void {
    this.weather = w;
    this.weatherTimer = 80;
    this.emitSnapshot(true);
  }

  public setTimePreset(hour: number): void {
    this.timeOfDay = hour;
    this.emitSnapshot(true);
  }

  public selectWeapon(w: WeaponId): void {
    this.weapon = w;
    this.reloadTimer = 0;
    this.bowCharge = 0;
    this.isDrawingBow = false;
    this.syncEquippedWeaponVisual();
    this.emitSnapshot(true);
  }

  public selectOutfit(o: OutfitId): void {
    this.outfit = o;
    applyOutfitToRig(this.hero, o);
    this.showToast(`Equipped ${OUTFITS[o].name}`);
    this.saveGame();
    this.emitSnapshot(true);
  }

  public useProvision(id: ProvisionId): void {
    if (this.provisions[id] <= 0) {
      this.showToast('None carried');
      return;
    }
    const p = PROVISIONS[id];
    this.provisions[id]--;
    this.healthCore = Math.min(100, this.healthCore + p.healthCore);
    this.staminaCore = Math.min(100, this.staminaCore + p.staminaCore);
    this.deadEyeCore = Math.min(100, this.deadEyeCore + p.deadEyeCore);
    this.health = Math.min(100, this.health + p.healthRing);
    this.stamina = Math.min(100, this.stamina + p.staminaRing);
    this.deadEye = Math.min(100, this.deadEye + p.deadEyeRing);
    this.showToast(`Consumed ${p.name}`);
    this.saveGame();
    this.emitSnapshot(true);
  }

  public setWeaponWheelOpen(open: boolean): void {
    this.weaponWheelOpen = open;
    if (open && this.pointerLocked) {
      document.exitPointerLock?.();
    }
    this.emitSnapshot(true);
  }

  public toggleCinematic(): void {
    this.cinematicMode = !this.cinematicMode;
    this.cinematicCutTimer = 0;
    this.showToast(this.cinematicMode ? 'Cinematic Mode' : 'Standard Camera');
    this.emitSnapshot(true);
  }

  public toggleDeadEye(): void {
    if (this.mode !== 'playing') return;
    if (this.deadEyeActive) {
      this.executeDeadEyeBurst();
      return;
    }
    if (this.deadEye < 18) {
      this.showToast('Dead Eye depleted');
      return;
    }
    this.deadEyeActive = true;
    this.deadEyeTags = [];
    this.eagleEyeActive = false;
    this.audio.playDeadEyeEnter();
    this.emitSnapshot(true);
  }

  public toggleEagleEye(): void {
    if (this.mode !== 'playing') return;
    this.eagleEyeActive = !this.eagleEyeActive;
    if (this.eagleEyeActive) this.deadEyeActive = false;
    this.emitSnapshot(true);
  }

  public handleDialogueAction(action: 'greet' | 'antagonize' | 'defuse' | 'sell_pelts' | 'buy_tea'): void {
    const npc = this.findNearestNpc(6.0);
    if (!npc) return;
    if (action === 'sell_pelts') {
      if (this.pelts <= 0) {
        this.dialogue = { ...this.dialogue!, line: 'Bring me pelts from the Western Ghats or bamboo slopes, traveler.', timer: 4 };
      } else {
        const bonus = this.honor >= 30 ? 1.25 : 1.0;
        const payout = Math.round(this.peltQualitySum * 9 * bonus);
        this.coin += payout;
        this.pelts = 0;
        this.peltQualitySum = 0;
        this.dialogue = { ...this.dialogue!, line: `Fine craftsmanship. Here is ${payout} coin for your pelts.`, timer: 4.5 };
        this.saveGame();
      }
    } else if (action === 'buy_tea') {
      const cost = this.honor >= 30 ? 10 : PROVISIONS.tea.cost;
      if (this.coin < cost) {
        this.dialogue = { ...this.dialogue!, line: `Matcha tea costs ${cost} coin. Return when your purse is heavier.`, timer: 4 };
      } else {
        this.coin -= cost;
        this.provisions.tea++;
        this.provisions.onigiri++;
        this.dialogue = { ...this.dialogue!, line: 'Warm tea and rice balls packed for your road ahead.', timer: 4 };
        this.saveGame();
      }
    } else if (action === 'greet') {
      this.adjustHonor(4, 'Dharma +4 · Honorable Greeting');
      const warmLine =
        this.honor >= 30
          ? 'The winds speak kindly of you. May the shrines light your way.'
          : npc.role === 'boatman'
          ? 'The river carries prayers north toward Kyoto. Cross the bridge carefully.'
          : 'Safe travels along the frontier, stranger. Bandits prowl near the old fort.';
      this.dialogue = { speaker: npc.name, role: npc.role, line: warmLine, canTrade: npc.role === 'merchant', canDefuse: false, timer: 4.5 };
    } else if (action === 'antagonize') {
      this.adjustHonor(-6, 'Honor -6 · Hostile Word');
      npc.moodOffset++;
      this.dialogue = {
        speaker: npc.name,
        role: npc.role,
        line: npc.moodOffset >= 2 ? 'Enough! Keep your blade away from me!' : 'Watch your tongue on sacred ground.',
        canTrade: npc.role === 'merchant',
        canDefuse: true,
        timer: 4.5,
      };
      if (npc.moodOffset >= 3) {
        npc.hostile = true;
      }
    } else if (action === 'defuse') {
      this.adjustHonor(3, 'Bushido +3 · Restraint');
      npc.moodOffset = 0;
      this.dialogue = {
        speaker: npc.name,
        role: npc.role,
        line: 'Let us leave bitterness behind. Peace be with you.',
        canTrade: npc.role === 'merchant',
        canDefuse: false,
        timer: 4.0,
      };
    }
    this.emitSnapshot(true);
  }

  public summonHorse(): void {
    this.horseSummoning = true;
    this.showToast('Calling horse...');
    this.audio.playBowRelease();
  }

  private saveGame(): void {
    try {
      const data: SaveData = {
        coin: this.coin,
        honor: this.honor,
        pelts: this.pelts,
        peltQualitySum: this.peltQualitySum,
        shrinesLitIds: this.shrines.filter((s) => s.lit).map((s) => s.id),
        realmsVisited: Array.from(this.realmsVisited),
        provisions: { ...this.provisions },
        outfit: this.outfit,
        horseBondXp: this.horseBondXp,
        banditsDefeated: this.banditsDefeated,
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      this.hasSave = true;
    } catch {
      // ignore quota failures
    }
  }

  private loadSave(): void {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw) as SaveData;
      this.coin = d.coin ?? this.coin;
      this.honor = d.honor ?? this.honor;
      this.pelts = d.pelts ?? 0;
      this.peltQualitySum = d.peltQualitySum ?? 0;
      this.provisions = { ...this.provisions, ...d.provisions };
      this.outfit = d.outfit ?? 'frontier';
      applyOutfitToRig(this.hero, this.outfit);
      this.horseBondXp = d.horseBondXp ?? 0;
      this.banditsDefeated = d.banditsDefeated ?? 0;
      d.realmsVisited?.forEach((b) => this.realmsVisited.add(b));
      d.shrinesLitIds?.forEach((id) => {
        const s = this.shrines.find((sh) => sh.id === id);
        if (s) {
          s.lit = true;
          s.flame.visible = true;
          s.light.intensity = 18;
          s.beacon.visible = false;
        }
      });
    } catch {
      // ignore corrupted save
    }
  }

  private syncEquippedWeaponVisual(): void {
    this.hero.revolverInHand.visible = this.weapon === 'revolver';
    this.hero.rifleInHand.visible = this.weapon === 'rifle';
    this.hero.bowInHand.visible = this.weapon === 'bow';
    this.hero.katanaInHand.visible = this.weapon === 'katana';
    this.hero.katanaSheath.visible = this.weapon !== 'katana';
  }

  private adjustHonor(delta: number, label: string): void {
    this.honor = THREE.MathUtils.clamp(this.honor + delta, -100, 100);
    this.honorToast = label;
    this.honorToastTimer = 2.8;
  }

  private showToast(msg: string): void {
    this.playerToast = msg;
    this.playerToastTimer = 2.2;
  }

  private triggerBiomeBanner(b: BiomeId): void {
    const meta = BIOME_META[b];
    this.biomeBannerText = meta.name;
    this.biomeBannerSub = meta.subtitle;
    this.biomeBannerAlpha = 1.0;
  }

  // ---- Input Binding ----
  private handleKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }
    this.keys.add(code);

    if (this.mode !== 'playing') return;

    if (code === 'Tab') {
      this.setWeaponWheelOpen(true);
    } else if (code === 'Digit1') {
      this.selectWeapon('revolver');
    } else if (code === 'Digit2') {
      this.selectWeapon('rifle');
    } else if (code === 'Digit3') {
      this.selectWeapon('bow');
    } else if (code === 'Digit4') {
      this.selectWeapon('katana');
    } else if (code === 'KeyQ') {
      this.toggleDeadEye();
    } else if (code === 'KeyV') {
      this.toggleEagleEye();
    } else if (code === 'KeyC') {
      this.toggleCinematic();
    } else if (code === 'KeyM') {
      this.toggleMute();
    } else if (code === 'KeyH') {
      this.summonHorse();
    } else if (code === 'KeyR') {
      this.startReload();
    } else if (code === 'KeyE') {
      this.handleInteract();
    } else if (code === 'KeyF') {
      this.handleDialogueAction('greet');
    } else if (code === 'KeyT') {
      this.handleDialogueAction('antagonize');
    } else if (code === 'KeyG') {
      this.handleDialogueAction('defuse');
    } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
      if (this.mounted) {
        const now = performance.now();
        if (now - this.lastShiftTapTime < 460) {
          this.horseGaitIdx = Math.min(3, this.horseGaitIdx + 1);
          this.horseStamina = Math.max(0, this.horseStamina - 4);
        } else if (this.horseGaitIdx < 2) {
          this.horseGaitIdx++;
        }
        this.lastShiftTapTime = now;
      }
    } else if (code === 'Space') {
      if (this.mounted && Math.abs(this.horseSpeed) < 1.2) {
        this.horseRearT = 0.7;
      } else if (!this.mounted && this.grounded) {
        this.playerVy = 6.2;
        this.grounded = false;
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === 'Tab') {
      this.setWeaponWheelOpen(false);
    }
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (this.mode !== 'playing' || this.weaponWheelOpen) return;
    if (this.pointerLocked) {
      this.camYaw -= e.movementX * 0.0026;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + e.movementY * 0.0022, -0.35, 0.78);
    } else if (this.isDragging) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.camYaw -= dx * 0.0048;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.004, -0.35, 0.78);
    }
  };

  private handleMouseDown = (e: MouseEvent) => {
    if (this.mode !== 'playing' || this.weaponWheelOpen) return;
    this.audio.start();
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (e.target !== this.renderer.domElement) return;

    if (e.button === 2) {
      this.aiming = true;
      if (this.weapon === 'katana') {
        this.parryWindowT = 0.34;
        this.showToast('Parry Stance');
      }
      return;
    }

    if (e.button === 0) {
      this.isDragging = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;

      // Softly attempt pointer lock if user clicks canvas center
      if (!this.pointerLocked && rect.width > 0) {
        try {
          this.renderer.domElement.requestPointerLock?.();
        } catch {
          // fallback drag-to-look stays active seamlessly
        }
      }

      if (this.deadEyeActive) {
        this.paintDeadEyeTag();
        return;
      }

      if (this.weapon === 'bow') {
        this.isDrawingBow = true;
        this.bowCharge = 0.1;
      } else {
        this.performPrimaryAttack();
      }
    }
  };

  private handleMouseUp = (e: MouseEvent) => {
    if (e.button === 2) {
      this.aiming = false;
    }
    if (e.button === 0) {
      this.isDragging = false;
      if (this.isDrawingBow && this.weapon === 'bow') {
        this.fireBowArrow();
        this.isDrawingBow = false;
        this.bowCharge = 0;
      }
    }
  };

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handlePointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitSnapshot(true);
  };

  private handleResize = () => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
  }

  // ---- Combat & Interactions ----
  private startReload(): void {
    const def = WEAPONS[this.weapon];
    if (def.magSize === 0 || this.reloadTimer > 0) return;
    if (this.ammo[this.weapon] >= def.magSize) return;
    this.reloadTimer = def.reloadTime;
    this.showToast('Reloading...');
  }

  private performPrimaryAttack(): void {
    if (this.fireCooldown > 0 || this.reloadTimer > 0) return;
    const def = WEAPONS[this.weapon];

    if (this.weapon === 'katana') {
      this.fireCooldown = def.fireRate;
      this.katanaSwingT = 0.28;
      this.audio.playKatanaSlash();
      this.stamina = Math.max(0, this.stamina - 8);
      // Hit check in forward arc
      let hitAny = false;
      this.npcs.forEach((n) => {
        if (!n.alive) return;
        const d = Math.hypot(n.x - this.playerX, n.z - this.playerZ);
        if (d <= def.range) {
          this.damageNpc(n, def.damage, false);
          hitAny = true;
        }
      });
      this.wildlife.forEach((w) => {
        if (!w.alive) return;
        const d = Math.hypot(w.x - this.playerX, w.z - this.playerZ);
        if (d <= def.range) {
          this.damageWildlife(w, def.damage, false);
          hitAny = true;
        }
      });
      if (hitAny) this.shakeAmp = 0.16;
      return;
    }

    if (this.ammo[this.weapon] <= 0) {
      this.startReload();
      return;
    }

    this.ammo[this.weapon]--;
    this.fireCooldown = def.fireRate;
    this.reticleBloom = Math.min(1, this.reticleBloom + 0.48);
    this.shakeAmp = this.weapon === 'rifle' ? 0.24 : 0.12;
    this.audio.playGunshot(this.weapon === 'rifle');

    // Compute aim ray straight from camera center
    const origin = this.camera.position.clone();
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const spread = def.spread * (this.aiming ? 0.35 : 1.0) * (1 + this.reticleBloom * 1.2);
    dir.x += (Math.random() - 0.5) * spread;
    dir.y += (Math.random() - 0.5) * spread;
    dir.z += (Math.random() - 0.5) * spread;
    dir.normalize();

    // Gunsmoke puff from hero muzzle
    const muzzle = new THREE.Vector3(this.playerX, this.playerY + 1.45, this.playerZ).addScaledVector(dir, 0.9);
    this.spawnFxBurst(muzzle, 0xd8cfc2, 4, 2.2);

    // Tracer projectile visual + hitscan check
    const tracer = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xffde98 })
    );
    tracer.position.copy(muzzle);
    this.scene.add(tracer);
    this.projectiles.push({
      mesh: tracer,
      pos: muzzle,
      vel: dir.clone().multiplyScalar(95),
      life: 0.45,
      damage: 0,
      isArrow: false,
      fromPlayer: true,
    });

    this.raycastCombatHit(origin, dir, def.range, def.damage, true);

    if (this.ammo[this.weapon] <= 0) {
      this.startReload();
    }
  }

  private fireBowArrow(): void {
    const charge = THREE.MathUtils.clamp(this.bowCharge, 0.25, 1);
    this.bowCharge = 0;
    this.audio.playBowRelease();
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const origin = new THREE.Vector3(this.playerX, this.playerY + 1.5, this.playerZ).addScaledVector(dir, 0.8);
    const arrow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.95, 5),
      new THREE.MeshStandardMaterial({ color: 0xd9cbb1, roughness: 0.65 })
    );
    arrow.rotation.x = Math.PI / 2;
    arrow.position.copy(origin);
    arrow.lookAt(origin.clone().add(dir));
    this.scene.add(arrow);
    this.projectiles.push({
      mesh: arrow,
      pos: origin,
      vel: dir.multiplyScalar(28 + charge * 42),
      life: 2.5,
      damage: Math.round(WEAPONS.bow.damage * (0.55 + charge * 0.65)),
      isArrow: true,
      fromPlayer: true,
    });
  }

  private raycastCombatHit(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    range: number,
    damage: number,
    isGun: boolean
  ): boolean {
    let bestT = range;
    let hitNpc: NpcEntity | null = null;
    let hitWild: WildlifeEntity | null = null;

    const testSphere = (cx: number, cy: number, cz: number, r: number): number => {
      const ocX = origin.x - cx;
      const ocY = origin.y - cy;
      const ocZ = origin.z - cz;
      const b = ocX * dir.x + ocY * dir.y + ocZ * dir.z;
      const c = ocX * ocX + ocY * ocY + ocZ * ocZ - r * r;
      const disc = b * b - c;
      if (disc < 0) return -1;
      const t = -b - Math.sqrt(disc);
      return t > 0 ? t : -1;
    };

    for (const n of this.npcs) {
      if (!n.alive) continue;
      const ny = walkHeightAt(n.x, n.z) + 1.0;
      const t = testSphere(n.x, ny, n.z, 0.95);
      if (t > 0 && t < bestT) {
        bestT = t;
        hitNpc = n;
        hitWild = null;
      }
    }
    for (const w of this.wildlife) {
      if (!w.alive) continue;
      const wy = walkHeightAt(w.x, w.z) + (w.kind === 'elephant' ? 1.8 : 0.9);
      const rad = w.kind === 'elephant' ? 2.1 : 1.05;
      const t = testSphere(w.x, wy, w.z, rad);
      if (t > 0 && t < bestT) {
        bestT = t;
        hitWild = w;
        hitNpc = null;
      }
    }

    if (hitNpc) {
      this.damageNpc(hitNpc, damage, isGun);
      return true;
    }
    if (hitWild) {
      this.damageWildlife(hitWild, damage, isGun);
      return true;
    }
    return false;
  }

  private damageNpc(npc: NpcEntity, damage: number, _isGun: boolean): void {
    npc.hp -= damage;
    npc.staggerTimer = 0.25;
    if (!npc.hostile) {
      npc.hostile = true;
      this.adjustHonor(-12, 'Honor -12 · Attacking Innocent');
    }
    this.hitMarkerAlpha = 1;
    this.audio.playHitMarker();
    this.spawnFxBurst(new THREE.Vector3(npc.x, walkHeightAt(npc.x, npc.z) + 1.2, npc.z), 0xa82e24, 5, 3.2);

    if (npc.hp <= 0 && npc.alive) {
      npc.alive = false;
      npc.hp = 0;
      if (npc.role === 'bandit') {
        this.banditsDefeated++;
        this.coin += 12;
        this.deadEye = Math.min(100, this.deadEye + 20);
        this.adjustHonor(8, 'Dharma +8 · Bandit Defeated');
        this.saveGame();
      }
    }
  }

  private damageWildlife(w: WildlifeEntity, damage: number, isGun: boolean): void {
    w.hp -= damage;
    if (isGun && this.weapon !== 'rifle') w.hitByGun = true;
    w.state = w.kind === 'tiger' ? 'stalk' : 'flee';
    this.hitMarkerAlpha = 1;
    this.audio.playHitMarker();
    this.spawnFxBurst(new THREE.Vector3(w.x, walkHeightAt(w.x, w.z) + 0.9, w.z), 0xb8382a, 4, 2.5);

    if (w.hp <= 0 && w.alive) {
      w.alive = false;
      w.hp = 0;
      // Clean bow/rifle kills preserve 3-star pristine pelts!
      const stars = this.weapon === 'bow' ? 3 : !w.hitByGun ? 2 : 1;
      const pMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.45, 0.14, 8),
        new THREE.MeshStandardMaterial({ color: w.kind === 'tiger' ? 0xd27a2c : 0x9b6b42, roughness: 0.9 })
      );
      pMesh.position.set(w.x, walkHeightAt(w.x, w.z) + 0.15, w.z);
      this.scene.add(pMesh);
      this.peltDrops.push({ id: `pelt_${Date.now()}_${Math.random()}`, kind: w.kind, stars, x: w.x, z: w.z, mesh: pMesh });
      this.showToast(`${stars}-Star ${w.kind} Pelt dropped`);
    }
  }

  private paintDeadEyeTag(): void {
    if (this.deadEyeTags.length >= 6) return;
    // Pick nearest alive target closest to camera center reticle
    let bestId: string | null = null;
    let bestDist = 0.24; // normalized screen radius
    let bestWild = false;
    let bestOffset = 1.1;
    const p = new THREE.Vector3();

    const checkTarget = (id: string, x: number, z: number, offsetY: number, isWild: boolean) => {
      p.set(x, walkHeightAt(x, z) + offsetY, z).project(this.camera);
      if (p.z > 1) return;
      const sx = p.x * 0.5;
      const sy = p.y * 0.5;
      const d = Math.hypot(sx, sy);
      if (d < bestDist) {
        bestDist = d;
        bestId = id;
        bestWild = isWild;
        bestOffset = offsetY;
      }
    };
    this.npcs.forEach((n) => n.alive && checkTarget(n.id, n.x, n.z, 1.15, false));
    this.wildlife.forEach((w) => w.alive && checkTarget(w.id, w.x, w.z, 0.9, true));

    if (bestId) {
      this.deadEyeTags.push({
        entityId: bestId,
        isWildlife: bestWild,
        pos: new THREE.Vector3(),
        localOffsetY: bestOffset,
      });
      this.audio.playHitMarker();
    }
  }

  private executeDeadEyeBurst(): void {
    this.deadEyeActive = false;
    if (this.deadEyeTags.length === 0) return;
    this.deadEyeBurstQueue = [...this.deadEyeTags];
    this.deadEyeTags = [];
    this.deadEyeBurstTimer = 0.05;

    // Katana Iaijutsu dash toward first marked target
    if (this.weapon === 'katana' && this.deadEyeBurstQueue.length > 0) {
      const t = this.deadEyeBurstQueue[0];
      const npc = this.npcs.find((n) => n.id === t.entityId);
      if (npc && npc.alive) {
        this.playerX = THREE.MathUtils.lerp(this.playerX, npc.x, 0.72);
        this.playerZ = THREE.MathUtils.lerp(this.playerZ, npc.z, 0.72);
        this.katanaSwingT = 0.35;
      }
    }
  }

  private spawnFxBurst(origin: THREE.Vector3, colorHex: number, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 5, 5),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85 })
      );
      m.position.copy(origin);
      this.scene.add(m);
      this.fxBursts.push({
        mesh: m,
        vel: new THREE.Vector3((Math.random() - 0.5) * speed, Math.random() * speed * 0.9, (Math.random() - 0.5) * speed),
        life: 0.45,
        maxLife: 0.45,
      });
    }
  }

  private findNearestNpc(maxDist: number): NpcEntity | null {
    let best: NpcEntity | null = null;
    let bestD = maxDist;
    for (const n of this.npcs) {
      if (!n.alive || n.hostile) continue;
      const d = Math.hypot(n.x - this.playerX, n.z - this.playerZ);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  private handleInteract(): void {
    // 1. Dismount if mounted
    if (this.mounted) {
      this.mounted = false;
      this.playerX = this.horseX + Math.cos(this.horseYaw) * 1.45;
      this.playerZ = this.horseZ - Math.sin(this.horseYaw) * 1.45;
      this.horseSpeed = 0;
      this.horseGaitIdx = 0;
      this.showToast('Dismounted');
      return;
    }

    // 2. Collect nearby pelt drop
    for (let i = this.peltDrops.length - 1; i >= 0; i--) {
      const p = this.peltDrops[i];
      if (Math.hypot(p.x - this.playerX, p.z - this.playerZ) < 3.0) {
        this.pelts++;
        this.peltQualitySum += p.stars;
        this.scene.remove(p.mesh);
        this.peltDrops.splice(i, 1);
        this.showToast(`Stowed ${p.stars}-Star Pelt`);
        this.saveGame();
        return;
      }
    }

    // 3. Light unlit sacred shrine brazier
    for (const s of this.shrines) {
      if (!s.lit && Math.hypot(s.x - this.playerX, s.z - this.playerZ) < 4.5) {
        s.lit = true;
        s.flame.visible = true;
        s.light.intensity = 18;
        s.beacon.visible = false;
        this.audio.playShrineGong();
        this.adjustHonor(18, 'Dharma & Bushido +18 · Shrine Lit');
        this.showToast(`${s.name} Awakened`);
        this.saveGame();
        return;
      }
    }

    // 4. Mount Horse
    if (Math.hypot(this.horseX - this.playerX, this.horseZ - this.playerZ) < 3.6) {
      this.mounted = true;
      this.horseSummoning = false;
      this.horseGaitIdx = 1;
      this.showToast('Mounted · Tap Shift for Gait');
      return;
    }

    // 5. Talk to nearby NPC
    const npc = this.findNearestNpc(4.8);
    if (npc) {
      this.handleDialogueAction('greet');
    }
  }

  private getCurrentInteractPrompt(): InteractPrompt | null {
    if (this.mounted) return null;
    for (const p of this.peltDrops) {
      if (Math.hypot(p.x - this.playerX, p.z - this.playerZ) < 3.0) {
        return { key: 'E', label: `Collect ${p.stars}-Star Pelt` };
      }
    }
    for (const s of this.shrines) {
      if (!s.lit && Math.hypot(s.x - this.playerX, s.z - this.playerZ) < 4.5) {
        return { key: 'E', label: `Light ${s.name}` };
      }
    }
    if (Math.hypot(this.horseX - this.playerX, this.horseZ - this.playerZ) < 3.6) {
      return { key: 'E', label: 'Mount Horse' };
    }
    const npc = this.findNearestNpc(4.8);
    if (npc) {
      return { key: 'F', label: `Greet ${npc.name}`, sublabel: 'T Antagonize' };
    }
    return null;
  }

  // ---- Dynamic Lighting & Weather ----
  private applyLightingForTime(dt: number): void {
    const t = this.timeOfDay;
    const sunAngle = ((t - 6) / 12) * Math.PI; // 0 at sunrise, PI/2 noon, PI sunset
    const elevation = Math.sin(sunAngle);
    const sx = Math.cos(sunAngle) * 85;
    const sy = Math.max(-18, elevation * 85);
    const sz = -62;
    this.sunLight.position.set(this.playerX + sx, sy, this.playerZ + sz);
    this.sunLight.target.position.set(this.playerX, 0, this.playerZ);

    const isNight = elevation < -0.05;
    const isGolden = elevation >= -0.05 && elevation < 0.36;
    const weatherDim = this.weather === 'monsoon' ? 0.58 : this.weather === 'snow' ? 0.72 : 1.0;

    if (this.currentBiome === 'fuji' || this.weather === 'snow') {
      _cSkyTop.setHex(0x283e54);
      _cSkyHorizon.setHex(0xa8bdd0);
      _cFog.setHex(0x9fb4c6);
    } else if (this.weather === 'monsoon') {
      _cSkyTop.setHex(0x22303a);
      _cSkyHorizon.setHex(0x5d6e75);
      _cFog.setHex(0x58686e);
    } else if (isNight) {
      _cSkyTop.setHex(0x0b1322);
      _cSkyHorizon.setHex(0x1f2d42);
      _cFog.setHex(0x182334);
    } else if (isGolden) {
      _cSkyTop.setHex(0x2d4e73);
      _cSkyHorizon.setHex(0xe8ac6e);
      _cFog.setHex(0xd6a674);
    } else {
      _cSkyTop.setHex(0x3a6e9e);
      _cSkyHorizon.setHex(0xc8d9e6);
      _cFog.setHex(0xc0d0dc);
    }

    // Subtle Kyoto misty cyan-slate morning shift
    if (this.currentBiome === 'kyoto' && !isNight && !isGolden) {
      _cSkyHorizon.lerp(_cFog.setHex(0xb8ccd4), 0.35);
      _cFog.setHex(0xb4c7cf);
    }

    this.env.skyUniforms.uTopColor.value.lerp(_cSkyTop, Math.min(1, dt * 2.5));
    this.env.skyUniforms.uHorizonColor.value.lerp(_cSkyHorizon, Math.min(1, dt * 2.5));
    (this.scene.fog as THREE.FogExp2).color.lerp(_cFog, Math.min(1, dt * 2.5));
    (this.scene.fog as THREE.FogExp2).density =
      this.weather === 'monsoon' ? 0.011 : this.weather === 'haze' ? 0.0082 : this.currentBiome === 'arashiyama' ? 0.0085 : 0.005;

    _cSun.setHex(isNight ? 0x6280b5 : isGolden ? 0xffb866 : 0xfff0d4);
    this.sunLight.color.lerp(_cSun, Math.min(1, dt * 2));
    this.sunLight.intensity = (isNight ? 0.55 : isGolden ? 2.45 : 2.15) * weatherDim;

    _cHemiSky.setHex(isNight ? 0x263852 : 0x8fb2cf);
    _cHemiGround.setHex(isNight ? 0x161210 : 0x694e36);
    this.hemiLight.color.lerp(_cHemiSky, Math.min(1, dt * 2));
    this.hemiLight.groundColor.lerp(_cHemiGround, Math.min(1, dt * 2));
    this.hemiLight.intensity = (isNight ? 0.45 : 0.85) * weatherDim;

    // Smooth surface wetness interpolation
    const targetWet = this.weather === 'monsoon' ? 0.92 : this.weather === 'snow' ? 0.45 : 0.08;
    this.wetness = THREE.MathUtils.damp(this.wetness, targetWet, 0.35, dt);
  }

  // ---- Main Fixed-Timestep Simulation ----
  private stepSimulation(rawDt: number): void {
    const timeScale = this.deadEyeActive ? 0.2 : this.weaponWheelOpen ? 0.35 : this.eagleEyeActive ? 0.55 : 1.0;
    const dt = rawDt * timeScale;
    this.clockTime += dt;

    // Slow 24-hour clock (1 game hour ≈ 48 real seconds)
    if (this.mode === 'playing') {
      this.timeOfDay = (this.timeOfDay + rawDt * 0.022) % 24;
    }

    // Dynamic weather cycle
    this.weatherTimer -= rawDt;
    if (this.weatherTimer <= 0 && this.mode === 'playing') {
      this.weatherTimer = 65 + Math.random() * 40;
      const pool: WeatherMode[] =
        this.currentBiome === 'fuji'
          ? ['snow', 'clear', 'snow']
          : this.currentBiome === 'rajasthan'
          ? ['clear', 'haze', 'clear']
          : ['clear', 'monsoon', 'clear', 'haze'];
      this.weather = pool[Math.floor(Math.random() * pool.length)];
    }

    // Update UI feedback timers
    this.fireCooldown = Math.max(0, this.fireCooldown - rawDt);
    this.parryWindowT = Math.max(0, this.parryWindowT - rawDt);
    this.reticleBloom = Math.max(0, this.reticleBloom - rawDt * 1.4);
    this.hitMarkerAlpha = Math.max(0, this.hitMarkerAlpha - rawDt * 3.5);
    this.damageFlashAlpha = Math.max(0, this.damageFlashAlpha - rawDt * 2.2);
    this.parryFlashAlpha = Math.max(0, this.parryFlashAlpha - rawDt * 2.8);
    this.shakeAmp = Math.max(0, this.shakeAmp - rawDt * 1.6);
    if (this.biomeBannerAlpha > 0) this.biomeBannerAlpha = Math.max(0, this.biomeBannerAlpha - rawDt * 0.36);
    if (this.honorToastTimer > 0) {
      this.honorToastTimer -= rawDt;
      if (this.honorToastTimer <= 0) this.honorToast = '';
    }
    if (this.playerToastTimer > 0) {
      this.playerToastTimer -= rawDt;
      if (this.playerToastTimer <= 0) this.playerToast = '';
    }
    if (this.dialogue) {
      this.dialogue.timer -= rawDt;
      if (this.dialogue.timer <= 0) this.dialogue = null;
    }

    if (this.reloadTimer > 0) {
      this.reloadTimer -= rawDt;
      if (this.reloadTimer <= 0) {
        this.ammo[this.weapon] = WEAPONS[this.weapon].magSize;
      }
    }
    if (this.isDrawingBow) {
      this.bowCharge = Math.min(1, this.bowCharge + rawDt * 1.15);
    }

    // Dead Eye drain & burst queue execution
    if (this.deadEyeActive) {
      this.deadEye -= rawDt * 16;
      if (this.deadEye <= 0) {
        this.deadEye = 0;
        this.executeDeadEyeBurst();
      }
    } else {
      // Regenerate outer ring from inner core
      this.deadEye = Math.min(100, this.deadEye + rawDt * (this.deadEyeCore * 0.04));
    }

    if (this.deadEyeBurstQueue.length > 0) {
      this.deadEyeBurstTimer -= rawDt;
      if (this.deadEyeBurstTimer <= 0) {
        const tag = this.deadEyeBurstQueue.shift()!;
        this.deadEyeBurstTimer = 0.14;
        const npc = this.npcs.find((n) => n.id === tag.entityId);
        const wild = this.wildlife.find((w) => w.id === tag.entityId);
        if (npc && npc.alive) {
          this.audio.playGunshot(this.weapon === 'rifle');
          this.damageNpc(npc, this.weapon === 'katana' ? 95 : 58, true);
        } else if (wild && wild.alive) {
          this.audio.playGunshot(this.weapon === 'rifle');
          this.damageWildlife(wild, 68, this.weapon !== 'bow');
        }
      }
    }

    if (this.mode === 'playing') {
      // Keyboard camera turn fallback
      if (this.keys.has('ArrowLeft')) this.camYaw += rawDt * 1.9;
      if (this.keys.has('ArrowRight')) this.camYaw -= rawDt * 1.9;

      this.updatePlayerMovement(dt, rawDt);
      this.updateSurvivalCores(rawDt);
    } else if (this.mode === 'title') {
      this.updateHeroAnimation(dt, 0);
    }

    this.updateHorse(dt);
    this.updateNpcs(dt);
    this.updateWildlife(dt);
    this.updateProjectiles(dt);
    this.updateFxBursts(dt);
    this.updateEagleRibbons();
    this.trailMap.update(rawDt);

    // Check biome transition
    const newBiome = getBiomeAt(this.playerX, this.playerZ);
    if (newBiome !== this.currentBiome) {
      this.currentBiome = newBiome;
      this.realmsVisited.add(newBiome);
      if (this.mode === 'playing') {
        this.triggerBiomeBanner(newBiome);
      }
    }

    // Update sky, weather, lighting, audio
    this.applyLightingForTime(rawDt);
    _v1.copy(this.sunLight.position).sub(this.sunLight.target.position).normalize();
    _v2.set(this.playerX, this.playerY, this.playerZ);
    this.env.update(
      this.clockTime,
      dt,
      this.weather,
      this.wetness,
      _v2,
      _v1,
      this.env.skyUniforms.uTopColor.value,
      this.env.skyUniforms.uHorizonColor.value,
      this.timeOfDay
    );
    this.audio.update(rawDt, this.currentBiome, this.weather, this.combatIntensity, this.deadEyeActive);
    this.combatIntensity = Math.max(0, this.combatIntensity - rawDt * 0.25);

    this.updateCamera(rawDt);
  }

  private updatePlayerMovement(dt: number, rawDt: number): void {
    const forward = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    const right = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));

    let inF = 0;
    let inR = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inF += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inF -= 1;
    if (this.keys.has('KeyD')) inR += 1;
    if (this.keys.has('KeyA')) inR -= 1;

    if (this.cinematicMode && inF === 0 && inR === 0) {
      inF = 0.72;
    }

    if (this.mounted) {
      // Horse 4-gait momentum riding
      const gaitSpeeds = [3.6, 7.2, 11.4, 16.0];
      if (inF > 0) {
        const targetSpd = gaitSpeeds[this.horseGaitIdx] * (this.horseStamina > 5 ? 1 : 0.55);
        this.horseSpeed = THREE.MathUtils.damp(this.horseSpeed, targetSpd, 2.8, dt);
        if (this.horseGaitIdx >= 2) {
          this.horseStamina = Math.max(0, this.horseStamina - rawDt * (this.horseGaitIdx === 3 ? 6.5 : 2.8));
        } else {
          this.horseStamina = Math.min(100, this.horseStamina + rawDt * 7.5);
        }
        this.horseBondXp = Math.min(1000, this.horseBondXp + rawDt * 2.2);
      } else if (inF < 0) {
        this.horseSpeed = THREE.MathUtils.damp(this.horseSpeed, -2.5, 4.0, dt);
      } else {
        this.horseSpeed = THREE.MathUtils.damp(this.horseSpeed, 0, 2.4, dt);
        this.horseStamina = Math.min(100, this.horseStamina + rawDt * 12);
      }

      if (Math.abs(inR) > 0.01) {
        const turnRate = 1.95 - (this.horseGaitIdx === 3 ? 0.45 : 0);
        this.horseYaw -= inR * turnRate * dt;
      }

      const nextX = this.horseX - Math.sin(this.horseYaw) * this.horseSpeed * dt;
      const nextZ = this.horseZ - Math.cos(this.horseYaw) * this.horseSpeed * dt;
      if (this.canStandAt(nextX, nextZ)) {
        this.horseX = nextX;
        this.horseZ = nextZ;
      } else {
        this.horseSpeed *= 0.4;
      }
      this.horseY = walkHeightAt(this.horseX, this.horseZ);
      this.playerX = this.horseX;
      this.playerZ = this.horseZ;
      this.playerY = this.horseY + this.horse.saddleSeatY - 0.85;
      this.playerYaw = this.horseYaw;

      if (Math.abs(this.horseSpeed) > 1.0) {
        this.footstepTimer -= dt * (1 + this.horseGaitIdx * 0.45);
        if (this.footstepTimer <= 0) {
          this.footstepTimer = 0.42;
          this.audio.playFootstep(getSurfaceType(this.horseX, this.horseZ), true);
          this.trailMap.stamp(this.horseX, this.horseZ, 0.85, 0.65);
        }
      }
      this.updateHeroAnimation(dt, Math.abs(this.horseSpeed));
      return;
    }

    // Weighty on-foot locomotion with momentum damping & acceleration curve
    const moveVec = _v3.set(0, 0, 0).addScaledVector(forward, inF).addScaledVector(right, inR);
    const hasInput = moveVec.lengthSq() > 0.01;
    if (hasInput) moveVec.normalize();

    const sprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && hasInput && this.stamina > 4;
    const maxSpeed = this.aiming ? 3.2 : sprinting ? 8.6 : 5.1;

    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - rawDt * 12);
    } else {
      this.stamina = Math.min(100, this.stamina + rawDt * (this.staminaCore * 0.24));
    }

    const targetVx = moveVec.x * maxSpeed;
    const targetVz = moveVec.z * maxSpeed;
    const accelLambda = hasInput ? 6.5 : 8.2; // Deliberate 0.25s inertia start/stop
    this.playerVx = THREE.MathUtils.damp(this.playerVx, targetVx, accelLambda, dt);
    this.playerVz = THREE.MathUtils.damp(this.playerVz, targetVz, accelLambda, dt);

    const nextX = this.playerX + this.playerVx * dt;
    const nextZ = this.playerZ + this.playerVz * dt;
    if (this.canStandAt(nextX, nextZ)) {
      this.playerX = nextX;
      this.playerZ = nextZ;
    } else {
      this.playerVx *= 0.25;
      this.playerVz *= 0.25;
    }

    // Gravity & ground adherence
    const groundY = walkHeightAt(this.playerX, this.playerZ);
    if (!this.grounded || this.playerY > groundY + 0.08) {
      this.playerVy -= 18 * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY <= groundY) {
        this.playerY = groundY;
        this.playerVy = 0;
        this.grounded = true;
      }
    } else {
      this.playerY = THREE.MathUtils.damp(this.playerY, groundY, 16, dt);
      this.grounded = true;
    }

    const speed = Math.hypot(this.playerVx, this.playerVz);
    if (this.aiming) {
      this.playerYaw = this.dampAngle(this.playerYaw, this.camYaw, 14, dt);
    } else if (speed > 0.35) {
      const targetYaw = Math.atan2(-this.playerVx, -this.playerVz);
      this.playerYaw = this.dampAngle(this.playerYaw, targetYaw, 9.5, dt);
    }

    // Footsteps & persistent footprints on snow/mud/sand
    if (speed > 0.9 && this.grounded) {
      this.footstepTimer -= dt * (sprinting ? 1.5 : 1.0);
      if (this.footstepTimer <= 0) {
        this.footstepTimer = 0.44;
        const surf = getSurfaceType(this.playerX, this.playerZ);
        this.audio.playFootstep(surf, false);
        if (surf === 'snow' || surf === 'mud' || surf === 'sand') {
          this.trailMap.stamp(this.playerX, this.playerZ, 0.52, 0.72);
        }
      }
    }

    this.trailTimer += dt;
    this.updateHeroAnimation(dt, speed);
  }

  private canStandAt(x: number, z: number): boolean {
    if (Math.hypot(x, z) > PLAYABLE_RADIUS - 4) return false;
    if (isWaterAt(x, z) && groundHeightAt(x, z) < WATER_LEVEL - 1.1) return false;
    for (const c of this.env.colliders) {
      if (Math.hypot(x - c.x, z - c.z) < c.radius) return false;
    }
    return true;
  }

  private dampAngle(current: number, target: number, lambda: number, dt: number): number {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * (1 - Math.exp(-lambda * dt));
  }

  private updateHeroAnimation(dt: number, speed: number): void {
    this.hero.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.hero.root.rotation.y = this.playerYaw;
    this.hero.shadowPlane.visible = !this.mounted;

    if (this.mounted) {
      this.hero.leftLeg.rotation.set(-0.55, 0, -0.35);
      this.hero.rightLeg.rotation.set(-0.55, 0, 0.35);
      this.hero.body.position.y = Math.sin(this.clockTime * 8) * (speed > 2 ? 0.05 : 0.01);
      this.hero.cloak.rotation.x = 0.25 + Math.min(0.65, speed * 0.04);
    } else {
      this.stridePhase += dt * (speed > 0.25 ? speed * 1.9 : 1.5);
      const amp = Math.min(0.68, speed * 0.085);
      this.hero.leftLeg.rotation.set(Math.sin(this.stridePhase) * amp, 0, 0);
      this.hero.rightLeg.rotation.set(-Math.sin(this.stridePhase) * amp, 0, 0);
      this.hero.leftArm.rotation.set(-Math.sin(this.stridePhase) * amp * 0.65, 0, 0);
      this.hero.body.position.y = Math.abs(Math.sin(this.stridePhase)) * amp * 0.08;
      this.hero.cloak.rotation.x = 0.14 + Math.min(0.55, speed * 0.05) + Math.sin(this.clockTime * 2.2) * 0.04;
    }

    // Right arm weapon stance & katana swing
    if (this.katanaSwingT > 0) {
      this.katanaSwingT = Math.max(0, this.katanaSwingT - dt);
      const p = 1 - this.katanaSwingT / 0.28;
      this.hero.rightArm.rotation.set(-1.1, -1.2 + p * 2.6, 0.2);
      const sm = this.slashArc.material as THREE.MeshBasicMaterial;
      sm.opacity = Math.sin(p * Math.PI) * 0.85;
      this.slashArc.rotation.z = -1.2 + p * 2.4;
    } else {
      (this.slashArc.material as THREE.MeshBasicMaterial).opacity = 0;
      if (this.aiming || this.isDrawingBow) {
        this.hero.rightArm.rotation.set(-1.28, 0, 0);
      } else {
        this.hero.rightArm.rotation.set(Math.sin(this.stridePhase) * 0.18, 0, 0);
      }
    }
  }

  private updateHorse(dt: number): void {
    // Whistle summon runs smoothly to player
    if (!this.mounted && this.horseSummoning) {
      const dx = this.playerX + 2.4 - this.horseX;
      const dz = this.playerZ - 1.5 - this.horseZ;
      const dist = Math.hypot(dx, dz);
      if (dist > 3.2) {
        this.horseYaw = Math.atan2(-dx, -dz);
        this.horseX += (dx / dist) * 10.5 * dt;
        this.horseZ += (dz / dist) * 10.5 * dt;
        this.horseY = walkHeightAt(this.horseX, this.horseZ);
        this.horseSpeed = 9.0;
      } else {
        this.horseSummoning = false;
        this.horseSpeed = 0;
      }
    }

    this.horse.root.position.set(this.horseX, this.horseY, this.horseZ);
    this.horse.root.rotation.y = this.horseYaw;

    if (this.horseRearT > 0) {
      this.horseRearT = Math.max(0, this.horseRearT - dt);
      this.horse.body.rotation.x = -Math.sin((this.horseRearT / 0.7) * Math.PI) * 0.42;
    } else {
      this.horse.body.rotation.x = THREE.MathUtils.damp(this.horse.body.rotation.x, 0, 8, dt);
    }

    const freq = Math.abs(this.horseSpeed) * 1.15;
    const legAmp = Math.min(0.62, Math.abs(this.horseSpeed) * 0.065);
    const t = this.clockTime * (freq > 0.5 ? freq : 1.0);
    if (Math.abs(this.horseSpeed) > 0.3) {
      this.horse.legs[0].rotation.x = Math.sin(t) * legAmp;
      this.horse.legs[1].rotation.x = -Math.sin(t) * legAmp;
      this.horse.legs[2].rotation.x = -Math.sin(t) * legAmp;
      this.horse.legs[3].rotation.x = Math.sin(t) * legAmp;
      this.horse.neckPivot.rotation.x = Math.sin(t * 2) * 0.06;
      this.horse.tailPivot.rotation.x = 0.25 + Math.min(0.4, Math.abs(this.horseSpeed) * 0.04);
    } else {
      this.horse.legs.forEach((l) => (l.rotation.x = THREE.MathUtils.damp(l.rotation.x, 0, 6, dt)));
      this.horse.neckPivot.rotation.x = Math.sin(this.clockTime * 1.2) * 0.04;
      this.horse.tailPivot.rotation.z = Math.sin(this.clockTime * 1.8) * 0.1;
    }
  }

  private updateSurvivalCores(rawDt: number): void {
    const temp = getTemperatureC(this.playerX, this.playerZ, this.timeOfDay, this.weather, this.outfit);
    if (temp.warning === 'heat') {
      this.staminaCore = Math.max(10, this.staminaCore - rawDt * 1.4);
    } else if (temp.warning === 'cold') {
      this.healthCore = Math.max(10, this.healthCore - rawDt * 1.3);
    }
    // Gentle outer health regen from inner core when out of danger
    if (this.combatIntensity < 0.1 && this.health < 100) {
      this.health = Math.min(100, this.health + rawDt * (this.healthCore * 0.032));
    }
  }

  private updateNpcs(dt: number): void {
    const isRaining = this.weather === 'monsoon';
    let anyCombat = false;

    for (const n of this.npcs) {
      if (!n.alive) {
        n.collapseT = Math.min(1, n.collapseT + dt * 3.5);
        n.mesh.rotation.x = n.collapseT * (Math.PI * 0.48);
        n.mesh.position.y = walkHeightAt(n.x, n.z) + (1 - n.collapseT) * 0.1;
        continue;
      }

      const distToPlayer = Math.hypot(this.playerX - n.x, this.playerZ - n.z);

      if (n.staggerTimer > 0) {
        n.staggerTimer -= dt;
        n.mesh.rotation.z = Math.sin(this.clockTime * 22) * 0.18;
        continue;
      }
      n.mesh.rotation.z = 0;

      if (n.hostile && distToPlayer < 26 && this.mode === 'playing') {
        anyCombat = true;
        n.yaw = Math.atan2(this.playerX - n.x, this.playerZ - n.z);
        if (distToPlayer > 2.6) {
          const spd = n.role === 'bandit' ? 3.5 : 3.0;
          n.x += Math.sin(n.yaw) * spd * dt;
          n.z += Math.cos(n.yaw) * spd * dt;
        } else {
          n.attackTimer -= dt;
          if (n.attackTimer <= 0) {
            n.attackTimer = 1.65;
            if (this.parryWindowT > 0) {
              // Successful Katana Parry!
              this.audio.playParryRing();
              this.parryFlashAlpha = 1;
              this.deadEye = Math.min(100, this.deadEye + 25);
              n.staggerTimer = 1.1;
              n.hp -= 28;
              this.showToast('Perfect Parry');
              this.spawnFxBurst(new THREE.Vector3(this.playerX, this.playerY + 1.3, this.playerZ), 0xffdc78, 7, 4.5);
              if (n.hp <= 0) this.damageNpc(n, 1, false);
            } else {
              this.damagePlayer(14);
            }
          }
        }
      } else {
        // Daily Schedule Utility AI: seek shelter under awnings in Monsoon rain!
        let tx = n.homeX + Math.sin(this.clockTime * 0.35 + n.patrolPhase) * 2.8;
        let tz = n.homeZ + Math.cos(this.clockTime * 0.25 + n.patrolPhase) * 2.0;
        if (isRaining && !n.hostile) {
          tx = n.shelterX;
          tz = n.shelterZ;
        }
        const dx = tx - n.x;
        const dz = tz - n.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.4) {
          n.x += (dx / d) * 1.45 * dt;
          n.z += (dz / d) * 1.45 * dt;
          n.yaw = Math.atan2(dx, dz);
        }
      }

      n.mesh.position.set(n.x, walkHeightAt(n.x, n.z), n.z);
      n.mesh.rotation.y = n.yaw;
    }

    if (anyCombat) {
      this.combatIntensity = Math.min(1, this.combatIntensity + dt * 0.8);
    }
  }

  private updateWildlife(dt: number): void {
    for (const w of this.wildlife) {
      if (!w.alive) {
        w.collapseT = Math.min(1, w.collapseT + dt * 2.5);
        w.mesh.rotation.z = w.collapseT * (Math.PI * 0.45);
        continue;
      }

      const dist = Math.hypot(this.playerX - w.x, this.playerZ - w.z);
      if (w.kind === 'deer' && dist < 14) w.state = 'flee';
      if (w.kind === 'tiger' && dist < 18 && this.mode === 'playing') w.state = 'stalk';

      if (w.state === 'flee') {
        const dx = w.x - this.playerX;
        const dz = w.z - this.playerZ;
        const l = Math.hypot(dx, dz) || 1;
        w.x += (dx / l) * 6.8 * dt;
        w.z += (dz / l) * 6.8 * dt;
        w.yaw = Math.atan2(dx, dz);
        if (dist > 34) w.state = 'wander';
      } else if (w.state === 'stalk') {
        this.combatIntensity = Math.min(1, this.combatIntensity + dt * 0.5);
        const dx = this.playerX - w.x;
        const dz = this.playerZ - w.z;
        const l = Math.hypot(dx, dz) || 1;
        w.yaw = Math.atan2(dx, dz);
        if (l > 2.4) {
          w.x += (dx / l) * 5.2 * dt;
          w.z += (dz / l) * 5.2 * dt;
        } else {
          w.timer -= dt;
          if (w.timer <= 0) {
            w.timer = 1.4;
            this.damagePlayer(18);
          }
        }
        if (dist > 36) w.state = 'wander';
      } else {
        const wx = w.homeX + Math.sin(this.clockTime * 0.25 + w.homeZ) * 8;
        const wz = w.homeZ + Math.cos(this.clockTime * 0.2 + w.homeX) * 6;
        const dx = wx - w.x;
        const dz = wz - w.z;
        const l = Math.hypot(dx, dz);
        if (l > 0.6) {
          w.x += (dx / l) * 1.15 * dt;
          w.z += (dz / l) * 1.15 * dt;
          w.yaw = Math.atan2(dx, dz);
        }
      }

      w.mesh.position.set(w.x, walkHeightAt(w.x, w.z), w.z);
      w.mesh.rotation.y = w.yaw;
    }
  }

  private damagePlayer(amount: number): void {
    if (this.mode !== 'playing') return;
    this.health = Math.max(0, this.health - amount);
    this.damageFlashAlpha = 1;
    this.shakeAmp = 0.28;
    if (this.health <= 0) {
      this.mode = 'dead';
      this.deadEyeActive = false;
      this.eagleEyeActive = false;
      document.exitPointerLock?.();
      this.emitSnapshot(true);
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.isArrow) p.vel.y -= 9.5 * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);

      if (p.isArrow && p.fromPlayer) {
        const dir = p.vel.clone().normalize();
        const hit = this.raycastCombatHit(p.pos, dir, 2.2, p.damage, false);
        if (hit) p.life = 0;
      }

      if (p.life <= 0 || p.pos.y < groundHeightAt(p.pos.x, p.pos.z)) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateFxBursts(dt: number): void {
    for (let i = this.fxBursts.length - 1; i >= 0; i--) {
      const f = this.fxBursts[i];
      f.life -= dt;
      f.mesh.position.addScaledVector(f.vel, dt);
      const mat = f.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, f.life / f.maxLife);
      f.mesh.scale.setScalar(1 + (1 - f.life / f.maxLife) * 1.4);
      if (f.life <= 0) {
        this.scene.remove(f.mesh);
        this.fxBursts.splice(i, 1);
      }
    }
  }

  private updateEagleRibbons(): void {
    const targets: Array<{ x: number; z: number; isShrine: boolean }> = [];
    if (this.eagleEyeActive) {
      this.shrines.forEach((s) => !s.lit && targets.push({ x: s.x, z: s.z, isShrine: true }));
      this.wildlife.forEach((w) => w.alive && targets.push({ x: w.x, z: w.z, isShrine: false }));
    }
    this.eagleRibbons.forEach((line, idx) => {
      const mat = line.material as THREE.LineBasicMaterial;
      const t = targets[idx];
      if (!t || !this.eagleEyeActive) {
        mat.opacity = 0;
        return;
      }
      mat.opacity = 0.72;
      mat.color.setHex(t.isShrine ? 0xf2c96b : 0x74d4e6);
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 10; s++) {
        const u = s / 10;
        const px = THREE.MathUtils.lerp(this.playerX, t.x, u);
        const pz = THREE.MathUtils.lerp(this.playerZ, t.z, u);
        const py = walkHeightAt(px, pz) + 0.55 + Math.sin(this.clockTime * 3 + s * 0.7) * 0.25;
        pts.push(new THREE.Vector3(px, py, pz));
      }
      line.geometry.setFromPoints(pts);
    });
  }

  private updateCamera(rawDt: number): void {
    if (this.mode === 'title') {
      // Sweeping vista overlooking Varanasi ghats, bridge, Kyoto & snow-capped Mt. Fuji!
      const orbitA = Math.sin(this.clockTime * 0.1) * 0.28;
      this.camPos.set(Math.sin(orbitA) * 14, 7.6 + Math.sin(this.clockTime * 0.22) * 0.6, 36);
      this.camLook.set(Math.sin(orbitA) * -4, 3.2, -16);
      this.camera.position.lerp(this.camPos, Math.min(1, rawDt * 1.5));
      this.camera.lookAt(this.camLook);
      return;
    }

    if (this.cinematicMode) {
      this.cinematicCutTimer += rawDt;
      if (this.cinematicCutTimer > 6.0) {
        this.cinematicCutTimer = 0;
        this.cinematicCutIdx = (this.cinematicCutIdx + 1) % 3;
      }
      const targetPos = _v1;
      if (this.cinematicCutIdx === 0) {
        // Low-angle sweeping side shot
        targetPos.set(
          this.playerX + Math.cos(this.playerYaw) * 5.2,
          this.playerY + 1.3,
          this.playerZ - Math.sin(this.playerYaw) * 5.2
        );
      } else if (this.cinematicCutIdx === 1) {
        // Dramatic high valley aerial pan
        targetPos.set(
          this.playerX + Math.sin(this.playerYaw + 0.6) * 11.5,
          this.playerY + 7.5,
          this.playerZ + Math.cos(this.playerYaw + 0.6) * 11.5
        );
      } else {
        // Hero horizon silhouette
        targetPos.set(
          this.playerX + Math.sin(this.playerYaw) * 6.5,
          this.playerY + 2.4,
          this.playerZ + Math.cos(this.playerYaw) * 6.5
        );
      }
      this.camPos.lerp(targetPos, Math.min(1, rawDt * 2.5));
      this.camLook.set(this.playerX, this.playerY + 1.4, this.playerZ);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      return;
    }

    const dist = this.aiming ? 2.9 : this.mounted ? 6.8 : 5.4;
    const heightOff = this.aiming ? 1.85 : this.mounted ? 2.95 : 2.35;
    const sideOff = this.aiming ? 0.95 : 0.0;

    const desiredX =
      this.playerX +
      Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist +
      Math.cos(this.camYaw) * sideOff;
    const desiredZ =
      this.playerZ +
      Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist -
      Math.sin(this.camYaw) * sideOff;
    const desiredY = Math.max(
      walkHeightAt(desiredX, desiredZ) + 0.8,
      this.playerY + heightOff + Math.sin(this.camPitch) * dist
    );

    const damp = 1 - Math.exp(-9.5 * rawDt);
    this.camPos.x += (desiredX - this.camPos.x) * damp;
    this.camPos.y += (desiredY - this.camPos.y) * damp;
    this.camPos.z += (desiredZ - this.camPos.z) * damp;

    if (this.shakeAmp > 0.01) {
      this.camPos.x += (Math.random() - 0.5) * this.shakeAmp;
      this.camPos.y += (Math.random() - 0.5) * this.shakeAmp;
    }

    const lookAhead = this.aiming ? 12 : 3.5;
    const lx = this.playerX - Math.sin(this.camYaw) * lookAhead + Math.cos(this.camYaw) * (this.aiming ? 0.65 : 0);
    const lz = this.playerZ - Math.cos(this.camYaw) * lookAhead - Math.sin(this.camYaw) * (this.aiming ? 0.65 : 0);
    const ly = this.playerY + (this.aiming ? 1.55 : 1.5) - Math.sin(this.camPitch) * (this.aiming ? 4.5 : 1.0);

    this.camLook.lerp(_v2.set(lx, ly, lz), damp);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    const targetFov = this.aiming ? 42 : this.mounted && this.horseGaitIdx === 3 ? 64 : 56;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, rawDt);
      this.camera.updateProjectionMatrix();
    }
  }

  private emitSnapshot(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastSnapshotTime < 75) return;
    this.lastSnapshotTime = now;

    const temp = getTemperatureC(this.playerX, this.playerZ, this.timeOfDay, this.weather, this.outfit);
    const gaits: HorseGait[] = ['Walk', 'Trot', 'Canter', 'Gallop'];
    const bondLevel = Math.min(4, 1 + Math.floor(this.horseBondXp / 250));
    const bondProgress = (this.horseBondXp % 250) / 250;

    // Minimap blips
    const blips: MinimapBlip[] = [
      { id: 'horse', x: this.horseX, z: this.horseZ, kind: 'horse' },
    ];
    this.shrines.forEach((s) =>
      blips.push({ id: s.id, x: s.x, z: s.z, kind: s.lit ? 'shrine_lit' : 'shrine' })
    );
    this.npcs.forEach((n) => {
      if (!n.alive) return;
      blips.push({
        id: n.id,
        x: n.x,
        z: n.z,
        kind: n.hostile ? 'bandit' : n.role === 'merchant' ? 'merchant' : 'npc',
      });
    });
    this.wildlife.forEach((w) => {
      if (w.alive) blips.push({ id: w.id, x: w.x, z: w.z, kind: 'wildlife' });
    });
    this.peltDrops.forEach((p) => blips.push({ id: p.id, x: p.x, z: p.z, kind: 'pelt' }));

    // Screen-projected markers (Dead Eye tags, enemy HP, unlit shrines)
    const screenMarkers: ScreenMarker[] = [];
    const proj = _v1;
    for (const tag of this.deadEyeTags) {
      const npc = this.npcs.find((n) => n.id === tag.entityId);
      const wild = this.wildlife.find((w) => w.id === tag.entityId);
      const tx = npc ? npc.x : wild?.x;
      const tz = npc ? npc.z : wild?.z;
      if (tx === undefined || tz === undefined) continue;
      proj.set(tx, walkHeightAt(tx, tz) + tag.localOffsetY, tz).project(this.camera);
      if (proj.z < 1) {
        screenMarkers.push({
          id: `tag_${tag.entityId}_${screenMarkers.length}`,
          x: (proj.x + 1) * 0.5,
          y: (1 - proj.y) * 0.5,
          kind: 'deadeye_tag',
        });
      }
    }
    for (const n of this.npcs) {
      if (!n.alive || !n.hostile) continue;
      if (Math.hypot(n.x - this.playerX, n.z - this.playerZ) > 34) continue;
      proj.set(n.x, walkHeightAt(n.x, n.z) + 2.15, n.z).project(this.camera);
      if (proj.z < 1 && proj.x > -1 && proj.x < 1 && proj.y > -1 && proj.y < 1) {
        screenMarkers.push({
          id: `hp_${n.id}`,
          x: (proj.x + 1) * 0.5,
          y: (1 - proj.y) * 0.5,
          kind: 'enemy_hp',
          value: n.hp / n.maxHp,
        });
      }
    }

    const shrinesLit = this.shrines.filter((s) => s.lit).length;
    const objectiveText =
      shrinesLit < 3
        ? `Light the Sacred Shrines (${shrinesLit}/3)`
        : this.banditsDefeated < 3
        ? `Clear Frontier Bandits (${this.banditsDefeated}/3)`
        : `Explore the Frontier (${this.realmsVisited.size}/6 Realms)`;

    this.onSnapshot({
      mode: this.mode,
      hasSave: this.hasSave,
      biome: this.currentBiome,
      biomeBannerText: this.biomeBannerText,
      biomeBannerSub: this.biomeBannerSub,
      biomeBannerAlpha: this.biomeBannerAlpha,
      weather: this.weather,
      timeOfDay: this.timeOfDay,
      temperatureC: temp.tempC,
      tempWarning: temp.warning,
      health: this.health,
      healthCore: this.healthCore,
      stamina: this.stamina,
      staminaCore: this.staminaCore,
      deadEye: this.deadEye,
      deadEyeCore: this.deadEyeCore,
      deadEyeActive: this.deadEyeActive,
      deadEyeMarks: this.deadEyeTags.length,
      eagleEyeActive: this.eagleEyeActive,
      windAngleRad: this.windAngleRad,
      weapon: this.weapon,
      ammo: { ...this.ammo },
      reloading: this.reloadTimer > 0,
      bowCharge: this.bowCharge,
      weaponWheelOpen: this.weaponWheelOpen,
      mounted: this.mounted,
      horseGait: gaits[this.horseGaitIdx],
      horseBondLevel: bondLevel,
      horseBondProgress: bondProgress,
      horseStamina: this.horseStamina,
      outfit: this.outfit,
      provisions: { ...this.provisions },
      pelts: this.pelts,
      peltQualitySum: this.peltQualitySum,
      coin: this.coin,
      honor: this.honor,
      honorToast: this.honorToast,
      shrinesLit,
      shrinesTotal: this.shrines.length,
      banditsDefeated: this.banditsDefeated,
      realmsVisited: this.realmsVisited.size,
      cinematicMode: this.cinematicMode,
      muted: this.audio.isMuted(),
      pointerLocked: this.pointerLocked,
      aiming: this.aiming,
      reticleBloom: this.reticleBloom,
      hitMarkerAlpha: this.hitMarkerAlpha,
      damageFlashAlpha: this.damageFlashAlpha,
      parryFlashAlpha: this.parryFlashAlpha,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      cameraYaw: this.camYaw,
      minimapBlips: blips,
      screenMarkers,
      interactPrompt: this.getCurrentInteractPrompt(),
      dialogue: this.dialogue ? { ...this.dialogue } : null,
      objectiveText,
      playerToast: this.playerToast,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private loop = (nowMs: number) => {
    if (this.disposed) return;
    const rawDt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    this.physicsAccum += rawDt;
    let steps = 0;
    while (this.physicsAccum >= this.fixedDt && steps < 4) {
      this.stepSimulation(this.fixedDt);
      this.physicsAccum -= this.fixedDt;
      steps++;
    }
    this.renderer.render(this.scene, this.camera);
    this.emitSnapshot(false);

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.loop(performance.now()));
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.env.dispose();
    this.textures.dispose();
    this.trailMap.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
