import { OUTFITS, PROVISIONS, WEAPONS, type OutfitId, type ProvisionId, type WeaponId } from '../game/types';

interface WeaponWheelProps {
  open: boolean;
  weapon: WeaponId;
  ammo: Record<WeaponId, number>;
  outfit: OutfitId;
  provisions: Record<ProvisionId, number>;
  coin: number;
  pelts: number;
  onSelectWeapon: (w: WeaponId) => void;
  onSelectOutfit: (o: OutfitId) => void;
  onUseProvision: (p: ProvisionId) => void;
  onClose: () => void;
}

const WEAPON_LIST: WeaponId[] = ['revolver', 'rifle', 'bow', 'katana'];
const OUTFIT_LIST: OutfitId[] = ['kurta', 'frontier', 'cloak'];
const PROV_LIST: ProvisionId[] = ['flatbread', 'lentils', 'onigiri', 'tea'];

export function WeaponWheel({
  open,
  weapon,
  ammo,
  outfit,
  provisions,
  coin,
  pelts,
  onSelectWeapon,
  onSelectOutfit,
  onUseProvision,
  onClose,
}: WeaponWheelProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center"
      style={{ backgroundColor: 'rgba(12, 9, 7, 0.68)' }}
      onClick={onClose}
    >
      <div
        className="w-[min(760px,92vw)] border border-[#e6c78c]/25 bg-[#17120e]/95 p-6 text-[#f2e9d8]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-baseline justify-between border-b border-[#f2e9d8]/12 pb-3">
          <div>
            <h2 className="font-display text-lg tracking-[0.12em] text-[#f4dfb4]">
              Satchel &amp; Armament
            </h2>
            <p className="mt-0.5 text-xs text-[#cbbda4]">
              Release Tab or click outside to resume
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs tabular-nums text-[#e6cf9f]">
            <span>{coin} Coin</span>
            <span>{pelts} Pelts</span>
          </div>
        </div>

        {/* Arms */}
        <div className="mt-5">
          <p className="text-xs tracking-[0.14em] text-[#bda888] uppercase">Weapons</p>
          <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {WEAPON_LIST.map((id, idx) => {
              const w = WEAPONS[id];
              const active = weapon === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    onSelectWeapon(id);
                    onClose();
                  }}
                  className={`cursor-pointer border px-3.5 py-3 text-left transition-colors ${
                    active
                      ? 'border-[#d8a14c] bg-[#8f2e24]/35 text-[#fff4de]'
                      : 'border-[#f2e9d8]/15 bg-[#201914] text-[#dfd2bc] hover:border-[#d8a14c]/60'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-[#cbb692]">
                    <span className="tabular-nums">{idx + 1}</span>
                    <span className="tabular-nums">
                      {w.magSize > 0 ? `${ammo[id]}/${w.magSize}` : 'Blade'}
                    </span>
                  </div>
                  <div className="mt-1.5 text-sm font-medium whitespace-nowrap truncate">
                    {w.name}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Provisions */}
        <div className="mt-5">
          <p className="text-xs tracking-[0.14em] text-[#bda888] uppercase">Regional Provisions</p>
          <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {PROV_LIST.map((id) => {
              const p = PROVISIONS[id];
              const qty = provisions[id];
              return (
                <button
                  key={id}
                  type="button"
                  disabled={qty <= 0}
                  onClick={() => onUseProvision(id)}
                  className={`cursor-pointer border px-3.5 py-2.5 text-left transition-colors ${
                    qty > 0
                      ? 'border-[#f2e9d8]/15 bg-[#201914] text-[#f2e9d8] hover:border-[#d8a14c]/60'
                      : 'cursor-not-allowed border-[#f2e9d8]/8 bg-[#18130f] text-[#7c7060]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-[#cbb692]">
                    <span>{p.effectLabel}</span>
                    <span className="tabular-nums">×{qty}</span>
                  </div>
                  <div className="mt-1 text-sm font-medium whitespace-nowrap truncate">
                    {p.name}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Horse Saddlebag Outfits */}
        <div className="mt-5">
          <p className="text-xs tracking-[0.14em] text-[#bda888] uppercase">Saddlebag Outfits</p>
          <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {OUTFIT_LIST.map((id) => {
              const o = OUTFITS[id];
              const active = outfit === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    onSelectOutfit(id);
                    onClose();
                  }}
                  className={`cursor-pointer border px-3.5 py-2.5 text-left transition-colors ${
                    active
                      ? 'border-[#d8a14c] bg-[#362c22] text-[#fff4de]'
                      : 'border-[#f2e9d8]/15 bg-[#201914] text-[#dfd2bc] hover:border-[#d8a14c]/60'
                  }`}
                >
                  <div className="text-sm font-medium whitespace-nowrap truncate">{o.name}</div>
                  <div className="mt-0.5 text-xs text-[#bda888]">{o.regionLabel}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
