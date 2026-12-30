/**
 * Minimalist Device-Adaptive In-World HUD for Masjid 1000 Doa (مسجد الخيرية)
 *
 * Default visible elements:
 *  - Touch devices (4 elements): Title Pill, Menu Button (☰), Emote Bar, Outline Joystick
 *  - PC / Laptop (3 elements):   Title Pill, Menu Button (☰), Emote Bar (joystick never rendered)
 *
 * Hybrid devices (touchscreen laptops) switch live by last input used (touch vs keyboard/mouse).
 * Touch devices open swipeable Bottom Sheets; PC opens a dropdown under ☰ and centred cards.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Compass,
  Download,
  Eye,
  Gamepad2,
  Globe,
  Hand,
  HelpCircle,
  Info,
  Keyboard,
  Laptop,
  Map as MapIcon,
  Maximize2,
  Menu,
  Minimize2,
  Mouse,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import {
  CameraMode,
  EMOTES,
  EmoteId,
  HotspotDef,
  Language,
  SplatTransformConfig,
  TOUR_STOPS,
  TRANSLATIONS,
  UpAxisMode,
} from '../mosque/config';
import { MinimapSnapshot } from '../mosque/engine';
import { Minimap } from './Minimap';
import { VirtualJoystick } from './VirtualJoystick';

type SheetKind = null | 'menu' | 'help' | 'about' | 'align';
type InputMode = 'touch' | 'mouse';

interface HUDProps {
  lang: Language;
  onToggleLang: () => void;
  cameraMode: CameraMode;
  onToggleFirstThird: () => void;
  onToggle360: () => void;
  onCaptureSnapshot: () => void;
  panoList: Array<{
    id: string;
    index: number;
    titleBm: string;
    titleEn: string;
    thumb: string;
    baseUrl: string;
  }>;
  panoIndex: number;
  onSelectPano: (idx: number) => void;
  onTriggerEmote: (emote: EmoteId) => void;
  onJoystickMove: (x: number, y: number) => void;
  getMinimapSnapshot: () => MinimapSnapshot | null;
  tourActive: boolean;
  tourPlaying: boolean;
  tourIndex: number;
  onStartTour: () => void;
  onCloseTour: () => void;
  onToggleTourPlay: () => void;
  onSelectTourStop: (idx: number) => void;
  activeHotspot: HotspotDef | null;
  onCloseHotspot: () => void;
  onEditAvatar: () => void;
  shouldShowPcHint: boolean;
  onPcHintShown: () => void;
  splatReady: boolean;
  splatTransform: SplatTransformConfig;
  onChangeSplatTransform: (next: SplatTransformConfig) => void;
  onResetSplatTransform: () => void;
  stairPatchEnabled: boolean;
  onToggleStairPatch: () => void;
}

/**
 * Strict touch-capability detection (independent of viewport width):
 * checks (pointer: coarse) together with touch support.
 */
function detectTouchInput(): boolean {
  if (typeof window === 'undefined') return false;
  const primaryCoarse = window.matchMedia('(pointer: coarse)').matches;
  const primaryFine = window.matchMedia('(pointer: fine)').matches;
  const hasTouchSupport = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(navigator.userAgent);
  if (uaMobile && hasTouchSupport) return true;
  return primaryCoarse && !primaryFine && hasTouchSupport;
}

/**
 * Adaptive overlay container:
 * - Touch devices: swipeable dark-glass Bottom Sheet with drag handle
 * - PC / Laptop: compact dark-glass centred card (or lower-centre card for Guided Tour) with no drag handle
 */
function AdaptiveCard({
  isTouch,
  title,
  arabicTitle,
  onClose,
  closeLabel,
  dimmed = true,
  isTour = false,
  centered = false,
  children,
}: {
  isTouch: boolean;
  title: string;
  arabicTitle?: string;
  onClose: () => void;
  closeLabel: string;
  dimmed?: boolean;
  isTour?: boolean;
  centered?: boolean;
  children: React.ReactNode;
}) {
  const dragStartY = useRef<number | null>(null);
  const [dragOffset, setDragOffset] = useState(0);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!isTouch) return;
    dragStartY.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isTouch || dragStartY.current === null) return;
    const dy = e.touches[0].clientY - dragStartY.current;
    if (dy > 0) setDragOffset(dy);
  };

  const handleTouchEnd = () => {
    if (!isTouch) return;
    if (dragOffset > 72) {
      onClose();
    }
    dragStartY.current = null;
    setDragOffset(0);
  };

  // PC / Laptop (or explicitly centered modal): centred card (or lower-centre non-dimmed card for Guided Tour)
  if (!isTouch || centered) {
    return (
      <div
        className={`fixed inset-0 z-30 flex justify-center p-4 pointer-events-none ${
          isTour ? 'items-end pb-6' : 'items-center'
        }`}
      >
        {dimmed && (
          <div
            onClick={onClose}
            className="fixed inset-0 bg-black/45 pointer-events-auto animate-fade-in"
            aria-hidden="true"
          />
        )}

        <div
          role="dialog"
          aria-label={title}
          className={`ui-sheet relative z-10 pointer-events-auto w-full rounded-3xl flex flex-col animate-fade-in ${
            isTour ? 'max-w-lg' : 'max-w-md max-h-[85dvh]'
          }`}
        >
          {/* Card Header (no drag handle on PC) */}
          <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-3 shrink-0">
            <div className="min-w-0">
              {arabicTitle && (
                <p dir="rtl" className="font-arabic text-xl text-[#d4af37] leading-tight">
                  {arabicTitle}
                </p>
              )}
              <h2 className="text-[17px] font-semibold text-white truncate">{title}</h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className="w-11 h-11 rounded-full bg-white/8 hover:bg-white/15 text-white flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="overflow-y-auto px-5 pb-5 space-y-2">{children}</div>
        </div>
      </div>
    );
  }

  // Touch devices: swipeable dark-glass Bottom Sheet
  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-end pointer-events-none">
      {dimmed && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-black/45 pointer-events-auto animate-fade-in"
          aria-hidden="true"
        />
      )}

      <div
        role="dialog"
        aria-label={title}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="ui-sheet relative z-10 pointer-events-auto w-full max-w-lg mx-auto rounded-t-3xl max-h-[62dvh] flex flex-col animate-sheet-up"
        style={{
          paddingBottom: 'max(18px, env(safe-area-inset-bottom))',
          transform: dragOffset > 0 ? `translateY(${dragOffset}px)` : undefined,
          transition: dragOffset === 0 ? 'transform 180ms ease' : undefined,
        }}
      >
        {/* Drag Handle (touch only) */}
        <div className="w-full flex justify-center pt-3 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-white/25" />
        </div>

        {/* Sheet Header */}
        <div className="flex items-center justify-between gap-3 px-5 pb-3 shrink-0">
          <div className="min-w-0">
            {arabicTitle && (
              <p dir="rtl" className="font-arabic text-xl text-[#d4af37] leading-tight">
                {arabicTitle}
              </p>
            )}
            <h2 className="text-[17px] font-semibold text-white truncate">{title}</h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="w-11 h-11 rounded-full bg-white/8 hover:bg-white/15 text-white flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sheet Content */}
        <div className="scroll-touch overflow-y-auto px-5 pb-2 space-y-2">{children}</div>
      </div>
    </div>
  );
}

export function HUD({
  lang,
  onToggleLang,
  cameraMode,
  onToggleFirstThird,
  onToggle360,
  onCaptureSnapshot,
  panoList,
  panoIndex,
  onSelectPano,
  onTriggerEmote,
  onJoystickMove,
  getMinimapSnapshot,
  tourActive,
  tourPlaying,
  tourIndex,
  onStartTour,
  onCloseTour,
  onToggleTourPlay,
  onSelectTourStop,
  activeHotspot,
  onCloseHotspot,
  onEditAvatar,
  shouldShowPcHint,
  onPcHintShown,
  splatReady,
  splatTransform,
  onChangeSplatTransform,
  onResetSplatTransform,
  stairPatchEnabled,
  onToggleStairPatch,
}: HUDProps) {
  const t = TRANSLATIONS[lang];
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [showAllAngles, setShowAllAngles] = useState(false);
  const [showMinimap, setShowMinimap] = useState(false); // Hidden by default
  const [titleVisible, setTitleVisible] = useState(true);
  const [emoteBarActive, setEmoteBarActive] = useState(true);
  const [activeEmote, setActiveEmote] = useState<EmoteId | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Live input mode: 'touch' (mobile/tablet or recent touch on hybrid) vs 'mouse' (PC/laptop)
  const [inputMode, setInputMode] = useState<InputMode>(() =>
    detectTouchInput() ? 'touch' : 'mouse',
  );
  const isTouch = inputMode === 'touch';

  // Entry control instructions modal (shown once right after clicking "Masuk Masjid" on PC & Mobile/Tablet)
  const [showControlsGuide, setShowControlsGuide] = useState<boolean>(() => shouldShowPcHint);

  const titleTimerRef = useRef<number | null>(null);
  const emoteTimerRef = useRef<number | null>(null);
  const lastTouchAtRef = useRef<number>(0);
  const lastMouseWakeRef = useRef<number>(0);

  const dismissControlsGuide = useCallback(() => {
    setShowControlsGuide(false);
    onPcHintShown();
  }, [onPcHintShown]);

  const primaryEmotes = EMOTES.filter((e) => e.primary);
  const currentStop = TOUR_STOPS[tourIndex] ?? TOUR_STOPS[0];

  // Auto-fade top-left Title Pill after 5s; returns on tap or mouse movement
  const wakeTitlePill = useCallback(() => {
    setTitleVisible(true);
    if (titleTimerRef.current) window.clearTimeout(titleTimerRef.current);
    titleTimerRef.current = window.setTimeout(() => {
      setTitleVisible(false);
    }, 5000);
  }, []);

  // Auto-fade bottom Emote Bar to 40% after 3s of inactivity; restores on touch or mouse movement
  const wakeEmoteBar = useCallback(() => {
    setEmoteBarActive(true);
    if (emoteTimerRef.current) window.clearTimeout(emoteTimerRef.current);
    emoteTimerRef.current = window.setTimeout(() => {
      setEmoteBarActive(false);
    }, 3000);
  }, []);

  useEffect(() => {
    wakeTitlePill();
    wakeEmoteBar();
    return () => {
      if (titleTimerRef.current) window.clearTimeout(titleTimerRef.current);
      if (emoteTimerRef.current) window.clearTimeout(emoteTimerRef.current);
    };
  }, [wakeTitlePill, wakeEmoteBar]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Device capability re-check (resize, orientationchange, pointer media query) + hybrid live switching
  useEffect(() => {
    const mqCoarse = window.matchMedia('(pointer: coarse)');

    const recheckDevice = () => {
      setInputMode(detectTouchInput() ? 'touch' : 'mouse');
    };

    const onTouchStart = () => {
      lastTouchAtRef.current = performance.now();
      setInputMode('touch');
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'Escape') {
        if (showControlsGuide) {
          dismissControlsGuide();
          return;
        }
        setSheet(null);
        if (activeHotspot) onCloseHotspot();
        else if (tourActive) onCloseTour();
      }

      setInputMode('mouse');
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        lastTouchAtRef.current = performance.now();
        setInputMode('touch');
        wakeTitlePill();
        wakeEmoteBar();
      } else if (e.pointerType === 'mouse') {
        if (performance.now() - lastTouchAtRef.current > 800) {
          setInputMode('mouse');
        }
        wakeTitlePill();
        wakeEmoteBar();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const now = performance.now();
      if (now - lastTouchAtRef.current <= 800) return;
      if (Math.abs(e.movementX) > 0 || Math.abs(e.movementY) > 0) {
        setInputMode('mouse');
        if (now - lastMouseWakeRef.current > 300) {
          lastMouseWakeRef.current = now;
          wakeTitlePill();
          wakeEmoteBar();
        }
      }
    };

    mqCoarse.addEventListener('change', recheckDevice);
    window.addEventListener('resize', recheckDevice);
    window.addEventListener('orientationchange', recheckDevice);
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    return () => {
      mqCoarse.removeEventListener('change', recheckDevice);
      window.removeEventListener('resize', recheckDevice);
      window.removeEventListener('orientationchange', recheckDevice);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [activeHotspot, onCloseHotspot, onCloseTour, tourActive, wakeEmoteBar, wakeTitlePill, showControlsGuide, dismissControlsGuide]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2400);
  };

  const handleToggleFullscreen = async () => {
    setSheet(null);
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      showToast(t.fullscreenFallback);
    }
  };

  const handleEmoteClick = (id: EmoteId) => {
    wakeEmoteBar();
    setActiveEmote(id);
    onTriggerEmote(id);
    window.setTimeout(() => {
      setActiveEmote((curr) => (curr === id ? null : curr));
    }, 1800);
  };

  const anyOverlayOpen =
    showControlsGuide || sheet !== null || activeHotspot !== null || tourActive;

  // Device-aware control instructions (Laptop/PC vs Mobile/Tablet)
  const controlItems = isTouch
    ? [
        {
          icon: Gamepad2,
          title: lang === 'bm' ? 'Joystick Kiri Bawah' : 'Bottom-Left Joystick',
          desc:
            lang === 'bm'
              ? 'Tolak untuk berjalan, tolak penuh untuk berlari.'
              : 'Push to walk, push all the way to run.',
        },
        {
          icon: Hand,
          title: lang === 'bm' ? 'Sentuh & Seret Skrin' : 'Touch & Drag Screen',
          desc:
            lang === 'bm'
              ? 'Seret untuk pusing kamera ke sekeliling, atas & bawah. Cubit 2 jari untuk zum (3P).'
              : 'Drag to look around, up & down. Pinch with 2 fingers to zoom (3P).',
        },
        {
          icon: Menu,
          title: lang === 'bm' ? 'Menu ☰ (Kanan Atas)' : 'Menu ☰ (Top Right)',
          desc:
            lang === 'bm'
              ? 'Tukar pandangan 1P / 3P, mulakan Jelajah, Peta & Foto 360°.'
              : 'Switch 1P / 3P view, start Guided Tour, Minimap & 360° Photo.',
        },
        {
          icon: Sparkles,
          title: lang === 'bm' ? 'Bintang Emas & Emote' : 'Gold Stars & Emotes',
          desc:
            lang === 'bm'
              ? 'Ketik bintang emas untuk kad doa; ketik butang bawah untuk aksi.'
              : 'Tap gold stars for doa cards; tap bottom buttons for emotes.',
        },
      ]
    : [
        {
          icon: Keyboard,
          title: lang === 'bm' ? 'WASD / Kekunci Anak Panah' : 'WASD / Arrow Keys',
          desc:
            lang === 'bm'
              ? 'Bergerak di sekitar masjid. Tahan Shift untuk berlari.'
              : 'Walk around the mosque. Hold Shift to run.',
        },
        {
          icon: Mouse,
          title: lang === 'bm' ? 'Klik & Seret Tetikus' : 'Click & Drag Mouse',
          desc:
            lang === 'bm'
              ? 'Pusing kamera ke kiri, kanan, atas & bawah dengan lancar.'
              : 'Rotate camera smoothly left, right, up & down.',
        },
        {
          icon: Menu,
          title: lang === 'bm' ? 'Menu ☰ (Kanan Atas)' : 'Menu ☰ (Top Right)',
          desc:
            lang === 'bm'
              ? 'Tukar pandangan 1P / 3P, mulakan Jelajah, Peta & Foto 360°.'
              : 'Switch 1P / 3P view, start Guided Tour, Minimap & 360° Photo.',
        },
        {
          icon: Sparkles,
          title: lang === 'bm' ? 'Bintang Emas & Emote' : 'Gold Stars & Emotes',
          desc:
            lang === 'bm'
              ? 'Klik bintang emas untuk kad doa; klik ikon bawah untuk aksi.'
              : 'Click gold stars for doa cards; click bottom icons for emotes.',
        },
      ];

  // Shared menu items rendered inside Bottom Sheet on touch devices or Dropdown Panel on PC
  const menuRowClass = isTouch
    ? 'w-full min-h-[48px] px-4 rounded-2xl bg-white/6 hover:bg-white/10 flex items-center justify-between text-[15px] text-white transition-colors duration-150 cursor-pointer'
    : 'w-full min-h-[44px] px-3.5 rounded-xl bg-white/4 hover:bg-white/10 flex items-center justify-between text-[14px] text-white transition-colors duration-150 cursor-pointer';

  const menuContent = (
    <>
      {/* BM / EN Toggle */}
      <button type="button" onClick={onToggleLang} className={menuRowClass}>
        <span className="flex items-center gap-3">
          <Globe className="w-[18px] h-[18px] text-[#d4af37] shrink-0" />
          <span>{lang === 'bm' ? 'Bahasa' : 'Language'}</span>
        </span>
        <span className="text-[13px] font-semibold">
          <span className={lang === 'bm' ? 'text-[#d4af37]' : 'text-white/45'}>BM</span>
          <span className="mx-1.5 text-white/25">/</span>
          <span className={lang === 'en' ? 'text-[#d4af37]' : 'text-white/45'}>EN</span>
        </span>
      </button>

      {/* Jelajah (Guided Tour) */}
      <button
        type="button"
        onClick={() => {
          setSheet(null);
          if (tourActive) onCloseTour();
          else onStartTour();
        }}
        className={menuRowClass}
      >
        <span className="flex items-center gap-3">
          <Compass className="w-[18px] h-[18px] text-[#d4af37] shrink-0" />
          <span>{lang === 'bm' ? 'Jelajah' : 'Tour'}</span>
        </span>
        {tourActive && <span className="text-[13px] text-[#d4af37]">{t.tourExit}</span>}
      </button>

      {/* Character & Outfit */}
      <button
        type="button"
        onClick={() => {
          setSheet(null);
          onEditAvatar();
        }}
        className={menuRowClass}
      >
        <span className="flex items-center gap-3">
          <User className="w-[18px] h-[18px] text-[#d4af37] shrink-0" />
          <span>{lang === 'bm' ? 'Watak & Pakaian' : 'Character & Outfit'}</span>
        </span>
      </button>

      {/* View (1P / 3P) */}
      <button
        type="button"
        onClick={() => {
          onToggleFirstThird();
          setSheet(null);
        }}
        className={menuRowClass}
      >
        <span className="flex items-center gap-3">
          <Eye className="w-[18px] h-[18px] text-[#d4af37] shrink-0" />
          <span>{lang === 'bm' ? 'Pandangan' : 'View'}</span>
        </span>
        <span className="text-[13px] font-semibold text-[#d4af37]">
          {cameraMode === 'first' ? '1P' : '3P'}
        </span>
      </button>

      {/* 360° HD Interior Photo Mode */}
      <button
        type="button"
        onClick={() => {
          onToggle360();
          setSheet(null);
        }}
        className={menuRowClass}
      >
        <span className="flex items-center gap-3">
          <Camera className="w-[18px] h-[18px] text-[#d4af37] shrink-0" />
          <span>{t.view360}</span>
        </span>
        {cameraMode === 'photo360' && (
          <span className="text-[13px] font-semibold text-[#d4af37]">On</span>
        )}
      </button>

      {/* Minimap On / Off */}
      <button
        type="button"
        onClick={() => setShowMinimap((v) => !v)}
        className={menuRowClass}
      >
        <span className="flex items-center gap-3">
          <MapIcon className="w-[18px] h-[18px] text-[#d4af37] shrink-0" />
          <span>Minimap</span>
        </span>
        <span
          className={`text-[13px] font-medium ${
            showMinimap ? 'text-[#d4af37]' : 'text-white/45'
          }`}
        >
          {showMinimap ? 'On' : 'Off'}
        </span>
      </button>

      {/* Fullscreen */}
      <button type="button" onClick={handleToggleFullscreen} className={menuRowClass}>
        <span className="flex items-center gap-3">
          {isFullscreen ? (
            <Minimize2 className="w-[18px] h-[18px] text-[#d4af37] shrink-0" />
          ) : (
            <Maximize2 className="w-[18px] h-[18px] text-[#d4af37] shrink-0" />
          )}
          <span>{t.fullscreen}</span>
        </span>
        <span className="text-[13px] text-white/45">{isFullscreen ? 'On' : 'Off'}</span>
      </button>

      {/* Align 3D Splat Interior */}
      {splatReady && (
        <button type="button" onClick={() => setSheet('align')} className={menuRowClass}>
          <span className="flex items-center gap-3">
            <SlidersHorizontal className="w-[18px] h-[18px] text-[#d4af37] shrink-0" />
            <span>{t.alignSplat}</span>
          </span>
        </button>
      )}

      {/* Bantuan (Help) */}
      <button type="button" onClick={() => setSheet('help')} className={menuRowClass}>
        <span className="flex items-center gap-3">
          <HelpCircle className="w-[18px] h-[18px] text-[#d4af37] shrink-0" />
          <span>{lang === 'bm' ? 'Bantuan' : 'Help'}</span>
        </span>
      </button>

      {/* Tentang (About) */}
      <button type="button" onClick={() => setSheet('about')} className={menuRowClass}>
        <span className="flex items-center gap-3">
          <Info className="w-[18px] h-[18px] text-[#d4af37] shrink-0" />
          <span>{lang === 'bm' ? 'Tentang' : 'About'}</span>
        </span>
      </button>
    </>
  );

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none">

      {/* 1. TOP LEFT — Small Title Pill (~32px tall, fades after 5s, returns on tap or mouse move) */}
      <button
        type="button"
        onClick={wakeTitlePill}
        aria-label="Masjid 1000 Doa"
        className="fixed z-20 pointer-events-auto min-h-[44px] flex items-center cursor-pointer"
        style={{
          top: 'max(10px, env(safe-area-inset-top))',
          left: 'max(14px, env(safe-area-inset-left))',
        }}
      >
        <span
          className={`ui-glass h-8 landscape:h-7 px-3 landscape:px-2.5 rounded-full flex items-center gap-2 transition-opacity duration-200 ${
            titleVisible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <span
            dir="rtl"
            className="font-arabic text-[15px] landscape:text-[13px] text-[#d4af37] leading-none shrink-0"
          >
            مسجد الخيرية
          </span>
          <span className="font-heritage text-[12px] landscape:text-[11px] font-bold tracking-[0.04em] text-[#f6f2e7] whitespace-nowrap">
            MASJID AL-KHAIRIAH
          </span>
        </span>
      </button>

      {/* 2. TOP RIGHT — Round 44px Menu Button (☰) + Optional 90px Minimap underneath */}
      <div
        className="fixed z-30 flex flex-col items-end gap-2.5"
        style={{
          top: 'max(10px, env(safe-area-inset-top))',
          right: 'max(14px, env(safe-area-inset-right))',
        }}
      >
        <button
          type="button"
          onClick={() => {
            wakeTitlePill();
            setSheet((curr) => (curr === 'menu' ? null : 'menu'));
          }}
          aria-label="Menu"
          aria-expanded={sheet === 'menu'}
          className="ui-glass pointer-events-auto w-11 h-11 rounded-full text-white flex items-center justify-center transition-opacity duration-150 active:opacity-75 cursor-pointer"
        >
          {sheet === 'menu' ? (
            <X className="w-5 h-5 text-[#d4af37]" />
          ) : (
            <Menu className="w-5 h-5" />
          )}
        </button>

        {showMinimap && !tourActive && sheet !== 'menu' && (
          <Minimap getSnapshot={getMinimapSnapshot} />
        )}
      </div>

      {/* Subtle Toast */}
      {toast && (
        <div
          className="fixed left-1/2 -translate-x-1/2 z-40 pointer-events-none animate-fade-in"
          style={{ top: 'calc(max(10px, env(safe-area-inset-top)) + 54px)' }}
        >
          <div className="ui-glass rounded-full px-4 py-2 text-[14px] text-white whitespace-nowrap">
            {toast}
          </div>
        </div>
      )}

      {/* ENTRY CONTROL INSTRUCTIONS */}
      {showControlsGuide && (
        <AdaptiveCard
          isTouch={isTouch}
          centered={true}
          title={lang === 'bm' ? 'Panduan Kawalan' : 'Control Guide'}
          onClose={dismissControlsGuide}
          closeLabel={t.close}
        >
          <div className="space-y-3 pb-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#d4af37]/15 border border-[#d4af37]/30 text-[12px] font-medium text-[#e7ca63]">
              {isTouch ? (
                <Smartphone className="w-3.5 h-3.5" />
              ) : (
                <Laptop className="w-3.5 h-3.5" />
              )}
              <span>
                {isTouch
                  ? lang === 'bm'
                    ? 'Mod Telefon / Tablet'
                    : 'Mobile / Tablet Mode'
                  : lang === 'bm'
                    ? 'Mod Laptop / PC'
                    : 'Laptop / PC Mode'}
              </span>
            </div>

            <div className="space-y-2">
              {controlItems.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex items-start gap-3 p-2.5 rounded-xl bg-white/5 border border-white/8"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[#d4af37]/15 flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-4 h-4 text-[#d4af37]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-white leading-snug">
                        {item.title}
                      </div>
                      <div className="text-[12.5px] text-white/70 leading-relaxed mt-0.5">
                        {item.desc}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={dismissControlsGuide}
              className="btn-gold-flat w-full h-11 rounded-xl text-[14.5px] font-semibold cursor-pointer mt-1"
            >
              {lang === 'bm' ? 'Faham, Mula Meneroka' : 'Got it, Start Exploring'}
            </button>
          </div>
        </AdaptiveCard>
      )}

      {/* 3. BOTTOM LEFT — Outline-Only Joystick (TOUCH DEVICES ONLY; never rendered on PC) */}
      {isTouch && !anyOverlayOpen && cameraMode !== 'photo360' && (
        <div
          className="fixed z-20 pointer-events-auto bottom-[calc(max(14px,env(safe-area-inset-bottom))+64px)] md:bottom-[max(18px,env(safe-area-inset-bottom))] landscape:bottom-[max(14px,env(safe-area-inset-bottom))]"
          style={{
            left: 'max(14px, env(safe-area-inset-left))',
          }}
        >
          <VirtualJoystick
            onMove={onJoystickMove}
            ariaLabel={lang === 'bm' ? 'Kawalan pergerakan' : 'Movement control'}
          />
        </div>
      )}

      {/* 40-ANGLE HD 360° INTERIOR NAVIGATOR */}
      {cameraMode === 'photo360' && !anyOverlayOpen && panoList.length > 0 && (
        <div
          className="fixed left-1/2 -translate-x-1/2 z-20 pointer-events-auto w-[min(94vw,520px)] flex flex-col gap-2"
          style={{ bottom: 'calc(max(14px, env(safe-area-inset-bottom)) + 58px)' }}
        >
          {showAllAngles && (
            <div className="ui-glass rounded-2xl p-2 grid grid-cols-5 sm:grid-cols-8 gap-1.5 max-h-44 overflow-y-auto">
              {panoList.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onSelectPano(idx);
                    setShowAllAngles(false);
                  }}
                  className={`relative rounded-lg overflow-hidden border transition-all cursor-pointer ${
                    idx === panoIndex
                      ? 'border-[#d4af37] ring-1 ring-[#d4af37]'
                      : 'border-white/15 opacity-80 hover:opacity-100'
                  }`}
                >
                  <img
                    src={p.thumb}
                    alt={lang === 'bm' ? p.titleBm : p.titleEn}
                    className="w-full h-10 object-cover"
                    loading="lazy"
                  />
                  <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/70 text-[10px] text-white font-semibold">
                    {idx + 1}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="ui-glass rounded-2xl px-2.5 py-2 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onSelectPano((panoIndex - 1 + panoList.length) % panoList.length)}
                  aria-label="Prev"
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllAngles((v) => !v)}
                  className="px-2.5 h-8 rounded-full bg-white/8 hover:bg-white/15 text-[12.5px] font-medium text-white cursor-pointer"
                >
                  {lang === 'bm' ? `Sudut ${panoIndex + 1} / ${panoList.length}` : `Angle ${panoIndex + 1} / ${panoList.length}`}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectPano((panoIndex + 1) % panoList.length)}
                  aria-label="Next"
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onCaptureSnapshot}
                  className="btn-gold-flat h-8 px-3 rounded-full text-[12.5px] font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.photoSnap}</span>
                </button>
                <button
                  type="button"
                  onClick={onToggle360}
                  aria-label={t.close}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {panoList.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectPano(idx)}
                  className={`relative shrink-0 w-12 h-8 rounded-lg overflow-hidden border transition-all cursor-pointer ${
                    idx === panoIndex
                      ? 'border-[#d4af37] ring-1 ring-[#d4af37]'
                      : 'border-white/15 opacity-75 hover:opacity-100'
                  }`}
                >
                  <img
                    src={p.thumb}
                    alt={lang === 'bm' ? p.titleBm : p.titleEn}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  <span className="absolute bottom-0 right-0.5 text-[9px] font-bold text-white drop-shadow">
                    {idx + 1}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. BOTTOM BAR — 4 Icon-Only Emote Circles (44px, 12px gap, fades to 40% after 3s) */}
      {!anyOverlayOpen && (
        <div
          onPointerDown={wakeEmoteBar}
          onPointerEnter={wakeEmoteBar}
          className={`fixed z-20 pointer-events-auto flex items-center gap-3 transition-opacity duration-200 ${
            isTouch
              ? 'left-1/2 -translate-x-1/2 landscape:left-auto landscape:translate-x-0 landscape:right-[max(14px,env(safe-area-inset-right))]'
              : 'left-1/2 -translate-x-1/2'
          } ${emoteBarActive ? 'opacity-100' : 'opacity-40'}`}
          style={{
            bottom: 'max(14px, env(safe-area-inset-bottom))',
          }}
        >
          {primaryEmotes.map((em) => {
            const isSelected = activeEmote === em.id;
            return (
              <button
                key={em.id}
                type="button"
                onClick={() => handleEmoteClick(em.id)}
                aria-label={em.label[lang]}
                className={`ui-glass w-11 h-11 rounded-full flex items-center justify-center text-[20px] leading-none transition-colors duration-150 cursor-pointer ${
                  isSelected ? 'border-[#d4af37] bg-[#d4af37]/25' : ''
                }`}
              >
                <span>{em.emoji}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* MENU: Swipeable Bottom Sheet on Touch Devices, Compact Dropdown Panel under ☰ on PC */}
      {sheet === 'menu' &&
        (isTouch ? (
          <AdaptiveCard
            isTouch={true}
            title="Masjid Al-Khairiah"
            arabicTitle="مسجد الخيرية"
            onClose={() => setSheet(null)}
            closeLabel={t.close}
          >
            {menuContent}
          </AdaptiveCard>
        ) : (
          <>
            <div
              onClick={() => setSheet(null)}
              className="fixed inset-0 z-20 pointer-events-auto"
              aria-hidden="true"
            />
            <div
              role="menu"
              aria-label="Menu"
              className="ui-sheet fixed z-30 pointer-events-auto w-72 rounded-2xl p-2 space-y-1 max-h-[calc(100dvh-84px)] overflow-y-auto animate-fade-in"
              style={{
                top: 'calc(max(10px, env(safe-area-inset-top)) + 52px)',
                right: 'max(14px, env(safe-area-inset-right))',
              }}
            >
              {menuContent}
            </div>
          </>
        ))}

      {/* ALIGN 3D SPLAT INTERIOR (non-dimmed so user sees live 3D adjustments) */}
      {sheet === 'align' && (
        <AdaptiveCard
          isTouch={isTouch}
          isTour={true}
          dimmed={false}
          title={t.alignSplat}
          onClose={() => setSheet(null)}
          closeLabel={t.close}
        >
          <div className="space-y-3 text-[13px] text-white/90 pb-1">
            {/* Up-Axis Mode */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-white/75">{lang === 'bm' ? 'Paksi Atas' : 'Up Axis'}</span>
              <div className="flex gap-1.5">
                {(['z-up', 'y-up', 'y-down'] as UpAxisMode[]).map((axis) => (
                  <button
                    key={axis}
                    type="button"
                    onClick={() => onChangeSplatTransform({ ...splatTransform, upAxis: axis })}
                    className={`px-2.5 py-1 rounded-lg font-medium uppercase cursor-pointer ${
                      splatTransform.upAxis === axis
                        ? 'bg-[#d4af37] text-[#11151d]'
                        : 'bg-white/8 hover:bg-white/15 text-white'
                    }`}
                  >
                    {axis}
                  </button>
                ))}
              </div>
            </div>

            {/* Floor Height (Y) */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-white/75">
                {lang === 'bm' ? 'Aras Lantai (Y)' : 'Floor Height (Y)'}: {splatTransform.offsetY.toFixed(2)}m
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onChangeSplatTransform({
                      ...splatTransform,
                      offsetY: Number((splatTransform.offsetY - 0.25).toFixed(2)),
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 cursor-pointer"
                >
                  -0.25m
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeSplatTransform({
                      ...splatTransform,
                      offsetY: Number((splatTransform.offsetY + 0.25).toFixed(2)),
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 cursor-pointer"
                >
                  +0.25m
                </button>
              </div>
            </div>

            {/* Rotate Yaw */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-white/75">
                {lang === 'bm' ? 'Putar Arah' : 'Rotate'}: {splatTransform.yawDeg}°
              </span>
              <div className="flex gap-1.5">
                {[-90, -15, 15, 90].map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() =>
                      onChangeSplatTransform({
                        ...splatTransform,
                        yawDeg: (splatTransform.yawDeg + deg + 360) % 360,
                      })
                    }
                    className="px-2 py-1 rounded-lg bg-white/8 hover:bg-white/15 cursor-pointer"
                  >
                    {deg > 0 ? `+${deg}°` : `${deg}°`}
                  </button>
                ))}
              </div>
            </div>

            {/* Scale */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-white/75">
                {lang === 'bm' ? 'Skala' : 'Scale'}: {splatTransform.scale.toFixed(2)}x
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onChangeSplatTransform({
                      ...splatTransform,
                      scale: Math.max(0.2, Number((splatTransform.scale - 0.1).toFixed(2))),
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 cursor-pointer"
                >
                  -0.1x
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeSplatTransform({
                      ...splatTransform,
                      scale: Math.min(4.0, Number((splatTransform.scale + 0.1).toFixed(2))),
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 cursor-pointer"
                >
                  +0.1x
                </button>
              </div>
            </div>

            {/* Staircase 3D Restoration Patch Toggle */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-white/75">
                {lang === 'bm' ? 'Tampalan Tangga 3D' : '3D Stair Patch'}
              </span>
              <button
                type="button"
                onClick={onToggleStairPatch}
                className={`px-3 py-1 rounded-lg font-medium cursor-pointer ${
                  stairPatchEnabled
                    ? 'bg-[#d4af37] text-[#11151d]'
                    : 'bg-white/8 hover:bg-white/15 text-white'
                }`}
              >
                {stairPatchEnabled ? (lang === 'bm' ? 'Hidup' : 'On') : (lang === 'bm' ? 'Tutup' : 'Off')}
              </button>
            </div>

            <button
              type="button"
              onClick={onResetSplatTransform}
              className="w-full h-9 rounded-xl bg-white/8 hover:bg-white/15 flex items-center justify-center gap-2 text-[#d4af37] font-medium cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{t.useDefault}</span>
            </button>
          </div>
        </AdaptiveCard>
      )}

      {/* HELP (BANTUAN) — Strictly tailored to current device input type */}
      {sheet === 'help' && (
        <AdaptiveCard
          isTouch={isTouch}
          title={t.helpTitle}
          onClose={() => setSheet(null)}
          closeLabel={t.close}
        >
          {isTouch ? (
            <div className="space-y-3 text-[15px] leading-relaxed text-white/85 pb-1">
              <p>
                {lang === 'bm'
                  ? 'Gunakan kayu ria di kiri bawah untuk berjalan (tolak lebih jauh untuk berlari).'
                  : 'Use the bottom-left joystick to walk (push further to run).'}
              </p>
              <p>
                {lang === 'bm'
                  ? 'Seret di mana-mana bahagian kanan skrin untuk memusingkan kamera.'
                  : 'Drag anywhere on the right side of the screen to rotate the camera.'}
              </p>
              <p>
                {lang === 'bm'
                  ? 'Ketik bintang emas di ruang solat untuk membuka kad doa ringkas.'
                  : 'Tap floating gold stars around the hall to open short doa cards.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3 text-[15px] leading-relaxed text-white/85 pb-1">
              <p>
                {lang === 'bm'
                  ? 'Gunakan kekunci WASD atau Anak Panah untuk berjalan (tahan Shift untuk berlari).'
                  : 'Use WASD or Arrow keys to walk (hold Shift to run).'}
              </p>
              <p>
                {lang === 'bm'
                  ? 'Seret dengan tetikus untuk memusingkan pandangan kamera.'
                  : 'Drag with the mouse to look around the prayer hall.'}
              </p>
              <p>
                {lang === 'bm'
                  ? 'Klik bintang emas di ruang solat untuk membuka kad doa ringkas.'
                  : 'Click floating gold stars around the hall to open short doa cards.'}
              </p>
            </div>
          )}
        </AdaptiveCard>
      )}

      {/* ABOUT (TENTANG) */}
      {sheet === 'about' && (
        <AdaptiveCard
          isTouch={isTouch}
          title={t.aboutTitle}
          arabicTitle="مسجد الخيرية"
          onClose={() => setSheet(null)}
          closeLabel={t.close}
        >
          <div className="space-y-4 text-[15px] leading-relaxed text-white/85 pb-1">
            <p>{t.aboutBody}</p>

            <p className="text-[14px] text-[#d4af37] bg-white/5 rounded-2xl px-4 py-3">
              {t.creditText}
            </p>
          </div>
        </AdaptiveCard>
      )}

      {/* HOTSPOT DOA CARD */}
      {activeHotspot && (
        <AdaptiveCard
          isTouch={isTouch}
          title={activeHotspot.title[lang]}
          onClose={onCloseHotspot}
          closeLabel={t.close}
        >
          <div className="space-y-3.5 text-[15px] leading-relaxed text-white/85 pb-1">
            <p>{activeHotspot.summary[lang]}</p>

            {activeHotspot.doaArabic && (
              <div className="rounded-2xl bg-white/6 px-4 py-3.5 space-y-2">
                <p
                  dir="rtl"
                  className="font-arabic text-2xl leading-loose text-right text-[#d4af37]"
                >
                  {activeHotspot.doaArabic}
                </p>
                {activeHotspot.doaMeaning && (
                  <p className="text-[15px] text-white/90">{activeHotspot.doaMeaning[lang]}</p>
                )}
              </div>
            )}
          </div>
        </AdaptiveCard>
      )}

      {/* GUIDED TOUR CARD (non-dimmed so the 3D tour remains clear) */}
      {tourActive && !activeHotspot && sheet === null && (
        <AdaptiveCard
          isTouch={isTouch}
          isTour={true}
          title={currentStop.caption[lang]}
          onClose={onCloseTour}
          closeLabel={t.tourExit}
          dimmed={false}
        >
          <p className="text-[15px] leading-relaxed text-white/85">
            {currentStop.description[lang]}
          </p>

          <div className="flex items-center justify-between pt-3">
            <div className="flex items-center gap-1.5">
              {TOUR_STOPS.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectTourStop(idx)}
                  aria-label={s.caption[lang]}
                  className="h-8 flex items-center px-0.5 cursor-pointer"
                >
                  <span
                    className={`h-1.5 rounded-full transition-all duration-200 ${
                      idx === tourIndex ? 'w-5 bg-[#d4af37]' : 'w-1.5 bg-white/30'
                    }`}
                  />
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onSelectTourStop((tourIndex - 1 + TOUR_STOPS.length) % TOUR_STOPS.length)
                }
                aria-label={t.tourPrev}
                className="w-11 h-11 rounded-full bg-white/8 hover:bg-white/15 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={onToggleTourPlay}
                aria-label={tourPlaying ? t.tourPause : t.tourPlay}
                className="btn-gold-flat h-11 px-4 rounded-full text-[15px] font-semibold flex items-center gap-2 cursor-pointer"
              >
                {tourPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{tourPlaying ? t.tourPause : t.tourPlay}</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectTourStop((tourIndex + 1) % TOUR_STOPS.length)}
                aria-label={t.tourNext}
                className="w-11 h-11 rounded-full bg-white/8 hover:bg-white/15 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </AdaptiveCard>
      )}
    </div>
  );
}
