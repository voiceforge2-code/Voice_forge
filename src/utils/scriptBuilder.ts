import type {ScriptCueLine} from '../data/voiceCatalog';
import {tKey} from './i18n';

const CJK_THAI_CHAR_REGEX =
  /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af\u0e00-\u0e7f]/g;

/**
 * Estimates spoken word-equivalent units across space-delimited scripts (English, Hindi, Spanish, etc.)
 * as well as CJK (Japanese, Mandarin, Korean) and Thai character-based scripts.
 */
export function estimateSpeakingUnits(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;

  const cjkThaiMatches = cleaned.match(CJK_THAI_CHAR_REGEX);
  const cjkThaiCount = cjkThaiMatches ? cjkThaiMatches.length : 0;

  const nonCjkText = cleaned.replace(CJK_THAI_CHAR_REGEX, ' ').trim();
  const spaceWords = nonCjkText ? nonCjkText.split(/\s+/).filter(Boolean).length : 0;

  // ~2.2 CJK/Thai glyphs roughly correspond to one spoken word cadence unit
  const estimated = spaceWords + Math.ceil(cjkThaiCount / 2.2);
  return Math.max(2, estimated);
}

/**
 * Parses a raw user-pasted script (single paragraph or multi-line with optional Unicode "SPEAKER: line" format)
 * into timed ScriptCueLine entries calibrated to targetWpm.
 */
export function buildTimedScriptLines(
  rawText: string,
  targetWpm = 135,
  defaultSpeaker?: string,
  uiLanguage = 'English',
): {lines: ScriptCueLine[]; totalDurationSec: number} {
  const safeSpeaker = defaultSpeaker || tKey(uiLanguage, 'drill.defaultSpeaker', undefined, 'TALENT');
  const defaultCue = tKey(uiLanguage, 'drill.scriptBuilderCue', undefined, 'Deliver clearly with natural breath phrasing');
  const safeWpm = Math.max(70, Math.min(240, Number(targetWpm) || 135));
  const rawChunks = rawText
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const segments: string[] = [];
  if (rawChunks.length === 1 && rawChunks[0].length > 90) {
    const sentences = rawChunks[0]
      .split(/(?<=[.!?।。！？])\s*/u)
      .map((s) => s.trim())
      .filter(Boolean);
    segments.push(...(sentences.length > 0 ? sentences : rawChunks));
  } else {
    segments.push(...rawChunks);
  }

  if (segments.length === 0) {
    return {lines: [], totalDurationSec: 15};
  }

  const lines: ScriptCueLine[] = [];
  let cursorSec = 0;

  segments.forEach((segment, idx) => {
    let speaker = safeSpeaker;
    let text = segment;

    // Supports Latin, Devanagari, CJK, Arabic, Cyrillic, etc. speaker labels with : or full-width ：
    const colonMatch = segment.match(/^([\p{L}\p{N}\p{M} _.-]{1,28})\s*[:：]\s*(.+)$/u);
    if (colonMatch) {
      speaker = colonMatch[1].trim().toUpperCase();
      text = colonMatch[2].trim();
    }

    const words = estimateSpeakingUnits(text);
    const estDuration = Math.max(2.5, Math.round(((words / safeWpm) * 60 + 0.8) * 10) / 10);
    const startSec = Number(cursorSec.toFixed(1));
    const endSec = Number((cursorSec + estDuration).toFixed(1));

    lines.push({
      id: `custom-line-${idx + 1}`,
      speaker,
      text,
      emotionCue: defaultCue,
      startSec,
      endSec,
    });

    cursorSec = endSec + 0.5;
  });

  const totalDurationSec = Math.max(5, Math.ceil(cursorSec));
  return {lines, totalDurationSec};
}

/**
 * Validates and normalizes AI-returned or translated ScriptCueLine arrays so empty texts
 * or negative/overlapping timestamps never break the Dub Studio cue timeline.
 */
export function validateAndNormalizeDrillLines(
  rawLines: unknown,
  targetDurationSec = 20,
  targetWpm = 135,
  uiLanguage = 'English',
): ScriptCueLine[] {
  if (!Array.isArray(rawLines)) return [];
  const defaultSpeaker = tKey(uiLanguage, 'drill.defaultSpeaker', undefined, 'TALENT');
  const neutralCue = tKey(uiLanguage, 'drill.scriptBuilderNeutralCue', undefined, 'Natural expressive delivery');
  const cleaned = rawLines
    .filter((item): item is Partial<ScriptCueLine> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `cue-${idx + 1}`,
      speaker:
        typeof item.speaker === 'string' && item.speaker.trim()
          ? item.speaker.trim().toUpperCase()
          : defaultSpeaker,
      text: typeof item.text === 'string' ? item.text.trim() : '',
      emotionCue:
        typeof item.emotionCue === 'string' && item.emotionCue.trim()
          ? item.emotionCue.trim()
          : neutralCue,
      startSec: Number(item.startSec),
      endSec: Number(item.endSec),
    }))
    .filter((item) => item.text.length > 0);

  if (cleaned.length === 0) return [];

  const safeMax = Math.max(5, Number(targetDurationSec) || 20);
  const safeWpm = Math.max(70, Math.min(240, Number(targetWpm) || 135));
  let cursor = 0;

  return cleaned.map((line) => {
    const rawStartValid = Number.isFinite(line.startSec) && line.startSec >= cursor;
    const startSec = Number((rawStartValid ? Math.min(safeMax - 1, line.startSec) : cursor).toFixed(1));
    const estLen = Math.max(
      1.8,
      Math.round(((estimateSpeakingUnits(line.text) / safeWpm) * 60 + 0.6) * 10) / 10,
    );
    const rawEndValid = Number.isFinite(line.endSec) && line.endSec > startSec + 0.4;
    const endSec = Number(
      Math.min(safeMax + 5, rawEndValid ? line.endSec : startSec + estLen).toFixed(1),
    );
    cursor = Number((endSec + 0.3).toFixed(1));
    return {
      id: line.id,
      speaker: line.speaker,
      text: line.text,
      emotionCue: line.emotionCue,
      startSec,
      endSec,
    };
  });
}
