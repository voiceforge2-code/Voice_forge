export type AllowedFontId =
  | 'playfair'
  | 'montserrat'
  | 'poppins'
  | 'bebas'
  | 'lobster'
  | 'pacifico'
  | 'raleway'
  | 'abril'
  | 'dancing'
  | 'oswald';

export type PageTypographyKey =
  | 'home'
  | 'studio'
  | 'voice_editor'
  | 'video_editor'
  | 'drill'
  | 'arena'
  | 'progress'
  | 'guides'
  | 'settings'
  | 'legal';

export const ALLOWED_FONT_IDS: readonly AllowedFontId[] = [
  'playfair',
  'montserrat',
  'poppins',
  'bebas',
  'lobster',
  'pacifico',
  'raleway',
  'abril',
  'dancing',
  'oswald',
] as const;

export const ALLOWED_FONT_DISPLAY_NAMES: Record<AllowedFontId, string> = {
  playfair: 'Playfair Display',
  montserrat: 'Montserrat',
  poppins: 'Poppins',
  bebas: 'Bebas Neue',
  lobster: 'Lobster',
  pacifico: 'Pacifico',
  raleway: 'Raleway',
  abril: 'Abril Fatface',
  dancing: 'Dancing Script',
  oswald: 'Oswald',
};

export const FONT_CSS_CLASS: Record<AllowedFontId, string> = {
  playfair: 'vf-font-playfair',
  montserrat: 'vf-font-montserrat',
  poppins: 'vf-font-poppins',
  bebas: 'vf-font-bebas',
  lobster: 'vf-font-lobster',
  pacifico: 'vf-font-pacifico',
  raleway: 'vf-font-raleway',
  abril: 'vf-font-abril',
  dancing: 'vf-font-dancing',
  oswald: 'vf-font-oswald',
};

/**
 * Distinct 10-font rotation order per page/view so:
 * 1) Consecutive cards 0..9 on any single page NEVER repeat a font.
 * 2) Switching pages rotates font pairings intentionally for strong page-to-page variety.
 */
export const PAGE_FONT_ORDERS: Record<PageTypographyKey, readonly AllowedFontId[]> = {
  home: [
    'bebas',
    'playfair',
    'oswald',
    'abril',
    'lobster',
    'raleway',
    'pacifico',
    'dancing',
    'montserrat',
    'poppins',
  ],
  studio: [
    'oswald',
    'playfair',
    'raleway',
    'abril',
    'poppins',
    'bebas',
    'dancing',
    'montserrat',
    'lobster',
    'pacifico',
  ],
  voice_editor: [
    'montserrat',
    'abril',
    'poppins',
    'bebas',
    'playfair',
    'lobster',
    'oswald',
    'pacifico',
    'raleway',
    'dancing',
  ],
  video_editor: [
    'abril',
    'oswald',
    'raleway',
    'pacifico',
    'montserrat',
    'playfair',
    'bebas',
    'poppins',
    'dancing',
    'lobster',
  ],
  drill: [
    'lobster',
    'bebas',
    'playfair',
    'poppins',
    'oswald',
    'dancing',
    'raleway',
    'abril',
    'pacifico',
    'montserrat',
  ],
  arena: [
    'bebas',
    'oswald',
    'abril',
    'lobster',
    'playfair',
    'montserrat',
    'dancing',
    'raleway',
    'pacifico',
    'poppins',
  ],
  progress: [
    'montserrat',
    'playfair',
    'bebas',
    'raleway',
    'pacifico',
    'oswald',
    'lobster',
    'poppins',
    'abril',
    'dancing',
  ],
  guides: [
    'playfair',
    'raleway',
    'dancing',
    'abril',
    'poppins',
    'oswald',
    'pacifico',
    'montserrat',
    'lobster',
    'bebas',
  ],
  settings: [
    'raleway',
    'montserrat',
    'poppins',
    'oswald',
    'playfair',
    'bebas',
    'abril',
    'pacifico',
    'dancing',
    'lobster',
  ],
  legal: [
    'playfair',
    'poppins',
    'raleway',
    'montserrat',
    'dancing',
    'oswald',
    'abril',
    'bebas',
    'pacifico',
    'lobster',
  ],
};

export interface PageTypographyProfile {
  pageHeroFont: AllowedFontId;
  pageHeroClass: string;
  sectionHeaderClass: string;
  bodyClass: string;
  kickerClass: string;
  statClass: string;
}

const PAGE_ROLE_PROFILES: Record<
  PageTypographyKey,
  {hero: AllowedFontId; section: AllowedFontId; body: AllowedFontId; kicker: AllowedFontId; stat: AllowedFontId}
> = {
  home: {hero: 'bebas', section: 'playfair', body: 'poppins', kicker: 'raleway', stat: 'montserrat'},
  studio: {hero: 'oswald', section: 'abril', body: 'raleway', kicker: 'montserrat', stat: 'oswald'},
  voice_editor: {hero: 'montserrat', section: 'playfair', body: 'poppins', kicker: 'oswald', stat: 'montserrat'},
  video_editor: {hero: 'abril', section: 'oswald', body: 'raleway', kicker: 'montserrat', stat: 'poppins'},
  drill: {hero: 'lobster', section: 'bebas', body: 'poppins', kicker: 'raleway', stat: 'oswald'},
  arena: {hero: 'bebas', section: 'oswald', body: 'montserrat', kicker: 'raleway', stat: 'montserrat'},
  progress: {hero: 'playfair', section: 'montserrat', body: 'raleway', kicker: 'oswald', stat: 'montserrat'},
  guides: {hero: 'playfair', section: 'abril', body: 'poppins', kicker: 'raleway', stat: 'montserrat'},
  settings: {hero: 'raleway', section: 'oswald', body: 'poppins', kicker: 'montserrat', stat: 'montserrat'},
  legal: {hero: 'playfair', section: 'abril', body: 'raleway', kicker: 'montserrat', stat: 'poppins'},
};

const GRADIENT_INK_POOL = [
  'vf-grad-0',
  'vf-grad-1',
  'vf-grad-2',
  'vf-grad-3',
  'vf-grad-4',
  'vf-grad-5',
  'vf-grad-6',
  'vf-grad-7',
  'vf-grad-8',
  'vf-grad-9',
] as const;

const PAGE_GRADIENT_INDEX: Record<PageTypographyKey, {hero: number; section: number; offset: number}> = {
  home: {hero: 0, section: 5, offset: 0},
  studio: {hero: 1, section: 6, offset: 2},
  voice_editor: {hero: 2, section: 7, offset: 4},
  video_editor: {hero: 9, section: 3, offset: 6},
  drill: {hero: 4, section: 8, offset: 8},
  arena: {hero: 3, section: 9, offset: 1},
  progress: {hero: 5, section: 0, offset: 3},
  guides: {hero: 6, section: 1, offset: 5},
  settings: {hero: 7, section: 2, offset: 7},
  legal: {hero: 8, section: 4, offset: 9},
};

export function getPageTypography(page: PageTypographyKey): PageTypographyProfile {
  const cfg = PAGE_ROLE_PROFILES[page];
  const grad = PAGE_GRADIENT_INDEX[page];
  return {
    pageHeroFont: cfg.hero,
    pageHeroClass: `${FONT_CSS_CLASS[cfg.hero]} vf-ink-white ${GRADIENT_INK_POOL[grad.hero]}`,
    sectionHeaderClass: `${FONT_CSS_CLASS[cfg.section]} vf-ink-white ${GRADIENT_INK_POOL[grad.section]}`,
    bodyClass: `${FONT_CSS_CLASS[cfg.body]} vf-ink-light`,
    kickerClass: `${FONT_CSS_CLASS[cfg.kicker]} uppercase tracking-[0.14em] vf-ink-warm`,
    statClass: `${FONT_CSS_CLASS[cfg.stat]} tabular-nums vf-ink-white ${GRADIENT_INK_POOL[(grad.hero + 4) % 10]}`,
  };
}

export interface CardTypographyTokens {
  fontId: AllowedFontId;
  fontName: string;
  titleClass: string;
  subtitleClass: string;
  valueClass: string;
  kickerClass: string;
  bodyClass: string;
  badgeLightClass: string;
  badgeDarkClass: string;
}

const ACCENT_INK_CYCLE = [
  'vf-ink-warm',
  'vf-ink-ice',
  'vf-ink-emerald',
  'vf-ink-light',
] as const;

const SUBTITLE_SANS_CYCLE: readonly AllowedFontId[] = ['poppins', 'raleway', 'montserrat'];

/**
 * Returns deterministic, zero-repeat card typography for slotIndex 0..9 on a given page.
 * Ensures each distinct card/stat box/panel gets a unique font from the 10-font pool.
 */
export function getCardTypography(page: PageTypographyKey, slotIndex: number): CardTypographyTokens {
  const order = PAGE_FONT_ORDERS[page];
  const safeSlot = ((Math.floor(slotIndex) % order.length) + order.length) % order.length;
  const fontId = order[safeSlot];
  const subtitleFont = SUBTITLE_SANS_CYCLE[safeSlot % SUBTITLE_SANS_CYCLE.length];
  const kickerFont = subtitleFont === 'poppins' ? 'raleway' : 'montserrat';
  const statFont: AllowedFontId = safeSlot % 2 === 0 ? 'montserrat' : 'oswald';
  const accentShade = ACCENT_INK_CYCLE[safeSlot % ACCENT_INK_CYCLE.length];

  const gradOffset = PAGE_GRADIENT_INDEX[page].offset;
  const titleGradient = GRADIENT_INK_POOL[(safeSlot + gradOffset) % GRADIENT_INK_POOL.length];
  const valueGradient = GRADIENT_INK_POOL[(safeSlot + gradOffset + 3) % GRADIENT_INK_POOL.length];

  return {
    fontId,
    fontName: ALLOWED_FONT_DISPLAY_NAMES[fontId],
    titleClass: `${FONT_CSS_CLASS[fontId]} ${titleGradient}`,
    subtitleClass: `${FONT_CSS_CLASS[subtitleFont]} vf-ink-light`,
    valueClass: `${FONT_CSS_CLASS[statFont]} tabular-nums ${valueGradient}`,
    kickerClass: `${FONT_CSS_CLASS[kickerFont]} uppercase tracking-[0.12em] ${accentShade}`,
    bodyClass: `${FONT_CSS_CLASS[subtitleFont]} vf-ink-light`,
    badgeLightClass: `${FONT_CSS_CLASS[kickerFont]} vf-badge-light vf-ink-dark font-bold`,
    badgeDarkClass: `${FONT_CSS_CLASS[kickerFont]} vf-badge-dark vf-ink-white font-semibold`,
  };
}
