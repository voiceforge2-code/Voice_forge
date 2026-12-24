#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const esbuild = require('esbuild');

const args = process.argv.slice(2);
const localesOnly = args.includes('--locales-only');
const onlyFilterArg = args.find((a) => a.startsWith('--only='));
const onlySlugs = onlyFilterArg
  ? new Set(onlyFilterArg.slice('--only='.length).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))
  : null;

const root = process.cwd();
const enPath = path.join(root, 'src/locales/en.json');
const enGuidesPath = path.join(root, 'src/locales/guides/en.json');

const enData = JSON.parse(fs.readFileSync(enPath, 'utf8'));
const enGuides = JSON.parse(fs.readFileSync(enGuidesPath, 'utf8'));

// Exact expected slugs matching SUPPORTED_LANGUAGES
const TARGET_SLUGS = [
  'hi', 'hi-en', 'ja', 'ko', 'es', 'fr', 'de', 'ar', 'pt', 'ru',
  'zh', 'ta', 'te', 'bn', 'mr', 'gu', 'pa', 'ur', 'kn', 'ml',
  'or', 'as', 'it', 'tr', 'id', 'vi', 'th', 'nl', 'pl', 'sv',
  'no', 'el', 'he', 'fa', 'uk', 'cs', 'ro', 'hu', 'fi', 'sw',
  'tl', 'ms', 'ne', 'si',
];

// Legitimate universal/brand/format/structural leaf strings that may match English across locales
const UNIVERSAL_IDENTICAL_ALLOWLIST = new Set([
  'VoiceForge',
  'VoiceForge v3',
  'VoiceForge™',
  'Voice & Dub Forge',
  'Voice & Dub Forge™',
  'Voice & Dub Forge - AI Vocal & Dubbing Studio',
  'AI VOCAL STUDIO',
  'voice-forge.in',
  'support@voice-forge.in',
  'Gemini',
  'Claude',
  'OpenAI',
  'OpenRouter',
  'Groq',
  'Puck',
  'Charon',
  'Kore',
  'Fenrir',
  'Zephyr',
  'Google Gemini (AI Studio)',
  'Anthropic Claude',
  'Spotify',
  'DELETE',
  'HTTPS',
  'AI',
  'AI Avg',
  'AI Studio',
  'SFX',
  'BYOK',
  'DSP',
  'EQ',
  'FX',
  'OLA',
  'TTS',
  'ADR',
  'WPM',
  'XP',
  'Hz',
  'dB',
  'OK',
  '·',
  '--',
  'name@domain.com',
  'sk-...',
  'AIzaSy...',
  'sk-ant-api03-...',
  'sk-proj-...',
  'sk-or-v1-...',
  'gsk_...',
  '.WAV',
  '.MP3',
  '.WebM',
  '.SRT',
  'MP4, WebM, MOV',
  '{{val}}%',
  '{{count}}',
]);

// Keys whose English value is structural ID, short unit formula, or character name
const ALLOWED_SAME_KEY_REGEX = /(^legal\.docs\.[^.]+\.id$|^articles\.[^.]+\.(id|categoryId)$|^arena\.botTags\.|^header\.languageMenuAria$|^meta\.separatorDot$|^telemetry\.noValue$|^coach\.rawAudioBadge$|^settings\.providers\.(gemini|claude|openai|openrouter|groq)\.name$|^settings\.providers\.(gemini|claude|openai|openrouter|groq)\.shortName$|^videoEditor\.(fxBadge|pos|style)|^voiceEditor\.fxBadge)/;

// Pure placeholder / punctuation / technical short formula check
function isTechnicalOrSymbolOnly(str) {
  const stripped = str.replace(/\{\{\s*[a-zA-Z0-9_]+\s*\}\}/g, '').replace(/[0-9%.,:;+\-–—·/()[\]\s°Δ×x]/g, '');
  if (!stripped) return true;
  if (/^(Hz|dB|st|ms|s|px|WPM|XP|MB|LV|Lv\.|URL|ID|AI|FX|EQ|DSP|OLA|TTS|ADR|API|WebM|WAV|MP3|SRT|OK|SFX|A\/B|1v1|2v2|4v4|8v8)+$/i.test(stripped)) {
    return true;
  }
  return false;
}

function flattenLeaves(obj, prefix = '', out = new Map()) {
  if (typeof obj === 'string') {
    out.set(prefix, obj);
    return out;
  }
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => flattenLeaves(item, `${prefix}.${idx}`, out));
    return out;
  }
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      const next = prefix ? `${prefix}.${k}` : k;
      flattenLeaves(v, next, out);
    }
  }
  return out;
}

function extractPlaceholders(str) {
  return [...str.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)].map((m) => m[1]).sort();
}

const enLeaves = flattenLeaves(enData);
const enGuideLeaves = flattenLeaves(enGuides);

let totalErrors = 0;

function checkLocaleBundle(slug, enMap, targetObj, labelPrefix) {
  const targetMap = flattenLeaves(targetObj);
  const errors = [];

  for (const [key, enVal] of enMap.entries()) {
    const tVal = targetMap.get(key);
    if (typeof tVal !== 'string' || tVal.trim().length === 0) {
      errors.push(`[${slug}] Missing or empty ${labelPrefix} key: ${key}`);
      continue;
    }

    const enVars = extractPlaceholders(enVal);
    const tVars = extractPlaceholders(tVal);
    if (JSON.stringify(enVars) !== JSON.stringify(tVars)) {
      errors.push(`[${slug}] Placeholder mismatch at ${key}: expected {{${enVars.join(',')}}}, got {{${tVars.join(',')}}}`);
    }

    // Check identical English strings
    const normEn = enVal.trim();
    const normTarget = tVal.trim();
    if (normTarget === normEn) {
      if (
        UNIVERSAL_IDENTICAL_ALLOWLIST.has(normEn) ||
        ALLOWED_SAME_KEY_REGEX.test(key) ||
        isTechnicalOrSymbolOnly(normEn)
      ) {
        continue;
      }
      // Cognates in Romance/Germanic or short 1-word technical UI words like 'Studio'/'Arena'/'Pause'/'Compressor'/'Normal' etc. vs Hinglish
      if (slug === 'hi-en') {
        // Hinglish legitimately shares crisp UI nouns and terms with English,
        // but full multi-sentence English docs/guides/descriptions >= 9 words must be localized into Hinglish.
        const wordCount = normEn.split(/\s+/).length;
        if (wordCount <= 8) continue;
      } else {
        // Single capitalized international cognates across European/SEA languages (<= 1 word and < 14 chars, e.g. "Audio", "Studio", "Video", "Menu", "Original", "Neutral", "Radio", "Safari", "Android")
        const isSingleCognateWord = !/\s/.test(normEn) && /^(Audio|Video|Studio|Radio|Arena|Normal|Original|Neutral|Fit|Mix|Solo|Mute|Loop|Trim|Start|Stop|Pause|Reset|Desktop|Mobile|Online|Offline|Standard|Format|Total|Status|Score|Streak|XP|Gemini|Claude|Groq|Email|Password|Profile|Privacy|Disclaimer|Contact|OK|Cyberpunk|Shorts|Noir)$/i.test(normEn);
        if (isSingleCognateWord) continue;
      }
      errors.push(`[${slug}] Untranslated English in ${labelPrefix} key "${key}": ${JSON.stringify(normEn.slice(0, 70))}`);
    }
  }

  for (const key of targetMap.keys()) {
    if (!enMap.has(key)) {
      // Permit CLDR extra plural variants when sibling _other exists in enMap
      const pluralSibling = key.replace(/_(zero|one|two|few|many|other)$/, '_other');
      if (pluralSibling !== key && enMap.has(pluralSibling)) continue;
      errors.push(`[${slug}] Extra unexpected ${labelPrefix} key not in en: ${key}`);
    }
  }

  return errors;
}

const slugsToCheck = onlySlugs
  ? TARGET_SLUGS.filter((s) => onlySlugs.has(s))
  : TARGET_SLUGS;

for (const slug of slugsToCheck) {
  const uiPath = path.join(root, `src/locales/${slug}.json`);
  const gPath = path.join(root, `src/locales/guides/${slug}.json`);

  if (!fs.existsSync(uiPath)) {
    console.error(`[${slug}] Missing file src/locales/${slug}.json`);
    totalErrors++;
  } else {
    try {
      const target = JSON.parse(fs.readFileSync(uiPath, 'utf8'));
      const errs = checkLocaleBundle(slug, enLeaves, target, 'locale');
      if (errs.length) {
        console.error(`❌ src/locales/${slug}.json (${errs.length} issues):`);
        errs.slice(0, 15).forEach((e) => console.error('   ' + e));
        if (errs.length > 15) console.error(`   ... +${errs.length - 15} more`);
        totalErrors += errs.length;
      } else {
        console.log(`✅ src/locales/${slug}.json OK (${enLeaves.size} keys)`);
      }
    } catch (e) {
      console.error(`❌ Invalid JSON in src/locales/${slug}.json:`, e.message);
      totalErrors++;
    }
  }

  if (!fs.existsSync(gPath)) {
    console.error(`[${slug}] Missing guide file src/locales/guides/${slug}.json`);
    totalErrors++;
  } else {
    try {
      const gTarget = JSON.parse(fs.readFileSync(gPath, 'utf8'));
      const gErrs = checkLocaleBundle(slug, enGuideLeaves, gTarget, 'guides');
      if (gErrs.length) {
        console.error(`❌ src/locales/guides/${slug}.json (${gErrs.length} issues):`);
        gErrs.slice(0, 10).forEach((e) => console.error('   ' + e));
        if (gErrs.length > 10) console.error(`   ... +${gErrs.length - 10} more`);
        totalErrors += gErrs.length;
      } else {
        console.log(`✅ src/locales/guides/${slug}.json OK (${enGuideLeaves.size} strings)`);
      }
    } catch (e) {
      console.error(`❌ Invalid JSON in src/locales/guides/${slug}.json:`, e.message);
      totalErrors++;
    }
  }
}

if (!localesOnly) {
  // Scan src/App.tsx and src/components/*.tsx for unlocalized JSX text, hardcoded UI attrs, and inline language branches
  const compFiles = [
    path.join(root, 'src/App.tsx'),
    ...fs.readdirSync(path.join(root, 'src/components'))
      .filter((f) => f.endsWith('.tsx'))
      .sort()
      .map((f) => path.join(root, 'src/components', f)),
  ];

  let codeIssues = 0;
  for (const fullPath of compFiles) {
    const relPath = path.relative(root, fullPath);
    const src = fs.readFileSync(fullPath, 'utf8');
    const lines = src.split(/\r?\n/);

    // 1. Check banned inline language checks (components should consume tKey / getUiStrings / getLocaleSection)
    lines.forEach((line, idx) => {
      if (/\b(isHindi|isHinglish)\b/.test(line)) {
        console.error(`❌ ${relPath}:${idx + 1}: Forbidden inline language branch (isHindi/isHinglish)`);
        codeIssues++;
      }
      // Check unlocalized setter calls with raw quoted sentences
      if (/\b(setErrorMsg|setNoticeMsg|setInfoMsg|setSceneError|setSceneNotice|setMicError|setAnalysisError|setExportStatus|setTakeExportNotice|setDemoError|setCoachSpeechNotice|setImportError)\(\s*(['"`])[A-Z][a-zA-Z0-9 ,.!?:;()\-–—'"]{4,}\2/.test(line)) {
        console.error(`❌ ${relPath}:${idx + 1}: Raw English string passed directly to state message setter -> ${line.trim().slice(0, 100)}`);
        codeIssues++;
      }
    });

    // 2. Check hardcoded UI strings in transpiled React.createElement calls
    const js = esbuild.transformSync(src, {loader: 'tsx', jsx: 'transform'}).code;
    const ceMatches = js.split('\n');
    for (const ln of ceMatches) {
      if (!ln.includes('React.createElement(') && !ln.includes('createElement(')) continue;
      // Check UI props in React.createElement props object
      for (const m of ln.matchAll(/\b(placeholder|aria-label|title|alt|label|sublabel):\s*"([^"]+)"/g)) {
        const val = m[2].trim();
        if (val && /[A-Za-z]{2,}/.test(val) && !/^(VoiceForge|Gemini|Claude|OpenAI|name@domain\.com|••••••••|VF-|0\.|•+)$/.test(val)) {
          console.error(`❌ ${relPath}: Hardcoded attr ${m[1]}=${JSON.stringify(val)}`);
          codeIssues++;
        }
      }
      // Check string literal children inside createElement(...)
      const argsIdx = ln.indexOf('{');
      const tail = argsIdx !== -1 ? ln : ln;
      for (const m of tail.matchAll(/,\s*"([A-Z][A-Za-z0-9 ,.!?:;()/\-–—'%&+]{2,})"(?=[,)])/g)) {
        const val = m[1].trim();
        if (/^(VoiceForge|VoiceForge v3|VoiceForge Logo|Gemini|Claude|OpenAI|Groq|OpenRouter|DELETE|WPM|XP|Hz|dB|SFX|MV|OK|WebM|WAV|MP3|SRT|Lv\.|1v1|2v2|4v4|8v8)$/.test(val)) continue;
        if (/^(bg-|text-|border-|flex|grid|rounded|font-|vf-)/.test(val)) continue;
        console.error(`❌ ${relPath}: Hardcoded JSX text child ${JSON.stringify(val)}`);
        codeIssues++;
      }
    }
  }
  totalErrors += codeIssues;
}

if (totalErrors > 0) {
  console.error(`\n❌ i18n check failed with ${totalErrors} error(s).`);
  process.exit(1);
}
console.log('\n🎉 All checked i18n assertions passed!');
