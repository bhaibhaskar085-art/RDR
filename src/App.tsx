import { useEffect, useRef, useState } from 'react';
import { GameEngine } from './game/engine';
import type { HudSnapshot } from './game/types';
import { TitleScreen } from './components/TitleScreen';
import { MinimalHud } from './components/MinimalHud';
import { WeaponWheel } from './components/WeaponWheel';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [snap, setSnap] = useState<HudSnapshot | null>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new GameEngine(el, (nextSnap) => {
      setSnap(nextSnap);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#12100e]">
      {/* Dedicated WebGL canvas container isolated from React HUD re-renders */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {snap?.mode === 'title' && (
        <TitleScreen
          hasSave={snap.hasSave}
          onStart={(loadExisting) => engineRef.current?.startGame(loadExisting)}
        />
      )}

      {snap && (snap.mode === 'playing' || snap.mode === 'dead') && (
        <MinimalHud
          snap={snap}
          onSetWeather={(w) => engineRef.current?.setWeather(w)}
          onSetTime={(h) => engineRef.current?.setTimePreset(h)}
          onToggleCinematic={() => engineRef.current?.toggleCinematic()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onOpenWheel={() => engineRef.current?.setWeaponWheelOpen(true)}
          onToggleDeadEye={() => engineRef.current?.toggleDeadEye()}
          onToggleEagleEye={() => engineRef.current?.toggleEagleEye()}
          onDialogueAction={(a) => engineRef.current?.handleDialogueAction(a)}
          onRestart={() => engineRef.current?.restartGame()}
        />
      )}

      {snap && (
        <WeaponWheel
          open={snap.weaponWheelOpen}
          weapon={snap.weapon}
          ammo={snap.ammo}
          outfit={snap.outfit}
          provisions={snap.provisions}
          coin={snap.coin}
          pelts={snap.pelts}
          onSelectWeapon={(w) => engineRef.current?.selectWeapon(w)}
          onSelectOutfit={(o) => engineRef.current?.selectOutfit(o)}
          onUseProvision={(p) => engineRef.current?.useProvision(p)}
          onClose={() => engineRef.current?.setWeaponWheelOpen(false)}
        />
      )}
    </div>
  );
}
