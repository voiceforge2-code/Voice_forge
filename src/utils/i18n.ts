import enLocale from '../locales/en.json';
import hiLocale from '../locales/hi.json';
import hiEnLocale from '../locales/hi-en.json';
import jaLocale from '../locales/ja.json';
import koLocale from '../locales/ko.json';
import esLocale from '../locales/es.json';
import frLocale from '../locales/fr.json';
import deLocale from '../locales/de.json';
import arLocale from '../locales/ar.json';
import ptLocale from '../locales/pt.json';
import ruLocale from '../locales/ru.json';
import zhLocale from '../locales/zh.json';
import taLocale from '../locales/ta.json';
import teLocale from '../locales/te.json';
import bnLocale from '../locales/bn.json';
import mrLocale from '../locales/mr.json';
import guLocale from '../locales/gu.json';
import paLocale from '../locales/pa.json';
import urLocale from '../locales/ur.json';
import knLocale from '../locales/kn.json';
import mlLocale from '../locales/ml.json';
import orLocale from '../locales/or.json';
import asLocale from '../locales/as.json';
import itLocale from '../locales/it.json';
import trLocale from '../locales/tr.json';
import idLocale from '../locales/id.json';
import viLocale from '../locales/vi.json';
import thLocale from '../locales/th.json';
import nlLocale from '../locales/nl.json';
import plLocale from '../locales/pl.json';
import svLocale from '../locales/sv.json';
import noLocale from '../locales/no.json';
import elLocale from '../locales/el.json';
import heLocale from '../locales/he.json';
import faLocale from '../locales/fa.json';
import ukLocale from '../locales/uk.json';
import csLocale from '../locales/cs.json';
import roLocale from '../locales/ro.json';
import huLocale from '../locales/hu.json';
import fiLocale from '../locales/fi.json';
import swLocale from '../locales/sw.json';
import tlLocale from '../locales/tl.json';
import msLocale from '../locales/ms.json';
import neLocale from '../locales/ne.json';
import siLocale from '../locales/si.json';
import enGuidesLocale from '../locales/guides/en.json';

export type LocaleBundle = typeof enLocale;
export type UiStrings = LocaleBundle['ui'];

export interface GuideArticleLocaleItem {
  id: string;
  categoryId: string;
  title: string;
  category: string;
  readTime: string;
  publishedDate: string;
  summary: string;
  paragraphs: string[];
}

export interface GuideLocaleBundle {
  articles: Record<string, GuideArticleLocaleItem>;
}

type PartialLocaleData = Record<string, unknown>;

const LOCALE_BUNDLES: Record<string, PartialLocaleData> = {
  en: enLocale,
  hi: hiLocale,
  'hi-en': hiEnLocale,
  ja: jaLocale,
  ko: koLocale,
  es: esLocale,
  fr: frLocale,
  de: deLocale,
  ar: arLocale,
  pt: ptLocale,
  ru: ruLocale,
  zh: zhLocale,
  ta: taLocale,
  te: teLocale,
  bn: bnLocale,
  mr: mrLocale,
  gu: guLocale,
  pa: paLocale,
  ur: urLocale,
  kn: knLocale,
  ml: mlLocale,
  or: orLocale,
  as: asLocale,
  it: itLocale,
  tr: trLocale,
  id: idLocale,
  vi: viLocale,
  th: thLocale,
  nl: nlLocale,
  pl: plLocale,
  sv: svLocale,
  no: noLocale,
  el: elLocale,
  he: heLocale,
  fa: faLocale,
  uk: ukLocale,
  cs: csLocale,
  ro: roLocale,
  hu: huLocale,
  fi: fiLocale,
  sw: swLocale,
  tl: tlLocale,
  ms: msLocale,
  ne: neLocale,
  si: siLocale,
};

const NAME_TO_SLUG: Record<string, string> = {
  english: 'en',
  en: 'en',
  'en-us': 'en',
  'en-gb': 'en',
  hindi: 'hi',
  hi: 'hi',
  'हिन्दी': 'hi',
  hinglish: 'hi-en',
  'hi-en': 'hi-en',
  'hinglish (india)': 'hi-en',
  japanese: 'ja',
  ja: 'ja',
  '日本語': 'ja',
  korean: 'ko',
  ko: 'ko',
  '한국어': 'ko',
  spanish: 'es',
  es: 'es',
  'español': 'es',
  french: 'fr',
  fr: 'fr',
  'français': 'fr',
  german: 'de',
  de: 'de',
  deutsch: 'de',
  arabic: 'ar',
  ar: 'ar',
  'العربية': 'ar',
  portuguese: 'pt',
  pt: 'pt',
  'português': 'pt',
  russian: 'ru',
  ru: 'ru',
  'русский': 'ru',
  'mandarin chinese': 'zh',
  mandarin: 'zh',
  chinese: 'zh',
  zh: 'zh',
  'zh-cn': 'zh',
  'zh-hans': 'zh',
  '中文 (普通话)': 'zh',
  tamil: 'ta',
  ta: 'ta',
  'தமிழ்': 'ta',
  telugu: 'te',
  te: 'te',
  'తెలుగు': 'te',
  bengali: 'bn',
  bn: 'bn',
  'বাংলা': 'bn',
  marathi: 'mr',
  mr: 'mr',
  'मराठी': 'mr',
  gujarati: 'gu',
  gu: 'gu',
  'ગુજરાતી': 'gu',
  punjabi: 'pa',
  pa: 'pa',
  'ਪੰਜਾਬੀ': 'pa',
  urdu: 'ur',
  ur: 'ur',
  'اردو': 'ur',
  kannada: 'kn',
  kn: 'kn',
  'ಕನ್ನಡ': 'kn',
  malayalam: 'ml',
  ml: 'ml',
  'മലയാളം': 'ml',
  odia: 'or',
  or: 'or',
  'ଓଡ଼ିଆ': 'or',
  assamese: 'as',
  as: 'as',
  'অসমীয়া': 'as',
  italian: 'it',
  it: 'it',
  italiano: 'it',
  turkish: 'tr',
  tr: 'tr',
  'türkçe': 'tr',
  indonesian: 'id',
  id: 'id',
  'bahasa indonesia': 'id',
  vietnamese: 'vi',
  vi: 'vi',
  'tiếng việt': 'vi',
  thai: 'th',
  th: 'th',
  'ไทย': 'th',
  dutch: 'nl',
  nl: 'nl',
  nederlands: 'nl',
  polish: 'pl',
  pl: 'pl',
  polski: 'pl',
  swedish: 'sv',
  sv: 'sv',
  svenska: 'sv',
  norwegian: 'no',
  no: 'no',
  nb: 'no',
  norsk: 'no',
  greek: 'el',
  el: 'el',
  'ελληνικά': 'el',
  hebrew: 'he',
  he: 'he',
  iw: 'he',
  'עברית': 'he',
  persian: 'fa',
  farsi: 'fa',
  fa: 'fa',
  'فارسی': 'fa',
  ukrainian: 'uk',
  uk: 'uk',
  'українська': 'uk',
  czech: 'cs',
  cs: 'cs',
  'čeština': 'cs',
  romanian: 'ro',
  ro: 'ro',
  'română': 'ro',
  hungarian: 'hu',
  hu: 'hu',
  magyar: 'hu',
  finnish: 'fi',
  fi: 'fi',
  suomi: 'fi',
  swahili: 'sw',
  sw: 'sw',
  kiswahili: 'sw',
  tagalog: 'tl',
  filipino: 'tl',
  tl: 'tl',
  fil: 'tl',
  malay: 'ms',
  ms: 'ms',
  'bahasa melayu': 'ms',
  nepali: 'ne',
  ne: 'ne',
  'नेपाली': 'ne',
  sinhala: 'si',
  si: 'si',
  'සිංහල': 'si',
};

const SLUG_TO_BCP47: Record<string, string> = {
  en: 'en-US',
  hi: 'hi-IN',
  'hi-en': 'en-IN',
  ja: 'ja-JP',
  ko: 'ko-KR',
  es: 'es-ES',
  fr: 'fr-FR',
  de: 'de-DE',
  ar: 'ar-EG',
  pt: 'pt-BR',
  ru: 'ru-RU',
  zh: 'zh-CN',
  ta: 'ta-IN',
  te: 'te-IN',
  bn: 'bn-IN',
  mr: 'mr-IN',
  gu: 'gu-IN',
  pa: 'pa-IN',
  ur: 'ur-PK',
  kn: 'kn-IN',
  ml: 'ml-IN',
  or: 'or-IN',
  as: 'as-IN',
  it: 'it-IT',
  tr: 'tr-TR',
  id: 'id-ID',
  vi: 'vi-VN',
  th: 'th-TH',
  nl: 'nl-NL',
  pl: 'pl-PL',
  sv: 'sv-SE',
  no: 'nb-NO',
  el: 'el-GR',
  he: 'he-IL',
  fa: 'fa-IR',
  uk: 'uk-UA',
  cs: 'cs-CZ',
  ro: 'ro-RO',
  hu: 'hu-HU',
  fi: 'fi-FI',
  sw: 'sw-KE',
  tl: 'fil-PH',
  ms: 'ms-MY',
  ne: 'ne-NP',
  si: 'si-LK',
};

const RTL_SLUGS = new Set(['ar', 'ur', 'he', 'fa']);

const warnedMissingKeys = new Set<string>();

function isDevRuntime(): boolean {
  try {
    return Boolean((import.meta as unknown as {env?: {DEV?: boolean}}).env?.DEV);
  } catch {
    return false;
  }
}

export function resolveLocaleSlug(languageName: string | undefined | null): string {
  const cleaned = (languageName || '').trim().toLowerCase();
  if (!cleaned) return 'en';
  if (NAME_TO_SLUG[cleaned]) return NAME_TO_SLUG[cleaned];
  if (LOCALE_BUNDLES[cleaned]) return cleaned;
  return 'en';
}

export function getLocaleBcp47(languageName: string | undefined | null): string {
  const slug = resolveLocaleSlug(languageName);
  return SLUG_TO_BCP47[slug] || 'en-US';
}

export function getHtmlLangTag(languageName: string | undefined | null): string {
  const slug = resolveLocaleSlug(languageName);
  if (slug === 'hi-en') return 'en-IN';
  if (slug === 'zh') return 'zh-Hans';
  if (slug === 'no') return 'nb';
  return slug;
}

export function isRtlLanguage(languageName: string | undefined | null): boolean {
  return RTL_SLUGS.has(resolveLocaleSlug(languageName));
}

function getNestedValue(root: unknown, keyPath: string): unknown {
  if (!root || typeof root !== 'object' || !keyPath) return undefined;
  const segments = keyPath.split('.');
  let cur: unknown = root;
  for (const seg of segments) {
    if (!cur || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[seg];
  }
  return cur;
}

export function interpolateTemplate(
  template: string,
  vars?: Record<string, string | number>,
): string {
  if (!vars) return template;
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => {
    if (Object.prototype.hasOwnProperty.call(vars, key) && vars[key] !== undefined && vars[key] !== null) {
      return String(vars[key]);
    }
    return '';
  });
}

function lookupRawString(
  languageName: string | undefined | null,
  keyPath: string,
): string | undefined {
  const slug = resolveLocaleSlug(languageName);
  const targetBundle = LOCALE_BUNDLES[slug] || enLocale;
  const raw = getNestedValue(targetBundle, keyPath);
  if (typeof raw === 'string' && raw.length > 0) {
    return raw;
  }
  if (slug !== 'en') {
    if (isDevRuntime() && !warnedMissingKeys.has(`${slug}:${keyPath}`)) {
      warnedMissingKeys.add(`${slug}:${keyPath}`);
      console.warn(`[VoiceForge i18n] Missing translation key "${keyPath}" for locale "${slug}". Falling back to English.`);
    }
    const enRaw = getNestedValue(enLocale, keyPath);
    if (typeof enRaw === 'string') return enRaw;
  }
  const enFallback = getNestedValue(enLocale, keyPath);
  if (typeof enFallback === 'string') return enFallback;
  if (isDevRuntime() && !warnedMissingKeys.has(`en:${keyPath}`)) {
    warnedMissingKeys.add(`en:${keyPath}`);
    console.warn(`[VoiceForge i18n] Unknown master translation key "${keyPath}".`);
  }
  return undefined;
}

export function tKey(
  languageName: string | undefined | null,
  keyPath: string,
  vars?: Record<string, string | number>,
  fallback = '',
): string {
  const resolved = lookupRawString(languageName, keyPath);
  if (resolved !== undefined) {
    return interpolateTemplate(resolved, vars);
  }
  return interpolateTemplate(fallback, vars);
}

export function tPlural(
  languageName: string | undefined | null,
  baseKeyPath: string,
  count: number,
  vars?: Record<string, string | number>,
): string {
  const slug = resolveLocaleSlug(languageName);
  const bcp47 = getLocaleBcp47(languageName);
  let category: Intl.LDMLPluralRule = count === 1 ? 'one' : 'other';
  try {
    category = new Intl.PluralRules(bcp47).select(count);
  } catch {
    category = count === 1 ? 'one' : 'other';
  }
  const targetBundle = LOCALE_BUNDLES[slug] || enLocale;
  const formattedCount = formatLocaleNumber(languageName, count);
  const mergedVars: Record<string, string | number> = {
    count: formattedCount,
    ...vars,
  };

  const candidates = [
    `${baseKeyPath}_${category}`,
    `${baseKeyPath}_other`,
    `${baseKeyPath}_one`,
  ];
  for (const key of candidates) {
    const val = getNestedValue(targetBundle, key);
    if (typeof val === 'string' && val.length > 0) {
      return interpolateTemplate(val, mergedVars);
    }
  }
  const enVal =
    getNestedValue(enLocale, count === 1 ? `${baseKeyPath}_one` : `${baseKeyPath}_other`) ??
    getNestedValue(enLocale, `${baseKeyPath}_other`);
  if (typeof enVal === 'string') {
    return interpolateTemplate(enVal, mergedVars);
  }
  return String(formattedCount);
}

export function getLocaleSection<T>(
  languageName: string | undefined | null,
  sectionPath: string,
): T {
  const slug = resolveLocaleSlug(languageName);
  const enSection = getNestedValue(enLocale, sectionPath);
  if (slug === 'en') return enSection as T;
  const targetSection = getNestedValue(LOCALE_BUNDLES[slug], sectionPath);
  if (targetSection && typeof targetSection === 'object' && enSection && typeof enSection === 'object' && !Array.isArray(enSection)) {
    return deepMergeObjects(enSection as Record<string, unknown>, targetSection as Record<string, unknown>) as T;
  }
  return (targetSection ?? enSection) as T;
}

function deepMergeObjects(
  base: Record<string, unknown>,
  override: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {...base};
  for (const [k, v] of Object.entries(override)) {
    if (v === undefined || v === null || v === '') continue;
    const baseVal = result[k];
    if (
      v &&
      typeof v === 'object' &&
      !Array.isArray(v) &&
      baseVal &&
      typeof baseVal === 'object' &&
      !Array.isArray(baseVal)
    ) {
      result[k] = deepMergeObjects(
        baseVal as Record<string, unknown>,
        v as Record<string, unknown>,
      );
    } else {
      result[k] = v;
    }
  }
  return result;
}

export function getUiStrings(languageName: string): UiStrings {
  const raw = (languageName || '').trim().toLowerCase();
  const slug = raw ? (NAME_TO_SLUG[raw] || (LOCALE_BUNDLES[raw] ? raw : 'en')) : 'en';
  if (slug === 'en') return enLocale.ui;
  const bundleUi = (LOCALE_BUNDLES[slug] as {ui?: Partial<UiStrings>} | undefined)?.ui;
  if (!bundleUi) return enLocale.ui;
  return {...enLocale.ui, ...bundleUi};
}

export interface LocalizedMessage {
  key: string;
  vars?: Record<string, string | number>;
  literalFallback?: string;
}

export type UiMessage = LocalizedMessage | string | null | undefined;

export class LocalizedError extends Error {
  readonly key: string;
  readonly vars?: Record<string, string | number>;

  constructor(
    key: string,
    vars?: Record<string, string | number>,
    englishFallback?: string,
  ) {
    super(englishFallback || tKey('English', key, vars, key));
    this.name = 'LocalizedError';
    this.key = key;
    this.vars = vars;
  }
}

export function msg(
  key: string,
  vars?: Record<string, string | number>,
  literalFallback?: string,
): LocalizedMessage {
  return literalFallback !== undefined ? {key, vars, literalFallback} : {key, vars};
}

export function resolveUiMessage(
  languageName: string | undefined | null,
  message: UiMessage,
): string {
  if (!message) return '';
  if (typeof message === 'string') return message;
  return tKey(languageName, message.key, message.vars, message.literalFallback || '');
}

export function toUiMessage(
  err: unknown,
  fallbackKey: string,
  fallbackVars?: Record<string, string | number>,
): LocalizedMessage {
  if (err instanceof LocalizedError) {
    return msg(err.key, err.vars, err.message);
  }
  if (err && typeof err === 'object' && 'key' in err && typeof (err as {key?: unknown}).key === 'string') {
    const obj = err as {key: string; vars?: Record<string, string | number>; literalFallback?: string};
    return msg(obj.key, obj.vars, obj.literalFallback);
  }
  if (err instanceof Error && err.message) {
    return msg(fallbackKey, fallbackVars, err.message);
  }
  return msg(fallbackKey, fallbackVars);
}

export function formatLocaleNumber(
  languageName: string | undefined | null,
  value: number,
  options?: Intl.NumberFormatOptions,
): string {
  const safeVal = Number.isFinite(value) ? value : 0;
  try {
    return new Intl.NumberFormat(getLocaleBcp47(languageName), options).format(safeVal);
  } catch {
    return String(safeVal);
  }
}

export function formatLocalePercent(
  languageName: string | undefined | null,
  value0to100: number,
  decimals = 0,
  showSign = false,
): string {
  const safeVal = Number.isFinite(value0to100) ? value0to100 : 0;
  try {
    return new Intl.NumberFormat(getLocaleBcp47(languageName), {
      style: 'percent',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      signDisplay: showSign ? 'exceptZero' : 'auto',
    }).format(safeVal / 100);
  } catch {
    const num = safeVal.toFixed(decimals);
    return `${showSign && safeVal > 0 ? '+' : ''}${num}%`;
  }
}

export function formatLocaleSeconds(
  languageName: string | undefined | null,
  seconds: number,
  decimals = 1,
): string {
  const safeVal = Number.isFinite(seconds) ? seconds : 0;
  try {
    return new Intl.NumberFormat(getLocaleBcp47(languageName), {
      style: 'unit',
      unit: 'second',
      unitDisplay: 'narrow',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(safeVal);
  } catch {
    return `${safeVal.toFixed(decimals)}s`;
  }
}

export function formatLocaleMs(
  languageName: string | undefined | null,
  ms: number,
  showSign = false,
): string {
  const safeVal = Math.round(Number.isFinite(ms) ? ms : 0);
  try {
    return new Intl.NumberFormat(getLocaleBcp47(languageName), {
      style: 'unit',
      unit: 'millisecond',
      unitDisplay: 'narrow',
      maximumFractionDigits: 0,
      signDisplay: showSign ? 'exceptZero' : 'auto',
    }).format(safeVal);
  } catch {
    return `${showSign && safeVal > 0 ? '+' : ''}${safeVal}ms`;
  }
}

export function formatLocaleDate(
  languageName: string | undefined | null,
  input: Date | number | string,
  options?: Intl.DateTimeFormatOptions,
): string {
  const dt = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(dt.getTime())) return String(input ?? '');
  try {
    return new Intl.DateTimeFormat(
      getLocaleBcp47(languageName),
      options || {month: 'short', day: 'numeric', year: 'numeric'},
    ).format(dt);
  } catch {
    return dt.toLocaleDateString();
  }
}

export function formatLocaleTime(
  languageName: string | undefined | null,
  input: Date | number | string,
  options?: Intl.DateTimeFormatOptions,
): string {
  const dt = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(dt.getTime())) return String(input ?? '');
  try {
    return new Intl.DateTimeFormat(
      getLocaleBcp47(languageName),
      options || {hour: '2-digit', minute: '2-digit'},
    ).format(dt);
  } catch {
    return dt.toLocaleTimeString();
  }
}

export function createTranslator(languageName: string | undefined | null) {
  return {
    lang: languageName || 'English',
    slug: resolveLocaleSlug(languageName),
    bcp47: getLocaleBcp47(languageName),
    isRtl: isRtlLanguage(languageName),
    ui: getUiStrings(languageName || 'English'),
    t: (keyPath: string, vars?: Record<string, string | number>, fallback = '') =>
      tKey(languageName, keyPath, vars, fallback),
    tp: (baseKeyPath: string, count: number, vars?: Record<string, string | number>) =>
      tPlural(languageName, baseKeyPath, count, vars),
    msg: (message: UiMessage) => resolveUiMessage(languageName, message),
    num: (val: number, opts?: Intl.NumberFormatOptions) => formatLocaleNumber(languageName, val, opts),
    pct: (val: number, dec = 0, sign = false) => formatLocalePercent(languageName, val, dec, sign),
    sec: (val: number, dec = 1) => formatLocaleSeconds(languageName, val, dec),
    ms: (val: number, sign = false) => formatLocaleMs(languageName, val, sign),
    date: (d: Date | number | string, opts?: Intl.DateTimeFormatOptions) => formatLocaleDate(languageName, d, opts),
    time: (d: Date | number | string, opts?: Intl.DateTimeFormatOptions) => formatLocaleTime(languageName, d, opts),
  };
}

// ── Dynamic Guide Bundle Loader (splits 44 long-form guide locales into lazy Vite chunks) ──

const GUIDE_CACHE = new Map<string, GuideLocaleBundle>([
  ['en', enGuidesLocale as GuideLocaleBundle],
]);

const GUIDE_LOADERS: Record<string, () => Promise<{default: GuideLocaleBundle}>> = {
  en: async () => ({default: enGuidesLocale as GuideLocaleBundle}),
  hi: () => import('../locales/guides/hi.json'),
  'hi-en': () => import('../locales/guides/hi-en.json'),
  ja: () => import('../locales/guides/ja.json'),
  ko: () => import('../locales/guides/ko.json'),
  es: () => import('../locales/guides/es.json'),
  fr: () => import('../locales/guides/fr.json'),
  de: () => import('../locales/guides/de.json'),
  ar: () => import('../locales/guides/ar.json'),
  pt: () => import('../locales/guides/pt.json'),
  ru: () => import('../locales/guides/ru.json'),
  zh: () => import('../locales/guides/zh.json'),
  ta: () => import('../locales/guides/ta.json'),
  te: () => import('../locales/guides/te.json'),
  bn: () => import('../locales/guides/bn.json'),
  mr: () => import('../locales/guides/mr.json'),
  gu: () => import('../locales/guides/gu.json'),
  pa: () => import('../locales/guides/pa.json'),
  ur: () => import('../locales/guides/ur.json'),
  kn: () => import('../locales/guides/kn.json'),
  ml: () => import('../locales/guides/ml.json'),
  or: () => import('../locales/guides/or.json'),
  as: () => import('../locales/guides/as.json'),
  it: () => import('../locales/guides/it.json'),
  tr: () => import('../locales/guides/tr.json'),
  id: () => import('../locales/guides/id.json'),
  vi: () => import('../locales/guides/vi.json'),
  th: () => import('../locales/guides/th.json'),
  nl: () => import('../locales/guides/nl.json'),
  pl: () => import('../locales/guides/pl.json'),
  sv: () => import('../locales/guides/sv.json'),
  no: () => import('../locales/guides/no.json'),
  el: () => import('../locales/guides/el.json'),
  he: () => import('../locales/guides/he.json'),
  fa: () => import('../locales/guides/fa.json'),
  uk: () => import('../locales/guides/uk.json'),
  cs: () => import('../locales/guides/cs.json'),
  ro: () => import('../locales/guides/ro.json'),
  hu: () => import('../locales/guides/hu.json'),
  fi: () => import('../locales/guides/fi.json'),
  sw: () => import('../locales/guides/sw.json'),
  tl: () => import('../locales/guides/tl.json'),
  ms: () => import('../locales/guides/ms.json'),
  ne: () => import('../locales/guides/ne.json'),
  si: () => import('../locales/guides/si.json'),
};

export function getLocalizedGuideArticlesSync(
  languageName: string | undefined | null,
): GuideArticleLocaleItem[] {
  const slug = resolveLocaleSlug(languageName);
  const enArticles = (enGuidesLocale as GuideLocaleBundle).articles;
  const cached = GUIDE_CACHE.get(slug);
  if (!cached || slug === 'en') {
    return Object.values(enArticles);
  }
  return Object.keys(enArticles).map((id) => cached.articles?.[id] || enArticles[id]);
}

export async function loadLocalizedGuideArticles(
  languageName: string | undefined | null,
): Promise<GuideArticleLocaleItem[]> {
  const slug = resolveLocaleSlug(languageName);
  if (!GUIDE_CACHE.has(slug) && GUIDE_LOADERS[slug]) {
    try {
      const mod = await GUIDE_LOADERS[slug]();
      if (mod?.default?.articles) {
        GUIDE_CACHE.set(slug, mod.default);
      }
    } catch {
      if (isDevRuntime()) {
        console.warn(`[VoiceForge i18n] Could not load guide bundle for "${slug}".`);
      }
    }
  }
  return getLocalizedGuideArticlesSync(languageName);
}
