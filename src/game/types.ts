export type BiomeId =
  | 'varanasi'
  | 'rajasthan'
  | 'western_ghats'
  | 'kyoto'
  | 'arashiyama'
  | 'fuji';

export type WeatherMode = 'clear' | 'haze' | 'monsoon' | 'snow';

export type WeaponId = 'revolver' | 'rifle' | 'bow' | 'katana';

export type OutfitId = 'kurta' | 'frontier' | 'cloak';

export type ProvisionId = 'flatbread' | 'lentils' | 'onigiri' | 'tea';

export type HorseGait = 'Walk' | 'Trot' | 'Canter' | 'Gallop';

export type GameMode = 'title' | 'playing' | 'dead' | 'paused';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  subtitle: string;
  damage: number;
  range: number;
  fireRate: number; // seconds between shots / swings
  magSize: number;
  reloadTime: number;
  spread: number;
  isMelee?: boolean;
  isBow?: boolean;
}

export interface OutfitDef {
  id: OutfitId;
  name: string;
  regionLabel: string;
  heatResist: number; // higher reduces Rajasthan heat drain
  coldResist: number; // higher reduces Mt. Fuji cold drain
  torsoColor: number;
  cloakColor: number;
  accentColor: number;
}

export interface ProvisionDef {
  id: ProvisionId;
  name: string;
  effectLabel: string;
  healthCore: number;
  staminaCore: number;
  deadEyeCore: number;
  healthRing: number;
  staminaRing: number;
  deadEyeRing: number;
  cost: number;
}

export interface BiomeMeta {
  id: BiomeId;
  name: string;
  region: 'india' | 'japan';
  subtitle: string;
  baseTempC: number;
}

export const BIOME_META: Record<BiomeId, BiomeMeta> = {
  varanasi: {
    id: 'varanasi',
    name: 'Varanasi Ghats',
    region: 'india',
    subtitle: 'Sacred River Steps',
    baseTempC: 29,
  },
  rajasthan: {
    id: 'rajasthan',
    name: 'Rajasthan Frontier',
    region: 'india',
    subtitle: 'Sandstone Ramparts & Dunes',
    baseTempC: 39,
  },
  western_ghats: {
    id: 'western_ghats',
    name: 'Western Ghats',
    region: 'india',
    subtitle: 'Monsoon Teak Canopy',
    baseTempC: 25,
  },
  kyoto: {
    id: 'kyoto',
    name: 'Feudal Kyoto',
    region: 'japan',
    subtitle: 'Cedar Machiya Quarter',
    baseTempC: 16,
  },
  arashiyama: {
    id: 'arashiyama',
    name: 'Arashiyama Grove',
    region: 'japan',
    subtitle: 'Swaying Moso Bamboo',
    baseTempC: 14,
  },
  fuji: {
    id: 'fuji',
    name: 'Mount Fuji Shrine',
    region: 'japan',
    subtitle: 'Vermilion Torii Snowfield',
    baseTempC: -5,
  },
};

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  revolver: {
    id: 'revolver',
    name: 'Frontier Revolver',
    subtitle: 'Sidearm · 6 Chambers',
    damage: 38,
    range: 55,
    fireRate: 0.42,
    magSize: 6,
    reloadTime: 1.45,
    spread: 0.018,
  },
  rifle: {
    id: 'rifle',
    name: 'Bolt-Action Rifle',
    subtitle: 'Long Arm · Armor Piercing',
    damage: 78,
    range: 115,
    fireRate: 1.05,
    magSize: 5,
    reloadTime: 1.9,
    spread: 0.004,
  },
  bow: {
    id: 'bow',
    name: 'Yumi Bow',
    subtitle: 'Silent · Pristine Pelts',
    damage: 65,
    range: 85,
    fireRate: 0.65,
    magSize: 1,
    reloadTime: 0.45,
    spread: 0.005,
    isBow: true,
  },
  katana: {
    id: 'katana',
    name: 'Katana',
    subtitle: 'Melee · Parry & Iaijutsu',
    damage: 52,
    range: 4.1,
    fireRate: 0.46,
    magSize: 0,
    reloadTime: 0,
    spread: 0,
    isMelee: true,
  },
};

export const OUTFITS: Record<OutfitId, OutfitDef> = {
  kurta: {
    id: 'kurta',
    name: 'Linen Kurta & Haori',
    regionLabel: 'Warm Climates',
    heatResist: 1.0,
    coldResist: 0.15,
    torsoColor: 0xd9cbb1,
    cloakColor: 0x3b5360,
    accentColor: 0xc97b32,
  },
  frontier: {
    id: 'frontier',
    name: 'Frontier Coat & Shawl',
    regionLabel: 'Balanced',
    heatResist: 0.55,
    coldResist: 0.6,
    torsoColor: 0x5d4430,
    cloakColor: 0x8f3328,
    accentColor: 0xd2a14c,
  },
  cloak: {
    id: 'cloak',
    name: 'Fur-Lined Mountain Cloak',
    regionLabel: 'Alpine Cold',
    heatResist: 0.1,
    coldResist: 1.0,
    torsoColor: 0x36393d,
    cloakColor: 0x26292e,
    accentColor: 0xbda98d,
  },
};

export const PROVISIONS: Record<ProvisionId, ProvisionDef> = {
  flatbread: {
    id: 'flatbread',
    name: 'Spiced Flatbread',
    effectLabel: '+Health Core',
    healthCore: 55,
    staminaCore: 10,
    deadEyeCore: 0,
    healthRing: 38,
    staminaRing: 0,
    deadEyeRing: 0,
    cost: 8,
  },
  lentils: {
    id: 'lentils',
    name: 'Roasted Lentils',
    effectLabel: '+Stamina Core',
    healthCore: 10,
    staminaCore: 60,
    deadEyeCore: 0,
    healthRing: 0,
    staminaRing: 45,
    deadEyeRing: 0,
    cost: 8,
  },
  onigiri: {
    id: 'onigiri',
    name: 'Onigiri Rice Ball',
    effectLabel: '+Health & Stamina',
    healthCore: 38,
    staminaCore: 38,
    deadEyeCore: 12,
    healthRing: 30,
    staminaRing: 30,
    deadEyeRing: 0,
    cost: 12,
  },
  tea: {
    id: 'tea',
    name: 'Matcha Green Tea',
    effectLabel: '+Dead Eye Core',
    healthCore: 8,
    staminaCore: 16,
    deadEyeCore: 68,
    healthRing: 0,
    staminaRing: 20,
    deadEyeRing: 55,
    cost: 14,
  },
};

export interface MinimapBlip {
  id: string;
  x: number;
  z: number;
  kind: 'horse' | 'npc' | 'bandit' | 'wildlife' | 'shrine' | 'shrine_lit' | 'merchant' | 'pelt';
}

export interface ScreenMarker {
  id: string;
  x: number; // 0..1 normalized screen X
  y: number; // 0..1 normalized screen Y
  kind: 'deadeye_tag' | 'npc_focus' | 'shrine' | 'enemy_hp' | 'pelt';
  value?: number; // e.g., HP ratio or star count
  label?: string;
}

export interface DialogueState {
  speaker: string;
  role: string;
  line: string;
  canTrade: boolean;
  canDefuse: boolean;
  timer: number;
}

export interface InteractPrompt {
  key: string;
  label: string;
  sublabel?: string;
}

export interface HudSnapshot {
  mode: GameMode;
  hasSave: boolean;
  biome: BiomeId;
  biomeBannerText: string;
  biomeBannerSub: string;
  biomeBannerAlpha: number;
  weather: WeatherMode;
  timeOfDay: number; // 0..24
  temperatureC: number;
  tempWarning: 'none' | 'heat' | 'cold';
  health: number; // 0..100 outer ring
  healthCore: number; // 0..100 inner core
  stamina: number;
  staminaCore: number;
  deadEye: number;
  deadEyeCore: number;
  deadEyeActive: boolean;
  deadEyeMarks: number;
  eagleEyeActive: boolean;
  windAngleRad: number;
  weapon: WeaponId;
  ammo: Record<WeaponId, number>;
  reloading: boolean;
  bowCharge: number; // 0..1
  weaponWheelOpen: boolean;
  mounted: boolean;
  horseGait: HorseGait;
  horseBondLevel: number; // 1..4
  horseBondProgress: number; // 0..1
  horseStamina: number;
  outfit: OutfitId;
  provisions: Record<ProvisionId, number>;
  pelts: number; // total pelts carried
  peltQualitySum: number;
  coin: number;
  honor: number; // -100..100
  honorToast: string;
  shrinesLit: number;
  shrinesTotal: number;
  banditsDefeated: number;
  realmsVisited: number;
  cinematicMode: boolean;
  muted: boolean;
  pointerLocked: boolean;
  aiming: boolean;
  reticleBloom: number; // 0..1
  hitMarkerAlpha: number;
  damageFlashAlpha: number;
  parryFlashAlpha: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  cameraYaw: number;
  minimapBlips: MinimapBlip[];
  screenMarkers: ScreenMarker[];
  interactPrompt: InteractPrompt | null;
  dialogue: DialogueState | null;
  objectiveText: string;
  playerToast: string;
}

export interface SaveData {
  coin: number;
  honor: number;
  pelts: number;
  peltQualitySum: number;
  shrinesLitIds: string[];
  realmsVisited: BiomeId[];
  provisions: Record<ProvisionId, number>;
  outfit: OutfitId;
  horseBondXp: number;
  banditsDefeated: number;
}
