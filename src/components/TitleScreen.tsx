interface TitleScreenProps {
  hasSave: boolean;
  onStart: (loadExisting: boolean) => void;
}

export function TitleScreen({ hasSave, onStart }: TitleScreenProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-between px-6 py-12">
      {/* Subtle scrim so typography stays crisp against sunlit sky */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(16,12,9,0.52) 0%, rgba(16,12,9,0.06) 36%, rgba(16,12,9,0.12) 64%, rgba(14,10,8,0.68) 100%)',
        }}
      />

      <div className="relative z-10 mt-6 text-center">
        <p className="text-xs tracking-[0.28em] text-[#e8cf9b] uppercase">
          Varanasi · Rajasthan · Kyoto · Mount Fuji
        </p>
        <h1 className="font-display mt-3 text-[clamp(2.6rem,5.8vw,4.9rem)] leading-[1.06] font-semibold tracking-[0.06em] text-[#f7eedc] drop-shadow-[0_6px_28px_rgba(0,0,0,0.65)]">
          Dharma &amp; Bushido
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm text-[#e7dac2]/90">
          Cross the sacred river between sandstone forts and bamboo valleys.
        </p>
      </div>

      <div className="pointer-events-auto relative z-10 mb-4 flex flex-col items-center gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onStart(false)}
            className="font-display cursor-pointer whitespace-nowrap border border-[#e6be78]/65 bg-[#1b140f]/82 px-10 py-3 text-sm font-semibold tracking-[0.18em] text-[#f8eedb] uppercase transition-colors hover:border-[#f4d498] hover:bg-[#b83628]"
          >
            Play
          </button>
          {hasSave && (
            <button
              type="button"
              onClick={() => onStart(true)}
              className="font-display cursor-pointer whitespace-nowrap border border-[#f2e9d8]/30 bg-[#17120e]/75 px-8 py-3 text-sm tracking-[0.16em] text-[#e8dcc7] uppercase transition-colors hover:border-[#e6be78]/70 hover:text-white"
            >
              Continue
            </button>
          )}
        </div>

        <p className="text-xs tracking-wide text-[#e7dac2]/75">
          WASD Move · Mouse Look · E Mount · Q Dead Eye · V Eagle Eye · Tab Wheel
        </p>
      </div>
    </div>
  );
}
