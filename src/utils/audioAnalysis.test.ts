import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DRILL_SCENES,
  SUPPORTED_LANGUAGES,
  VOICE_GENRES,
  ARCHETYPE_PRESETS,
  getLocalizedArchetypePresets,
  getLocalizedVoiceGenres,
  getLocalizedGenreById,
  type ProgressEntry,
} from '../data/voiceCatalog';
import {localizeDefaultSceneIfKnown} from '../data/offlineLocalizedScenes';
import {
  detectPitchAutocorrelation,
  computeRmsDb,
  computeStabilityScore,
  computeTrimSamples,
  encodeMp3FromChannels,
  encodeWavFromChannels,
  ensureWavAudioBase64,
  parsePcmSampleRate,
  buildFxChainSettings,
  extractWaveformPeaks,
  processPitchAndPaceChannel,
  applySmoothNoiseGate,
  cutSegmentWithCrossfade,
  applyBrickwallLimiter,
  separateVocalAndMusicStems,
  applyStemMixChannels,
  buildStemSeparatorSettings,
  clampAnalysisReport,
  getLanguageWpmRange,
  detectLipActivityWindows,
  computeOptimalLipAlignment,
  computeLipAlignmentReport,
  analyzeVocalPerformanceFrames,
  compareVocalTakesDiagnostics,
  applyFormantTiltChannel,
  applyRoboticRingModChannel,
  applyWetDryMixChannels,
  inspectAudioBufferAudibility,
  formatLocalizedStudioError,
  classifyMicExceptionToStudioError,
  summarizeActiveFxDiff,
  computeStudioTakeTelemetryFromChannel,
  sanitizeUserFacingStudioError,
  computeVoiceoverScheduleTiming,
  resolveVideoPreviewMixState,
  createNeutralFxChainSettings,
  computeLiveFxNodeTargets,
  inspectAndNormalizeMicStream,
  pickSupportedRecordingMimeType,
  computeMicInputMeterPercent,
  hasAudibleMicInputSignal,
  prepareAudioElementForPlayback,
} from './audioAnalysis';
import {
  clearDefaultAudioFx,
  clearDefaultVideoFx,
  deleteUserAudioPreset,
  deleteUserVideoPreset,
  loadDefaultAudioFx,
  loadDefaultMusicTrackId,
  loadDefaultVideoFx,
  loadUserAudioPresets,
  loadUserVideoPresets,
  parseImportedAudioPresets,
  parseImportedVideoPresets,
  sanitizeAudioFx,
  sanitizeVideoFx,
  saveDefaultAudioFx,
  saveDefaultMusicTrackId,
  saveDefaultVideoFx,
  saveUserAudioPreset,
  saveUserVideoPreset,
} from './userPresets';
import {
  IDB_NAME,
  calculateDailyStreak,
  clearStoredRecordingsFromIdb,
  computeProgressSummary,
  deleteStoredRecordingFromIdb,
  loadStoredRecordingsFromIdb,
  maskByokKey,
  resolveByokApiKey,
  sanitizeProgressEntry,
  saveStoredRecordingsToIdb,
  validateByokKeyFormat,
  saveVideoProjectToIdb,
  loadVideoProjectsFromIdb,
  deleteVideoProjectFromIdb,
  type StoredRecordingEntry,
  type StoredVideoProject,
  getStoredAiStudioConfig,
  saveAiProviderSlot,
  setActiveAiProvider,
  updateAiProviderPreferences,
  validateProviderConfigInput,
  loadActiveTakeId,
  saveActiveTakeId,
  resolveNextActiveTakeId,
  clearAllUserProgress,
} from './gateAndStorage';
import {getUiStrings} from './i18n';
import {
  validateEmailStrict,
  validatePasswordStrength,
  authenticateWithEmail,
  authenticateWithOAuth,
  requestPasswordReset,
  getAuthEnvConfig,
  isAuthProviderConfigured,
  mapProviderAuthError,
  mapSupabaseSession,
} from './auth';
import {isSupabaseConfigured, SUPABASE_ANON_KEY, SUPABASE_URL, supabase} from '../lib/supabase';
import {getLegalDocuments} from '../data/legalData';
import {
  TTS_MODEL_CANDIDATES,
  MissingByokKeyError,
  applyTranslatedLines,
  buildTranslationPrompt,
  buildTtsRequestPayload,
  formatReadableError,
  isMissingByokKeyError,
  isTransientError,
  parseModelJson,
  shouldFallbackToHydrogen,
  shouldTryNextTtsCandidate,
  buildLanguageVoiceGuidance,
  clampRecommendedFx,
  resetSharedProxyCache,
} from '../services/geminiClient';
import {
  buildTimedScriptLines,
  estimateSpeakingUnits,
  validateAndNormalizeDrillLines,
} from './scriptBuilder';
import {
  DEFAULT_PRIMARY_TEXT_MODEL,
  DEFAULT_PRIMARY_TTS_MODEL,
  DEFAULT_PRO_MODEL,
  clearModelDiscoveryCache,
  discoverModelsForKey,
  getMultimodalModelCandidates,
  getProModelCandidates,
  getTextModelCandidates,
  getTtsModelCandidates,
  isGemini4SeriesModel,
  isModelFallbackError,
  resolveModelsFromDiscovered,
  resolveProModel,
  resolveTextModel,
  resolveTtsCandidatesFromDiscovered,
  resolveTtsModel,
} from '../config/geminiModels';
import {
  AI_PROVIDERS,
  AI_PROVIDER_ORDER,
  describeProviderAcousticCapability,
  isAudioCapableModel,
  validateProviderApiKey,
  validateProviderBaseUrl,
} from '../config/aiProviders';
import {formatCalmVerificationError, formatProviderError} from '../services/aiProviderEngine';
import {
  ARENA_FORMAT_META,
  ARENA_REWARD_CLAIMS_ENABLED,
  buildArenaLeaderboard,
  castArenaVote,
  computeHybridTeamScore,
  createArenaRoom,
  createInitialArenaState,
  fillOpenSeatsWithSparringSquad,
  getRewardTierForRank,
  joinArenaRoomByCode,
  scoreUserTakeForArena,
  submitArenaRewardClaim,
  submitPlayerPerformance,
  swapPlayerTeam,
} from '../services/arenaService';
import {isEmptyStarterSlotItem} from '../data/musicLibrary';
import contactHandler from '../../api/contact';
import {
  ALLOWED_FONT_DISPLAY_NAMES,
  ALLOWED_FONT_IDS,
  PAGE_FONT_ORDERS,
  getCardTypography,
  getPageTypography,
} from './cosmicTypography';
import {
  BLACK_HOLE_SWAP_DELAY_MS,
  BLACK_HOLE_TRANSITION_MS,
  getRouteStageClass,
} from '../components/CosmicSpatialTransition';
import {getHomeKpiPhotos, getHomePortalPhotos} from './cosmicAssetRegistry';
import {
  dismissOnboardingGuidePermanently,
  loadWorkspaceMode,
  recordOnboardingVisit,
  saveWorkspaceMode,
} from './gateAndStorage';
import {
  COUNTRY_VOICE_MODELS,
  clearUserVoiceProfile,
  loadUserVoiceProfile,
  saveUserVoiceProfile,
} from '../data/countryVoiceModels';
import {SCENE_BEAT_PRESETS, suggestBeatPatternFromPrompt} from './beatMakerEngine';

test('catalog exposes 40+ global and Indian languages, 8 vocal genres, and 10+ archetype presets', () => {
  assert.ok(SUPPORTED_LANGUAGES.length >= 40, `Expected >=40 languages, got ${SUPPORTED_LANGUAGES.length}`);
  const names = new Set(SUPPORTED_LANGUAGES.map((l) => l.name));
  for (const required of ['Hindi', 'English', 'Japanese', 'Korean', 'Tamil', 'Telugu', 'Bengali', 'Marathi', 'Urdu']) {
    assert.ok(names.has(required), `Missing required language ${required}`);
  }
  assert.equal(VOICE_GENRES.length, 8);
  assert.ok(ARCHETYPE_PRESETS.length >= 10, `Expected >=10 presets, got ${ARCHETYPE_PRESETS.length}`);
});

test('pitch detector accurately identifies 110 Hz, 220 Hz, and rejects silence', () => {
  const sampleRate = 44100;
  const makeSine = (freq: number, amp = 0.5) => {
    const buf = new Float32Array(2048);
    for (let i = 0; i < buf.length; i++) {
      buf[i] = amp * Math.sin((2 * Math.PI * freq * i) / sampleRate);
    }
    return buf;
  };

  const p110 = detectPitchAutocorrelation(makeSine(110), sampleRate);
  assert.ok(p110 !== null && Math.abs(p110 - 110) < 3, `Expected ~110Hz, got ${p110}`);

  const p220 = detectPitchAutocorrelation(makeSine(220), sampleRate);
  assert.ok(p220 !== null && Math.abs(p220 - 220) < 4, `Expected ~220Hz, got ${p220}`);

  const silence = new Float32Array(2048);
  assert.equal(detectPitchAutocorrelation(silence, sampleRate), null);
});

test('RMS dB and stability scoring compute accurate studio metrics', () => {
  const silent = new Float32Array(512);
  assert.equal(computeRmsDb(silent), -60);

  const fullScale = new Float32Array(512).fill(0.5);
  const db = computeRmsDb(fullScale);
  assert.ok(db > -7 && db < -5.5, `Expected ~-6 dB, got ${db}`);

  assert.equal(computeStabilityScore([120, 120, 120, 120]), 100);
  const shaky = computeStabilityScore([90, 180, 95, 210, 85]);
  assert.ok(shaky < 50, `Expected low stability for shaky pitch, got ${shaky}`);
});

test('WAV and MP3 encoders output valid audio bytes and frame headers', () => {
  const sampleRate = 44100;
  const samples = new Float32Array(4410);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = 0.4 * Math.sin((2 * Math.PI * 220 * i) / sampleRate);
  }
  const wav = encodeWavFromChannels([samples], 48000);
  assert.equal(wav.length, 44 + 4410 * 2);
  const header = String.fromCharCode(wav[0], wav[1], wav[2], wav[3], wav[8], wav[9], wav[10], wav[11]);
  assert.equal(header, 'RIFFWAVE');

  const mp3 = encodeMp3FromChannels([samples], sampleRate, 128);
  assert.ok(mp3.length > 200, `Expected encoded MP3 bytes, got ${mp3.length}`);
  assert.equal(mp3[0], 0xff);
  assert.equal((mp3[1] & 0xe0) === 0xe0, true);
});

test('trim bounds, waveform peaks, and FX presets behave safely', () => {
  const trim = computeTrimSamples(10000, 0.25, 0.75, 100);
  assert.equal(trim.startSample, 2500);
  assert.equal(trim.endSample, 7500);

  const clamped = computeTrimSamples(1000, 0.99, 0.99, 100);
  assert.equal(clamped.endSample - clamped.startSample, 100);

  const peaks = extractWaveformPeaks(new Float32Array(400).fill(0.8), 32);
  assert.equal(peaks.length, 32);
  assert.ok(peaks[0] >= 0.79);

  const bassFx = buildFxChainSettings('trailer_sub_bass');
  assert.ok(bassFx.pitchSemitones < 0 && bassFx.eqBassDb > 0);
  assert.ok(bassFx.paceRate >= 0.5 && bassFx.paceRate <= 2.0);
});

test('new user starts at zero stats and dynamic streak + XP + averages compute from real takes', () => {
  const emptySummary = computeProgressSummary([], []);
  assert.deepEqual(emptySummary, {
    streakDays: 0,
    totalRecordings: 0,
    avgScore: 0,
    avgWpm: 0,
    totalXp: 0,
    xpLevel: 1,
    rankTitle: 'Studio Rookie',
  });

  const refDate = new Date(2026, 10, 18, 12, 0, 0); // 2026-11-18
  assert.equal(calculateDailyStreak(['2026-11-18', '2026-11-17', '2026-11-16'], refDate), 3);
  assert.equal(calculateDailyStreak(['2026-11-17', '2026-11-16'], refDate), 2);
  assert.equal(calculateDailyStreak(['2026-11-15', '2026-11-14'], refDate), 0);

  const entries: ProgressEntry[] = [
    {
      id: 'p1',
      dateLabel: 'Nov 17',
      dateKey: '2026-11-17',
      timestamp: new Date(2026, 10, 17, 10).getTime(),
      title: 'Take 1',
      genreName: 'Deep Bass / Movie Trailer Voice',
      language: 'English',
      score: 80,
      wpm: 110,
      pitchStability: 88,
    },
    {
      id: 'p2',
      dateLabel: 'Nov 18',
      dateKey: '2026-11-18',
      timestamp: new Date(2026, 10, 18, 10).getTime(),
      title: 'Take 2',
      genreName: 'Anime & Character Dubbing',
      language: 'Japanese',
      score: 90,
      wpm: 140,
      pitchStability: 92,
    },
  ];
  const recordings: StoredRecordingEntry[] = [
    {
      id: 'r1',
      title: 'Take 1',
      createdAt: '10:00 AM',
      timestamp: new Date(2026, 10, 17, 10).getTime(),
      dateKey: '2026-11-17',
      durationSec: 6.2,
      avgPitchHz: 95,
      pitchStability: 88,
      peakDb: -10,
      mimeType: 'audio/wav',
    },
    {
      id: 'r2',
      title: 'Take 2',
      createdAt: '10:05 AM',
      timestamp: new Date(2026, 10, 18, 10).getTime(),
      dateKey: '2026-11-18',
      durationSec: 5.4,
      avgPitchHz: 190,
      pitchStability: 92,
      peakDb: -8,
      mimeType: 'audio/wav',
    },
    {
      id: 'r3',
      title: 'Unanalyzed Take 3',
      createdAt: '10:10 AM',
      timestamp: new Date(2026, 10, 18, 10).getTime(),
      dateKey: '2026-11-18',
      durationSec: 4.1,
      avgPitchHz: 120,
      pitchStability: 85,
      peakDb: -11,
      mimeType: 'audio/wav',
    },
  ];

  const active = computeProgressSummary(entries, recordings, refDate, 40);
  // 3 recordings * 25 (75) + analysis [50+40, 50+45] (185) + 2 streak * 15 (30) + bonus 40 = 330 XP -> Level 2
  assert.deepEqual(active, {
    streakDays: 2,
    totalRecordings: 3,
    avgScore: 85,
    avgWpm: 125,
    totalXp: 330,
    xpLevel: 2,
    rankTitle: 'Booth Contender',
  });
});

test('BYOK key resolution, validation, masking, transient retry detection, fallback, and safe JSON parsing behave reliably', () => {
  assert.equal(resolveByokApiKey('  user-explicit-key  ', 'stored-key'), 'user-explicit-key');
  assert.equal(resolveByokApiKey('', '  user-stored-key  '), 'user-stored-key');
  assert.equal(resolveByokApiKey('', '   '), '');

  assert.equal(maskByokKey('AIzaSyDemo1234567890abcdWXYZ'), 'AIza••••WXYZ');
  assert.equal(maskByokKey(''), '');

  assert.equal(validateByokKeyFormat('').valid, false);
  assert.equal(validateByokKeyFormat('AIza short').valid, false);
  assert.equal(validateByokKeyFormat('sk-not-a-gemini-key-1234567890').valid, false);
  assert.equal(validateByokKeyFormat('AIzaSyTooShort').valid, false);
  assert.equal(validateByokKeyFormat('AIzaSyDemo1234567890abcdWXYZ').valid, true);

  const missingErr = new MissingByokKeyError();
  assert.equal(isMissingByokKeyError(missingErr), true);
  assert.equal(isTransientError(missingErr), false);

  assert.equal(shouldFallbackToHydrogen(new Error('404 model not found')), true);
  assert.equal(shouldFallbackToHydrogen(new Error('503 high demand unavailable')), true);
  assert.equal(shouldFallbackToHydrogen(new Error('400 API_KEY_INVALID')), false);

  assert.equal(isTransientError(new Error('503 Service Unavailable')), true);
  assert.equal(isTransientError(new Error('Failed to fetch')), true);
  assert.equal(isTransientError(new Error('400 API_KEY_INVALID')), false);
  assert.equal(isTransientError(new Error('PERMISSION_DENIED')), false);

  assert.equal(
    formatReadableError(
      new Error('{"error":{"message":"Quota exceeded for model"}}'),
      'Fallback error',
    ),
    'Gemini rate limit reached on your BYOK key. Wait a few seconds and retry, or check your quota in Google AI Studio.',
  );
  assert.equal(formatReadableError(new Error('Network timeout'), 'Fallback error'), 'Network timeout');

  const fenced = parseModelJson<{title: string}>('```json\n{"title":"Trailer Take"}\n```', 'drill');
  assert.equal(fenced.title, 'Trailer Take');

  assert.throws(
    () => parseModelJson('The page cannot be found', 'drill'),
    /unreadable drill payload/i,
  );
  assert.throws(
    () => parseModelJson('', 'drill'),
    /empty response/i,
  );
});

test('centralized Gemini model resolver supports discovery, task ranking, per-key caching, env overrides, and deprecated fallbacks', async () => {
  assert.equal(DEFAULT_PRIMARY_TEXT_MODEL, 'gemini-3.5-flash-lite');
  assert.equal(resolveTextModel(), 'gemini-3.5-flash-lite');
  assert.equal(resolveProModel(), DEFAULT_PRO_MODEL);
  assert.equal(resolveTtsModel(), DEFAULT_PRIMARY_TTS_MODEL);

  const textCandidates = getTextModelCandidates();
  assert.equal(textCandidates[0], 'gemini-3.5-flash-lite');
  assert.equal(textCandidates.includes('gemini-2.5-flash-lite'), false);
  assert.ok(textCandidates.length >= 4);

  const mmCandidates = getMultimodalModelCandidates();
  assert.equal(mmCandidates[0], 'gemini-3.5-flash-lite');
  assert.ok(mmCandidates.includes('gemini-2.5-flash'));

  const overridden = getTextModelCandidates(undefined, {
    VITE_GEMINI_TEXT_MODEL: 'models/gemini-3.1-flash-lite',
    VITE_GEMINI_PRO_MODEL: 'gemini-4-carbon',
    VITE_GEMINI_TTS_MODEL: 'gemini-3.8-flash-tts',
  });
  assert.equal(overridden[0], 'gemini-3.1-flash-lite');
  assert.ok(overridden.includes('gemini-3.5-flash-lite'));
  assert.equal(
    resolveProModel(undefined, {VITE_GEMINI_PRO_MODEL: 'gemini-4-carbon'}),
    'gemini-4-carbon',
  );
  assert.equal(
    getProModelCandidates(undefined, {VITE_GEMINI_PRO_MODEL: 'gemini-4-carbon'})[0],
    'gemini-4-carbon',
  );
  assert.equal(
    getTtsModelCandidates(undefined, {VITE_GEMINI_TTS_MODEL: 'gemini-3.8-flash-tts'})[0].model,
    'gemini-3.8-flash-tts',
  );

  // Dynamic model discovery filtering & ranking for an arbitrary BYOK user's AI Studio key
  clearModelDiscoveryCache();
  let fetchCount = 0;
  const mockModels = [
    {id: 'models/gemini-1.5-flash', supportedActions: ['generateContent']}, // legacy deprecated -> excluded
    {id: 'models/text-embedding-004', supportedActions: ['embedContent']}, // non-generative -> excluded
    {id: 'models/gemini-2.5-flash-preview-tts', supportedActions: ['generateContent']}, // TTS only -> excluded from text
    {id: 'models/gemini-3-flash-preview', supportedActions: ['generateContent']},
    {id: 'models/gemini-2.5-flash', supportedActions: ['generateContent']},
  ];
  const firstDiscovery = await discoverModelsForKey('AIzaSyFakeKeyA12345678901234', async () => {
    fetchCount += 1;
    return mockModels;
  });
  const secondDiscovery = await discoverModelsForKey('AIzaSyFakeKeyA12345678901234', async () => {
    fetchCount += 1;
    return mockModels;
  });
  assert.equal(fetchCount, 1, 'Expected per-key model discovery cache hit');
  assert.equal(firstDiscovery.length, secondDiscovery.length);

  const rankedText = resolveModelsFromDiscovered(firstDiscovery, 'text');
  assert.equal(rankedText[0], 'gemini-3-flash-preview');
  assert.equal(rankedText[1], 'gemini-2.5-flash');
  assert.equal(rankedText.includes('gemini-1.5-flash'), false);
  assert.equal(rankedText.includes('gemini-2.5-flash-preview-tts'), false);

  const rankedMultimodal = resolveModelsFromDiscovered(firstDiscovery, 'multimodal');
  assert.equal(rankedMultimodal[0], 'gemini-2.5-flash');
  assert.equal(rankedMultimodal[1], 'gemini-3-flash-preview');

  const rankedTts = resolveTtsCandidatesFromDiscovered(firstDiscovery);
  assert.equal(rankedTts[0].model, 'gemini-2.5-flash-preview-tts');

  assert.equal(isGemini4SeriesModel('gemini-4-hydrogen'), true);
  assert.equal(isGemini4SeriesModel('gemini-4-neon'), true);
  assert.equal(isGemini4SeriesModel('gemini-3.5-flash-lite'), false);

  assert.equal(
    isModelFallbackError(new Error('models/gemini-2.5-flash-lite is no longer available')),
    true,
  );
  assert.equal(isModelFallbackError(new Error('400 API_KEY_INVALID')), false);
});

test('custom script builder parses speaker cues and paragraph text cleanly', () => {
  const parsed = buildTimedScriptLines(
    'HERO: Stand your ground!\nVILLAIN: Too late, the gate is already falling.',
    140,
    'NARRATOR',
  );
  assert.equal(parsed.lines.length, 2);
  assert.equal(parsed.lines[0].speaker, 'HERO');
  assert.equal(parsed.lines[0].text, 'Stand your ground!');
  assert.equal(parsed.lines[1].speaker, 'VILLAIN');
  assert.ok(parsed.lines[1].startSec > parsed.lines[0].endSec);
  assert.ok(parsed.totalDurationSec >= 5);

  const empty = buildTimedScriptLines('   ', 130);
  assert.equal(empty.lines.length, 0);
});

test('Gemini TTS payload omits speechMetadata, handles field errors cleanly, and normalizes PCM to WAV', () => {
  const withSpeechConfig = buildTtsRequestPayload(
    {text: 'Hold the gate.', styleCue: 'Deep Trailer Bass', voiceName: 'Charon'},
    TTS_MODEL_CANDIDATES[0],
  );
  const part = withSpeechConfig.contents[0].parts[0] as Record<string, unknown>;
  assert.equal('speechMetadata' in part, false);
  assert.equal(typeof part.text, 'string');
  assert.ok((part.text as string).includes('Hold the gate.'));
  assert.deepEqual(withSpeechConfig.config.responseModalities, ['AUDIO']);
  assert.ok(withSpeechConfig.config.speechConfig);

  const withoutSpeechConfig = buildTtsRequestPayload(
    {text: 'Hold the gate.', styleCue: 'Deep Trailer Bass', voiceName: 'Charon'},
    {model: 'gemini-2.5-flash', includeSpeechConfig: false},
  );
  assert.equal('speechConfig' in withoutSpeechConfig.config, false);

  const exactApiError =
    "Invalid JSON payload received. Unknown name 'speechMetadata' at 'contents[0].parts[0]': Cannot find field. Unknown name 'speechConfig' at 'generation_config': Cannot find field.";
  assert.equal(shouldTryNextTtsCandidate(new Error(exactApiError)), true);
  assert.equal(shouldTryNextTtsCandidate(new Error('400 API_KEY_INVALID')), false);
  assert.equal(
    formatReadableError(new Error(exactApiError), 'Fallback'),
    'Gemini native audio output is not enabled on this API key or endpoint.',
  );

  // Headerless 16-bit PCM base64 -> wrapped with valid 44-byte RIFF/WAVE header
  assert.equal(parsePcmSampleRate('audio/pcm;rate=24000'), 24000);
  const pcmBytes = new Uint8Array([0x01, 0x02, 0x03, 0x04]);
  const pcmB64 = btoa(String.fromCharCode(...pcmBytes));
  const normalizedPcm = ensureWavAudioBase64(pcmB64, 'audio/pcm;rate=24000');
  assert.equal(normalizedPcm.mimeType, 'audio/wav');
  const decodedStr = atob(normalizedPcm.audioBase64);
  assert.equal(decodedStr.slice(0, 4), 'RIFF');
  assert.equal(decodedStr.slice(8, 12), 'WAVE');
  assert.equal(decodedStr.length, 44 + 4);

  // Existing WAV payload remains unchanged
  const existingWav = encodeWavFromChannels([new Float32Array([0.1, -0.1])], 24000);
  const existingWavB64 = btoa(String.fromCharCode(...existingWav));
  const unchanged = ensureWavAudioBase64(existingWavB64, 'audio/wav');
  assert.equal(unchanged.audioBase64, existingWavB64);
  assert.equal(unchanged.mimeType, 'audio/wav');
});

test('OLA Pitch/Pace processor decouples pitch shift duration from playback pace accurately', () => {
  const sampleRate = 24000;
  const input = new Float32Array(sampleRate); // 1.0 sec 220Hz sine
  for (let i = 0; i < input.length; i++) {
    input[i] = 0.5 * Math.sin((2 * Math.PI * 220 * i) / sampleRate);
  }

  // +5 semitones at 1.0x pace must keep duration ~1.0s
  const pitchedOnly = processPitchAndPaceChannel(input, 5, 1.0, sampleRate);
  assert.ok(
    Math.abs(pitchedOnly.length - input.length) <= sampleRate * 0.03,
    `Expected +5st pitch shift to preserve duration (~${input.length}), got ${pitchedOnly.length}`,
  );
  // Check pitch shifted up close to 220 * 2^(5/12) ≈ 293.7Hz in stable middle window
  const midSlice = pitchedOnly.subarray(Math.floor(pitchedOnly.length * 0.25), Math.floor(pitchedOnly.length * 0.25) + 2048);
  const detectedUp = detectPitchAutocorrelation(midSlice, sampleRate);
  assert.ok(detectedUp !== null && Math.abs(detectedUp - 293.7) < 18, `Expected ~294Hz, got ${detectedUp}`);

  // 0.5x pace must double duration while keeping ~220Hz pitch
  const halfSpeed = processPitchAndPaceChannel(input, 0, 0.5, sampleRate);
  assert.ok(
    Math.abs(halfSpeed.length - input.length * 2) <= sampleRate * 0.05,
    `Expected ~2.0x duration at 0.5x pace, got ${halfSpeed.length}`,
  );
  const slowMid = halfSpeed.subarray(Math.floor(halfSpeed.length * 0.25), Math.floor(halfSpeed.length * 0.25) + 2048);
  const detectedSlowPitch = detectPitchAutocorrelation(slowMid, sampleRate);
  assert.ok(detectedSlowPitch !== null && Math.abs(detectedSlowPitch - 220) < 12, `Expected preserved ~220Hz at 0.5x pace, got ${detectedSlowPitch}`);

  // 1.5x pace must scale duration to ~0.667x
  const fastSpeed = processPitchAndPaceChannel(input, 0, 1.5, sampleRate);
  assert.ok(
    Math.abs(fastSpeed.length - Math.round(input.length / 1.5)) <= sampleRate * 0.05,
    `Expected ~0.667x duration at 1.5x pace, got ${fastSpeed.length}`,
  );
});

test('Smooth Noise Gate, Crossfade Cut, and -1.5 dB Brickwall Limiter enforce clean studio tolerances', () => {
  const sampleRate = 24000;
  const noisyBuf = new Float32Array(sampleRate); // 0..0.5s loud 0.5 sine, 0.5..1.0s quiet 0.005 hiss
  for (let i = 0; i < noisyBuf.length; i++) {
    noisyBuf[i] = i < sampleRate / 2 ? 0.5 * Math.sin((2 * Math.PI * 180 * i) / sampleRate) : 0.005 * Math.sin(i);
  }
  const gated = applySmoothNoiseGate(noisyBuf, -32, sampleRate);
  // Active first half remains ~0.5
  let loudPeak = 0;
  for (let i = 2000; i < sampleRate / 2 - 500; i++) {
    loudPeak = Math.max(loudPeak, Math.abs(gated[i]));
  }
  assert.ok(loudPeak > 0.45, `Expected loud speech to pass gate cleanly, got ${loudPeak}`);
  // Trailing tail past release drops heavily
  let tailPeak = 0;
  for (let i = Math.floor(sampleRate * 0.8); i < sampleRate; i++) {
    tailPeak = Math.max(tailPeak, Math.abs(gated[i]));
  }
  assert.ok(tailPeak < 0.001, `Expected hiss tail attenuated cleanly by gate, got ${tailPeak}`);

  // Equal-power crossfade cut removes middle segment cleanly without NaNs
  const spliced = cutSegmentWithCrossfade(noisyBuf, 6000, 12000, sampleRate, 15);
  assert.ok(spliced.length < noisyBuf.length - 5000);
  for (let i = 0; i < spliced.length; i++) {
    assert.equal(Number.isFinite(spliced[i]), true);
  }

  // Brickwall limiter enforces strict -1.5 dB ceiling (~0.8414) on hot +6 dB (2.0) input
  const hotChannel = new Float32Array(4096);
  for (let i = 0; i < hotChannel.length; i++) {
    hotChannel[i] = 2.0 * Math.sin((2 * Math.PI * 300 * i) / sampleRate);
  }
  const [limited] = applyBrickwallLimiter([hotChannel], -1.5, sampleRate);
  const ceilingAmp = Math.pow(10, -1.5 / 20);
  let limitedMax = 0;
  for (let i = 0; i < limited.length; i++) {
    limitedMax = Math.max(limitedMax, Math.abs(limited[i]));
  }
  assert.ok(limitedMax <= ceilingAmp + 1e-4, `Expected peak <= ${ceilingAmp.toFixed(4)}, got ${limitedMax}`);
});

test('CapCut-style Vocal Remover & Music Stem Separator isolates center vocal vs stereo instrumental cleanly', () => {
  const sampleRate = 44100;
  const numSamples = sampleRate; // 1.0s stereo test signal
  const left = new Float32Array(numSamples);
  const right = new Float32Array(numSamples);

  for (let i = 0; i < numSamples; i++) {
    const centerVocal1k = 0.5 * Math.sin((2 * Math.PI * 1000 * i) / sampleRate); // identical L=R
    const stereoBassSide120 = 0.45 * Math.sin((2 * Math.PI * 120 * i) / sampleRate); // out-of-phase L/R wide instrument
    left[i] = centerVocal1k + stereoBassSide120;
    right[i] = centerVocal1k - stereoBassSide120;
  }

  const stems = separateVocalAndMusicStems([left, right], sampleRate);
  assert.equal(stems.isStereoSource, true);

  const rms = (arr: Float32Array) => {
    let sum = 0;
    const start = Math.floor(arr.length * 0.2);
    for (let i = start; i < arr.length; i++) sum += arr[i] * arr[i];
    return Math.sqrt(sum / (arr.length - start));
  };

  // Isolate Vocals preset keeps center vocal energy and zeroes music gain
  const vocalsOnly = applyStemMixChannels(stems, buildStemSeparatorSettings('isolate_vocals'));
  // Remove Vocals preset keeps stereo bass/music energy cleanly
  const instrumentalOnly = applyStemMixChannels(stems, buildStemSeparatorSettings('remove_vocals'));

  const vocMidRms = rms(stems.vocalsChannels[0]);
  const instSideDiff = new Float32Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    instSideDiff[i] = 0.5 * (instrumentalOnly[0][i] - instrumentalOnly[1][i]);
  }
  const vocSideDiff = new Float32Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    vocSideDiff[i] = 0.5 * (vocalsOnly[0][i] - vocalsOnly[1][i]);
  }

  assert.ok(vocMidRms > 0.25, `Expected strong extracted center vocal RMS, got ${vocMidRms}`);
  assert.ok(rms(vocSideDiff) < 0.01, `Expected stereo side rejected from isolated vocals, got ${rms(vocSideDiff)}`);
  assert.ok(rms(instSideDiff) > 0.25, `Expected stereo side music preserved in instrumental stem, got ${rms(instSideDiff)}`);

  // Center residual in instrumental should drop sharply compared to original 0.35 RMS center signal
  const instCenter = new Float32Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    instCenter[i] = 0.5 * (instrumentalOnly[0][i] + instrumentalOnly[1][i]);
  }
  assert.ok(rms(instCenter) < 0.08, `Expected center 1kHz vocal attenuated in instrumental stem, got ${rms(instCenter)}`);
});

test('scriptBuilder handles Devanagari/CJK scripts, validates overlaps, clamps metrics, and preserves cue timing on translation', () => {
  const hindi = buildTimedScriptLines('नायक: हम तैयार हैं। आज शहर को बचाना होगा।', 130);
  assert.equal(hindi.lines.length, 1);
  assert.equal(hindi.lines[0].speaker, 'नायक');
  assert.equal(hindi.lines[0].text, 'हम तैयार हैं। आज शहर को बचाना होगा।');

  const jpUnits = estimateSpeakingUnits('まだ終わりじゃない！限界の先へ！');
  assert.ok(jpUnits >= 5, `Expected CJK character-cadence units >= 5, got ${jpUnits}`);

  const normalized = validateAndNormalizeDrillLines(
    [
      {id: 'a', speaker: 'hero', text: '   ', startSec: -5, endSec: 2},
      {id: 'b', speaker: 'hero', text: 'Line one', startSec: 0, endSec: 4},
      {id: 'c', speaker: 'villain', text: 'Line two', startSec: 2, endSec: 3},
    ],
    20,
    130,
  );
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].speaker, 'HERO');
  assert.ok(normalized[1].startSec > normalized[0].endSec, 'Expected non-overlapping normalized cue startSec');

  const hiRange = getLanguageWpmRange('Hindi');
  assert.equal(hiRange.min, 100);
  const clamped = clampAnalysisReport(
    {
      overallScore: 145,
      estimatedWpm: 390,
      userMetrics: {wpm: 10, pitchStability: -20, vocalDynamics: 120, clarity: 85, emotionMatch: 72},
    },
    'Japanese',
  );
  assert.equal(clamped.overallScore, 100);
  assert.equal(clamped.estimatedWpm, 240);
  assert.equal(clamped.userMetrics.pitchStability, 0);
  assert.equal(clamped.userMetrics.vocalDynamics, 100);

  // Backwards-compatible legacy airPressure fallback maps cleanly into vocalDynamics
  const legacyClamped = clampAnalysisReport(
    {
      overallScore: 76,
      userMetrics: {airPressure: 88} as never,
    },
    'English',
  );
  assert.equal(legacyClamped.userMetrics.vocalDynamics, 88);

  const origLines = [
    {id: 'l1', speaker: 'HERO', text: 'Hold the gate!', emotionCue: 'Urgent', startSec: 0, endSec: 3.5},
  ];
  const prompt = buildTranslationPrompt({
    lines: origLines,
    fromLanguage: 'English',
    toLanguage: 'Hindi',
    genreName: 'Anime & Character Dubbing',
  });
  assert.ok(prompt.includes('Hindi') && prompt.includes('Hold the gate!'));

  const translated = applyTranslatedLines(origLines, [
    {id: 'l1', speaker: 'नायक', text: 'दरवाज़ा थामे रखो!', emotionCue: 'तत्काल', startSec: 0, endSec: 99},
  ]);
  assert.equal(translated[0].id, 'l1');
  assert.equal(translated[0].startSec, 0);
  assert.equal(translated[0].endSec, 3.5);
  assert.equal(translated[0].text, 'दरवाज़ा थामे रखो!');
});

test('i18n localization covers all 44 languages (including Russian) and offline default scenes', () => {
  const en = getUiStrings('English');
  const ru = getUiStrings('Russian');
  const hi = getUiStrings('Hindi');
  const ja = getUiStrings('Japanese');
  const es = getUiStrings('Spanish');
  const sw = getUiStrings('Swahili');
  const unknown = getUiStrings('Klingon');

  assert.equal(en.navStudio, 'Booth');
  assert.equal(ru.navStudio, 'Студия озвучки');
  assert.notEqual(ru.studioHeading, en.studioHeading);
  assert.notEqual(ru.headphonesTitle, en.headphonesTitle);
  assert.notEqual(ru.coachTitle, en.coachTitle);
  assert.equal(hi.navStudio, 'डब स्टूडियो');
  assert.notEqual(hi.studioHeading, en.studioHeading);
  assert.notEqual(ja.studioHeading, en.studioHeading);
  assert.notEqual(es.studioHeading, en.studioHeading);
  assert.notEqual(sw.studioHeading, en.studioHeading);
  assert.equal(unknown.studioHeading, en.studioHeading);

  // BYOK onboarding & 4-step tutorial localization checks
  assert.equal(en.getAiApiKeyBtn, 'Get API Key');
  assert.notEqual(ru.getAiApiKeyBtn, en.getAiApiKeyBtn);
  assert.notEqual(ru.byokStep1, en.byokStep1);
  assert.notEqual(ru.byokPrivacyNote, en.byokPrivacyNote);
  assert.notEqual(hi.byokStep1, en.byokStep1);
  assert.notEqual(hi.byokPrivacyNote, en.byokPrivacyNote);
  assert.notEqual(ja.getAiApiKeyBtn, en.getAiApiKeyBtn);
  assert.notEqual(es.getAiApiKeyBtn, en.getAiApiKeyBtn);

  for (const lang of SUPPORTED_LANGUAGES) {
    if (lang.name === 'English') continue;
    const strings = getUiStrings(lang.name);
    assert.notEqual(
      strings.navStudio,
      en.navStudio,
      `Expected localized navStudio for ${lang.name}`,
    );
  }

  const gu = getUiStrings('Gujarati');
  assert.notEqual(gu.studioHeading, en.studioHeading);
  assert.notEqual(gu.optionAScene, en.optionAScene);
  assert.notEqual(gu.scriptCuesHeading, en.scriptCuesHeading);
  assert.notEqual(gu.coachTitle, en.coachTitle);
  assert.notEqual(gu.getAiApiKeyBtn, en.getAiApiKeyBtn);
  assert.notEqual(gu.byokStep1, en.byokStep1);
  assert.match(gu.studioHeading, /[\u0A80-\u0AFF]/);

  const ruScene = localizeDefaultSceneIfKnown(DEFAULT_DRILL_SCENES.trailer, 'Russian');
  assert.equal(ruScene.translatedOffline, true);
  assert.equal(ruScene.scene.language, 'Russian');
  assert.match(ruScene.scene.lines[0].text, /[А-Яа-яЁё]/);
  assert.equal(ruScene.scene.lines[0].startSec, DEFAULT_DRILL_SCENES.trailer.lines[0].startSec);

  const guAnimeScene = localizeDefaultSceneIfKnown(DEFAULT_DRILL_SCENES.anime, 'Gujarati');
  assert.equal(guAnimeScene.translatedOffline, true);
  assert.equal(guAnimeScene.scene.language, 'Gujarati');
  assert.match(guAnimeScene.scene.lines[0].text, /[\u0A80-\u0AFF]/);
  assert.match(guAnimeScene.scene.lines[0].emotionCue || '', /[\u0A80-\u0AFF]/);
  assert.match(guAnimeScene.scene.directorBrief, /[\u0A80-\u0AFF]/);

  const restoredEn = localizeDefaultSceneIfKnown(ruScene.scene, 'English');
  assert.equal(restoredEn.translatedOffline, true);
  assert.equal(restoredEn.scene.language, 'English');
  assert.equal(restoredEn.scene.lines[0].text, DEFAULT_DRILL_SCENES.trailer.lines[0].text);

  // Hinglish & Hindi localized presets and genres
  const hinglishLang = SUPPORTED_LANGUAGES.find((l) => l.name.toLowerCase() === 'hinglish');
  assert.ok(hinglishLang, 'Hinglish should exist in SUPPORTED_LANGUAGES');
  assert.equal(hinglishLang?.code, 'hi-en');

  const hindiPresets = getLocalizedArchetypePresets('Hindi');
  const hinglishPresets = getLocalizedArchetypePresets('Hinglish');
  assert.ok(hindiPresets.length >= 10);
  assert.ok(hinglishPresets.length >= 10);
  assert.match(hindiPresets[0].title, /[\u0900-\u097F]/);
  assert.match(hindiPresets[0].mimicTarget, /[\u0900-\u097F]/);
  assert.match(hindiPresets[0].sampleLine, /[\u0900-\u097F]/);
  const hinglishCard = hinglishPresets.find((p) => p.id === 'hinglish_action');
  assert.ok(hinglishCard, 'Hinglish action card should exist in presets');
  assert.equal(hinglishCard?.title, 'Hinglish Urban Dubbing');
  assert.ok(hinglishPresets[0].summary.includes('karein'));

  const hindiGenres = getLocalizedVoiceGenres('Hindi');
  const hinglishGenres = getLocalizedVoiceGenres('Hinglish');
  assert.equal(hindiGenres.length, 8);
  assert.equal(hinglishGenres.length, 8);
  assert.match(hindiGenres[0].name, /[\u0900-\u097F]/);

  const hinglishScene = localizeDefaultSceneIfKnown(DEFAULT_DRILL_SCENES.trailer, 'Hinglish');
  assert.equal(hinglishScene.translatedOffline, true);
  assert.equal(hinglishScene.scene.language, 'Hinglish');
  assert.ok(hinglishScene.scene.lines[0].text.length > 0);

  const sanitized = sanitizeProgressEntry({
    id: 'bad-1',
    dateLabel: 'Nov 28',
    dateKey: '2026-11-28',
    timestamp: 1700000000000,
    title: 'Test',
    genreName: 'Anime',
    language: 'English',
    score: 999,
    wpm: 1200,
    pitchStability: -15,
  });
  assert.equal(sanitized.score, 100);
  assert.equal(sanitized.wpm, 260);
  assert.equal(sanitized.pitchStability, 0);

  assert.equal(IDB_NAME, 'voiceforge_idb');
  assert.equal(typeof loadStoredRecordingsFromIdb, 'function');
  assert.equal(typeof saveStoredRecordingsToIdb, 'function');
  assert.equal(typeof deleteStoredRecordingFromIdb, 'function');
  assert.equal(typeof clearStoredRecordingsFromIdb, 'function');
});

test('AI Dialogue-to-Lip Timing Sync accurately detects speech envelope windows and computes OLA alignment', () => {
  const sampleRate = 44100;
  // Create 2-second buffer: 0.4s silence, 0.8s dialogue tone, 0.8s silence
  const totalSamples = sampleRate * 2;
  const buffer = new Float32Array(totalSamples);
  const startSample = Math.floor(sampleRate * 0.4);
  const endSample = Math.floor(sampleRate * 1.2);

  for (let i = startSample; i < endSample; i++) {
    // 250 Hz dialogue tone with amplitude 0.3
    buffer[i] = 0.3 * Math.sin((2 * Math.PI * 250 * i) / sampleRate);
  }

  // Detect lip activity windows
  const windows = detectLipActivityWindows(buffer, sampleRate, 0.05, 0.02);
  assert.ok(windows.length >= 1, 'Should detect at least 1 speech activity window');
  assert.ok(windows[0].startSec >= 0.35 && windows[0].startSec <= 0.45, `Start should be near 0.4s (got ${windows[0].startSec})`);
  assert.ok(windows[0].endSec >= 1.15 && windows[0].endSec <= 1.25, `End should be near 1.2s (got ${windows[0].endSec})`);
  assert.ok(windows[0].peakRms > 0.15, 'Peak RMS should exceed 0.15');

  // Test empty/silent buffer
  const silentBuffer = new Float32Array(sampleRate);
  const silentWindows = detectLipActivityWindows(silentBuffer, sampleRate);
  assert.equal(silentWindows.length, 0, 'Silent buffer should have 0 windows');

  // Test optimal alignment calculation
  const videoWindows = [{startSec: 0.5, endSec: 1.5, peakRms: 0.25}];
  const voiceWindows = [{startSec: 0.45, endSec: 1.45, peakRms: 0.28}];
  const align = computeOptimalLipAlignment(videoWindows, voiceWindows);

  // Video starts 50ms later than voice -> offsetMs = +50ms
  assert.equal(align.offsetMs, 50);
  assert.ok(align.recommendedPace >= 0.85 && align.recommendedPace <= 1.15);
  assert.ok(align.confidence >= 0.7);

  // Verify Video Project IDB functions
  assert.equal(typeof saveVideoProjectToIdb, 'function');
  assert.equal(typeof loadVideoProjectsFromIdb, 'function');
  assert.equal(typeof deleteVideoProjectFromIdb, 'function');
});

test('Universal Multi-Provider AI config validation supports Gemini, Claude, OpenAI, OpenRouter, and Custom endpoints safely', () => {
  assert.ok(AI_PROVIDER_ORDER.length >= 5);
  assert.equal(validateProviderApiKey('gemini', 'AIzaSyDemo1234567890abcdWXYZ').valid, true);
  assert.equal(validateProviderApiKey('claude', 'sk-ant-api03-1234567890abcdef').valid, true);
  assert.equal(validateProviderApiKey('claude', 'short').valid, false);
  assert.equal(validateProviderApiKey('openai', 'sk-proj-1234567890abcdefghij').valid, true);
  assert.equal(validateProviderApiKey('openrouter', 'sk-or-v1-1234567890abcdef').valid, true);
  assert.equal(validateProviderApiKey('custom', 'gsk_1234567890abcdefghij', 'https://api.groq.com/openai/v1').valid, true);

  assert.equal(validateProviderBaseUrl('https://api.groq.com/openai/v1', true).valid, true);
  assert.equal(validateProviderBaseUrl('http://localhost:11434/v1', true).valid, true);
  assert.equal(validateProviderBaseUrl('http://127.0.0.1:8080/v1', true).valid, true);
  assert.equal(validateProviderBaseUrl('http://insecure-remote.example.com/v1', true).valid, false);
  assert.equal(validateProviderBaseUrl('not-a-url', true).valid, false);

  const cfgRes = validateProviderConfigInput(
    'claude',
    'sk-ant-api03-valid1234567',
    'claude-sonnet-4-5',
    'https://api.anthropic.com/v1',
  );
  assert.equal(cfgRes.valid, true);

  // Node environment defaults without throwing
  const defaultStore = getStoredAiStudioConfig();
  assert.equal(defaultStore.activeProvider, 'gemini');
  assert.ok(defaultStore.providers.gemini.modelId.length > 0);
  assert.ok(defaultStore.providers.claude.modelId.length > 0);

  // Verify exact Get API portal URLs and official API endpoint metadata
  assert.equal(AI_PROVIDERS.gemini.keyPortalUrl, 'https://aistudio.google.com/app/apikey');
  assert.equal(AI_PROVIDERS.gemini.endpointDisplay, 'https://generativelanguage.googleapis.com/v1beta');
  assert.equal(AI_PROVIDERS.claude.keyPortalUrl, 'https://console.anthropic.com/settings/keys');
  assert.equal(AI_PROVIDERS.claude.endpointDisplay, 'https://api.anthropic.com/v1/messages');
  assert.equal(AI_PROVIDERS.openai.keyPortalUrl, 'https://platform.openai.com/api-keys');
  assert.equal(AI_PROVIDERS.openai.endpointDisplay, 'https://api.openai.com/v1');
  assert.equal(AI_PROVIDERS.openrouter.keyPortalUrl, 'https://openrouter.ai/keys');
  assert.equal(AI_PROVIDERS.openrouter.endpointDisplay, 'https://openrouter.ai/api/v1');

  const enGuide = getUiStrings('English');
  const ruGuide = getUiStrings('Russian');
  const jaGuide = getUiStrings('Japanese');
  assert.equal(enGuide.apiGuideSectionTitle, 'Provider Links & Setup');
  assert.equal(enGuide.getApiShortBtn, 'Get Key');
  assert.notEqual(ruGuide.apiGuideSectionTitle, enGuide.apiGuideSectionTitle);
  assert.notEqual(jaGuide.apiGuideSectionTitle, enGuide.apiGuideSectionTitle);

  // Readable provider error formatting
  assert.match(
    formatProviderError('claude', new Error('401 authentication_error: invalid x-api-key'), 'Fallback'),
    /Claude API key was rejected/i,
  );
  assert.match(
    formatProviderError('openai', new Error('429 rate_limit_exceeded'), 'Fallback'),
    /OpenAI rate limit/i,
  );
});

test('Voice Changer DSP supports -12..+12st pitch range, Formant Tilt, Ring Modulator, and Wet/Dry Blend', () => {
  const sampleRate = 24000;
  const input = new Float32Array(sampleRate);
  for (let i = 0; i < input.length; i++) {
    input[i] = 0.4 * Math.sin((2 * Math.PI * 220 * i) / sampleRate);
  }

  // -12st and +12st extremes keep target duration invariant cleanly
  const octaveDown = processPitchAndPaceChannel(input, -12, 1.0, sampleRate);
  const octaveUp = processPitchAndPaceChannel(input, 12, 1.0, sampleRate);
  assert.ok(Math.abs(octaveDown.length - input.length) <= sampleRate * 0.04);
  assert.ok(Math.abs(octaveUp.length - input.length) <= sampleRate * 0.04);

  // Expanded presets check
  const robotPreset = buildFxChainSettings('robot_synth');
  assert.ok((robotPreset.roboticModHz ?? 0) > 0);
  const narratorPreset = buildFxChainSettings('warm_narrator');
  assert.ok(narratorPreset.formantTilt < 0);
  const whisperPreset = buildFxChainSettings('soft_whisper');
  assert.ok(whisperPreset.formantTilt > 0);

  // Formant tilt changes high/low balance cleanly without NaNs
  const warmed = applyFormantTiltChannel(input, -6, sampleRate);
  const brightened = applyFormantTiltChannel(input, 6, sampleRate);
  assert.equal(warmed.length, input.length);
  assert.equal(brightened.length, input.length);
  assert.equal(Number.isFinite(warmed[5000]), true);
  assert.equal(Number.isFinite(brightened[5000]), true);

  // Robotic ring modulation
  const modded = applyRoboticRingModChannel(input, 52, sampleRate);
  assert.equal(modded.length, input.length);
  assert.equal(Number.isFinite(modded[5000]), true);

  // Wet/dry mix check (0% -> pure dry, 100% -> pure wet, 50% -> average)
  const dry = new Float32Array([1.0, 1.0, 1.0]);
  const wet = new Float32Array([0.0, 0.5, -1.0]);
  const [pureDry] = applyWetDryMixChannels([dry], [wet], 0);
  const [pureWet] = applyWetDryMixChannels([dry], [wet], 100);
  const [halfMix] = applyWetDryMixChannels([dry], [wet], 50);
  assert.ok(Math.abs(pureDry[0] - 1.0) < 1e-6);
  assert.ok(Math.abs(pureWet[1] - 0.5) < 1e-6);
  assert.ok(Math.abs(halfMix[0] - 0.5) < 1e-6);
  assert.ok(Math.abs(halfMix[2] - 0.0) < 1e-6);
});

test('Raw vocal forensics detects pitch cracks, ending breath drops, clipping, and take-to-take constancy deltas', () => {
  const sampleRate = 24000;

  // 1. Clean steady 140Hz vocal tone (1.5s) -> high constancy, zero cracks/drops
  const cleanBuf = new Float32Array(Math.floor(sampleRate * 1.5));
  for (let i = 0; i < cleanBuf.length; i++) {
    cleanBuf[i] = 0.25 * Math.sin((2 * Math.PI * 140 * i) / sampleRate);
  }
  const cleanDiag = analyzeVocalPerformanceFrames(cleanBuf, sampleRate);
  assert.ok(cleanDiag.constancyScore >= 85, `Clean constancy should be >= 85 (got ${cleanDiag.constancyScore})`);
  assert.equal(cleanDiag.breakEvents.filter((b) => b.type === 'voice_crack').length, 0);
  assert.equal(cleanDiag.micDistanceStatus, 'optimal');

  // 2. Vocal crack: steady 140Hz then sudden jump to 240Hz (+9.3 semitones)
  const crackBuf = new Float32Array(Math.floor(sampleRate * 1.5));
  const midSample = Math.floor(sampleRate * 0.75);
  for (let i = 0; i < crackBuf.length; i++) {
    const freq = i < midSample ? 140 : 240;
    crackBuf[i] = 0.28 * Math.sin((2 * Math.PI * freq * i) / sampleRate);
  }
  const crackDiag = analyzeVocalPerformanceFrames(crackBuf, sampleRate);
  const crackEvents = crackDiag.breakEvents.filter((b) => b.type === 'voice_crack');
  assert.ok(crackEvents.length >= 1, 'Should detect sudden >= 4.5st voice_crack event');
  assert.ok(
    crackEvents[0].startSec >= 0.65 && crackEvents[0].startSec <= 0.85,
    `Crack timestamp should be near 0.75s (got ${crackEvents[0].startSec})`,
  );
  assert.ok(crackDiag.constancyScore < cleanDiag.constancyScore);

  // 3. Phrase-tail breath drop: strong body (-8dB) dropping sharply (-14dB drop) on trailing third
  const breathBuf = new Float32Array(Math.floor(sampleRate * 1.4));
  const startActive = Math.floor(sampleRate * 0.15);
  const fadeStart = Math.floor(sampleRate * 0.9);
  const endActive = Math.floor(sampleRate * 1.25);
  for (let i = startActive; i < endActive; i++) {
    const amp = i < fadeStart ? 0.35 : 0.055; // ~ -16 dB tail fade
    breathBuf[i] = amp * Math.sin((2 * Math.PI * 150 * i) / sampleRate);
  }
  const breathDiag = analyzeVocalPerformanceFrames(breathBuf, sampleRate);
  assert.ok(breathDiag.endingDropCount >= 1, 'Should detect phrase-ending breath drop');
  assert.ok(
    breathDiag.breakEvents.some((b) => b.type === 'breath_drop'),
    'Should include breath_drop break event',
  );
  assert.ok(breathDiag.breathSupportScore < 85);

  // 4. Hard-clipped signal -> clipping_peak + too_close_clipping
  const clipBuf = new Float32Array(Math.floor(sampleRate * 0.8));
  for (let i = 0; i < clipBuf.length; i++) {
    clipBuf[i] = Math.max(-1, Math.min(1, 1.35 * Math.sin((2 * Math.PI * 160 * i) / sampleRate)));
  }
  const clipDiag = analyzeVocalPerformanceFrames(clipBuf, sampleRate);
  assert.equal(clipDiag.micDistanceStatus, 'too_close_clipping');
  assert.ok(clipDiag.breakEvents.some((b) => b.type === 'clipping_peak'));

  // 5. Take comparison delta
  const delta = compareVocalTakesDiagnostics(cleanDiag, crackDiag, 12);
  assert.ok(delta.constancyDelta > 0, 'Cleaner take should yield positive constancyDelta');
  assert.ok(delta.breakCountDelta < 0, 'Cleaner take should yield negative breakCountDelta');
});

test('Lip alignment report, clampAnalysisReport raw coaching fields, and provider audio capability helpers work cleanly', () => {
  const videoWindows = [
    {startSec: 0.5, endSec: 1.5, peakRms: 0.3},
    {startSec: 2.0, endSec: 3.0, peakRms: 0.25},
  ];
  const voiceWindows = [
    {startSec: 0.7, endSec: 1.7, peakRms: 0.28},
    {startSec: 2.2, endSec: 3.2, peakRms: 0.26},
  ];
  const aligned = computeLipAlignmentReport(videoWindows, voiceWindows, -200, 1.0);
  assert.equal(aligned.overlapPct, 100);
  assert.equal(aligned.matchedCues, 2);
  assert.equal(aligned.avgDeltaMs, 0);

  const clamped = clampAnalysisReport(
    {
      overallScore: 84,
      directorNote: 'Strong emotion control',
      analysisMode: 'raw_audio_multimodal',
      spokenCoachScript: 'Hold your breath steady before the peak.',
      detectedBreaks: [
        {
          id: 'b1',
          startSec: 2.4,
          endSec: 2.6,
          type: 'voice_crack',
          severity: 'high',
          summary: 'Crack at peak emotion',
          physicalFix: 'Open back throat space and anchor diaphragm.',
        },
      ],
      coachingPillars: [
        {
          pillar: 'Emotional Range',
          status: 'strong',
          insight: 'Dynamic contrast',
          drillFix: 'Sustain chest tone',
        },
      ],
    },
    'English',
    {pitchStability: 88},
  );
  assert.equal(clamped.analysisMode, 'raw_audio_multimodal');
  assert.equal(clamped.detectedBreaks?.length, 1);
  assert.equal(clamped.coachingPillars?.length, 1);
  assert.equal(clamped.spokenCoachScript, 'Hold your breath steady before the peak.');

  // Multi-provider acoustic capability detection
  assert.equal(isAudioCapableModel('gemini', 'gemini-2.5-flash'), true);
  assert.equal(isAudioCapableModel('openai', 'gpt-4o-audio-preview'), true);
  assert.equal(isAudioCapableModel('openai', 'gpt-4o-mini'), false);
  assert.equal(isAudioCapableModel('openrouter', 'google/gemini-2.5-flash'), true);
  assert.equal(isAudioCapableModel('openrouter', 'anthropic/claude-sonnet-4-5'), false);
  assert.equal(isAudioCapableModel('claude', 'claude-sonnet-4-5'), false);
  const claudeCap = describeProviderAcousticCapability('claude', 'claude-sonnet-4-5');
  assert.equal(claudeCap.supportsRawAudio, false);
  assert.match(claudeCap.modeLabel, /DSP/i);
});

test('Arena 1v1-8v8 lobbies, hybrid AI+vote scoring, duplicate-vote lock, and tiered rewards work cleanly', () => {
  let state = createInitialArenaState();
  assert.ok(state.matches.length >= 4);

  // Create an 8v8 room with full 16-player squad roster
  const created8 = createArenaRoom(state, {
    title: 'Grand 8v8 Test Room',
    format: '8v8',
    promptTitle: 'Ensemble Test',
    sceneScript: 'LEAD: Hold steady airflow!',
    sceneGenre: 'Anime & Character Dubbing',
    targetLanguage: 'English',
    roundTimerSec: 120,
    fillSparringBots: true,
  });
  state = created8.state;
  assert.equal(created8.createdMatch.players.length, 16);
  assert.equal(ARENA_FORMAT_META['8v8'].maxPlayers, 16);

  // Create a 2v2 open room, swap teams, and fill remaining seats
  const created2 = createArenaRoom(state, {
    title: '2v2 Duo Room',
    format: '2v2',
    promptTitle: 'Duo Battle',
    sceneScript: 'HERO: Ready!\nRIVAL: Go!',
    sceneGenre: 'Video Game Combat & Comms',
    targetLanguage: 'English',
    fillSparringBots: false,
  });
  state = created2.state;
  const swapRes = swapPlayerTeam(state, created2.createdMatch.id, state.localUserId);
  assert.equal(swapRes.ok, true);
  state = swapRes.state;
  state = fillOpenSeatsWithSparringSquad(state, created2.createdMatch.id);
  const filled2 = state.matches.find((m) => m.id === created2.createdMatch.id)!;
  assert.equal(filled2.players.length, 4);

  // Join existing room by code
  const joinRes = joinArenaRoomByCode(state, 'VF-1V1-804');
  assert.equal(joinRes.ok, true);

  // Score user PCM take and submit to unlock voting on created room
  const sr = 24000;
  const cleanTone = new Float32Array(sr);
  for (let i = 0; i < cleanTone.length; i++) {
    cleanTone[i] = 0.25 * Math.sin((2 * Math.PI * 155 * i) / sr);
  }
  const diag = analyzeVocalPerformanceFrames(cleanTone, sr);
  const aiBreakdown = scoreUserTakeForArena(diag, {targetDurationSec: 1.0, targetPitchHz: 155});
  assert.ok(aiBreakdown.overall >= 70 && aiBreakdown.overall <= 100);

  state = submitPlayerPerformance(state, created2.createdMatch.id, state.localUserId, {
    takeTitle: 'Arena Unit Test Take',
    audioDurationSec: 1.0,
    aiScore: aiBreakdown,
  });

  // Vote once succeeds; duplicate vote in same match is strictly blocked
  const firstVote = castArenaVote(state, created2.createdMatch.id, 'A', state.localUserId);
  assert.equal(firstVote.ok, true);
  state = firstVote.state;

  const dupVote = castArenaVote(state, created2.createdMatch.id, 'B', state.localUserId);
  assert.equal(dupVote.ok, false);
  assert.match(dupVote.reason || '', /Duplicate vote blocked/i);

  // Hybrid scoring math: 60% AI + 40% Votes
  const hybrid = computeHybridTeamScore(90, 75, 100);
  assert.equal(hybrid.hybridTotal, 84); // 90*0.6 + 75*0.4 = 54 + 30 = 84

  // Tiered Reward classification
  assert.equal(getRewardTierForRank(1), 'physical_gifts');
  assert.equal(getRewardTierForRank(10), 'physical_gifts');
  assert.equal(getRewardTierForRank(11), 'cash_prize');
  assert.equal(getRewardTierForRank(100), 'cash_prize');
  assert.equal(getRewardTierForRank(101), 'gift_voucher');
  assert.equal(getRewardTierForRank(1000), 'gift_voucher');
  assert.equal(getRewardTierForRank(1001), 'contender');

  // Leaderboard build + claim submission
  const lb = buildArenaLeaderboard(state, {totalXp: 500, avgScore: 88, totalRecordings: 3});
  assert.ok(lb.entries.length >= 10);
  assert.equal(lb.currentUserEntry.isLocalUser, true);

  const claimRes = submitArenaRewardClaim(state, {
    tier: 'gift_voucher',
    rankAtClaim: 250,
    recipientName: 'Test Actor',
    contactEmail: 'actor@voice-forge.in',
    deliveryDetail: 'Global Store Voucher',
  });
  assert.equal(claimRes.ok, true);
  assert.equal(claimRes.state.rewardClaims.length, 1);
});

test('10-font typography registry enforces strict zero-repeat per page and page-to-page variety', () => {
  const expectedNames = [
    'Playfair Display',
    'Montserrat',
    'Poppins',
    'Bebas Neue',
    'Lobster',
    'Pacifico',
    'Raleway',
    'Abril Fatface',
    'Dancing Script',
    'Oswald',
  ];

  assert.equal(ALLOWED_FONT_IDS.length, 10);
  assert.deepEqual(
    ALLOWED_FONT_IDS.map((id) => ALLOWED_FONT_DISPLAY_NAMES[id]),
    expectedNames,
  );

  const pages = Object.keys(PAGE_FONT_ORDERS) as Array<keyof typeof PAGE_FONT_ORDERS>;
  assert.ok(pages.length >= 10);

  const firstThreeSignatures = new Set<string>();
  for (const page of pages) {
    const order = PAGE_FONT_ORDERS[page];
    assert.equal(order.length, 10, `Page ${page} must include all 10 unique fonts`);
    assert.equal(new Set(order).size, 10, `Page ${page} must not repeat any font across slots 0..9`);

    const slotFonts = Array.from({length: 10}, (_, idx) => getCardTypography(page, idx).fontId);
    assert.equal(new Set(slotFonts).size, 10, `getCardTypography(${page}, 0..9) must be unique`);

    const profile = getPageTypography(page);
    assert.ok(ALLOWED_FONT_IDS.includes(profile.pageHeroFont));
    assert.ok(profile.pageHeroClass.includes('vf-ink-white'));

    firstThreeSignatures.add(order.slice(0, 3).join(','));
  }

  assert.ok(
    firstThreeSignatures.size >= 8,
    `Expected strong page-to-page variety across pages, got ${firstThreeSignatures.size} unique openings`,
  );
});

test('1500ms lightweight transition constants and home non-repeating cosmic image registry remain intact', () => {
  assert.equal(BLACK_HOLE_TRANSITION_MS, 1500);
  assert.ok(BLACK_HOLE_SWAP_DELAY_MS >= 240 && BLACK_HOLE_SWAP_DELAY_MS < 400);
  assert.equal(getRouteStageClass(false), '');
  assert.equal(getRouteStageClass(true), 'vf-blackhole-stage');

  const portals = getHomePortalPhotos();
  const kpis = getHomeKpiPhotos();
  const homeIds = [
    portals.studio.id,
    portals.drill.id,
    portals.voice_editor.id,
    portals.video_editor.id,
    ...kpis.map((k) => k.id),
  ];
  assert.equal(new Set(homeIds).size, homeIds.length, 'Expected zero repeated image IDs across portals and KPI cards');
});

test('Strict email/password validation, zero-mock Sign In & Sign Up, and localized Terms/Privacy disclosures behave securely', async () => {
  // 1. Malformed, whitespace-only, disposable, and gibberish emails must be strictly rejected
  for (const badEmail of ['', '   ', 'user@', 'name@domain', 'a@b.c', 'bad email@gmail.com', 'user@mailinator.com', 'user@tempmail.com', 'aaaa@gmail.com', 'test@test.com']) {
    const resEn = validateEmailStrict(badEmail, 'English');
    assert.equal(resEn.isValid, false, `Expected '${badEmail}' to be rejected`);
    const resHi = validateEmailStrict(badEmail, 'Hindi');
    assert.equal(resHi.isValid, false);
    assert.notEqual(resHi.error, resEn.error, 'Hindi error should be localized');
    const resHing = validateEmailStrict(badEmail, 'Hinglish');
    assert.equal(resHing.isValid, false);
    assert.notEqual(resHing.error, resEn.error, 'Hinglish error should be localized');
  }

  assert.equal(validateEmailStrict('  Actor.Creator@gmail.com ', 'English').isValid, true);
  assert.equal(validateEmailStrict('  Actor.Creator@gmail.com ', 'English').cleanEmail, 'actor.creator@gmail.com');

  // 2. Weak passwords rejected cleanly
  for (const weakPass of ['', '   ', 'Short1!', 'alllowercase1!', 'ALLUPPERCASE1!', 'NoDigitsOrSymbols']) {
    assert.equal(validatePasswordStrength(weakPass, 'English').isValid, false, `Expected '${weakPass}' to fail password strength`);
  }
  assert.equal(validatePasswordStrength('StrongPass1!', 'English').isValid, true);

  // 3. Supabase configuration reads strictly from env (no hardcoded fallback URL/key)
  const expectedKey =
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    '';
  const expectedKeyLower = expectedKey.toLowerCase();
  const expectedConfigured = Boolean(
    process.env.VITE_SUPABASE_URL &&
      process.env.VITE_SUPABASE_URL.startsWith('https://') &&
      expectedKey &&
      !expectedKeyLower.includes('service_role') &&
      !expectedKeyLower.startsWith('sb_secret_'),
  );
  assert.equal(isSupabaseConfigured(), expectedConfigured);
  assert.equal(SUPABASE_ANON_KEY.toLowerCase().includes('service_role'), false);
  assert.equal(SUPABASE_ANON_KEY.toLowerCase().startsWith('sb_secret_'), false);
  assert.ok(supabase.auth);
  assert.equal(getAuthEnvConfig().hasSupabase, expectedConfigured);
  assert.equal(isAuthProviderConfigured('google'), expectedConfigured);

  // Strict client-side rejection on malformed emails / weak passwords BEFORE network calls
  const badEmailAttempt = await authenticateWithEmail('fake@mailinator.com', 'StrongPass1!', true, 'Creator', 'English');
  assert.equal(badEmailAttempt.session, undefined);
  assert.ok(badEmailAttempt.error && badEmailAttempt.error.length > 10);

  const weakSignInAttempt = await authenticateWithEmail('creator.real@gmail.com', 'weak', false, undefined, 'Hinglish');
  assert.equal(weakSignInAttempt.session, undefined);
  assert.match(weakSignInAttempt.error || '', /8 characters/i);

  const badResetAttempt = await requestPasswordReset('test@test.com', 'Hindi');
  assert.equal(badResetAttempt.notice, undefined);
  assert.ok(badResetAttempt.error);

  // Google OAuth never creates a fake session (redirects when enabled, or returns calm localized error if disabled/offline)
  const oauthAttempt = await authenticateWithOAuth('google', 'Hinglish');
  assert.equal(oauthAttempt.session, undefined);
  assert.ok(Boolean(oauthAttempt.notice || oauthAttempt.error));

  const unsupportedAttempt = await authenticateWithOAuth('unsupported' as never, 'Hinglish');
  assert.equal(unsupportedAttempt.session, undefined);
  assert.ok(unsupportedAttempt.error);

  // Unconfirmed email sessions from Supabase never grant active verified login
  assert.equal(
    mapSupabaseSession({
      access_token: 'tok_unconfirmed',
      user: {
        id: 'u1',
        email: 'actor@gmail.com',
        app_metadata: {provider: 'email'},
        user_metadata: {display_name: 'Actor'},
        email_confirmed_at: null,
        created_at: '2026-12-01T00:00:00Z',
      },
    } as never),
    null,
  );

  // Verified Supabase session maps accurately across email & OAuth providers
  const confirmedMapped = mapSupabaseSession({
    access_token: 'tok_verified',
    user: {
      id: 'u2',
      email: 'actor@gmail.com',
      app_metadata: {provider: 'google'},
      user_metadata: {full_name: 'Real Actor'},
      email_confirmed_at: '2026-12-01T00:00:00Z',
      created_at: '2026-12-01T00:00:00Z',
    },
  } as never);
  assert.equal(confirmedMapped?.user.provider, 'google');
  assert.equal(confirmedMapped?.user.emailVerified, true);
  assert.equal(confirmedMapped?.user.displayName, 'Real Actor');

  // Clean, human-friendly auth error mapping across English, Hindi, Hinglish, and Spanish (zero technical leakage)
  assert.equal(
    mapProviderAuthError('Invalid login credentials', 'English'),
    'Incorrect email or password. Please try again.',
  );
  assert.equal(
    mapProviderAuthError('User already registered', 'English'),
    'An account with this email already exists. Try signing in instead.',
  );
  assert.equal(
    mapProviderAuthError('Email not confirmed', 'English'),
    'Please check your inbox to verify your email before signing in.',
  );
  assert.equal(
    mapProviderAuthError('429 Too many requests rate limit', 'English'),
    'Too many attempts. Please wait a moment and try again.',
  );
  const rawLeakInput = 'Supabase AuthApiError 500: JWT database OAuth connection refused';
  const sanitized = mapProviderAuthError(rawLeakInput, 'English');
  assert.equal(sanitized, "We couldn't sign you in right now. Please try again.");
  assert.equal(/supabase|oauth|jwt|database|500/i.test(sanitized), false);

  assert.match(mapProviderAuthError('Invalid login credentials', 'Hindi'), /[\u0900-\u097F]/);
  assert.match(mapProviderAuthError('Email not confirmed', 'Hinglish'), /inbox check karein/i);
  assert.match(mapProviderAuthError('User already registered', 'Spanish'), /Ya existe una cuenta/i);

  // 4. Localized Privacy Policy & Terms documents across English, Hindi, and Hinglish
  for (const lang of ['English', 'Hindi', 'Hinglish']) {
    const docs = getLegalDocuments(lang);
    const privacyText = docs.privacy.sections.map((s) => `${s.heading} ${s.body}`).join(' ');
    assert.match(privacyText, /90/);
    assert.match(privacyText, /grievance@voice-forge\.in/i);
    assert.match(privacyText, /Consent Manager/i);
    assert.match(privacyText, /Nominee|नॉमिनी/i);
    assert.match(docs.terms.sections.map((s) => `${s.heading} ${s.body}`).join(' '), /18/);
  }
});

test('Audibility validation rejects silence/short clips, classifies localized errors, summarizes FX diffs, and guides Hinglish/Hindi AI prompts', () => {
  const sr = 24000;

  // 1. Dead silence must be rejected cleanly
  const silence = new Float32Array(sr);
  const silentCheck = inspectAudioBufferAudibility(silence, sr);
  assert.equal(silentCheck.isSilent, true);
  assert.equal(silentCheck.isTooShort, false);
  assert.equal(silentCheck.isUsable, false);
  assert.equal(silentCheck.peakDb, -60);

  // 2. Sub-0.35s click must be flagged as too short
  const shortSignal = new Float32Array(Math.floor(sr * 0.2));
  for (let i = 0; i < shortSignal.length; i++) {
    shortSignal[i] = 0.4 * Math.sin((2 * Math.PI * 220 * i) / sr);
  }
  const shortCheck = inspectAudioBufferAudibility(shortSignal, sr);
  assert.equal(shortCheck.isTooShort, true);
  assert.equal(shortCheck.isSilent, false);
  assert.equal(shortCheck.isUsable, false);

  // 3. Voiced 1s clip passes audibility check with realistic dB values
  const voiced = new Float32Array(sr);
  for (let i = 0; i < voiced.length; i++) {
    voiced[i] = 0.35 * Math.sin((2 * Math.PI * 165 * i) / sr);
  }
  const voicedCheck = inspectAudioBufferAudibility(voiced, sr);
  assert.equal(voicedCheck.isUsable, true);
  assert.equal(voicedCheck.isSilent, false);
  assert.equal(voicedCheck.isTooShort, false);
  assert.ok(voicedCheck.peakDb > -12 && voicedCheck.rmsDb > -20);

  // 4. Localized studio errors & mic DOMException classification across English, Hindi, Hinglish
  assert.equal(classifyMicExceptionToStudioError(new DOMException('Denied', 'NotAllowedError')), 'mic_denied');
  assert.equal(classifyMicExceptionToStudioError(new DOMException('No device', 'NotFoundError')), 'mic_not_found');
  assert.equal(classifyMicExceptionToStudioError(new DOMException('In use', 'NotReadableError')), 'mic_busy');

  const errEn = formatLocalizedStudioError('silent_audio', 'English');
  const errHi = formatLocalizedStudioError('silent_audio', 'Hindi');
  const errHing = formatLocalizedStudioError('silent_audio', 'Hinglish');
  assert.match(errEn, /silence/i);
  assert.match(errHi, /[\u0900-\u097F]/);
  assert.match(errHing, /aawaz|silence/i);
  assert.notEqual(errEn, errHing);

  const keyMissingHi = formatLocalizedStudioError('missing_ai_key', 'Hindi');
  assert.match(keyMissingHi, /[\u0900-\u097F]/);

  // 5. Active FX diff summary detects neutral baseline vs custom studio FX
  const dryFx = buildFxChainSettings('natural_clean');
  // Adjust neutral baseline explicitly so zero params are active
  const pureFlatFx = {
    ...dryFx,
    pitchSemitones: 0,
    paceRate: 1,
    formantTilt: 0,
    eqBassDb: 0,
    eqClarityDb: 0,
    reverbMix: 0,
    compressorAmount: 0,
    noiseGateThresholdDb: -60,
    roboticModHz: 0,
  };
  assert.equal(summarizeActiveFxDiff(pureFlatFx).isModified, false);
  assert.equal(summarizeActiveFxDiff(pureFlatFx).tags.length, 0);

  const moddedFx = buildFxChainSettings('trailer_sub_bass');
  const moddedDiff = summarizeActiveFxDiff(moddedFx);
  assert.equal(moddedDiff.isModified, true);
  assert.ok(moddedDiff.tags.some((t) => t.includes('Pitch')));
  assert.ok(moddedDiff.tags.some((t) => t.includes('Bass')));

  // 6. Clamped AI FX recommendation boundaries & language guidance
  const clampedFx = clampRecommendedFx({
    pitchSemitones: -40,
    paceRate: 4.5,
    formantTilt: 30,
    eqBassDb: 99,
    eqClarityDb: -25,
    reverbMix: 150,
    compressorAmount: -10,
    noiseGateThresholdDb: -90,
  });
  assert.equal(clampedFx.pitchSemitones, -12);
  assert.equal(clampedFx.paceRate, 2.0);
  assert.equal(clampedFx.formantTilt, 10);
  assert.equal(clampedFx.eqBassDb, 12);
  assert.equal(clampedFx.eqClarityDb, -6);
  assert.equal(clampedFx.reverbMix, 100);
  assert.equal(clampedFx.compressorAmount, 0);
  assert.equal(clampedFx.noiseGateThresholdDb, -60);

  assert.match(buildLanguageVoiceGuidance('Hinglish'), /Roman script ONLY/i);
  assert.match(buildLanguageVoiceGuidance('Hindi'), /Devanagari/i);
  assert.match(buildLanguageVoiceGuidance('Japanese'), /Japanese/i);

  resetSharedProxyCache();
});

test('Studio take telemetry binding, calm studio error sanitization, and take control translations work cleanly', () => {
  const sr = 24000;
  const voiced = new Float32Array(sr);
  for (let i = 0; i < voiced.length; i++) {
    voiced[i] = 0.35 * Math.sin((2 * Math.PI * 180 * i) / sr);
  }
  const telemetry = computeStudioTakeTelemetryFromChannel(voiced, sr, 150, 140, 220);
  assert.ok(telemetry.pitchSamples.length > 0, 'Expected pitch samples for monitor graph');
  assert.ok(telemetry.dbSamples.length > 0, 'Expected dB samples for monitor graph');
  assert.equal(telemetry.previewWaveform.length, 512);
  assert.ok(Math.abs(telemetry.avgPitchHz - 180) < 10);
  assert.ok(telemetry.pitchStability >= 85);

  const fallbackMsg = 'Could not finish vocal analysis right now. Please try again.';
  assert.equal(
    sanitizeUserFacingStudioError(
      new Error('DOMException: EncodingError 500 {"error":"Supabase JWT database failure"}'),
      fallbackMsg,
      'English',
    ),
    fallbackMsg,
  );
  assert.equal(
    sanitizeUserFacingStudioError(new Error('Failed to fetch'), fallbackMsg, 'Hinglish'),
    'Connection mein temporary dikkat hai. Internet check karke dubara try karein.',
  );
  assert.equal(
    sanitizeUserFacingStudioError(new Error('Status 503 at runTask (file.ts:44)'), fallbackMsg, 'English'),
    fallbackMsg,
  );

  const en = getUiStrings('English');
  const hi = getUiStrings('Hindi');
  const hing = getUiStrings('Hinglish');
  assert.equal(en.pauseRecording, 'Pause');
  assert.equal(en.discardRecording, 'Discard');
  assert.equal(en.useTakeBtn, 'Use Take');
  assert.equal(en.sendToVoiceEditorBtn, 'Send to Voice Editor');
  assert.match(hi.sendToVoiceEditorBtn, /[\u0900-\u097F]/);
  assert.match(hing.sendToVoiceEditorBtn, /Voice Editor/i);
});

test('Multi-provider BYOK supports all 6 providers independently with separate localStorage keys/models and calm verification errors', () => {
  // 1. All 6 providers including Groq have distinct metadata, hints, models, and portals
  assert.deepEqual([...AI_PROVIDER_ORDER], ['gemini', 'claude', 'openai', 'openrouter', 'groq', 'custom']);
  assert.equal(AI_PROVIDERS.groq.keyPortalUrl, 'https://console.groq.com/keys');
  assert.equal(AI_PROVIDERS.groq.endpointDisplay, 'https://api.groq.com/openai/v1');
  assert.ok(AI_PROVIDERS.groq.keyFormatHint.includes('gsk_'));
  assert.equal(validateProviderApiKey('groq', 'gsk_1234567890abcdefghij').valid, true);

  // Gemini "AIza..." keys are rejected for non-Gemini providers with clear guidance
  const wrongPrefixForOpenAi = validateProviderApiKey('openai', 'AIzaSyDemo1234567890abcdWXYZ');
  assert.equal(wrongPrefixForOpenAi.valid, false);
  assert.match(wrongPrefixForOpenAi.reason || '', /Gemini/i);
  assert.equal(validateProviderApiKey('groq', 'AIzaSyDemo1234567890abcdWXYZ').valid, false);

  // 2. Independent per-provider persistence in localStorage
  const storeMap = new Map<string, string>();
  const prevWindow = (globalThis as {window?: unknown}).window;
  (globalThis as {window?: unknown}).window = {
    localStorage: {
      getItem: (k: string) => storeMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storeMap.set(k, String(v));
      },
      removeItem: (k: string) => {
        storeMap.delete(k);
      },
    },
  };

  try {
    saveAiProviderSlot('gemini', {
      apiKey: 'AIzaSyDemoGeminiKey1234567890abcd',
      modelId: 'gemini-2.5-flash',
      verificationStatus: 'verified',
      verificationMessage: 'Verified with gemini-2.5-flash',
    });
    saveAiProviderSlot('groq', {
      apiKey: 'gsk_demoGroqKey1234567890abcdef',
      modelId: 'llama-3.1-8b-instant',
      verificationStatus: 'saved_locally',
      verificationMessage: 'Saved locally',
    });
    saveAiProviderSlot('openai', {
      apiKey: 'sk-proj-demoOpenAiKey1234567890abcd',
      modelId: 'gpt-4o',
      verificationStatus: 'verified',
    });

    // Switching active context to Claude (even before saving a Claude key) must stay on Claude, not snap back to Gemini
    const switchedClaude = setActiveAiProvider('claude');
    assert.equal(switchedClaude.activeProvider, 'claude');
    updateAiProviderPreferences('claude', {modelId: 'claude-haiku-4-5'});

    const reloaded = getStoredAiStudioConfig();
    assert.equal(reloaded.activeProvider, 'claude');
    assert.equal(reloaded.providers.gemini.apiKey, 'AIzaSyDemoGeminiKey1234567890abcd');
    assert.equal(reloaded.providers.gemini.modelId, 'gemini-2.5-flash');
    assert.equal(reloaded.providers.gemini.verificationStatus, 'verified');

    assert.equal(reloaded.providers.groq.apiKey, 'gsk_demoGroqKey1234567890abcdef');
    assert.equal(reloaded.providers.groq.modelId, 'llama-3.1-8b-instant');
    assert.equal(reloaded.providers.groq.verificationStatus, 'saved_locally');

    assert.equal(reloaded.providers.openai.apiKey, 'sk-proj-demoOpenAiKey1234567890abcd');
    assert.equal(reloaded.providers.openai.modelId, 'gpt-4o');

    assert.equal(reloaded.providers.claude.apiKey, '');
    assert.equal(reloaded.providers.claude.modelId, 'claude-haiku-4-5');
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as {window?: unknown}).window;
    } else {
      (globalThis as {window?: unknown}).window = prevWindow;
    }
  }

  // 3. Calm non-technical verification error formatting (zero status codes / stack traces / CORS jargon)
  const err401 = formatCalmVerificationError(
    'groq',
    new Error('HTTP 401 {"error":{"message":"invalid_api_key"}} at fetch.ts:92'),
  );
  assert.match(err401, /Groq key wasn't accepted/i);
  assert.doesNotMatch(err401, /401|invalid_api_key|fetch\.ts/i);

  const errNet = formatCalmVerificationError('claude', new Error('TypeError: Failed to fetch (CORS)'));
  assert.match(errNet, /Couldn't reach Claude/i);
  assert.doesNotMatch(errNet, /CORS|TypeError|Failed to fetch/i);

  const en = getUiStrings('English');
  assert.equal(en.testingKeyBtn, 'Verifying key...');
});

test('Shared active take persistence, Video Editor voice sync timing, mix mode, and cross-studio handoff labels work reliably', () => {
  // 1. Shared active take persistence & fallback resolution
  const storeMap = new Map<string, string>();
  const prevWindow = (globalThis as {window?: unknown}).window;
  (globalThis as {window?: unknown}).window = {
    localStorage: {
      getItem: (k: string) => storeMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storeMap.set(k, String(v));
      },
      removeItem: (k: string) => {
        storeMap.delete(k);
      },
    },
  };

  try {
    assert.equal(loadActiveTakeId(), null);
    saveActiveTakeId('take-2');
    assert.equal(loadActiveTakeId(), 'take-2');

    const recs = [{id: 'take-3'}, {id: 'take-2'}, {id: 'take-1'}];
    assert.equal(resolveNextActiveTakeId(recs, 'take-2'), 'take-2');
    assert.equal(resolveNextActiveTakeId(recs, 'deleted-take'), 'take-3');
    assert.equal(resolveNextActiveTakeId([], 'take-2'), null);

    clearAllUserProgress();
    assert.equal(loadActiveTakeId(), null);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as {window?: unknown}).window;
    } else {
      (globalThis as {window?: unknown}).window = prevWindow;
    }
  }

  // 2. Voiceover scheduling relative to video playhead and A/V sync offset
  assert.deepEqual(computeVoiceoverScheduleTiming(0, 250, 4.0), {
    shouldPlay: true,
    startDelaySec: 0.25,
    offsetIntoAudioSec: 0,
  });
  // Resuming at 1.5s playhead with +250ms offset -> seeks 1.25s into the voice buffer immediately
  assert.deepEqual(computeVoiceoverScheduleTiming(1.5, 250, 4.0), {
    shouldPlay: true,
    startDelaySec: 0,
    offsetIntoAudioSec: 1.25,
  });
  // Past end of voice buffer -> shouldPlay false
  assert.equal(computeVoiceoverScheduleTiming(6.0, 0, 4.0).shouldPlay, false);

  // 3. Video preview mix mode resolution (Layer vs Replace vs Export)
  assert.deepEqual(
    resolveVideoPreviewMixState({
      voiceTrackMode: 'replace',
      hasVoiceover: true,
      hasSeparatedStems: false,
      backgroundMusicMuted: false,
      backgroundMusicVolume: 80,
      isExporting: false,
    }),
    {muteVideoElement: true, nativeVideoVolume: 0, useWebAudioBacking: false},
  );
  assert.deepEqual(
    resolveVideoPreviewMixState({
      voiceTrackMode: 'layer',
      hasVoiceover: true,
      hasSeparatedStems: false,
      backgroundMusicMuted: false,
      backgroundMusicVolume: 60,
      isExporting: false,
    }),
    {muteVideoElement: false, nativeVideoVolume: 0.6, useWebAudioBacking: false},
  );
  assert.deepEqual(
    resolveVideoPreviewMixState({
      voiceTrackMode: 'layer',
      hasVoiceover: true,
      hasSeparatedStems: true,
      backgroundMusicMuted: false,
      backgroundMusicVolume: 80,
      isExporting: false,
    }),
    {muteVideoElement: true, nativeVideoVolume: 0, useWebAudioBacking: true},
  );

  // 4. Cross-studio localization labels (English, Hindi, Hinglish)
  const en = getUiStrings('English');
  const hi = getUiStrings('Hindi');
  const hing = getUiStrings('Hinglish');
  assert.equal(en.sendToVideoEditorBtn, 'Send to Video Editor');
  assert.equal(en.replaceVideoAudioMode, 'Replace Video Audio');
  assert.equal(en.applyFxToTakeBtn, 'Save Processed Take');
  assert.equal(en.previewEditedMix, 'Preview / Test Voice');
  assert.equal(en.activeVoiceLbl, 'Active Voice');
  assert.match(hi.sendToVideoEditorBtn, /[\u0900-\u097F]/);
  assert.match(hi.loadedTakeLbl, /[\u0900-\u097F]/);
  assert.match(hi.activeVoiceLbl, /[\u0900-\u097F]/);
  assert.match(hing.sendToVideoEditorBtn, /Video Editor/i);
});

test('Voice Effects & Mix single source of truth: neutral FX chain reset and live WebAudio node targets', () => {
  const neutral = createNeutralFxChainSettings(42);
  assert.equal(neutral.presetId, 'natural_clean');
  assert.equal(neutral.pitchSemitones, 0);
  assert.equal(neutral.paceRate, 1);
  assert.equal(neutral.eqClarityDb, 0);
  assert.equal(neutral.eqBassDb, 0);
  assert.equal(neutral.noiseGateThresholdDb, -60);
  assert.equal(neutral.compressorAmount, 0);
  assert.equal(neutral.reverbMix, 0);
  assert.equal(neutral.voiceVolume, 100);
  assert.equal(neutral.backgroundVolume, 42);

  const villainFx = buildFxChainSettings('trailer_sub_bass');
  const liveTargets = computeLiveFxNodeTargets(villainFx, false, 60, true);
  assert.equal(liveTargets.bassEqDb, villainFx.eqBassDb);
  assert.equal(liveTargets.clarityEqDb, villainFx.eqClarityDb);
  assert.ok(liveTargets.wetGain > 0);
  assert.ok(liveTargets.compressorRatio > 1);
  assert.equal(liveTargets.voiceGain, villainFx.voiceVolume / 100);
  assert.equal(liveTargets.backingGain, 0.6);

  // When A/B Dry bypass is enabled, FX nodes reset to unity dry while preserving backing mix level
  const dryTargets = computeLiveFxNodeTargets(villainFx, true, 60, true);
  assert.deepEqual(dryTargets, {
    bassEqDb: 0,
    clarityEqDb: 0,
    compressorThresholdDb: 0,
    compressorRatio: 1,
    dryGain: 1,
    wetGain: 0,
    voiceGain: 1,
    backingGain: 0.6,
  });
});

test('Mic stream verification, open-gate bypass, live input meter, and unmuted raw playback safety', () => {
  // 1. Empty / missing audio track returns mic_not_found
  const emptyDiag = inspectAndNormalizeMicStream({getAudioTracks: () => []});
  assert.equal(emptyDiag.hasActiveAudioTrack, false);
  assert.equal(emptyDiag.issueCode, 'mic_not_found');

  // 2. Disabled track is normalized back to enabled === true when readyState === 'live'
  const disabledTrack = {enabled: false, muted: false, readyState: 'live', label: 'Studio USB Mic'};
  const liveDiag = inspectAndNormalizeMicStream({getAudioTracks: () => [disabledTrack]});
  assert.equal(liveDiag.hasActiveAudioTrack, true);
  assert.equal(liveDiag.enabled, true);
  assert.equal(disabledTrack.enabled, true);
  assert.equal(liveDiag.deviceLabel, 'Studio USB Mic');

  // 3. Ended track fails gracefully as unavailable
  const endedDiag = inspectAndNormalizeMicStream({
    getAudioTracks: () => [{enabled: true, muted: false, readyState: 'ended', label: 'Headset'}],
  });
  assert.equal(endedDiag.hasActiveAudioTrack, false);
  assert.equal(endedDiag.issueCode, 'mic_unavailable');

  // 4. Supported MIME selection & fallback
  assert.equal(pickSupportedRecordingMimeType((m) => m === 'audio/mp4'), 'audio/mp4');
  assert.equal(pickSupportedRecordingMimeType(() => false), undefined);

  // 5. Open noise gate (-60 dB) must never attenuate soft vocal speech
  const softSpeech = new Float32Array([0.002, -0.002, 0.001, -0.001]);
  const openGated = applySmoothNoiseGate(softSpeech, -60, 44100);
  assert.ok(Math.abs(openGated[0] - 0.002) < 1e-6);

  // 6. Live input meter scaling & signal detection
  assert.equal(computeMicInputMeterPercent(-60), 0);
  assert.ok(computeMicInputMeterPercent(-18) > 70);
  assert.equal(hasAudibleMicInputSignal(-58, 0.0005), false);
  assert.equal(hasAudibleMicInputSignal(-30, 0.03), true);

  // 7. Audio element preparation forces unmuted full volume playback
  const mockAudio = {muted: true, volume: 0, preload: 'none'};
  prepareAudioElementForPlayback(mockAudio);
  assert.equal(mockAudio.muted, false);
  assert.equal(mockAudio.volume, 1);
  assert.equal(mockAudio.preload, 'auto');

  // 8. Localized Mic Check & Raw Playback strings
  const en = getUiStrings('English');
  const hi = getUiStrings('Hindi');
  const hing = getUiStrings('Hinglish');
  assert.equal(en.micCheckHeading, 'Mic Level & Raw Playback');
  assert.equal(en.testMicBtn, 'Test Mic');
  assert.equal(en.rawPlaybackBtn, 'Raw Playback');
  assert.match(hi.micCheckHeading, /[\u0900-\u097F]/);
  assert.match(hi.micNoSpeechWarning, /[\u0900-\u097F]/);
  assert.match(hing.micNoSpeechWarning, /mic/i);
});

test('Personal audio/video defaults, preset libraries, JSON import, and default SFX track persist cleanly', () => {
  const store = new Map<string, string>();
  const prevWin = (globalThis as {window?: unknown}).window;
  (globalThis as {window?: unknown}).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
  };

  try {
    // 1. Default Audio FX save/load/clear + bounds clamping
    const fx = sanitizeAudioFx({pitchSemitones: 99, reverbMix: 42, eqClarityDb: 5});
    assert.equal(fx.pitchSemitones, 12);
    assert.equal(fx.reverbMix, 42);
    assert.equal(saveDefaultAudioFx(fx), true);
    assert.equal(loadDefaultAudioFx()?.reverbMix, 42);

    // 2. Audio preset library save, import, delete
    const savedAudio = saveUserAudioPreset('Studio Podcast', fx);
    assert.equal(savedAudio.length, 1);
    assert.equal(savedAudio[0].name, 'Studio Podcast');
    const importedAudio = parseImportedAudioPresets(
      JSON.stringify([{name: 'Imported Villain', fx: {pitchSemitones: -4, eqBassDb: 8}}]),
    );
    assert.equal(importedAudio.length, 2);
    assert.equal(importedAudio[0].fx.pitchSemitones, -4);
    assert.equal(deleteUserAudioPreset(importedAudio[0].id).length, 1);
    assert.equal(loadUserAudioPresets().length, 1);
    clearDefaultAudioFx();
    assert.equal(loadDefaultAudioFx(), null);

    // 3. Default Video FX + preset library + import
    const vfx = sanitizeVideoFx({contrast: 145, tealOrange: true, blur: 99});
    assert.equal(vfx.blur, 15);
    assert.equal(vfx.tealOrange, true);
    assert.equal(saveDefaultVideoFx(vfx), true);
    assert.equal(loadDefaultVideoFx()?.contrast, 145);

    const savedVid = saveUserVideoPreset('Cinema Look', vfx);
    assert.equal(savedVid.length, 1);
    const importedVid = parseImportedVideoPresets(
      JSON.stringify({name: 'Noir Night', effects: {contrast: 160, saturation: 20}}),
    );
    assert.equal(importedVid.length, 2);
    assert.equal(importedVid[0].effects.saturation, 20);
    assert.equal(deleteUserVideoPreset(importedVid[0].id).length, 1);
    assert.equal(loadUserVideoPresets().length, 1);
    clearDefaultVideoFx();
    assert.equal(loadDefaultVideoFx(), null);

    // 4. Default SFX / BGM track persistence
    saveDefaultMusicTrackId('slot-sfx-whoosh');
    assert.equal(loadDefaultMusicTrackId(), 'slot-sfx-whoosh');
    saveDefaultMusicTrackId(null);
    assert.equal(loadDefaultMusicTrackId(), null);

    // 5. dialoguePunch removed cleanly from Video FX defaults
    assert.equal('dialoguePunch' in vfx, false);
  } finally {
    (globalThis as {window?: unknown}).window = prevWin;
  }
});

test('Launch readiness: Contact fallback, Practice Arena honesty, and empty SFX starter slot detection', async () => {
  // 1. Arena disables cash/gift claims and uses practice milestone badges
  assert.equal(ARENA_REWARD_CLAIMS_ENABLED, false);
  const state = createInitialArenaState();
  const lb = buildArenaLeaderboard(state, {totalXp: 0, avgScore: 80, totalRecordings: 0});
  assert.ok(lb.entries.every((e) => !/Cash Tier|Cash Bubble/i.test(e.seasonBadge)));

  // 2. Music library manifest slot detection
  assert.equal(
    isEmptyStarterSlotItem({id: 'slot-1', title: 'Slot', category: 'sfx', source: 'manifest', url: ''} as any),
    true,
  );
  assert.equal(
    isEmptyStarterSlotItem({id: 'track-1', title: 'Real', category: 'sfx', source: 'manifest', url: '/audio-library/sfx/hit.wav'} as any),
    false,
  );

  // 3. Contact handler returns honest 503 + mailto fallback when RESEND_API_KEY is unset
  const prevKey = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  try {
    let statusCode = 0;
    let payload = '';
    const mockReq = {
      method: 'POST',
      body: {
        name: 'Test Creator',
        email: 'creator@example.com',
        message: 'Testing the VoiceForge contact form fallback.',
      },
    } as any;
    const mockRes = {
      setHeader: () => {},
      get statusCode() {
        return statusCode;
      },
      set statusCode(v: number) {
        statusCode = v;
      },
      end: (chunk?: string) => {
        payload = chunk || '';
      },
    } as any;
    await contactHandler(mockReq, mockRes);
    assert.equal(statusCode, 503);
    const parsed = JSON.parse(payload) as {ok: boolean; emailServiceConfigured: boolean; mailtoUrl: string};
    assert.equal(parsed.ok, false);
    assert.equal(parsed.emailServiceConfigured, false);
    assert.match(parsed.mailtoUrl, /^mailto:support@voice-forge\.in\?/);
  } finally {
    if (prevKey !== undefined) process.env.RESEND_API_KEY = prevKey;
  }
});

test('Workspace mode persistence and 5-open guided onboarding cap behave strictly', () => {
  const store = new Map<string, string>();
  const prevWin = (globalThis as {window?: unknown}).window;
  (globalThis as {window?: unknown}).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, String(v)),
      removeItem: (k: string) => store.delete(k),
    },
  };
  try {
    assert.equal(loadWorkspaceMode(), null);
    saveWorkspaceMode('pro');
    assert.equal(loadWorkspaceMode(), 'pro');
    saveWorkspaceMode('practice');
    assert.equal(loadWorkspaceMode(), 'practice');

    for (let i = 1; i <= 5; i++) {
      const res = recordOnboardingVisit();
      assert.equal(res.visitCount, i);
      assert.equal(res.showGuide, true);
    }
    const sixth = recordOnboardingVisit();
    assert.equal(sixth.visitCount, 6);
    assert.equal(sixth.showGuide, false);

    dismissOnboardingGuidePermanently();
    assert.equal(recordOnboardingVisit().showGuide, false);

    // 15 global country voice models: 7 male, 7 female, 1 universal
    assert.equal(COUNTRY_VOICE_MODELS.length, 15);
    assert.equal(COUNTRY_VOICE_MODELS.filter((m) => m.gender === 'male').length, 7);
    assert.equal(COUNTRY_VOICE_MODELS.filter((m) => m.gender === 'female').length, 7);
    assert.equal(COUNTRY_VOICE_MODELS.filter((m) => m.gender === 'neutral').length, 1);

    saveUserVoiceProfile({
      name: 'My Sample',
      avgPitchHz: 148,
      stabilityScore: 86,
      preferredLanguage: 'Hindi',
      sampleDurationSec: 4.5,
      updatedAt: '2026-12-26T00:00:00Z',
    });
    assert.equal(loadUserVoiceProfile()?.avgPitchHz, 148);
    clearUserVoiceProfile();
    assert.equal(loadUserVoiceProfile(), null);

    // BandLab-style scene beat presets and prompt composer
    assert.ok(SCENE_BEAT_PRESETS.length >= 4);
    const horrorBeat = suggestBeatPatternFromPrompt('dark horror suspense chase');
    assert.equal(horrorBeat.scaleKey, 'Cm');
    assert.equal(horrorBeat.kick.length, 8);
  } finally {
    (globalThis as {window?: unknown}).window = prevWin;
  }
});



