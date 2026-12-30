/**
 * Masjid 1000 Doa (مسجد الخيرية) — Single-Player Mobile-First 3D Mosque App
 * Connects the persistent Three.js WebGL canvas, session persistence,
 * minimalist Welcome customizer, and 4-element HUD.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { HUD } from './components/HUD';
import { WelcomeScreen } from './components/WelcomeScreen';
import {
  AvatarConfig,
  CameraMode,
  DEFAULT_AVATAR,
  DEFAULT_SPLAT_TRANSFORM,
  EmoteId,
  HotspotDef,
  Language,
  OUTFIT_OPTIONS,
  SplatTransformConfig,
  TOUR_STOPS,
  TRANSLATIONS,
} from './mosque/config';
import { MinimapSnapshot, MosqueWorldEngine, SplatLoadStatus } from './mosque/engine';

export interface PanoramaItem {
  id: string;
  index: number;
  titleBm: string;
  titleEn: string;
  source: string;
  thumb: string;
  baseUrl: string;
}

const SESSION_KEY = 'masjid-1000-doa-sp-v1';

function loadSessionState(): { avatar: AvatarConfig; lang: Language } {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const merged: AvatarConfig = {
        ...DEFAULT_AVATAR,
        ...(parsed.avatar || {}),
      };
      const validOutfit =
        OUTFIT_OPTIONS.find((o) => o.id === merged.outfit && o.gender === merged.gender) ??
        OUTFIT_OPTIONS.find((o) => o.gender === merged.gender) ??
        OUTFIT_OPTIONS[0];
      if (validOutfit && merged.outfit !== validOutfit.id) {
        merged.outfit = validOutfit.id;
        merged.headwear = validOutfit.defaultHeadwear;
        merged.headwearColor = validOutfit.defaultHeadwearColor;
      }
      return {
        avatar: merged,
        lang: parsed.lang === 'en' ? 'en' : 'bm',
      };
    }
  } catch {
    // Ignore storage access restrictions
  }
  return { avatar: { ...DEFAULT_AVATAR }, lang: 'bm' };
}

export default function App() {
  const initialSession = useRef(loadSessionState());

  const [lang, setLang] = useState<Language>(initialSession.current.lang);
  const [avatar, setAvatar] = useState<AvatarConfig>(initialSession.current.avatar);
  const [inWorld, setInWorld] = useState(false);
  const [hasEnteredBefore, setHasEnteredBefore] = useState(false);
  const [pcHintShown, setPcHintShown] = useState(false);
  const [previewAutoRotate, setPreviewAutoRotate] = useState(true);

  // Loading & WebGL state
  const [loadPct, setLoadPct] = useState(8);
  const [loadStage, setLoadStage] = useState<'textures' | 'hall' | 'ready'>('textures');
  const [contextLost, setContextLost] = useState(false);
  const [splatStatus, setSplatStatus] = useState<SplatLoadStatus>({ state: 'idle', progress: 0 });
  const [splatTransform, setSplatTransform] = useState<SplatTransformConfig>(() => ({
    ...DEFAULT_SPLAT_TRANSFORM,
  }));
  const [stairPatchEnabled, setStairPatchEnabled] = useState(true);

  // Camera, Tour & Hotspots
  const [cameraMode, setCameraMode] = useState<CameraMode>('third');
  const [tourActive, setTourActive] = useState(false);
  const [tourPlaying, setTourPlaying] = useState(true);
  const [tourIndex, setTourIndex] = useState(0);
  const [activeHotspot, setActiveHotspot] = useState<HotspotDef | null>(null);
  const [panoList, setPanoList] = useState<PanoramaItem[]>([]);
  const [panoIndex, setPanoIndex] = useState(0);

  useEffect(() => {
    let alive = true;
    fetch('/panoramas/manifest.json')
      .then((r) => (r.ok ? r.json() : []))
      .then((data: PanoramaItem[]) => {
        if (alive && Array.isArray(data)) setPanoList(data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MosqueWorldEngine | null>(null);
  const avatarRef = useRef<AvatarConfig>(avatar);
  avatarRef.current = avatar;

  useEffect(() => {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ avatar, lang }));
    } catch {
      // Ignore storage restrictions
    }
    engineRef.current?.updateLocalAvatar(avatar);
  }, [avatar, lang]);

  useEffect(() => {
    engineRef.current?.setPreviewAutoRotate(previewAutoRotate);
  }, [previewAutoRotate]);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new MosqueWorldEngine(mount, avatarRef.current, {
      onLoadProgress: (pct, stage) => {
        setLoadPct(pct);
        setLoadStage(stage);
      },
      onHotspotSelect: (hotspot) => {
        setActiveHotspot(hotspot);
      },
      onContextLost: (lost) => {
        setContextLost(lost);
      },
      onSplatStatus: (status) => {
        setSplatStatus(status);
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setCameraMode(cameraMode);
  }, [cameraMode]);

  useEffect(() => {
    if (cameraMode === 'photo360' && panoList[panoIndex]) {
      void engineRef.current?.loadPanoramaAngle(panoList[panoIndex].baseUrl);
    }
  }, [cameraMode, panoIndex, panoList]);

  useEffect(() => {
    engineRef.current?.updateSplatTransform(splatTransform);
  }, [splatTransform]);

  useEffect(() => {
    engineRef.current?.setStairPatchEnabled(stairPatchEnabled);
  }, [stairPatchEnabled]);

  useEffect(() => {
    engineRef.current?.setTourState(tourActive, tourIndex);
  }, [tourActive, tourIndex]);

  useEffect(() => {
    if (!tourActive || !tourPlaying) return;
    const stop = TOUR_STOPS[tourIndex];
    const id = window.setTimeout(() => {
      setTourIndex((i) => (i + 1) % TOUR_STOPS.length);
    }, (stop?.durationSec ?? 7) * 1000);
    return () => window.clearTimeout(id);
  }, [tourActive, tourPlaying, tourIndex]);

  const handleEnterMosque = useCallback(() => {
    const cleanName = avatarRef.current.name.trim() || (lang === 'bm' ? 'Tetamu' : 'Guest');
    if (cleanName !== avatarRef.current.name) {
      setAvatar((prev) => ({ ...prev, name: cleanName }));
    }
    setCameraMode('third');
    engineRef.current?.setCameraMode('third');
    setInWorld(true);
    setHasEnteredBefore(true);
    engineRef.current?.setInWorld(true);
  }, [lang]);

  const handleTriggerEmote = useCallback((emote: EmoteId) => {
    engineRef.current?.triggerLocalEmote(emote);
  }, []);

  const handleToggleFirstThird = useCallback(() => {
    setTourActive(false);
    setCameraMode((curr) => (curr === 'first' ? 'third' : 'first'));
  }, []);

  const handleToggle360 = useCallback(() => {
    setTourActive(false);
    setCameraMode((curr) => (curr === 'photo360' ? 'third' : 'photo360'));
  }, []);

  const handleCaptureSnapshot = useCallback(() => {
    const dataUrl = engineRef.current?.captureSnapshot();
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `masjid-1000-doa-${Date.now()}.png`;
    link.click();
  }, []);

  const getMinimapSnapshot = useCallback((): MinimapSnapshot | null => {
    return engineRef.current?.getMinimapSnapshot() ?? null;
  }, []);

  const handleJoystickMove = useCallback((x: number, y: number) => {
    engineRef.current?.setJoystickVector(x, y);
  }, []);

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden bg-[#0b0e14]">
      {/* Full-Screen 3D WebGL Canvas */}
      <div
        ref={canvasMountRef}
        className="fixed inset-0 w-full h-full z-0"
        aria-label="Masjid 1000 Doa 3D Scene"
      />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0e14]/90 p-6 text-center">
          <div className="ui-glass rounded-3xl p-6 max-w-sm">
            <p dir="rtl" className="font-arabic text-2xl text-[#d4af37]">
              مسجد الخيرية
            </p>
            <p className="mt-2 text-[15px] text-white/85">
              {lang === 'bm'
                ? 'Paparan grafik 3D sedang dipulihkan...'
                : 'Restoring 3D graphics context...'}
            </p>
          </div>
        </div>
      )}

      {/* 3D Splat Interior Loading / Error Pill */}
      {splatStatus.state === 'loading' && (
        <div
          className="fixed left-1/2 -translate-x-1/2 z-40 pointer-events-none"
          style={{ top: 'max(12px, env(safe-area-inset-top))' }}
        >
          <div className="ui-glass rounded-full px-4 py-2 text-[13px] text-white/95 flex items-center gap-2.5 whitespace-nowrap">
            <span className="w-2 h-2 rounded-full bg-[#d4af37] animate-pulse" />
            <span>
              {TRANSLATIONS[lang].loadingSplat}{' '}
              {splatStatus.progress > 0 ? `${splatStatus.progress}%` : ''}
            </span>
          </div>
        </div>
      )}

      {!inWorld ? (
        <WelcomeScreen
          lang={lang}
          onToggleLang={setLang}
          avatar={avatar}
          onChangeAvatar={setAvatar}
          hasEnteredBefore={hasEnteredBefore}
          loadPct={loadPct}
          loadStage={loadStage}
          autoRotate={previewAutoRotate}
          onToggleAutoRotate={() => setPreviewAutoRotate((v) => !v)}
          onEnter={handleEnterMosque}
        />
      ) : (
        <HUD
          lang={lang}
          onToggleLang={() => setLang((l) => (l === 'bm' ? 'en' : 'bm'))}
          cameraMode={cameraMode}
          onToggleFirstThird={handleToggleFirstThird}
          onToggle360={handleToggle360}
          onCaptureSnapshot={handleCaptureSnapshot}
          panoList={panoList}
          panoIndex={panoIndex}
          onSelectPano={setPanoIndex}
          onTriggerEmote={handleTriggerEmote}
          onJoystickMove={handleJoystickMove}
          getMinimapSnapshot={getMinimapSnapshot}
          tourActive={tourActive}
          tourPlaying={tourPlaying}
          tourIndex={tourIndex}
          onStartTour={() => {
            setTourIndex(0);
            setTourPlaying(true);
            setTourActive(true);
          }}
          onCloseTour={() => setTourActive(false)}
          onToggleTourPlay={() => setTourPlaying((p) => !p)}
          onSelectTourStop={(idx) => setTourIndex(idx)}
          activeHotspot={activeHotspot}
          onCloseHotspot={() => setActiveHotspot(null)}
          onEditAvatar={() => {
            setTourActive(false);
            setInWorld(false);
            engineRef.current?.setInWorld(false);
          }}
          shouldShowPcHint={!pcHintShown}
          onPcHintShown={() => setPcHintShown(true)}
          splatReady={splatStatus.state === 'ready'}
          splatTransform={splatTransform}
          onChangeSplatTransform={setSplatTransform}
          onResetSplatTransform={() => setSplatTransform({ ...DEFAULT_SPLAT_TRANSFORM })}
          stairPatchEnabled={stairPatchEnabled}
          onToggleStairPatch={() => setStairPatchEnabled((v) => !v)}
        />
      )}
    </main>
  );
}
