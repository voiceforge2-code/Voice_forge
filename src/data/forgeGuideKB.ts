import Fuse from 'fuse.js';
import type {AppTab} from '../components/Header';
import {getAiEngineHttpBaseUrl} from '../services/aiEngineWs';
import type {WorkspaceMode} from '../utils/gateAndStorage';

export interface ForgeGuideTourStep {
  selector: string;
  fallbackSelector?: string;
  title: string;
  description: string;
  side?: 'top' | 'right' | 'bottom' | 'left';
}

export interface ForgeGuideArticle {
  id: string;
  title: string;
  keywords: string[];
  answer: string;
  localizedAnswers?: Record<string, string>;
  steps: string[];
  routeTab?: AppTab;
  requireWorkspaceMode?: WorkspaceMode;
  tourSteps: ForgeGuideTourStep[];
}

export const FORGE_GUIDE_ARTICLES: ForgeGuideArticle[] = [
  {
    id: 'upload-video',
    title: 'Upload a Video Clip',
    keywords: [
      'upload video',
      'add video',
      'import video',
      'load clip',
      'mp4',
      'webm',
      'mov',
      'video upload kaise kare',
      'वीडियो अपलोड',
      'subir video',
      'importer vidéo',
      '動画',
    ],
    answer:
      'Open the Video Editor and click "+ Upload Video" right inside the preview stage (or the top Upload button) to pick an MP4, WebM, or MOV file. Your clip loads straight into the preview and timeline.',
    localizedAnswers: {
      hi: 'वीडियो एडिटर खोलें और प्रीव्यू बॉक्स के अंदर "+ Upload Video" बटन पर क्लिक करके MP4, WebM या MOV फ़ाइल चुनें। क्लिप तुरंत प्रीव्यू और टाइमलाइन में लोड हो जाएगी।',
      'hi-en': 'Video Editor kholo aur preview box ke andar "+ Upload Video" button dabao. MP4, WebM ya MOV file select karte hi video seedha preview aur timeline me load ho jayega.',
    },
    steps: [
      'Open the Video Editor tab from the top navigation.',
      'Click "+ Upload Video" inside the empty preview area (or the top amber Upload button).',
      'Pick an MP4, WebM, or MOV clip to load it into the timeline immediately.',
    ],
    routeTab: 'video_editor',
    tourSteps: [
      {
        selector: '[data-guide="upload-video-btn"]',
        fallbackSelector: '[data-guide="upload-video-btn-top"]',
        title: 'Step 1 of 2 · Upload Video',
        description: 'Tap here to pick an MP4, WebM, or MOV video directly into the preview player and timeline.',
        side: 'bottom',
      },
      {
        selector: '[data-guide="saved-videos-tab"]',
        fallbackSelector: '[data-guide="saved-videos-btn"]',
        title: 'Step 2 of 2 · Save & Reopen Anytime',
        description: 'Save your edit here so you can reopen it later in one click from Saved Videos.',
        side: 'top',
      },
    ],
  },
  {
    id: 'saved-videos',
    title: 'Load Saved Videos & Projects',
    keywords: [
      'saved video',
      'saved videos',
      'load project',
      'saved timeline',
      'reopen edit',
      'previous project',
      'saved video kaise khole',
      'सेव्ड वीडियो',
    ],
    answer:
      'Click the "Saved Videos" button under the preview (or the Projects tab below the timeline) and press "Load" on any saved clip. If a local preview ever expired, click "+ Upload Video" to re-attach the clip without losing your cuts.',
    localizedAnswers: {
      hi: 'प्रीव्यू के नीचे "Saved Videos" बटन (या टाइमलाइन के नीचे Projects टैब) खोलें और किसी भी प्रोजेक्ट पर "Load" दबाएँ।',
      'hi-en': 'Preview ke niche "Saved Videos" button ya Projects tab kholo aur kisi bhi saved clip par "Load" dabao. Video aur uski timeline immediately restore ho jayegi.',
    },
    steps: [
      'Click "Saved Videos" in the preview panel or open the Projects tab.',
      'Find your saved video card and press "Load".',
      'Your video, cuts, captions, and audio mix restore straight into the preview player.',
    ],
    routeTab: 'video_editor',
    tourSteps: [
      {
        selector: '[data-guide="saved-videos-btn"]',
        fallbackSelector: '[data-guide="saved-videos-tab"]',
        title: 'Step 1 of 1 · Saved Videos',
        description: 'Tap here to browse and reload all your saved video timelines and cached clips.',
        side: 'bottom',
      },
    ],
  },
  {
    id: 'dub-video',
    title: 'Dub a Video & Use Teleprompter',
    keywords: [
      'dub',
      'dubbing',
      'dub a video',
      'teleprompter',
      'karaoke cue',
      'record voice',
      'voiceover',
      'video dub kaise kare',
      'डबिंग',
      'वीडियो डब',
      'doblar video',
      'doubler',
      'アフレコ',
    ],
    answer:
      'Both Practice Mode and Studio Mode include full dubbing! Open Dubbing Studio (or Video Editor), attach your clip, then use the synced Teleprompter with its 3-2-1 lead-in, Auto Audio Ducking, and Punch-In Retake to record cleanly.',
    localizedAnswers: {
      hi: 'प्रैक्टिस और स्टूडियो दोनों मोड में डबिंग उपलब्ध है। डबिंग स्टूडियो खोलें और 3-2-1 काउंटडाउन टेलीप्रॉम्प्टर, ऑटो ऑडियो डकिंग और पंच-इन रिटेक के साथ रिकॉर्ड करें।',
      'hi-en': 'Practice aur Studio dono mode me full dubbing hai! Dubbing Studio kholo, apna video attach karo, aur synced Teleprompter (3-2-1 countdown), Auto Ducking aur Punch-In Retake ke saath record karo.',
    },
    steps: [
      'Switch to Studio Mode (or stay in Practice Mode) and open Dubbing Studio.',
      'Follow the synced Teleprompter cue lines with the 3-2-1 lead-in indicator.',
      'Enable Auto Audio Ducking so background music lowers automatically while you speak.',
      'Use Punch-In Retake to re-record any single line without losing your other takes.',
    ],
    routeTab: 'studio',
    requireWorkspaceMode: 'pro',
    tourSteps: [
      {
        selector: '[data-guide="nav-studio"]',
        fallbackSelector: '[data-guide="studio-mode-tab"]',
        title: 'Step 1 of 2 · Open Dubbing Studio',
        description: 'This is your main dubbing booth with live scripts, teleprompter cues, and recording.',
        side: 'bottom',
      },
      {
        selector: '[data-guide="dubbing-toolkit"]',
        fallbackSelector: '[data-guide="upload-video-btn-top"]',
        title: 'Step 2 of 2 · Teleprompter & Punch-In Retake',
        description: 'Use the 3-2-1 countdown cue, Auto Audio Ducking, A/B Original vs Dub toggle, and Punch-In Retake here.',
        side: 'top',
      },
    ],
  },
  {
    id: 'transitions-fx',
    title: 'Multi-Layer Transitions & FX Stack',
    keywords: [
      'transition',
      'transitions',
      'fx stack',
      'effects',
      'zoom',
      'glitch',
      'flash',
      'blur',
      'speed ramp',
      'shader',
      'transitions kaha hai',
      'ट्रांज़िशन',
      'transiciones',
      'トランジション',
    ],
    answer:
      'Open the "Pro FX Stack, Smart Cuts & Video AI" panel right above the Video Editor stage. You can layer multiple transitions (Zoom, Glitch, Flash, Blur, Speed-Ramp) with live preview and per-effect intensity sliders.',
    localizedAnswers: {
      hi: 'वीडियो एडिटर के ऊपर "Pro FX Stack, Smart Cuts & Video AI" पैनल खोलें। वहाँ आप Zoom, Glitch, Flash, Blur और Speed-Ramp एक साथ जोड़ सकते हैं।',
      'hi-en': 'Video Editor ke upar "Pro FX Stack, Smart Cuts & Video AI" panel kholo. Wahan Zoom, Glitch, Flash, Blur aur Speed-Ramp multiple layers me stack karke live preview dekh sakte ho.',
    },
    steps: [
      'Go to the Video Editor tab.',
      'Expand "Pro FX Stack, Smart Cuts & Video AI" above the preview stage.',
      'Pick an effect (Zoom, Glitch, Flash, Blur, Speed-Ramp) and press "Stack Effect".',
      'Adjust each layer intensity slider and preview the transition live.',
    ],
    routeTab: 'video_editor',
    tourSteps: [
      {
        selector: '[data-guide="fx-stack-panel"]',
        title: 'Step 1 of 1 · Pro FX Stack & Transitions',
        description: 'Expand this panel to stack Zoom, Glitch, Flash, Blur, and Speed-Ramp effects with real-time preview.',
        side: 'bottom',
      },
    ],
  },
  {
    id: 'remove-bgm',
    title: 'Remove BGM & Separate Vocals / Stems',
    keywords: [
      'remove bgm',
      'bgm',
      'vocal remover',
      'separate stems',
      'stem separation',
      'noise cancellation',
      'isolate voice',
      'background music',
      'bgm kaise hataye',
      'म्यूजिक हटाएँ',
      'quitar música',
      'BGM',
    ],
    answer:
      'Use the Vocal & BGM Stem Separator button inside the Video Editor or Voice Editor to split vocals from background music and clean out noise. You can mute original vocals and keep only the clean background track for dubbing.',
    localizedAnswers: {
      hi: 'वीडियो एडिटर या वॉइस एडिटर में स्टेम सेपरेटर बटन दबाकर आवाज़ और बैकग्राउंड म्यूजिक अलग करें। फिर ओरिजिनल आवाज़ म्यूट करके अपनी डबिंग जोड़ें।',
      'hi-en': 'Video Editor ya Voice Editor me Stem Separator button dabao. Yeh vocals aur BGM ko clean alag kar deta hai taaki tum sirf music rakh kar apni voice dub kar sako.',
    },
    steps: [
      'Load your video or audio clip in Video Editor or Voice Editor.',
      'Click the "Separate Stems" button highlighted on screen.',
      'Lower Original Vocals to 0% and keep Background Music at your desired volume.',
    ],
    routeTab: 'video_editor',
    tourSteps: [
      {
        selector: '[data-guide="ai-separate-btn"]',
        fallbackSelector: '[data-guide="fx-stack-panel"]',
        title: 'Step 1 of 1 · Separate Vocals & BGM',
        description: 'Tap here to split clean vocals from background music so you can mute original speech and keep BGM.',
        side: 'top',
      },
    ],
  },
  {
    id: 'smart-cuts',
    title: 'Smart Silence Cutter, Beat Sync & Auto-Reframe',
    keywords: [
      'silence cutter',
      'smart cut',
      'beat sync',
      'beat markers',
      'auto reframe',
      '9:16',
      '16:9',
      'shorts',
      'reels',
      'scene cuts',
      'silence cut kaise kare',
    ],
    answer:
      'Inside "Pro FX Stack, Smart Cuts & Video AI", you can detect silent gaps automatically, tap BPM to place Beat Markers, switch Auto-Reframe presets (16:9 → 9:16 for Reels/Shorts), and scan scene cuts.',
    steps: [
      'Open "Pro FX Stack, Smart Cuts & Video AI" inside Video Editor.',
      'Use Beat Markers (Tap Tempo) to align edits to music rhythm.',
      'Choose 9:16, 1:1, or 4:5 under Auto-Reframe to fit Shorts/Reels.',
      'Attach a clip inside Smart Video Intelligence to run Silence Cutter or Scene Cuts.',
    ],
    routeTab: 'video_editor',
    tourSteps: [
      {
        selector: '[data-guide="fx-stack-panel"]',
        title: 'Step 1 of 1 · Smart Cuts, Beat Sync & Auto-Reframe',
        description: 'Find the Smart Silence Cutter, BPM Beat Markers, 16:9 → 9:16 Auto-Reframe, and Scene Cuts inside this panel.',
        side: 'bottom',
      },
    ],
  },
  {
    id: 'export-video',
    title: 'Export Video (MP4 / WebM), WAV & SRT',
    keywords: [
      'export',
      'download',
      'render',
      'save mp4',
      'srt',
      'subtitles',
      'wav',
      'export kaise kare',
      'एक्सपोर्ट',
      'exportar',
      '書き出し',
    ],
    answer:
      'Once your clip and voiceover are ready in the Video Editor, click "Export Video (MP4 / WebM)" in the top toolbar. You can also export a master .WAV audio mix or .SRT subtitles right beside it.',
    localizedAnswers: {
      hi: 'वीडियो एडिटर में जब एडिट तैयार हो जाए, ऊपर "Export Video (MP4 / WebM)" बटन पर क्लिक करें। पास में ही .WAV और .SRT एक्सपोर्ट बटन भी हैं।',
      'hi-en': 'Video Editor ke top toolbar me "Export Video (MP4 / WebM)" button dabao. Saath me ".WAV" master audio aur ".SRT" subtitles ke buttons bhi wahi milenge.',
    },
    steps: [
      'Verify your video clip and dubbed voice track are loaded.',
      'Click "Export Video (MP4 / WebM)" in the top bar.',
      'Optionally export ".WAV" for studio audio or ".SRT" for subtitles.',
    ],
    routeTab: 'video_editor',
    tourSteps: [
      {
        selector: '[data-guide="export-btn"]',
        title: 'Step 1 of 1 · Export Final Video',
        description: 'Tap here to render and download your edited video with mixed dubbing, BGM, and captions.',
        side: 'bottom',
      },
    ],
  },
  {
    id: 'practice-vs-studio',
    title: 'Practice Mode vs Studio Mode',
    keywords: [
      'practice mode',
      'studio mode',
      'beginner mode',
      'switch mode',
      'difference',
      'mode change',
      'practice vs studio',
    ],
    answer:
      'Both Practice Mode and Studio Mode include the full power of Voice & Dub Forge. Practice Mode keeps the interface clean and guided with expandable toolbars, while Studio Mode opens the full multi-track workspace and advanced controls by default.',
    steps: [
      'Use the top header toggle to switch between Studio Mode and Practice Mode anytime.',
      'Practice Mode: clean guided workflow with expandable editing panels.',
      'Studio Mode: full timeline, FX stack, dubbing booth, and stem tools expanded.',
    ],
    tourSteps: [
      {
        selector: '[data-guide="practice-mode-tab"]',
        title: 'Step 1 of 2 · Practice Mode',
        description: 'Keep the UI clean and guided for fast recording, dubbing, and easy expandable tools.',
        side: 'bottom',
      },
      {
        selector: '[data-guide="studio-mode-tab"]',
        title: 'Step 2 of 2 · Studio Mode',
        description: 'Open the full multi-track workspace with transitions, stems, and dubbing tools visible by default.',
        side: 'bottom',
      },
    ],
  },
  {
    id: 'punch-in-retake',
    title: 'Punch-In Retake & Voice Polish',
    keywords: [
      'punch in',
      'retake',
      're-record',
      'one line',
      'voice polish',
      'auto ducking',
      'a/b toggle',
      'compare dub',
    ],
    answer:
      'With Punch-In Retake you can re-record any single dialogue line on the timeline without losing your other takes. Combine it with the instant A/B Original vs. Dub toggle and live Mic Voice Polish (gate, EQ, compressor).',
    steps: [
      'Open the Dubbing Toolkit inside Dubbing Studio.',
      'Select the single line you want to redo.',
      'Press Record for that line only—every other take stays safe.',
      'Use the A/B toggle to compare Original vs. your Dub.',
    ],
    routeTab: 'studio',
    requireWorkspaceMode: 'pro',
    tourSteps: [
      {
        selector: '[data-guide="dubbing-toolkit"]',
        title: 'Step 1 of 1 · Punch-In Retake & Mic Polish',
        description: 'Select any single line to re-record safely, toggle Auto Ducking, and compare Original vs Dub here.',
        side: 'top',
      },
    ],
  },
  {
    id: 'arena-multiplayer',
    title: 'Live Online Arena & Solo Sparring',
    keywords: [
      'arena',
      'multiplayer',
      'battle',
      '1v1',
      '2v2',
      '4v4',
      '8v8',
      'leaderboard',
      'vote',
      'sparring',
    ],
    answer:
      'Arena works in both Practice Mode and Studio Mode! Switch to "Live Online Arena" for cross-device 1v1–8v8 rooms, real uploaded takes, and live voting—or choose "Solo Sparring (Offline)" to practice against offline bots.',
    steps: [
      'Click the Arena tab in the top navigation bar.',
      'Choose "Live Online Arena" (sign in required to create/vote) or "Solo Sparring (Offline)".',
      'Record your performance or submit a saved studio take to score and compete.',
    ],
    routeTab: 'arena',
    tourSteps: [
      {
        selector: '[data-guide="nav-arena"]',
        title: 'Step 1 of 1 · Open Arena',
        description: 'Tap here to join live 1v1–8v8 voice battles or practice in Solo Sparring (Offline).',
        side: 'bottom',
      },
    ],
  },
  {
    id: 'voice-editor-clone',
    title: 'Voice Editor, Cleaning & Cloning',
    keywords: [
      'voice editor',
      'voice clone',
      'clone voice',
      'voice conversion',
      'pitch shift',
      'noise cleanup',
      'audio editor',
      'eq',
      'compressor',
    ],
    answer:
      'Switch to Studio Mode and open Voice Editor to trim takes, apply noise gate/EQ/compression, separate vocals from music, and tune pitch or formant. For advanced cloning & voice conversion, expand the Studio Pipeline inside Dubbing Studio.',
    steps: [
      'Enable Studio Mode in the top header.',
      'Open Voice Editor to sculpt EQ, pitch, dynamics, and clean stems.',
      'Or open Dubbing Studio to clone a voice from a clean 5–15s sample.',
    ],
    routeTab: 'voice_editor',
    requireWorkspaceMode: 'pro',
    tourSteps: [
      {
        selector: '[data-guide="nav-voice_editor"]',
        fallbackSelector: '[data-guide="studio-mode-tab"]',
        title: 'Step 1 of 1 · Voice Editor',
        description: 'Polish takes, tune pitch, apply studio EQ/compression, and split stems here.',
        side: 'bottom',
      },
    ],
  },
];

const guideFuse = new Fuse(FORGE_GUIDE_ARTICLES, {
  keys: [
    {name: 'title', weight: 0.4},
    {name: 'keywords', weight: 0.45},
    {name: 'answer', weight: 0.15},
  ],
  threshold: 0.46,
  ignoreLocation: true,
  includeScore: true,
});

export interface ForgeGuideSearchResult {
  article: ForgeGuideArticle | null;
  confidence: number; // 0..1 (1 = exact)
  related: ForgeGuideArticle[];
}

export function searchForgeGuide(query: string): ForgeGuideSearchResult {
  const clean = query.trim();
  if (!clean) {
    return {article: null, confidence: 0, related: FORGE_GUIDE_ARTICLES.slice(0, 4)};
  }
  const results = guideFuse.search(clean);
  if (results.length === 0) {
    return {article: null, confidence: 0, related: FORGE_GUIDE_ARTICLES.slice(0, 4)};
  }
  const best = results[0];
  const confidence = Math.max(0, Math.min(1, 1 - (best.score ?? 1)));
  const related = results.slice(1, 4).map((r) => r.item);
  return {
    article: confidence >= 0.35 ? best.item : null,
    confidence,
    related,
  };
}

export function getLocalizedArticleAnswer(article: ForgeGuideArticle, langCode: string): string {
  return article.localizedAnswers?.[langCode] || article.answer;
}

/**
 * Optional self-hosted backend fallback for complex open-ended questions.
 * Only attempts network call when VITE_API_URL is explicitly configured; fails silently offline.
 */
export async function askOptionalSelfHostedFallback(
  query: string,
  languageName: string,
): Promise<string | null> {
  const env = import.meta.env as Record<string, string | undefined>;
  const explicitApi = (env.VITE_API_URL || env.NEXT_PUBLIC_API_URL || '').trim();
  if (!explicitApi) return null;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(`${getAiEngineHttpBaseUrl()}/process-guide`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({question: query, language: languageName}),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {answer?: string};
    return data.answer?.trim() || null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}
