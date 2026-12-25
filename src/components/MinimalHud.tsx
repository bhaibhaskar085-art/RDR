import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  CloudRain,
  CloudSnow,
  Compass,
  Eye,
  Film,
  Heart,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import type { HudSnapshot, WeatherMode } from '../game/types';
import { BIOME_META, WEAPONS } from '../game/types';

interface MinimalHudProps {
  snap: HudSnapshot;
  onSetWeather: (w: WeatherMode) => void;
  onSetTime: (h: number) => void;
  onToggleCinematic: () => void;
  onToggleMute: () => void;
  onOpenWheel: () => void;
  onToggleDeadEye: () => void;
  onToggleEagleEye: () => void;
  onDialogueAction: (a: 'greet' | 'antagonize' | 'defuse' | 'sell_pelts' | 'buy_tea') => void;
  onRestart: () => void;
}

function CoreGauge({
  ringPct,
  corePct,
  color,
  label,
  icon,
}: {
  ringPct: number;
  corePct: number;
  color: string;
  label: string;
  icon: React.ReactNode;
}) {
  const r = 17;
  const circ = 2 * Math.PI * r;
  const dash = circ * (1 - Math.max(0, Math.min(100, ringPct)) / 100);
  return (
    <div className="relative flex h-11 w-11 items-center justify-center" title={`${label}: ${Math.round(ringPct)}%`}>
      <svg className="h-11 w-11 -rotate-90" viewBox="0 0 44 44">
        <circle cx="22" cy="22" r={r} fill="rgba(16,12,9,0.78)" stroke="rgba(242,233,216,0.18)" strokeWidth="3.2" />
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          stroke={corePct < 30 ? '#c94333' : color}
          strokeWidth="3.2"
          strokeDasharray={circ}
          strokeDashoffset={dash}
          strokeLinecap="round"
        />
      </svg>
      <div
        className="pointer-events-none absolute flex items-center justify-center"
        style={{ color: corePct < 30 ? '#e36353' : '#f2e9d8', opacity: 0.45 + (corePct / 100) * 0.55 }}
      >
        {icon}
      </div>
    </div>
  );
}

function formatClock(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function MinimalHud({
  snap,
  onSetWeather,
  onSetTime,
  onToggleCinematic,
  onToggleMute,
  onOpenWheel,
  onToggleDeadEye,
  onToggleEagleEye,
  onDialogueAction,
  onRestart,
}: MinimalHudProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Minimap coordinate mapping (relative to player, rotated by camera yaw)
  const mapRadius = 56;
  const mapScale = 0.85; // px per meter

  const weapDef = WEAPONS[snap.weapon];
  const bloomPx = Math.round(snap.reticleBloom * 14 + (snap.aiming ? 2 : 8));
  const honorRatio = (snap.honor + 100) / 200;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {/* Subtle full-screen composited atmospheric grades */}
      <div className="vignette-overlay absolute inset-0" />
      {snap.deadEyeActive && <div className="deadeye-overlay absolute inset-0" />}
      {snap.eagleEyeActive && <div className="eagleeye-overlay absolute inset-0" />}
      {snap.weather === 'monsoon' && <div className="rain-streak-tint absolute inset-0" />}
      {snap.damageFlashAlpha > 0.02 && (
        <div
          className="damage-flash absolute inset-0"
          style={{ opacity: snap.damageFlashAlpha * 0.85 }}
        />
      )}

      {/* 2.35:1 Cinematic Letterbox Bars */}
      {snap.cinematicMode && (
        <>
          <div className="fixed inset-x-0 top-0 h-[11vh] bg-[#0a0807]" />
          <div className="fixed inset-x-0 bottom-0 h-[11vh] bg-[#0a0807]" />
        </>
      )}

      {/* Screen-Projected Markers (Dead Eye X tags & hostile HP bars) */}
      {snap.screenMarkers.map((m) => (
        <div
          key={m.id}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%` }}
        >
          {m.kind === 'deadeye_tag' && (
            <span className="font-display text-2xl font-bold text-[#e64432] drop-shadow-[0_0_8px_rgba(0,0,0,0.9)]">
              ×
            </span>
          )}
          {m.kind === 'enemy_hp' && m.value !== undefined && (
            <div className="h-1 w-10 bg-black/70">
              <div
                className="h-full bg-[#c94333]"
                style={{ width: `${Math.max(0, Math.min(100, m.value * 100))}%` }}
              />
            </div>
          )}
        </div>
      ))}

      {/* Minimal Center Reticle */}
      {!snap.cinematicMode && !snap.weaponWheelOpen && snap.mode === 'playing' && (
        <div className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div
            className="h-1.5 w-1.5 rounded-full"
            style={{
              backgroundColor: snap.deadEyeActive ? '#f2b85e' : '#f7eedc',
              opacity: snap.aiming || snap.deadEyeActive || snap.reticleBloom > 0.05 ? 0.95 : 0.42,
              boxShadow: '0 0 4px rgba(0,0,0,0.85)',
            }}
          />
          {snap.aiming && !weapDef.isMelee && (
            <div
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#f2e9d8]/65"
              style={{ width: bloomPx * 2 + 10, height: bloomPx * 2 + 10 }}
            />
          )}
          {snap.hitMarkerAlpha > 0.05 && (
            <div
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 font-display text-lg text-[#f7c86a]"
              style={{ opacity: snap.hitMarkerAlpha }}
            >
              ×
            </div>
          )}
          {snap.parryFlashAlpha > 0.05 && (
            <div
              className="absolute left-1/2 top-8 -translate-x-1/2 font-display text-sm tracking-[0.2em] text-[#ffd77a]"
              style={{ opacity: snap.parryFlashAlpha }}
            >
              PARRY
            </div>
          )}
        </div>
      )}

      {/* Top Bar: Minimal Region, Time, Temperature & Objective (Unboxed text) */}
      <div className="fixed inset-x-0 top-0 flex items-start justify-between px-6 pt-5">
        <div className="text-left">
          <p className="font-display text-sm tracking-[0.14em] text-[#f4e8d2] drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
            {BIOME_META[snap.biome].name}
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-[#dfd1b8]/85 drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
            {formatClock(snap.timeOfDay)} · {snap.temperatureC}°C
            {snap.tempWarning === 'heat' && ' · Heat'}
            {snap.tempWarning === 'cold' && ' · Cold'}
            {' · '}
            {snap.coin} Coin
          </p>
        </div>

        <div className="text-right">
          <p className="text-xs tracking-[0.06em] text-[#f2e4c8]/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
            {snap.objectiveText}
          </p>
          <div className="mt-1.5 ml-auto flex w-36 items-center gap-2 text-[11px] text-[#d9c8ac]/80">
            <span>Outlaw</span>
            <div className="relative h-1 flex-1 bg-black/55">
              <div
                className="absolute top-1/2 h-2.5 w-1 -translate-x-1/2 -translate-y-1/2 bg-[#e8c16f]"
                style={{ left: `${honorRatio * 100}%` }}
              />
            </div>
            <span>Dharma</span>
          </div>
        </div>
      </div>

      {/* Cinematic Biome Entry Banner */}
      {snap.biomeBannerAlpha > 0.02 && (
        <div
          className="fixed left-1/2 top-20 -translate-x-1/2 text-center transition-opacity"
          style={{ opacity: Math.min(1, snap.biomeBannerAlpha * 1.4) }}
        >
          <h2 className="font-display text-3xl tracking-[0.16em] text-[#f8eedb] drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)]">
            {snap.biomeBannerText}
          </h2>
          <p className="mt-1 text-xs tracking-[0.2em] text-[#e6cf9f] uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
            {snap.biomeBannerSub}
          </p>
        </div>
      )}

      {/* Honor & Action Toasts */}
      {(snap.honorToast || snap.playerToast) && (
        <div className="animate-fade-up fixed left-1/2 top-36 text-center">
          <p className="text-xs font-medium tracking-[0.1em] text-[#f6dfa8] drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
            {snap.honorToast || snap.playerToast}
          </p>
        </div>
      )}

      {/* Eagle Eye Wind Direction Indicator */}
      {snap.eagleEyeActive && (
        <div className="fixed left-1/2 top-24 -translate-x-1/2 flex items-center gap-2 text-xs tracking-[0.14em] text-[#9de0ee]">
          <Wind className="h-3.5 w-3.5" />
          <span>Eagle Eye · Follow Glowing Scent Ribbons</span>
        </div>
      )}

      {/* Bottom-Left: Minimalist Cores & Circular Compass/Minimap */}
      {!snap.cinematicMode && (
        <div className="fixed bottom-5 left-5 flex flex-col items-center gap-2">
          <div className="flex items-center gap-1.5">
            <CoreGauge
              ringPct={snap.health}
              corePct={snap.healthCore}
              color="#d44b3c"
              label="Health"
              icon={<Heart className="h-3.5 w-3.5" />}
            />
            <CoreGauge
              ringPct={snap.stamina}
              corePct={snap.staminaCore}
              color="#d9a441"
              label="Stamina"
              icon={<Zap className="h-3.5 w-3.5" />}
            />
            <CoreGauge
              ringPct={snap.deadEye}
              corePct={snap.deadEyeCore}
              color="#b8d4e0"
              label="Dead Eye"
              icon={<Eye className="h-3.5 w-3.5" />}
            />
          </div>

          <div
            className="relative flex h-[120px] w-[120px] items-center justify-center overflow-hidden rounded-full border border-[#e6c78c]/35"
            style={{ backgroundColor: 'rgba(18, 14, 11, 0.82)' }}
          >
            {/* Cardinal North indicator rotated by camera */}
            <div
              className="absolute inset-0"
              style={{ transform: `rotate(${snap.cameraYaw}rad)` }}
            >
              <span className="font-display absolute left-1/2 top-1 -translate-x-1/2 text-[10px] font-bold text-[#e6be78]">
                N
              </span>
              {/* Subtle river line hint */}
              <div
                className="pointer-events-none absolute left-0 right-0 h-2 bg-[#4a7c8c]/35"
                style={{ top: `calc(50% + ${(0 - snap.playerZ) * mapScale}px)` }}
              />
              {/* Minimap blips */}
              {snap.minimapBlips.map((b) => {
                const dx = (b.x - snap.playerX) * mapScale;
                const dz = (b.z - snap.playerZ) * mapScale;
                const dist = Math.hypot(dx, dz);
                const clampR = Math.min(dist, mapRadius - 6);
                const scale = dist > 0.01 ? clampR / dist : 1;
                const px = dx * scale;
                const py = dz * scale;
                const color =
                  b.kind === 'bandit'
                    ? '#d9483b'
                    : b.kind === 'shrine'
                    ? '#f2c96b'
                    : b.kind === 'shrine_lit'
                    ? '#8ac77f'
                    : b.kind === 'horse'
                    ? '#f5ead6'
                    : b.kind === 'merchant'
                    ? '#6eb5cf'
                    : b.kind === 'pelt'
                    ? '#e09a4b'
                    : '#b3a38d';
                const size = b.kind === 'shrine' || b.kind === 'shrine_lit' ? 7 : 5;
                return (
                  <div
                    key={b.id}
                    className="absolute rounded-full"
                    style={{
                      width: size,
                      height: size,
                      left: `calc(50% + ${px}px - ${size / 2}px)`,
                      top: `calc(50% + ${py}px - ${size / 2}px)`,
                      backgroundColor: color,
                    }}
                  />
                );
              })}
            </div>
            {/* Player center arrow */}
            <div className="relative z-10 h-0 w-0 border-x-[4px] border-b-[9px] border-x-transparent border-b-[#f7eedc]" />
          </div>

          {snap.mounted && (
            <p className="text-[11px] tracking-wide text-[#e8d9bd]/90 drop-shadow-[0_1px_5px_rgba(0,0,0,0.9)]">
              {snap.horseGait} · Bond Lv {snap.horseBondLevel} · Stamina {Math.round(snap.horseStamina)}%
            </p>
          )}
        </div>
      )}

      {/* Bottom-Center: Contextual Interact / Dialogue Bar */}
      {(snap.interactPrompt || snap.dialogue) && !snap.weaponWheelOpen && (
        <div className="pointer-events-auto fixed bottom-6 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-2">
          {snap.dialogue && (
            <div className="max-w-lg border border-[#e6c78c]/28 bg-[#16110d]/90 px-5 py-3 text-center">
              <p className="font-display text-xs tracking-[0.14em] text-[#e6c37e]">
                {snap.dialogue.speaker}
              </p>
              <p className="mt-1 text-sm text-[#f4ead6]">“{snap.dialogue.line}”</p>
              <div className="mt-2.5 flex flex-wrap justify-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => onDialogueAction('greet')}
                  className="cursor-pointer border border-[#f2e9d8]/20 bg-[#261d16] px-3 py-1 text-[#f2e9d8] hover:border-[#e6be78]"
                >
                  F Greet
                </button>
                <button
                  type="button"
                  onClick={() => onDialogueAction('antagonize')}
                  className="cursor-pointer border border-[#f2e9d8]/20 bg-[#261d16] px-3 py-1 text-[#e8a49c] hover:border-[#c94333]"
                >
                  T Antagonize
                </button>
                {snap.dialogue.canDefuse && (
                  <button
                    type="button"
                    onClick={() => onDialogueAction('defuse')}
                    className="cursor-pointer border border-[#f2e9d8]/20 bg-[#261d16] px-3 py-1 text-[#a8d8e6] hover:border-[#6eb5cf]"
                  >
                    G Defuse
                  </button>
                )}
                {snap.dialogue.canTrade && (
                  <>
                    <button
                      type="button"
                      onClick={() => onDialogueAction('sell_pelts')}
                      className="cursor-pointer border border-[#e6be78]/40 bg-[#2e2418] px-3 py-1 text-[#f4d898] hover:border-[#e6be78]"
                    >
                      Sell Pelts ({snap.pelts})
                    </button>
                    <button
                      type="button"
                      onClick={() => onDialogueAction('buy_tea')}
                      className="cursor-pointer border border-[#e6be78]/40 bg-[#2e2418] px-3 py-1 text-[#f4d898] hover:border-[#e6be78]"
                    >
                      Buy Tea ({snap.honor >= 30 ? 10 : 14})
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {snap.interactPrompt && !snap.dialogue && (
            <div className="flex items-center gap-2 border border-[#e6c78c]/30 bg-[#16110d]/85 px-4 py-1.5 text-xs text-[#f4ead6]">
              <span className="font-display font-bold text-[#e6be78]">{snap.interactPrompt.key}</span>
              <span>{snap.interactPrompt.label}</span>
              {snap.interactPrompt.sublabel && (
                <span className="text-[#cbbda4]">· {snap.interactPrompt.sublabel}</span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Bottom-Right: Active Weapon + Compact Collapsible Controls Dock */}
      <div className="pointer-events-auto fixed bottom-5 right-5 flex flex-col items-end gap-2">
        {!snap.cinematicMode && (
          <div className="flex items-center gap-3 text-right">
            <button
              type="button"
              onClick={onToggleDeadEye}
              className={`cursor-pointer whitespace-nowrap border px-2.5 py-1 text-xs transition-colors ${
                snap.deadEyeActive
                  ? 'border-[#e68a3e] bg-[#8f2e24]/85 text-[#fff4de]'
                  : 'border-[#f2e9d8]/20 bg-[#16110d]/78 text-[#e7d8be] hover:border-[#e6be78]'
              }`}
              title="Dead Eye Slow Motion (Q)"
            >
              Q Dead Eye{snap.deadEyeActive && snap.deadEyeMarks > 0 ? ` (${snap.deadEyeMarks})` : ''}
            </button>
            <button
              type="button"
              onClick={onToggleEagleEye}
              className={`cursor-pointer whitespace-nowrap border px-2.5 py-1 text-xs transition-colors ${
                snap.eagleEyeActive
                  ? 'border-[#74d4e6] bg-[#1a3842]/85 text-[#eefaff]'
                  : 'border-[#f2e9d8]/20 bg-[#16110d]/78 text-[#e7d8be] hover:border-[#74d4e6]'
              }`}
              title="Eagle Eye Tracking (V)"
            >
              V Track
            </button>
            <button
              type="button"
              onClick={onOpenWheel}
              className="cursor-pointer whitespace-nowrap border border-[#e6c78c]/32 bg-[#16110d]/82 px-3 py-1 text-xs text-[#f4e8d2] hover:border-[#e6be78]"
            >
              {weapDef.name}
              {weapDef.magSize > 0
                ? ` · ${snap.reloading ? 'Reload' : `${snap.ammo[snap.weapon]}/${weapDef.magSize}`}`
                : ''}
            </button>
          </div>
        )}

        {/* Collapsible Environment & Audio Dock */}
        <div className="flex flex-col items-end gap-1.5">
          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            className="flex cursor-pointer items-center gap-1.5 border border-[#f2e9d8]/18 bg-[#16110d]/80 px-2.5 py-1 text-[11px] tracking-wide text-[#dfd1b8] hover:border-[#e6be78]/60"
          >
            <Compass className="h-3 w-3" />
            <span>World Controls</span>
            {drawerOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
          </button>

          {drawerOpen && (
            <div className="flex flex-wrap items-center justify-end gap-1.5 border border-[#f2e9d8]/16 bg-[#16110d]/92 p-2 text-xs">
              <button
                type="button"
                onClick={() => onSetWeather('clear')}
                className={`cursor-pointer border px-2 py-1 ${
                  snap.weather === 'clear' ? 'border-[#e6be78] text-[#f8eedb]' : 'border-white/10 text-[#cbbda4]'
                }`}
                title="Clear Sky"
              >
                <Sun className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onSetWeather('monsoon')}
                className={`cursor-pointer border px-2 py-1 ${
                  snap.weather === 'monsoon' ? 'border-[#74b5cf] text-[#e6f6ff]' : 'border-white/10 text-[#cbbda4]'
                }`}
                title="Monsoon Rain"
              >
                <CloudRain className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onSetWeather('snow')}
                className={`cursor-pointer border px-2 py-1 ${
                  snap.weather === 'snow' ? 'border-[#c5dcf0] text-white' : 'border-white/10 text-[#cbbda4]'
                }`}
                title="Alpine Snow"
              >
                <CloudSnow className="h-3.5 w-3.5" />
              </button>
              <span className="mx-0.5 text-white/20">|</span>
              <button
                type="button"
                onClick={() => onSetTime(6.8)}
                className="cursor-pointer border border-white/10 px-2 py-1 text-[#dfd1b8] hover:border-[#e6be78]"
              >
                Dawn
              </button>
              <button
                type="button"
                onClick={() => onSetTime(16.6)}
                className="cursor-pointer border border-white/10 px-2 py-1 text-[#e6be78] hover:border-[#e6be78]"
                title="Golden Hour"
              >
                <Sunset className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onSetTime(21.5)}
                className="cursor-pointer border border-white/10 px-2 py-1 text-[#dfd1b8] hover:border-[#e6be78]"
              >
                Night
              </button>
              <span className="mx-0.5 text-white/20">|</span>
              <button
                type="button"
                onClick={onToggleCinematic}
                className={`cursor-pointer border px-2 py-1 ${
                  snap.cinematicMode ? 'border-[#e6be78] text-[#f8eedb]' : 'border-white/10 text-[#cbbda4]'
                }`}
                title="Cinematic Letterbox Mode (C)"
              >
                <Film className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                className="cursor-pointer border border-white/10 px-2 py-1 text-[#dfd1b8] hover:border-[#e6be78]"
                title="Mute / Unmute (M)"
              >
                {snap.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Death Screen Overlay */}
      {snap.mode === 'dead' && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 flex flex-col items-center justify-center gap-5"
          style={{ backgroundColor: 'rgba(18, 8, 6, 0.78)' }}
        >
          <h2 className="font-display text-5xl tracking-[0.18em] text-[#c94333] uppercase">
            Fallen
          </h2>
          <p className="text-sm text-[#e7d8be]">
            Shrines Lit {snap.shrinesLit}/{snap.shrinesTotal} · Bandits Defeated {snap.banditsDefeated}
          </p>
          <button
            type="button"
            onClick={onRestart}
            className="font-display cursor-pointer border border-[#e6be78]/65 bg-[#1b140f] px-8 py-2.5 text-sm tracking-[0.16em] text-[#f8eedb] uppercase hover:bg-[#b83628]"
          >
            Rise at the Ghats
          </button>
        </div>
      )}
    </div>
  );
}
