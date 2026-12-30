/**
 * Minimalist Mobile-First Welcome Screen & Character Customizer
 * Unified dark-glass sheet style (~60-85% opacity, soft blur, flat #d4af37 accent,
 * safe-area aware 100dvh layout, >= 44px tap targets) preserving all Boy/Girl,
 * outfit, headwear, colour, Randomise, and GLB upload features.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Shuffle, Volume2, VolumeX } from 'lucide-react';
import { IslamicAmbientPlayer } from '../mosque/islamicAudio';
import {
  AvatarConfig,
  createRandomAvatar,
  GARMENT_SWATCHES,
  Gender,
  Language,
  OUTFIT_OPTIONS,
  OutfitOptionDef,
  SKIN_SWATCHES,
  TRANSLATIONS,
} from '../mosque/config';

interface WelcomeScreenProps {
  lang: Language;
  onToggleLang: (lang: Language) => void;
  avatar: AvatarConfig;
  onChangeAvatar: (next: AvatarConfig) => void;
  hasEnteredBefore: boolean;
  loadPct: number;
  loadStage: 'textures' | 'hall' | 'ready';
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  onEnter: () => void;
}

export function WelcomeScreen({
  lang,
  onToggleLang,
  avatar,
  onChangeAvatar,
  hasEnteredBefore,
  loadPct,
  loadStage,
  autoRotate,
  onToggleAutoRotate,
  onEnter,
}: WelcomeScreenProps) {
  const t = TRANSLATIONS[lang];

  const isReady = loadPct >= 100;

  // Warm peaceful background music active ONLY on the Character Customizer screen (ON by default)
  const audioRef = useRef<IslamicAmbientPlayer | null>(null);
  const [musicOn, setMusicOn] = useState(true);
  const musicOnRef = useRef(true);
  musicOnRef.current = musicOn;

  useEffect(() => {
    const player = new IslamicAmbientPlayer();
    audioRef.current = player;

    let cancelled = false;
    const tryStart = async () => {
      if (cancelled || !musicOnRef.current) return;
      const started = await player.start();
      if (started) {
        window.removeEventListener('pointerdown', onGesture);
        window.removeEventListener('touchstart', onGesture);
        window.removeEventListener('click', onGesture);
        window.removeEventListener('keydown', onGesture);
      }
    };

    const onGesture = () => {
      void tryStart();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void tryStart();
      }
    };

    // Attempt immediate autoplay right as the page opens (no click needed when browser permits)
    void tryStart();
    window.addEventListener('pointerdown', onGesture, { passive: true });
    window.addEventListener('touchstart', onGesture, { passive: true });
    window.addEventListener('click', onGesture, { passive: true });
    window.addEventListener('keydown', onGesture);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      cancelled = true;
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('touchstart', onGesture);
      window.removeEventListener('click', onGesture);
      window.removeEventListener('keydown', onGesture);
      document.removeEventListener('visibilitychange', onVisible);
      player.dispose();
      audioRef.current = null;
    };
  }, []);

  // Retry autoplay once 3D initialization finishes if not yet running
  useEffect(() => {
    if (isReady && musicOn && audioRef.current) {
      void audioRef.current.start();
    }
  }, [isReady, musicOn]);

  const handleToggleMusic = () => {
    const player = audioRef.current;
    if (!player) return;
    const nextOn = !musicOn;
    setMusicOn(nextOn);
    player.setMuted(!nextOn);
    if (nextOn) {
      void player.start();
    }
  };

  const loadText =
    loadStage === 'textures'
      ? t.loadingTextures
      : loadStage === 'hall'
        ? t.loadingHall
        : t.loadingReady;

  const update = (patch: Partial<AvatarConfig>) => {
    onChangeAvatar({ ...avatar, ...patch });
  };

  type ColorSlotKey = 'primaryColor' | 'outerColor' | 'bottomColor' | 'sampinColor' | 'headwearColor';
  const [activeColorSlot, setActiveColorSlot] = useState<ColorSlotKey>('primaryColor');

  const colorSlots: Array<{ key: ColorSlotKey; mat: string; label: Record<Language, string> }> = (() => {
    switch (avatar.outfit) {
      case 'baju_kurung':
        return [
          { key: 'primaryColor', mat: 'MAT_Top', label: { bm: 'Baju', en: 'Top' } },
          { key: 'bottomColor', mat: 'MAT_Bottom', label: { bm: 'Kain', en: 'Skirt' } },
          { key: 'headwearColor', mat: 'MAT_Headwear', label: { bm: 'Tudung', en: 'Hijab' } },
        ];
      case 'abaya':
        return [
          { key: 'primaryColor', mat: 'MAT_Top', label: { bm: 'Abaya', en: 'Abaya' } },
          { key: 'headwearColor', mat: 'MAT_Headwear', label: { bm: 'Hijab', en: 'Hijab' } },
        ];
      case 'casual_f':
        return [
          { key: 'outerColor', mat: 'MAT_Outer', label: { bm: 'Kardigan', en: 'Cardigan' } },
          { key: 'primaryColor', mat: 'MAT_Top', label: { bm: 'Tunik', en: 'Tunic' } },
          { key: 'bottomColor', mat: 'MAT_Bottom', label: { bm: 'Seluar', en: 'Trousers' } },
          { key: 'headwearColor', mat: 'MAT_Headwear', label: { bm: 'Hijab', en: 'Hijab' } },
        ];
      case 'baju_melayu':
        return [
          { key: 'primaryColor', mat: 'MAT_Top', label: { bm: 'Baju', en: 'Top' } },
          { key: 'sampinColor', mat: 'MAT_Sampin', label: { bm: 'Sampin', en: 'Sampin' } },
          { key: 'bottomColor', mat: 'MAT_Bottom', label: { bm: 'Seluar', en: 'Trousers' } },
          { key: 'headwearColor', mat: 'MAT_Headwear', label: { bm: 'Songkok', en: 'Songkok' } },
        ];
      case 'thobe':
        return [
          { key: 'primaryColor', mat: 'MAT_Top', label: { bm: 'Thobe', en: 'Thobe' } },
        ];
      case 'casual_m':
        return [
          { key: 'outerColor', mat: 'MAT_Outer', label: { bm: 'Overshirt', en: 'Overshirt' } },
          { key: 'primaryColor', mat: 'MAT_Top', label: { bm: 'Kemeja', en: 'Shirt' } },
          { key: 'bottomColor', mat: 'MAT_Bottom', label: { bm: 'Seluar', en: 'Chinos' } },
        ];
      default:
        return [
          { key: 'primaryColor', mat: 'MAT_Top', label: { bm: 'Baju', en: 'Top' } },
        ];
    }
  })();

  const effectiveSlot: ColorSlotKey = colorSlots.some((s) => s.key === activeColorSlot)
    ? activeColorSlot
    : colorSlots[0].key;

  const applyOutfitDef = (def: OutfitOptionDef) => {
    setActiveColorSlot(def.id === 'casual_f' || def.id === 'casual_m' ? 'outerColor' : 'primaryColor');
    update({
      gender: def.gender,
      outfit: def.id,
      headwear: def.defaultHeadwear,
      fabric: def.defaultFabric,
      primaryColor: def.defaultPrimary,
      secondaryColor: def.defaultSecondary,
      outerColor: def.defaultOuter,
      bottomColor: def.defaultBottom,
      sampinColor: def.defaultSampin,
      headwearColor: def.defaultHeadwearColor,
      hairStyle: def.gender === 'female' ? 'bun' : 'short',
    });
  };

  const handleCharacterSwitch = (gender: Gender) => {
    if (gender === avatar.gender) return;
    const firstOutfit = OUTFIT_OPTIONS.find((o) => o.gender === gender);
    if (firstOutfit) applyOutfitDef(firstOutfit);
  };

  const handleSlotColorSelect = (hex: string) => {
    if (effectiveSlot === 'primaryColor') {
      if (avatar.outfit === 'abaya' || avatar.outfit === 'thobe') {
        update({ primaryColor: hex, secondaryColor: hex, bottomColor: hex });
      } else {
        update({ primaryColor: hex });
      }
    } else if (effectiveSlot === 'bottomColor') {
      update({ bottomColor: hex, secondaryColor: hex });
    } else {
      update({ [effectiveSlot]: hex } as Partial<AvatarConfig>);
    }
  };

  const handleRandomise = () => {
    onChangeAvatar(createRandomAvatar(avatar.name, avatar.gender));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isReady) return;
    onEnter();
  };

  const outfitsForGender = OUTFIT_OPTIONS.filter((o) => o.gender === avatar.gender);

  return (
    <div
      className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between"
      style={{
        paddingTop: 'max(10px, env(safe-area-inset-top))',
        paddingLeft: 'max(12px, env(safe-area-inset-left))',
        paddingRight: 'max(12px, env(safe-area-inset-right))',
      }}
    >
      {/* Minimal Top Controls */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onToggleLang(lang === 'bm' ? 'en' : 'bm')}
          className="ui-glass pointer-events-auto h-11 px-4 rounded-full text-[14px] font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
          aria-label="Toggle language"
        >
          <span className={lang === 'bm' ? 'text-[#d4af37]' : 'text-white/50'}>BM</span>
          <span className="mx-1.5 text-white/25">/</span>
          <span className={lang === 'en' ? 'text-[#d4af37]' : 'text-white/50'}>EN</span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleMusic}
            aria-label={
              !musicOn
                ? lang === 'bm'
                  ? 'Hidupkan muzik latar'
                  : 'Turn background music on'
                : lang === 'bm'
                  ? 'Matikan muzik latar'
                  : 'Turn background music off'
            }
            title={
              !musicOn
                ? lang === 'bm'
                  ? 'Muzik Latar: Tutup'
                  : 'Music: Off'
                : lang === 'bm'
                  ? 'Muzik Latar: Hidup'
                  : 'Music: On'
            }
            className="ui-glass pointer-events-auto w-11 h-11 rounded-full text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            {musicOn ? (
              <Volume2 className="w-4 h-4 text-[#d4af37]" />
            ) : (
              <VolumeX className="w-4 h-4 text-white/55" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleAutoRotate}
            aria-label={autoRotate ? t.rotateOn : t.rotateOff}
            className="ui-glass pointer-events-auto w-11 h-11 rounded-full text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            {autoRotate ? (
              <Pause className="w-4 h-4 text-[#d4af37]" />
            ) : (
              <Play className="w-4 h-4 text-[#d4af37]" />
            )}
          </button>
        </div>
      </div>

      {/* Live 3D Preview Window + Bottom Sheet (Portrait Phone) / Side Sheet (Tablet, Landscape Phone & Desktop) */}
      <div className="flex-1 flex flex-col md:flex-row landscape:flex-row md:items-center landscape:items-center md:justify-end landscape:justify-end min-h-0 mt-2">
        <div className="flex-1 min-h-[180px] landscape:min-h-0" />

        <form
          onSubmit={handleSubmit}
          className="ui-sheet pointer-events-auto -mx-3 md:mx-0 landscape:mx-0 w-[calc(100%+24px)] md:w-[376px] lg:w-[396px] landscape:w-[340px] landscape:md:w-[376px] landscape:lg:w-[396px] max-h-[56dvh] md:max-h-[calc(100dvh-5rem)] landscape:max-h-[calc(100dvh-4.25rem)] rounded-t-3xl md:rounded-3xl landscape:rounded-3xl flex flex-col overflow-hidden animate-sheet-up"
          style={{
            paddingBottom: 'max(14px, env(safe-area-inset-bottom))',
          }}
        >
          {/* Portrait Mobile Drag Handle */}
          <div className="w-full flex justify-center pt-2.5 pb-1 md:hidden landscape:hidden shrink-0">
            <div className="w-10 h-1 rounded-full bg-white/25" />
          </div>

          {/* Header — Mosque Architectural Plaque Typography */}
          <div className="px-5 pt-3.5 md:pt-5 landscape:pt-3.5 pb-3.5 md:pb-4 border-b border-white/10 text-center">
            <p className="text-[10px] md:text-[10.5px] font-semibold uppercase tracking-[0.24em] text-[#d4af37]">
              {lang === 'bm'
                ? 'JELAJAH MAYA 3D WARISAN ISLAM'
                : '3D VIRTUAL ISLAMIC HERITAGE TOUR'}
            </p>
            <h1 className="font-heritage text-[22px] md:text-[25px] font-bold tracking-[0.09em] leading-tight text-[#f7f1e1] mt-1.5">
              MASJID AL-KHAIRIAH
            </h1>
            <p className="font-heritage-sub text-[15px] md:text-[16px] font-semibold text-white/85 tracking-[0.02em] mt-0.5">
              Sungai Pinang Kecil, Pulau Pangkor, Perak
            </p>
            <div className="flex items-center justify-center gap-2.5 mt-1.5">
              <span className="h-px w-8 bg-gradient-to-r from-transparent to-[#d4af37]/60" />
              <p dir="rtl" className="font-arabic text-[20px] leading-none text-[#d4af37]">
                مسجد الخيرية
              </p>
              <span className="h-px w-8 bg-gradient-to-l from-transparent to-[#d4af37]/60" />
            </div>
          </div>

          {/* Scrollable Character Picker */}
          <div className="scroll-touch flex-1 overflow-y-auto px-5 py-3.5 md:py-4 space-y-3.5 md:space-y-4">
            {/* Display Name */}
            <div>
              <label
                htmlFor="display-name-input"
                className="block text-[13px] font-medium text-white/70 mb-1.5"
              >
                {t.nameLabel}
              </label>
              <input
                id="display-name-input"
                type="text"
                maxLength={24}
                value={avatar.name}
                onChange={(e) => update({ name: e.target.value })}
                placeholder={t.namePlaceholder}
                className="w-full h-11 rounded-2xl bg-white/8 border border-white/10 px-4 text-[15px] text-white placeholder-white/40 focus:outline-none focus:border-[#d4af37] transition-colors"
              />
            </div>

            {/* Gender Switch: Wanita / Lelaki */}
            <div>
              <span className="block text-[13px] font-medium text-white/70 mb-1.5">
                {t.characterLabel}
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-white/6">
                {(['female', 'male'] as Gender[]).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => handleCharacterSwitch(g)}
                    className={`h-10 rounded-xl text-[14px] font-medium transition-colors cursor-pointer ${
                      avatar.gender === g
                        ? 'bg-[#d4af37] text-[#111318]'
                        : 'text-white/75 hover:text-white'
                    }`}
                  >
                    {g === 'female' ? (lang === 'bm' ? 'Wanita' : 'Female') : lang === 'bm' ? 'Lelaki' : 'Male'}
                  </button>
                ))}
              </div>
            </div>

            {/* Skin Tone */}
            <div>
              <span className="block text-[13px] font-medium text-white/70 mb-2">
                {t.skinLabel}
              </span>
              <div className="flex items-center gap-3">
                {SKIN_SWATCHES.map((sw) => {
                  const active = avatar.skin.toLowerCase() === sw.hex.toLowerCase();
                  return (
                    <button
                      key={sw.id}
                      type="button"
                      onClick={() => update({ skin: sw.hex })}
                      title={sw.label[lang]}
                      aria-label={sw.label[lang]}
                      className={`w-9 h-9 rounded-full transition-transform cursor-pointer ${
                        active
                          ? 'ring-2 ring-[#d4af37] ring-offset-2 ring-offset-[#0e1118]'
                          : 'opacity-90 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  );
                })}
              </div>
            </div>

            {/* Modest Modular Outfit Selector (Nusantara / Timur Tengah / Kasual Moden) */}
            <div>
              <span className="block text-[13px] font-medium text-white/70 mb-2">
                {t.outfitLabel}
              </span>
              <div className="grid grid-cols-1 gap-1.5">
                {outfitsForGender.map((opt) => {
                  const active = avatar.outfit === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => applyOutfitDef(opt)}
                      className={`min-h-[42px] px-3.5 rounded-2xl text-left text-[13.5px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#d4af37]/20 text-[#d4af37] border border-[#d4af37]/60'
                          : 'bg-white/6 text-white/85 border border-transparent hover:bg-white/10'
                      }`}
                    >
                      {opt.label[lang]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Footwear Toggle (Default: Barefoot indoors) */}
            <div>
              <span className="block text-[13px] font-medium text-white/70 mb-1.5">
                {lang === 'bm' ? 'Alas Kaki' : 'Footwear'}
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-white/6">
                <button
                  type="button"
                  onClick={() => update({ showShoes: false })}
                  className={`h-9 rounded-xl text-[13px] font-medium transition-colors cursor-pointer ${
                    !avatar.showShoes
                      ? 'bg-[#d4af37] text-[#111318]'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  {lang === 'bm' ? 'Berkaki Ayam' : 'Barefoot'}
                </button>
                <button
                  type="button"
                  onClick={() => update({ showShoes: true })}
                  className={`h-9 rounded-xl text-[13px] font-medium transition-colors cursor-pointer ${
                    avatar.showShoes
                      ? 'bg-[#d4af37] text-[#111318]'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  {lang === 'bm' ? 'Pakai Kasut' : 'Wear Shoes'}
                </button>
              </div>
            </div>

            {/* Live Material Color Pickers + Preset Swatches */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[13px] font-medium text-white/70">
                  {t.colorLabel}
                </span>
                <label className="flex items-center gap-2 text-[12px] text-white/75 cursor-pointer">
                  <span>{lang === 'bm' ? 'Pilih Bebas' : 'Custom'}</span>
                  <input
                    type="color"
                    value={avatar[effectiveSlot]}
                    onChange={(e) => handleSlotColorSelect(e.target.value)}
                    aria-label="Custom material color picker"
                    className="w-7 h-7 rounded-lg border border-white/20 bg-transparent cursor-pointer"
                  />
                </label>
              </div>

              {colorSlots.length > 1 && (
                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {colorSlots.map((slot) => {
                    const active = effectiveSlot === slot.key;
                    return (
                      <button
                        key={slot.key}
                        type="button"
                        onClick={() => setActiveColorSlot(slot.key)}
                        className={`px-2.5 py-1 rounded-xl text-[12px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#d4af37]/20 text-[#d4af37] border border-[#d4af37]/60'
                            : 'bg-white/6 text-white/75 border border-transparent hover:bg-white/10'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-white/30"
                          style={{ backgroundColor: avatar[slot.key] }}
                        />
                        <span>{slot.label[lang]}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                {GARMENT_SWATCHES.map((sw) => {
                  const active = avatar[effectiveSlot].toLowerCase() === sw.hex.toLowerCase();
                  return (
                    <button
                      key={sw.id}
                      type="button"
                      onClick={() => handleSlotColorSelect(sw.hex)}
                      title={sw.label[lang]}
                      aria-label={sw.label[lang]}
                      className={`w-8 h-8 rounded-full transition-transform cursor-pointer ${
                        active
                          ? 'ring-2 ring-[#d4af37] ring-offset-2 ring-offset-[#0e1118]'
                          : 'opacity-90 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  );
                })}
              </div>
            </div>

          </div>

          {/* Footer: Loading Bar + Randomise & Flat Gold CTA */}
          <div className="px-5 pt-3 border-t border-white/10 space-y-3 shrink-0">
            {!isReady && (
              <div>
                <div className="flex items-center justify-between text-[13px] text-white/70 mb-1.5">
                  <span>{loadText}</span>
                  <span className="tabular-nums text-[#d4af37]">
                    {Math.min(100, Math.round(loadPct))}%
                  </span>
                </div>
                <div className="h-1 w-full rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-[#d4af37] transition-all duration-200"
                    style={{ width: `${Math.min(100, loadPct)}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleRandomise}
                aria-label={t.randomise}
                className="h-12 w-12 rounded-2xl bg-white/10 hover:bg-white/16 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <Shuffle className="w-5 h-5" />
              </button>

              <button
                type="submit"
                disabled={!isReady}
                className="btn-gold-flat flex-1 h-12 rounded-2xl text-[15px] font-semibold cursor-pointer"
              >
                {hasEnteredBefore ? t.saveReturn : t.enterButton}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
