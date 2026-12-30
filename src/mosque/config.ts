/**
 * ============================================================================
 * MASJID 1000 DOA (مسجد الخيرية) — EDITABLE SINGLE-PLAYER CONFIGURATION
 * ============================================================================
 * Swap in your own 3D GLB assets or edit bilingual BM/EN text right here:
 *  1. MOSQUE_GLB_URL — Optional path in /public (e.g. '/mosque.glb') or upload in-app
 *  2. BOY_GLB_URL    — Optional path in /public (e.g. '/boy.glb') for "boy sherry arian"
 *  3. GIRL_GLB_URL   — Optional path in /public (e.g. '/girl.glb') for female character
 *  4. TOUR_STOPS     — Guided tour stops (cameraPos, lookAt, BM/EN caption & description)
 *  5. HOTSPOTS       — Clickable gold-star info & doa cards around the prayer hall
 * ============================================================================
 */

export type Language = 'bm' | 'en';
export type Gender = 'male' | 'female'; // 'male' = Boy, 'female' = Girl
export type FabricType = 'cotton' | 'silk';
export type IndoorFootwear = 'barefoot' | 'socks';

export type MaleOutfitId = 'baju_melayu' | 'thobe' | 'casual_m' | 'kurta' | 'shirt_trousers';
export type FemaleOutfitId = 'baju_kurung' | 'abaya' | 'casual_f' | 'telekung' | 'tunic_skirt';
export type OutfitId = MaleOutfitId | FemaleOutfitId;

export type HeadwearId =
  | 'songkok'
  | 'kopiah'
  | 'ghutrah'
  | 'serban'
  | 'tudung_bawal'
  | 'hijab_shawl'
  | 'khimar'
  | 'telekung_hood'
  | 'none';

export type HairStyleId = 'short' | 'parted' | 'waves' | 'bun' | 'none';

export type EmoteId =
  | 'wave'
  | 'doa'
  | 'sujud'
  | 'clap'
  | 'qiyam'
  | 'ruku'
  | 'sitting'
  | 'salam';

export type CameraMode = 'third' | 'first' | 'photo360';
export type InteriorMode = 'splat' | 'procedural';
export type UpAxisMode = 'z-up' | 'y-up' | 'y-down';

export interface SplatTransformConfig {
  upAxis: UpAxisMode;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  yawDeg: number;
  scale: number;
}

/**
 * 3D Gaussian Splatting interior model (upgraded SH3 15-bit SPZ v3 from 3D Vista/VIDEO3_1.PLY,
 * 236.5 MB -> 18.86 MB for fast web & Cloudflare Workers Static Assets delivery).
 */
export const MOSQUE_PLY_URL: string | null = '/models/VIDEO3_1.spz';

/**
 * Initial alignment calibrated from VIDEO3_1.PLY vertex statistics:
 *  - +Z is Up (floor p05 = -0.011m, ceiling p95 = 7.37m, dome max = 10.58m)
 *  - X spans [-7.06, +6.62] (~13.7m wide), Y spans [-14.04, +7.43] (~21.5m long)
 */
export const DEFAULT_SPLAT_TRANSFORM: SplatTransformConfig = {
  upAxis: 'z-up',
  offsetX: 0.22,
  offsetY: 0.02,
  offsetZ: -3.3,
  yawDeg: 0,
  scale: 1.0,
};

/** Walkable interior bounds matching the VIDEO3_1.PLY mosque hall (ground + upper prayer hall) */
export const SPLAT_HALL_BOUNDS = {
  minX: -7.0,
  maxX: 6.6,
  minZ: -11.0,
  maxZ: 10.2,
};

/**
 * Optional paths to hosted .glb files in /public.
 * Leave null to avoid 404 requests until you add files to /public, or upload
 * boy.glb, girl.glb, and mosque.glb directly from the app UI.
 */
export const MOSQUE_GLB_URL: string | null = null;
export const BOY_GLB_URL: string | null = '/models/Avatar_Male.glb';
export const GIRL_GLB_URL: string | null = '/models/Avatar_Female.glb';

/**
 * Walkable prayer hall & entrance courtyard bounds (meters).
 * Mihrab / Qibla is at -Z (z = -10.5), Wooden Entrance Door is at +Z (z = +10.5).
 */
export const HALL_BOUNDS = {
  minX: -9.4,
  maxX: 9.4,
  minZ: -9.6,
  maxZ: 13.8,
  doorHalfWidth: 2.3,
  hallBackZ: 10.6,
  obstacles: [
    // Four main columns supporting the dome
    { x: -4.8, z: -4.6, radius: 0.7 },
    { x: 4.8, z: -4.6, radius: 0.7 },
    { x: -4.8, z: 4.6, radius: 0.7 },
    { x: 4.8, z: 4.6, radius: 0.7 },
    // Entrance shoe racks outside doorway
    { x: -3.5, z: 11.75, radius: 0.8 },
    { x: 3.5, z: 11.75, radius: 0.8 },
  ],
};

export interface AvatarConfig {
  name: string;
  gender: Gender;
  height: number;
  build: number;
  faceShape: number;
  skin: string;
  eyeColor: string;
  hairStyle: HairStyleId;
  hairColor: string;
  outfit: OutfitId;
  headwear: HeadwearId;
  fabric: FabricType;
  primaryColor: string;
  secondaryColor: string;
  outerColor: string;
  bottomColor: string;
  sampinColor: string;
  headwearColor: string;
  indoorFootwear: IndoorFootwear;
  showShoes: boolean;
}

export const SKIN_SWATCHES = [
  { id: 'ivory', hex: '#f4d2bc', label: { bm: 'Cerah', en: 'Fair' } },
  { id: 'warm', hex: '#e5b592', label: { bm: 'Kuning Langsat', en: 'Warm' } },
  { id: 'olive', hex: '#d39f77', label: { bm: 'Olive', en: 'Olive' } },
  { id: 'tan', hex: '#ba8058', label: { bm: 'Sawo Matang', en: 'Tan' } },
  { id: 'bronze', hex: '#945d3a', label: { bm: 'Perang', en: 'Bronze' } },
  { id: 'deep', hex: '#633b24', label: { bm: 'Gelap', en: 'Deep' } },
];

export const EYE_SWATCHES = [
  { id: 'dark_brown', hex: '#2e1d12', label: { bm: 'Perang Gelap', en: 'Dark Brown' } },
  { id: 'chestnut', hex: '#5c381f', label: { bm: 'Coklat', en: 'Chestnut' } },
  { id: 'hazel', hex: '#6e5c34', label: { bm: 'Hazel', en: 'Hazel' } },
];

export const HAIR_SWATCHES = [
  { id: 'jet', hex: '#181514', label: { bm: 'Hitam', en: 'Black' } },
  { id: 'espresso', hex: '#2f1f17', label: { bm: 'Perang Gelap', en: 'Dark Brown' } },
  { id: 'silver', hex: '#8e8c88', label: { bm: 'Kelabu', en: 'Grey' } },
];

/** Eight dignified modest garment colour swatches */
export const GARMENT_SWATCHES = [
  { id: 'emerald', hex: '#165a47', label: { bm: 'Hijau Zamrud', en: 'Emerald' } },
  { id: 'navy', hex: '#1d3557', label: { bm: 'Biru Nilam', en: 'Royal Navy' } },
  { id: 'ivory', hex: '#ece6d8', label: { bm: 'Putih Gading', en: 'Ivory White' } },
  { id: 'maroon', hex: '#7a2029', label: { bm: 'Merah Hati', en: 'Deep Maroon' } },
  { id: 'sand', hex: '#b69c75', label: { bm: 'Pasir Emas', en: 'Warm Sand' } },
  { id: 'sage', hex: '#496859', label: { bm: 'Hijau Sage', en: 'Sage' } },
  { id: 'plum', hex: '#4b2d4a', label: { bm: 'Ungu Gelap', en: 'Deep Plum' } },
  { id: 'charcoal', hex: '#24272e', label: { bm: 'Arang', en: 'Charcoal' } },
];

export interface OutfitOptionDef {
  id: OutfitId;
  gender: Gender;
  defaultHeadwear: HeadwearId;
  defaultFabric: FabricType;
  defaultPrimary: string;
  defaultSecondary: string;
  defaultOuter: string;
  defaultBottom: string;
  defaultSampin: string;
  defaultHeadwearColor: string;
  label: Record<Language, string>;
}

/** Full modest modular wardrobe for Boy & Girl (Nusantara, Timur Tengah, Kasual Moden) */
export const OUTFIT_OPTIONS: OutfitOptionDef[] = [
  // Male outfits
  {
    id: 'baju_melayu',
    gender: 'male',
    defaultHeadwear: 'songkok',
    defaultFabric: 'silk',
    defaultPrimary: '#165a47',
    defaultSecondary: '#d4af37',
    defaultOuter: '#546845',
    defaultBottom: '#165a47',
    defaultSampin: '#165a47',
    defaultHeadwearColor: '#16171b',
    label: { bm: 'Nusantara (Baju Melayu)', en: 'Nusantara (Baju Melayu)' },
  },
  {
    id: 'thobe',
    gender: 'male',
    defaultHeadwear: 'ghutrah',
    defaultFabric: 'cotton',
    defaultPrimary: '#ece6d8',
    defaultSecondary: '#dcd4c4',
    defaultOuter: '#546845',
    defaultBottom: '#ece6d8',
    defaultSampin: '#165a47',
    defaultHeadwearColor: '#ece6d8',
    label: { bm: 'Timur Tengah (Thobe)', en: 'Middle East (Thobe)' },
  },
  {
    id: 'casual_m',
    gender: 'male',
    defaultHeadwear: 'none',
    defaultFabric: 'cotton',
    defaultPrimary: '#f2ede4',
    defaultSecondary: '#bca88a',
    defaultOuter: '#546845',
    defaultBottom: '#bca88a',
    defaultSampin: '#165a47',
    defaultHeadwearColor: '#16171b',
    label: { bm: 'Kasual Moden (Overshirt)', en: 'Modern Casual (Overshirt)' },
  },
  // Female outfits
  {
    id: 'baju_kurung',
    gender: 'female',
    defaultHeadwear: 'tudung_bawal',
    defaultFabric: 'silk',
    defaultPrimary: '#6ca8a0',
    defaultSecondary: '#6ca8a0',
    defaultOuter: '#a38561',
    defaultBottom: '#6ca8a0',
    defaultSampin: '#165a47',
    defaultHeadwearColor: '#e6dcc8',
    label: { bm: 'Nusantara (Baju Kurung)', en: 'Nusantara (Baju Kurung)' },
  },
  {
    id: 'abaya',
    gender: 'female',
    defaultHeadwear: 'hijab_shawl',
    defaultFabric: 'silk',
    defaultPrimary: '#202636',
    defaultSecondary: '#202636',
    defaultOuter: '#a38561',
    defaultBottom: '#202636',
    defaultSampin: '#165a47',
    defaultHeadwearColor: '#9e8778',
    label: { bm: 'Timur Tengah (Abaya)', en: 'Middle East (Abaya)' },
  },
  {
    id: 'casual_f',
    gender: 'female',
    defaultHeadwear: 'hijab_shawl',
    defaultFabric: 'cotton',
    defaultPrimary: '#ebe3d5',
    defaultSecondary: '#756152',
    defaultOuter: '#a38561',
    defaultBottom: '#756152',
    defaultSampin: '#165a47',
    defaultHeadwearColor: '#d9ccb8',
    label: { bm: 'Kasual Moden (Kardigan)', en: 'Modern Casual (Cardigan)' },
  },
];

export interface HeadwearOptionDef {
  id: HeadwearId;
  gender: Gender | 'both';
  label: Record<Language, string>;
}

export const HEADWEAR_OPTIONS: HeadwearOptionDef[] = [
  { id: 'songkok', gender: 'male', label: { bm: 'Songkok', en: 'Songkok' } },
  { id: 'kopiah', gender: 'male', label: { bm: 'Kopiah / Kufi', en: 'Kopiah / Kufi' } },
  { id: 'serban', gender: 'male', label: { bm: 'Serban', en: 'Serban' } },
  { id: 'ghutrah', gender: 'male', label: { bm: 'Ghutrah', en: 'Ghutrah' } },
  { id: 'none', gender: 'male', label: { bm: 'Tiada', en: 'None' } },
  { id: 'tudung_bawal', gender: 'female', label: { bm: 'Tudung Bawal', en: 'Tudung Bawal' } },
  { id: 'hijab_shawl', gender: 'female', label: { bm: 'Hijab Shawl', en: 'Hijab Shawl' } },
  { id: 'khimar', gender: 'female', label: { bm: 'Khimar Labuh', en: 'Long Khimar' } },
  { id: 'telekung_hood', gender: 'female', label: { bm: 'Telekung', en: 'Telekung Veil' } },
];

export const DEFAULT_AVATAR: AvatarConfig = {
  name: '',
  gender: 'male',
  height: 1.0,
  build: 1.0,
  faceShape: 0,
  skin: SKIN_SWATCHES[3].hex,
  eyeColor: EYE_SWATCHES[0].hex,
  hairStyle: 'short',
  hairColor: HAIR_SWATCHES[0].hex,
  outfit: 'baju_melayu',
  headwear: 'songkok',
  fabric: 'silk',
  primaryColor: '#165a47',
  secondaryColor: '#d4af37',
  outerColor: '#546845',
  bottomColor: '#165a47',
  sampinColor: '#165a47',
  headwearColor: '#16171b',
  indoorFootwear: 'barefoot',
  showShoes: false,
};

export function createRandomAvatar(currentName: string, keepGender?: Gender): AvatarConfig {
  const gender: Gender = keepGender ?? (Math.random() < 0.5 ? 'male' : 'female');
  const outfits = OUTFIT_OPTIONS.filter((o) => o.gender === gender);
  const picked = outfits[Math.floor(Math.random() * outfits.length)];
  const skin = SKIN_SWATCHES[Math.floor(Math.random() * SKIN_SWATCHES.length)].hex;
  const primary =
    picked.id === 'telekung'
      ? '#f4f1ea'
      : GARMENT_SWATCHES[Math.floor(Math.random() * GARMENT_SWATCHES.length)].hex;
  const outer = GARMENT_SWATCHES[Math.floor(Math.random() * GARMENT_SWATCHES.length)].hex;
  const hw = picked.defaultHeadwear;
  const headwearColor = picked.defaultHeadwearColor;

  return {
    ...DEFAULT_AVATAR,
    name: currentName,
    gender,
    skin,
    hairStyle: gender === 'female' ? 'bun' : 'short',
    outfit: picked.id,
    headwear: hw,
    fabric: picked.defaultFabric,
    primaryColor: primary,
    secondaryColor: picked.defaultSecondary,
    outerColor: outer,
    bottomColor: picked.id === 'baju_melayu' || picked.id === 'baju_kurung' ? primary : picked.defaultBottom,
    sampinColor: primary,
    headwearColor,
    indoorFootwear: 'barefoot',
    showShoes: false,
  };
}

export interface EmoteDef {
  id: EmoteId;
  emoji: string;
  duration: number;
  primary: boolean;
  label: Record<Language, string>;
}

/** 4 primary bar emotes + 4 additional prayer/posture emotes */
export const EMOTES: EmoteDef[] = [
  { id: 'salam', emoji: '🤲', duration: 2.8, primary: true, label: { bm: 'Salam (1)', en: 'Salam (1)' } },
  { id: 'wave', emoji: '👋', duration: 2.4, primary: true, label: { bm: 'Lambai (2)', en: 'Wave (2)' } },
  { id: 'doa', emoji: '🙏', duration: 3.4, primary: true, label: { bm: 'Doa', en: 'Doa' } },
  { id: 'sujud', emoji: '🙇', duration: 4.0, primary: true, label: { bm: 'Sujud', en: 'Sujud' } },
  { id: 'clap', emoji: '👏', duration: 2.3, primary: false, label: { bm: 'Tepuk', en: 'Clap' } },
  { id: 'qiyam', emoji: '🧍', duration: 3.4, primary: false, label: { bm: 'Qiyam', en: 'Qiyam' } },
  { id: 'ruku', emoji: '🙇‍♂️', duration: 3.4, primary: false, label: { bm: 'Rukuk', en: 'Ruku' } },
  { id: 'sitting', emoji: '🧘', duration: 3.8, primary: false, label: { bm: 'Duduk', en: 'Sit' } },
];

export interface TourStop {
  id: string;
  cameraPos: [number, number, number];
  lookAt: [number, number, number];
  durationSec: number;
  caption: Record<Language, string>;
  description: Record<Language, string>;
}

/** Guided tour stops — edit cameraPos, lookAt, and BM/EN text freely */
export const TOUR_STOPS: TourStop[] = [
  {
    id: 'entrance',
    cameraPos: [3.8, 2.1, 3.5],
    lookAt: [-1.5, 1.9, 3.8],
    durationSec: 7,
    caption: {
      bm: '1. Pintu Utama & Ruang Solat',
      en: '1. Main Entrance & Prayer Hall',
    },
    description: {
      bm: 'Tanggalkan kasut dengan tertib di rak luar sebelum melangkah masuk ke dewan solat dengan kaki kanan.',
      en: 'Leave shoes neatly on the courtyard rack before stepping into the prayer hall with your right foot.',
    },
  },
  {
    id: 'hall',
    cameraPos: [-3.8, 2.4, 5.4],
    lookAt: [1.5, 1.9, -2.5],
    durationSec: 7,
    caption: {
      bm: '2. Dewan Solat & Permaidani Saf',
      en: '2. Main Prayer Hall & Carpet',
    },
    description: {
      bm: 'Ruang solat yang luas dihiasi dinding jubin geometri Islam serta permaidani hijau zamrud bergaris saf keemasan.',
      en: 'A serene prayer hall framed by Islamic geometric tiled walls and an emerald carpet with gold saf lines.',
    },
  },
  {
    id: 'dome',
    cameraPos: [0.3, 1.9, 4.8],
    lookAt: [0.3, 8.8, 2.6],
    durationSec: 7,
    caption: {
      bm: '3. Kubah Utama & Kaligrafi Siling',
      en: '3. Central Dome & Ceiling Calligraphy',
    },
    description: {
      bm: 'Kubah tinggi dengan ukiran kaligrafi keemasan dan pencahayaan lembut menyinari ruang ibadat dengan penuh ketenangan.',
      en: 'A soaring central dome adorned with golden calligraphy bathes the sanctuary in warm, serene light.',
    },
  },
  {
    id: 'mihrab',
    cameraPos: [0.4, 2.0, 4.2],
    lookAt: [0.4, 2.2, 10.4],
    durationSec: 8,
    caption: {
      bm: '4. Mihrab Kiblat — مسجد الخيرية',
      en: '4. The Qibla Mihrab — مسجد الخيرية',
    },
    description: {
      bm: 'Relung mihrab berukiran emas dan kaligrafi مسجد الخيرية menandakan arah kiblat serta tempat imam memimpin solat.',
      en: 'The gold-trimmed mihrab arch with مسجد الخيرية calligraphy marks the Qibla where the Imam leads prayer.',
    },
  },
  {
    id: 'courtyard',
    cameraPos: [4.2, 2.3, 6.2],
    lookAt: [-1.8, 2.1, -2.2],
    durationSec: 7,
    caption: {
      bm: '5. Sudut Doa & Penghayatan',
      en: '5. Contemplation & Doa Hotspots',
    },
    description: {
      bm: 'Ketik bintang emas di sekitar masjid untuk membaca doa harian, sejarah ringkas, dan adab di dalam masjid.',
      en: 'Tap the floating gold stars around the hall to read daily supplications, history, and mosque etiquette.',
    },
  },
];

export interface HotspotDef {
  id: string;
  position: [number, number, number];
  category: Record<Language, string>;
  title: Record<Language, string>;
  summary: Record<Language, string>;
  doaArabic?: string;
  doaTranslit?: string;
  doaMeaning?: Record<Language, string>;
}

/** Clickable gold-star hotspots around the hall — edit positions and BM/EN cards here */
export const HOTSPOTS: HotspotDef[] = [
  {
    id: 'hs-door',
    position: [0, 2.0, 9.2],
    category: { bm: 'Adab Masuk', en: 'Entering the Mosque' },
    title: { bm: 'Doa Masuk Masjid', en: 'Supplication Upon Entering' },
    summary: {
      bm: 'Melangkah masuk dengan kaki kanan dalam keadaan tenang sambil membaca doa memohon pintu rahmat Allah.',
      en: 'Step in with the right foot calmly while reciting the supplication asking for the gates of mercy.',
    },
    doaArabic: 'اللَّهُمَّ افْتَحْ لِي أَبْوَابَ رَحْمَتِكَ',
    doaTranslit: 'Allahummaftah li abwaba rahmatik.',
    doaMeaning: {
      bm: '“Ya Allah, bukakanlah untukku pintu-pintu rahmat-Mu.”',
      en: '“O Allah, open for me the gates of Your mercy.”',
    },
  },
  {
    id: 'hs-mihrab',
    position: [0, 2.2, -9.1],
    category: { bm: 'Arah Kiblat', en: 'Qibla Direction' },
    title: { bm: 'Mihrab Masjid Al-Khairiyyah', en: 'Mihrab of Masjid Al-Khairiyyah' },
    summary: {
      bm: 'Relung mihrab menjadi penanda arah kiblat ke Kaabah serta tumpuan imam memimpin solat berjemaah.',
      en: 'The recessed mihrab marks the Qibla direction toward the Kaaba and anchors congregational prayer.',
    },
    doaArabic: 'رَبَّنَا تَقَبَّلْ مِنَّا ۖ إِنَّكَ أَنْتَ السَّمِيعُ الْعَلِيمُ',
    doaTranslit: 'Rabbana taqabbal minna, innaka Antas-Sami‘ul-‘Alim.',
    doaMeaning: {
      bm: '“Wahai Tuhan kami, terimalah amal daripada kami; Engkaulah Yang Maha Mendengar lagi Maha Mengetahui.”',
      en: '“Our Lord, accept this from us; indeed You are the All-Hearing, the All-Knowing.”',
    },
  },
  {
    id: 'hs-dome',
    position: [0, 2.25, 0],
    category: { bm: 'Seni Bina', en: 'Architecture' },
    title: { bm: 'Kubah & Cahaya', en: 'Central Dome & Light' },
    summary: {
      bm: 'Kubah berhias geometri Islam melambangkan keluasan langit dan keharmonian akustik di seluruh dewan solat.',
      en: 'The central dome reflects heavenly serenity and carries natural resonance gently across the prayer hall.',
    },
    doaArabic: 'اللَّهُ نُورُ السَّمَاوَاتِ وَالْأَرْضِ',
    doaTranslit: 'Allahu nurus-samawati wal-ard.',
    doaMeaning: {
      bm: '“Allah adalah Cahaya langit dan bumi.” (Surah An-Nur, 24:35)',
      en: '“Allah is the Light of the heavens and the earth.” (Surah An-Nur, 24:35)',
    },
  },
  {
    id: 'hs-tiles',
    position: [-5.6, 1.9, -0.4],
    category: { bm: 'Sejarah & Doa', en: 'History & Doa' },
    title: { bm: 'Masjid 1000 Doa', en: 'Masjid 1000 Doa' },
    summary: {
      bm: 'Dinding berjubin corak bintang lapan bucu mencerminkan seni warisan Islam yang mengajak hati mengingati Pencipta.',
      en: 'Eight-pointed geometric tiled walls echo timeless Islamic craftsmanship, inviting quiet remembrance and prayer.',
    },
    doaArabic: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ',
    doaTranslit: 'Rabbana atina fid-dunya hasanatan wa fil-akhirati hasanatan wa qina ‘adhaban-nar.',
    doaMeaning: {
      bm: '“Wahai Tuhan kami, kurniakanlah kebaikan di dunia dan di akhirat, serta peliharalah kami daripada azab neraka.”',
      en: '“Our Lord, grant us good in this world and good in the Hereafter, and protect us from the Fire.”',
    },
  },
  {
    id: 'hs-exit',
    position: [5.4, 1.9, 3.6],
    category: { bm: 'Adab Keluar', en: 'Leaving the Mosque' },
    title: { bm: 'Doa Keluar Masjid', en: 'Supplication Upon Leaving' },
    summary: {
      bm: 'Apabila melangkah keluar menuju ke halaman, dahulukan kaki kiri sambil memohon limpah kurnia Allah.',
      en: 'When stepping back out to the courtyard, lead with the left foot while asking for Allah’s bounty.',
    },
    doaArabic: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ مِنْ فَضْلِكَ',
    doaTranslit: 'Allahumma inni as’aluka min fadlik.',
    doaMeaning: {
      bm: '“Ya Allah, sesungguhnya aku memohon kepada-Mu daripada limpah kurnia-Mu.”',
      en: '“O Allah, indeed I ask You from Your bounty.”',
    },
  },
];

export const TRANSLATIONS: Record<Language, Record<string, string>> = {
  bm: {
    welcomeSubtitle: 'Selamat datang ke ruang ziarah 3D Masjid 1000 Doa. Pilih watak, sesuaikan pakaian sopan, dan terokai dewan solat.',
    nameLabel: 'Nama Paparan',
    namePlaceholder: 'Masukkan nama anda',
    characterLabel: 'Watak',
    boy: 'Lelaki (Boy)',
    girl: 'Wanita (Girl)',
    skinLabel: 'Warna Kulit',
    outfitLabel: 'Pakaian Sopan',
    headwearLabel: 'Penutup Kepala / Tudung',
    colorLabel: 'Warna Pakaian',
    footwearLabel: 'Dalam Dewan',
    barefoot: 'Berkaki Ayam',
    socks: 'Berstoking',
    randomise: 'Rawak',
    save: 'Simpan',
    enterButton: 'Masuk ke Masjid',
    saveReturn: 'Simpan & Kembali',
    loadingScene: 'Menyediakan dunia 3D masjid...',
    loadingTextures: 'Menyediakan jubin & permaidani...',
    loadingHall: 'Membina dewan solat & kubah...',
    loadingReady: 'Sedia dimasuki',
    customFiles: 'Muat Naik Fail GLB (Masjid / boy.glb / girl.glb)',
    uploadBoy: 'Muat Naik boy.glb',
    uploadGirl: 'Muat Naik girl.glb',
    uploadMosque: 'Muat Naik Masjid .GLB',
    girlDerivedNote: 'Menggunakan gaya boy.glb sebagai asas wanita',
    useDefault: 'Asal',
    glbError: 'Fail GLB masjid tidak dapat dibaca.',
    avatarError: 'Fail GLB watak tidak dapat dibaca.',
    tour: 'Jelajah',
    tourTitle: 'Jelajah Berpandu',
    tourPlay: 'Main',
    tourPause: 'Jeda',
    tourPrev: 'Sebelum',
    tourNext: 'Seterusnya',
    tourExit: 'Tamat',
    help: 'Bantuan',
    helpTitle: 'Panduan Kawalan',
    helpDesktopMove: 'WASD / Kekunci Anak Panah — Berjalan (tahan Shift untuk berlari)',
    helpLook: 'Seret Skrin — Pusing pandangan kamera',
    helpMobileMove: 'Kayu Ria (kiri bawah) — Bergerak pada telefon',
    helpHotspot: 'Ketik Bintang Emas — Buka kad info & doa',
    helpShoes: 'Kasut ditanggalkan secara automatik di rak pintu masuk apabila masuk ke dewan.',
    pcHint: 'WASD untuk gerak · Shift untuk lari · seret untuk lihat',
    about: 'Tentang',
    aboutTitle: 'Tentang Masjid 1000 Doa',
    aboutBody:
      'Masjid 1000 Doa (مسجد الخيرية) ialah pengalaman masjid 3D pemain tunggal interaktif yang dibina dengan Three.js. Terokai dewan solat, nikmati jelajah berpandu, dan baca kad doa di sekitar ruang ibadat.',
    creditLabel: 'Kredit Watak 3D',
    creditText: "Boy character: 'boy sherry arian' by sherry_arian, CC BY 4.0, via Sketchfab.",
    editAvatar: 'Ubah Watak',
    close: 'Tutup',
    moreEmotes: 'Lagi',
    viewFirst: 'Pandangan 1P',
    viewThird: 'Pandangan 3P',
    view360: '360°',
    photoSnap: 'Simpan Foto',
    fullscreen: 'Skrin Penuh',
    fullscreenFallback: 'Skrin penuh tidak disokong dalam paparan ini.',
    dragHint: 'Seret untuk pusing pratonton',
    rotateOn: 'Putaran: Hidup',
    rotateOff: 'Putaran: Henti',
    minimapTitle: 'Peta Dewan',
    qiblaLabel: 'KIBLAT',
    outdoorsBadge: 'Di Luar (Berkasut)',
    indoorsBadge: 'Dalam Dewan',
    interiorModeLabel: 'Dalaman Masjid',
    interiorSplat: '3D Scan (PLY)',
    interiorProcedural: 'Dewan Asal',
    alignSplat: 'Laras Model 3D',
    loadingSplat: 'Memuatkan model 3D dalaman...',
    splatError: 'Model 3D PLY gagal dimuatkan (guna dewan asal).',
  },
  en: {
    welcomeSubtitle: 'Welcome to Masjid 1000 Doa, an interactive 3D sanctuary. Choose your character, customise modest attire, and explore the prayer hall.',
    nameLabel: 'Display Name',
    namePlaceholder: 'Enter your name',
    characterLabel: 'Character',
    boy: 'Boy',
    girl: 'Girl',
    skinLabel: 'Skin Tone',
    outfitLabel: 'Modest Outfit',
    headwearLabel: 'Headwear / Veil',
    colorLabel: 'Outfit Colour',
    footwearLabel: 'Inside Hall',
    barefoot: 'Barefoot',
    socks: 'Socks',
    randomise: 'Randomise',
    save: 'Save',
    enterButton: 'Masuk ke Masjid',
    saveReturn: 'Save & Return',
    loadingScene: 'Preparing 3D mosque scene...',
    loadingTextures: 'Preparing tiles & prayer carpet...',
    loadingHall: 'Building prayer hall & dome...',
    loadingReady: 'Ready to enter',
    customFiles: 'Upload GLB Models (Mosque / boy.glb / girl.glb)',
    uploadBoy: 'Upload boy.glb',
    uploadGirl: 'Upload girl.glb',
    uploadMosque: 'Upload Mosque .GLB',
    girlDerivedNote: 'Using boy.glb proportions & style as female base',
    useDefault: 'Reset',
    glbError: 'Could not load mosque GLB file.',
    avatarError: 'Could not load character GLB file.',
    tour: 'Tour',
    tourTitle: 'Guided Tour',
    tourPlay: 'Play',
    tourPause: 'Pause',
    tourPrev: 'Prev',
    tourNext: 'Next',
    tourExit: 'Exit',
    help: 'Help',
    helpTitle: 'Controls & Guide',
    helpDesktopMove: 'WASD / Arrow keys — Walk (hold Shift to run)',
    helpLook: 'Drag screen — Look around',
    helpMobileMove: 'On-screen joystick (bottom-left) — Move on phones',
    helpHotspot: 'Tap gold stars — Open info & doa cards',
    helpShoes: 'Footwear switches automatically at the entrance shoe rack when entering the hall.',
    pcHint: 'WASD to move · Shift to run · drag to look',
    about: 'About',
    aboutTitle: 'About Masjid 1000 Doa',
    aboutBody:
      'Masjid 1000 Doa (مسجد الخيرية) is an interactive single-player 3D mosque experience built with Three.js. Walk through the prayer hall, take the guided tour, and explore gold-star doa hotspots.',
    creditLabel: '3D Character Credit',
    creditText: "Boy character: 'boy sherry arian' by sherry_arian, CC BY 4.0, via Sketchfab.",
    editAvatar: 'Edit Character',
    close: 'Close',
    moreEmotes: 'More',
    viewFirst: 'First Person',
    viewThird: 'Third Person',
    view360: '360°',
    photoSnap: 'Save Photo',
    fullscreen: 'Fullscreen',
    fullscreenFallback: 'Fullscreen is restricted in this view.',
    dragHint: 'Drag to rotate preview',
    rotateOn: 'Auto-rotate: On',
    rotateOff: 'Auto-rotate: Off',
    minimapTitle: 'Hall Map',
    qiblaLabel: 'QIBLA',
    outdoorsBadge: 'Courtyard (Sandals)',
    indoorsBadge: 'Prayer Hall',
    interiorModeLabel: 'Mosque Interior',
    interiorSplat: '3D Scan (PLY)',
    interiorProcedural: 'Procedural Hall',
    alignSplat: 'Align 3D Model',
    loadingSplat: 'Loading 3D interior scan...',
    splatError: 'Failed to load 3D PLY scan (using procedural hall).',
  },
};
