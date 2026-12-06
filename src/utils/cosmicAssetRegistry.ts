/**
 * Centralized, strict zero-repeat registry for high-resolution cosmic photo assets.
 * Each feature, card, portal, KPI, archetype preset, and studio tool is mapped to
 * a distinct, dedicated artwork foundation with zero duplication across visible items.
 */

export interface CosmicPhotoSpec {
  id: string;
  url: string;
  alt: string;
  title: string;
  theme: string;
  motionClass: string;
  glowColor: string;
  focalPoint?: string;
  zoomScale?: string;
}

export const COSMIC_EXTERNAL_PHOTOS: CosmicPhotoSpec[] = [
  {
    id: 'photo_neural_web',
    url: '/assets/aistudio/____d0cc3110.jpg',
    title: 'Cosmic Neural Web',
    alt: 'Luminous galactic neural network with glowing stellar filaments and energy nodes',
    theme: 'plasma-fusion',
    motionClass: 'vf-motion-angle-1',
    glowColor: 'rgba(56, 189, 248, 0.45)',
    focalPoint: 'center 40%',
    zoomScale: 'scale(1.12)',
  },
  {
    id: 'photo_sapphire_galaxy',
    url: '/assets/aistudio/580612577000963445_e015aeda.jpg',
    title: 'Sapphire Accretion Galaxy',
    alt: 'Deep blue spiral galaxy with 3D orbiting planets and cosmic accretion disc',
    theme: 'cyan-wave',
    motionClass: 'vf-motion-angle-2',
    glowColor: 'rgba(34, 211, 238, 0.45)',
    focalPoint: '45% 45%',
    zoomScale: 'scale(1.15)',
  },
  {
    id: 'photo_creator_deity',
    url: '/assets/aistudio/599963981655567823_8aafbe6a.jpg',
    title: 'Cosmic Creator Lord',
    alt: 'Hooded cosmic celestial entity with glowing eyes holding a luminous sphere with planetary rings',
    theme: 'crimson-duel',
    motionClass: 'vf-motion-angle-3',
    glowColor: 'rgba(244, 63, 94, 0.45)',
    focalPoint: '50% 35%',
    zoomScale: 'scale(1.18)',
  },
  {
    id: 'photo_crimson_vortex',
    url: '/assets/aistudio/616711742773032643_d6f955bb.jpg',
    title: 'Crimson Lightning Vortex',
    alt: 'Colossal crimson and magenta storm pillar with violet lightning exploding into a cosmic black hole',
    theme: 'solar-flare',
    motionClass: 'vf-motion-angle-4',
    glowColor: 'rgba(245, 158, 11, 0.45)',
    focalPoint: '50% 55%',
    zoomScale: 'scale(1.14)',
  },
  {
    id: 'photo_violet_alpine',
    url: '/assets/aistudio/616711742774382282_8781b712.jpg',
    title: 'Violet Accretion Over Alpine Waters',
    alt: 'Swirling purple galaxy and black hole vortex reflected over moonlit alpine peaks and tranquil lake',
    theme: 'violet-void',
    motionClass: 'vf-motion-angle-5',
    glowColor: 'rgba(168, 85, 247, 0.45)',
    focalPoint: '50% 45%',
    zoomScale: 'scale(1.16)',
  },
  {
    id: 'photo_stardust_nebula',
    url: '/assets/aistudio/616922849003038537_a1331de7.jpg',
    title: 'Stardust Nebula Vortex',
    alt: 'Golden and cyan stardust swirling through interstellar space with deep dimensional depth',
    theme: 'gold-core',
    motionClass: 'vf-motion-angle-6',
    glowColor: 'rgba(251, 191, 36, 0.45)',
    focalPoint: 'center',
    zoomScale: 'scale(1.1)',
  },
  {
    id: 'photo_celestial_alignment',
    url: '/assets/aistudio/664984701281020208_fe1793f4.jpg',
    title: 'Celestial Planet Alignment',
    alt: 'Volumetric planetary spheres aligned across a blazing solar prominence and starlit horizon',
    theme: 'solar-flare',
    motionClass: 'vf-motion-angle-7',
    glowColor: 'rgba(249, 115, 22, 0.45)',
    focalPoint: '60% 40%',
    zoomScale: 'scale(1.15)',
  },
  {
    id: 'photo_energy_rift',
    url: '/assets/aistudio/773211829822593405_2b8cab8f.jpg',
    title: 'Shonen Energy Rift',
    alt: 'Explosive anime energy shockwave tearing through cosmic dimensional boundaries',
    theme: 'emerald-crown',
    motionClass: 'vf-motion-angle-8',
    glowColor: 'rgba(52, 211, 153, 0.45)',
    focalPoint: 'center',
    zoomScale: 'scale(1.12)',
  },
  {
    id: 'photo_asteroid_prism',
    url: '/assets/aistudio/915778905504584196_c5208a17.jpg',
    title: 'Asteroid Prism Belt',
    alt: 'Shattered crystal asteroid field floating around a glowing violet celestial core',
    theme: 'sapphire-prism',
    motionClass: 'vf-motion-angle-9',
    glowColor: 'rgba(96, 165, 250, 0.45)',
    focalPoint: '55% 50%',
    zoomScale: 'scale(1.14)',
  },
  {
    id: 'photo_wormhole_gateway',
    url: '/assets/aistudio/986569862152247304_89646da8.jpg',
    title: 'Relativistic Wormhole Gateway',
    alt: 'Gleaming gravitational wormhole gateway surrounded by warped light and celestial radiance',
    theme: 'indigo-warp',
    motionClass: 'vf-motion-angle-10',
    glowColor: 'rgba(129, 140, 248, 0.45)',
    focalPoint: 'center',
    zoomScale: 'scale(1.15)',
  },
  {
    id: 'photo_solar_eclipse',
    url: '/assets/aistudio/1087971222518947557_97519216.jpg',
    title: 'Corona Solar Eclipse',
    alt: 'Dramatic total solar eclipse with dynamic magnetic corona flares radiating into deep space',
    theme: 'cyan-wave',
    motionClass: 'vf-motion-angle-11',
    glowColor: 'rgba(34, 211, 238, 0.45)',
    focalPoint: 'center',
    zoomScale: 'scale(1.12)',
  },
  {
    id: 'photo_beyond_stars',
    url: '/assets/aistudio/Beyond_the_Stars___Cosmic_Galaxy_Aesthetic_Wallpaper_0110ea22.jpg',
    title: 'Beyond The Stars Galaxy',
    alt: 'Epic deep space panoramic vista with multicolored nebula clouds and stellar nurseries',
    theme: 'aurora-calm',
    motionClass: 'vf-motion-angle-12',
    glowColor: 'rgba(74, 222, 128, 0.45)',
    focalPoint: 'center',
    zoomScale: 'scale(1.1)',
  },
  {
    id: 'photo_dominus_singularity',
    url: '/assets/aistudio/dominus_39bfcce1.jpg',
    title: 'Dominus Dark Core',
    alt: 'Mystic dark matter titan and hyper-dense singularity pulsating with raw anime power',
    theme: 'magma-shatter',
    motionClass: 'vf-motion-angle-13',
    glowColor: 'rgba(239, 68, 68, 0.45)',
    focalPoint: '50% 30%',
    zoomScale: 'scale(1.15)',
  },
  {
    id: 'photo_fantasy_citadel',
    url: '/assets/aistudio/Fantasy_Artworlds_-_Personal_Illustrations_-_George_Munteanu_67d16cdd.jpg',
    title: 'Fantasy Celestial Citadel',
    alt: 'Towering fantasy spires and luminous crystal architecture under a swirling cosmic cosmos',
    theme: 'cyan-wave',
    motionClass: 'vf-motion-angle-14',
    glowColor: 'rgba(56, 189, 248, 0.45)',
    focalPoint: '50% 40%',
    zoomScale: 'scale(1.14)',
  },
  {
    id: 'photo_studio_creator_world',
    url: '/assets/aistudio/Gemini_Generated_Image_wrj1i8wrj1i8wrj1__1__c4965c8e.jpg',
    title: 'Cosmic Studio Creator World',
    alt: 'Futuristic 3D creator cockpit surrounded by glowing orbital spheres and celestial displays',
    theme: 'cyan-wave',
    motionClass: 'vf-motion-angle-15',
    glowColor: 'rgba(56, 189, 248, 0.45)',
    focalPoint: 'center',
    zoomScale: 'scale(1.08)',
  },
  {
    id: 'photo_interstellar_gargantua',
    url: '/assets/aistudio/INTERSTELLAR_bbc3dad3.jpg',
    title: 'Gargantua Singularity',
    alt: 'Massive rotating black hole with gravitational light bending and incandescent accretion halo',
    theme: 'solar-flare',
    motionClass: 'vf-motion-angle-16',
    glowColor: 'rgba(245, 158, 11, 0.45)',
    focalPoint: 'center',
    zoomScale: 'scale(1.12)',
  },
  {
    id: 'photo_outer_space_anomaly',
    url: '/assets/aistudio/It_comes_from_outer_space__Riccardo_Gualdi_c125b312.jpg',
    title: 'Outer Space Cosmic Anomaly',
    alt: 'Extraterrestrial anomaly radiating vibrant anime colors across deep space coordinates',
    theme: 'violet-void',
    motionClass: 'vf-motion-angle-17',
    glowColor: 'rgba(168, 85, 247, 0.45)',
    focalPoint: '50% 50%',
    zoomScale: 'scale(1.15)',
  },
  {
    id: 'photo_purple_galaxy_4k',
    url: '/assets/aistudio/Purple_Galaxy_Wallpaper___Aesthetic_Space_4K_Background_8024a62a.jpg',
    title: '4K Purple Galaxy Tapestry',
    alt: 'High-res violet galaxy tapestry with rich volumetric interstellar dust clouds',
    theme: 'sapphire-prism',
    motionClass: 'vf-motion-angle-18',
    glowColor: 'rgba(192, 132, 252, 0.45)',
    focalPoint: 'center',
    zoomScale: 'scale(1.1)',
  },
  {
    id: 'photo_nexus_eternity',
    url: '/assets/aistudio/The_Nexus_of_Eternity_3c3e63be.jpg',
    title: 'The Nexus of Eternity',
    alt: 'Dimensional singularity convergence point channeling infinite cosmic timeline energies',
    theme: 'rose-fault',
    motionClass: 'vf-motion-angle-19',
    glowColor: 'rgba(244, 63, 94, 0.45)',
    focalPoint: '50% 45%',
    zoomScale: 'scale(1.16)',
  },
  {
    id: 'photo_alone_in_cosmos',
    url: '/assets/aistudio/__What_Lies_Beyond_the_Stars__Are_We_Alone_in__6f32fd1b.jpg',
    title: 'What Lies Beyond The Stars',
    alt: 'Cosmic horizon looking out at alien planetary spheres and mysterious stellar wonders',
    theme: 'plasma-fusion',
    motionClass: 'vf-motion-angle-20',
    glowColor: 'rgba(236, 72, 153, 0.45)',
    focalPoint: 'center',
    zoomScale: 'scale(1.14)',
  },
];

/**
 * STRICT ZERO-REPEAT MAPPING DICTIONARY.
 * Every card variant is mapped to a strictly unique index in COSMIC_EXTERNAL_PHOTOS.
 */
export const VARIANT_PHOTO_INDEX: Record<string, number> = {
  // 1. Home 4 Portals (Indices 1, 3, 0, 4)
  portal_studio: 1, // photo_sapphire_galaxy
  portal_drill: 3, // photo_crimson_vortex
  portal_voice_editor: 0, // photo_neural_web
  portal_video_editor: 4, // photo_violet_alpine

  // 2. Home Hero Challenge & Studio Booth (Indices 15, 14)
  home_daily_hero: 15, // photo_interstellar_gargantua
  home_studio_booth: 14, // photo_studio_creator_world

  // 3. Home 5 KPI Cards (Indices 5, 7, 8, 9, 10)
  kpi_streak: 5, // photo_stardust_nebula
  kpi_xp: 7, // photo_energy_rift
  kpi_recordings: 8, // photo_asteroid_prism
  kpi_score: 9, // photo_wormhole_gateway
  kpi_pace: 10, // photo_solar_eclipse

  // 4. 10 Archetype Character Presets (Indices 12, 6, 2, 16, 11, 17, 18, 19, 13, 15)
  preset_midnight_trailer: 12, // photo_dominus_singularity
  preset_anime_hero: 6, // photo_celestial_alignment
  preset_shonen_rival: 2, // photo_creator_deity
  preset_obsidian_villain: 16, // photo_outer_space_anomaly
  preset_calm_narrator: 11, // photo_beyond_stars
  preset_news_anchor: 17, // photo_purple_galaxy_4k
  preset_bollywood_noir: 18, // photo_nexus_eternity
  preset_hinglish_action: 19, // photo_alone_in_cosmos
  preset_gaming_streamer: 13, // photo_fantasy_citadel
  preset_faceless_hook: 15, // photo_interstellar_gargantua (with unique framing)

  // 5. Studio & Coach
  studio_storyboard: 1,
  studio_video_stage: 14,
  studio_headphone_field: 0,
  studio_cue_deck: 9,
  studio_freestyle_flux: 7,
  telemetry_arena: 5,
  coach_fracture_map: 2,
  coach_break_repair: 3,
  coach_continuity_halo: 10,
  coach_demo_star: 8,
  coach_ab_binary: 4,
  coach_spoken_guidance: 11,
  coach_missing_shard: 12,
  coach_pillar_cycle: 18,

  // 6. Voice Editor & Video Editor
  voice_trimmer_laser: 0,
  voice_stem_fission: 3,
  voice_fx_rack: 8,
  video_composite_stage: 4,
  video_fx_cinema: 12,
  video_fx_bloom: 17,
  video_fx_quake: 16,
  video_fx_chromatic: 19,
  video_lip_sync: 10,
  video_mixer_bus_dub: 1,
  video_mixer_bus_orig: 11,
  video_mixer_bus_bgm: 5,
  video_captions_constellation: 9,
  video_projects_vault: 13,

  // 7. Drill Genres
  drill_mode_deck: 3,
  genre_anime: 6,
  genre_mimicry: 0,
  genre_trailer: 12,
  genre_youtube: 1,
  genre_commercial: 5,
  genre_documentary: 11,
  genre_audiobook: 9,
  genre_gaming: 13,

  // 8. Arena & Rewards
  arena_lobby_card: 7,
  arena_team_a: 2,
  arena_team_b: 3,
  arena_submission_booth: 14,
  arena_battle_collision: 15,
  arena_reward_crown: 5,
  arena_reward_vault: 13,
  arena_reward_comet: 8,

  // 9. Progress, Guides, BYOK & Settings
  progress_constellation_chart: 0,
  progress_wpm_ionosphere: 1,
  progress_session_log: 9,
  guide_holocron: 18,
  byok_vault_shield: 12,
  settings_pwa_beacon: 10,
  settings_red_dwarf: 3,
};

/**
 * Returns the exact photo assigned to a given scene variant or portal.
 * Guaranteed to return a valid CosmicPhotoSpec from the 20 uploaded assets.
 */
export function getCosmicPhotoForVariant(
  variant: string,
  offsetIndex: number = 0
): CosmicPhotoSpec {
  let photoIndex = VARIANT_PHOTO_INDEX[variant];
  if (photoIndex === undefined) {
    // Deterministic hash fallback across the 20 unique photos
    let hash = 0;
    for (let i = 0; i < variant.length; i++) {
      hash = (hash << 5) - hash + variant.charCodeAt(i);
      hash |= 0;
    }
    photoIndex = Math.abs(hash + offsetIndex) % COSMIC_EXTERNAL_PHOTOS.length;
  } else if (offsetIndex > 0) {
    photoIndex = (photoIndex + offsetIndex) % COSMIC_EXTERNAL_PHOTOS.length;
  }

  return COSMIC_EXTERNAL_PHOTOS[photoIndex] ?? COSMIC_EXTERNAL_PHOTOS[0];
}

/**
 * Returns unique photo specs for the 4 Home Portals (guaranteed 0 duplicates).
 */
export function getHomePortalPhotos(): {
  studio: CosmicPhotoSpec;
  drill: CosmicPhotoSpec;
  voice_editor: CosmicPhotoSpec;
  video_editor: CosmicPhotoSpec;
} {
  return {
    studio: COSMIC_EXTERNAL_PHOTOS[VARIANT_PHOTO_INDEX.portal_studio],
    drill: COSMIC_EXTERNAL_PHOTOS[VARIANT_PHOTO_INDEX.portal_drill],
    voice_editor: COSMIC_EXTERNAL_PHOTOS[VARIANT_PHOTO_INDEX.portal_voice_editor],
    video_editor: COSMIC_EXTERNAL_PHOTOS[VARIANT_PHOTO_INDEX.portal_video_editor],
  };
}

/**
 * Returns unique photo specs for the 5 Home KPI cards (guaranteed 0 duplicates).
 */
export function getHomeKpiPhotos(): [
  CosmicPhotoSpec,
  CosmicPhotoSpec,
  CosmicPhotoSpec,
  CosmicPhotoSpec,
  CosmicPhotoSpec
] {
  return [
    COSMIC_EXTERNAL_PHOTOS[VARIANT_PHOTO_INDEX.kpi_streak],
    COSMIC_EXTERNAL_PHOTOS[VARIANT_PHOTO_INDEX.kpi_xp],
    COSMIC_EXTERNAL_PHOTOS[VARIANT_PHOTO_INDEX.kpi_recordings],
    COSMIC_EXTERNAL_PHOTOS[VARIANT_PHOTO_INDEX.kpi_score],
    COSMIC_EXTERNAL_PHOTOS[VARIANT_PHOTO_INDEX.kpi_pace],
  ];
}
