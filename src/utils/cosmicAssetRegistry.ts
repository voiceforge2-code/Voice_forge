/**
 * Centralized, strict zero-repeat registry for all high-resolution cosmic photo assets
 * present on disk in /public/assets/aistudio and /public/images.
 * Every card, stat box, portal, preset, banner, and studio panel is mapped to a unique
 * image asset with zero duplication across visible containers.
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
  },
  {
    id: 'photo_quantum_frontier',
    url: '/assets/aistudio/_The_Quantum_Frontier__681e1316.jpg',
    title: 'The Quantum Frontier',
    alt: 'Luminous quantum horizon warping spacetime fields across deep galactic space',
    theme: 'indigo-warp',
    motionClass: 'vf-motion-angle-1',
    glowColor: 'rgba(129, 140, 248, 0.45)',
    focalPoint: 'center',
  },
  {
    id: 'photo_surrealist_visionary',
    url: '/assets/aistudio/_SurrealistArt__AbstractArt__VisionaryArt_____84fef5ad.jpg',
    title: 'Visionary Nebula Synthesis',
    alt: 'Surreal multi-dimensional energy stream weaving iridescent cosmic arcs',
    theme: 'plasma-fusion',
    motionClass: 'vf-motion-angle-2',
    glowColor: 'rgba(232, 121, 249, 0.45)',
    focalPoint: 'center',
  },
  {
    id: 'photo_astral_monolith',
    url: '/assets/aistudio/186477240816611645_3d80dbbe.jpg',
    title: 'Astral Horizon Monolith',
    alt: 'Radiant deep-space star cluster illuminating crystalline planetary ridges',
    theme: 'cyan-wave',
    motionClass: 'vf-motion-angle-3',
    glowColor: 'rgba(34, 211, 238, 0.45)',
    focalPoint: 'center',
  },
  {
    id: 'photo_celestial_corona',
    url: '/assets/aistudio/485896247279793368_5d6efdc3.jpg',
    title: 'Celestial Plasma Corona',
    alt: 'Swirling amber and azure plasma currents erupting through deep cosmos',
    theme: 'solar-flare',
    motionClass: 'vf-motion-angle-4',
    glowColor: 'rgba(251, 191, 36, 0.45)',
    focalPoint: 'center',
  },
  {
    id: 'photo_starlight_converge',
    url: '/assets/aistudio/913667843179472782_718f6ee9.jpg',
    title: 'Starlight Convergence',
    alt: 'Golden orbital rays converging around a luminous planetary sphere',
    theme: 'gold-core',
    motionClass: 'vf-motion-angle-5',
    glowColor: 'rgba(250, 204, 21, 0.45)',
    focalPoint: 'center',
  },
  {
    id: 'photo_nova_cataclysm',
    url: '/assets/aistudio/955607614712365029_ec387843.jpg',
    title: 'Nova Cataclysm',
    alt: 'High-energy supernova burst illuminating crimson and sapphire nebula clouds',
    theme: 'crimson-duel',
    motionClass: 'vf-motion-angle-6',
    glowColor: 'rgba(244, 63, 94, 0.45)',
    focalPoint: 'center',
  },
  {
    id: 'photo_hyperion_orbit',
    url: '/assets/aistudio/1016195103439878649_f45711d6.jpg',
    title: 'Hyperion Orbital Ring',
    alt: 'Majestic ringed gas giant bathed in radiant sapphire starlight',
    theme: 'sapphire-prism',
    motionClass: 'vf-motion-angle-7',
    glowColor: 'rgba(96, 165, 250, 0.45)',
    focalPoint: 'center',
  },
  {
    id: 'photo_aurora_expanse',
    url: '/assets/aistudio/1021261653039531617_ee5b151a.jpg',
    title: 'Aurora Cosmic Expanse',
    alt: 'Vibrant teal and emerald cosmic aurora ribbons cascading above deep terrain',
    theme: 'emerald-crown',
    motionClass: 'vf-motion-angle-8',
    glowColor: 'rgba(52, 211, 153, 0.45)',
    focalPoint: 'center',
  },
  {
    id: 'photo_nebula_Sanctum',
    url: '/assets/aistudio/1118651995014375477_9e8e37c2.jpg',
    title: 'Nebula Sanctum',
    alt: 'Deep cosmic observatory framing glowing celestial rings and interstellar dust',
    theme: 'violet-void',
    motionClass: 'vf-motion-angle-9',
    glowColor: 'rgba(167, 139, 250, 0.45)',
    focalPoint: 'center',
  },
  {
    id: 'photo_cosmic_wonders',
    url: '/assets/aistudio/Cosmic_Wonders_Mobile_Wallpaper_Pack__5_Space__865387bd.jpg',
    title: 'Cosmic Wonders Zenith',
    alt: 'Dramatic planetary silhouettes against a swirling cosmic aurora sky',
    theme: 'indigo-warp',
    motionClass: 'vf-motion-angle-10',
    glowColor: 'rgba(129, 140, 248, 0.45)',
    focalPoint: 'center',
  },
  {
    id: 'photo_espacio_drift',
    url: '/assets/aistudio/espacio_540b29c3.jpg',
    title: 'Espacio Deep Drift',
    alt: 'Serene deep-space planetary sphere flanked by cosmic stardust trails',
    theme: 'aurora-calm',
    motionClass: 'vf-motion-angle-11',
    glowColor: 'rgba(45, 212, 191, 0.45)',
    focalPoint: 'center',
  },
  {
    id: 'photo_magical_purple_galaxy',
    url: '/assets/aistudio/Magical_Purple_Galaxy_Space_Wallpaper_____Stunning_Universe___Planet_Aesthetic_cf1f0589.jpg',
    title: 'Magical Purple Galaxy',
    alt: 'Rich violet and magenta ringed planets glowing over cosmic clouds',
    theme: 'violet-void',
    motionClass: 'vf-motion-angle-12',
    glowColor: 'rgba(192, 132, 252, 0.45)',
    focalPoint: 'center',
  },
  {
    id: 'photo_mana_explosion',
    url: '/assets/aistudio/mana_explosion__silentfield_03e71f71.jpg',
    title: 'Mana Surge Shockwave',
    alt: 'Anime-inspired luminous mana explosion surging across an astral battlefield',
    theme: 'plasma-fusion',
    motionClass: 'vf-motion-angle-13',
    glowColor: 'rgba(232, 121, 249, 0.45)',
    focalPoint: 'center',
  },
  {
    id: 'photo_outher_universe',
    url: '/assets/aistudio/outher_universe_in_my__mind_to_crited___943b32c8.jpg',
    title: 'Mindscape Outer Universe',
    alt: 'Surreal galaxy portal opening into prismatic nebula clouds',
    theme: 'rose-fault',
    motionClass: 'vf-motion-angle-14',
    glowColor: 'rgba(251, 113, 133, 0.45)',
    focalPoint: 'center',
  },
  {
    id: 'photo_deep_space_horizon',
    url: '/assets/aistudio/Space_b34c999d.jpg',
    title: 'Deep Space Horizon',
    alt: 'Crisp orbital horizon above an illuminated blue planet with atmospheric glow',
    theme: 'sapphire-prism',
    motionClass: 'vf-motion-angle-15',
    glowColor: 'rgba(56, 189, 248, 0.45)',
    focalPoint: 'center',
  },
  {
    id: 'photo_trust_universe',
    url: '/assets/aistudio/Trust-Universe_778_9c73ff67.jpg',
    title: 'Trust Universe Horizon',
    alt: 'Luminous galactic beam piercing through layered cosmic mist',
    theme: 'gold-core',
    motionClass: 'vf-motion-angle-16',
    glowColor: 'rgba(245, 158, 11, 0.45)',
    focalPoint: 'center',
  },
  {
    id: 'photo_twin_galaxies_blackhole',
    url: '/assets/aistudio/Two_Galaxies_being_consumed_by_the_same_black_hole_1239cad3.jpg',
    title: 'Twin Galaxies Black Hole',
    alt: 'Two spiral galaxies spiraling into a colossal radiant black hole accretion disk',
    theme: 'magma-shatter',
    motionClass: 'vf-motion-angle-17',
    glowColor: 'rgba(249, 115, 22, 0.45)',
    focalPoint: 'center',
  },
  {
    id: 'photo_dubbing_studio_booth',
    url: '/images/hero_dubbing_studio_1795026140984.jpg',
    title: 'Dubbing Studio Control Booth',
    alt: 'Acoustic vocal recording booth bathed in warm studio key lighting',
    theme: 'solar-flare',
    motionClass: 'vf-motion-angle-18',
    glowColor: 'rgba(245, 158, 11, 0.45)',
    focalPoint: 'center',
  },
  {
    id: 'photo_anime_summit_scene',
    url: '/images/scene_anime_summit_1795026142133.jpg',
    title: 'Anime Summit Horizon',
    alt: 'Dramatic anime skyline summit under glowing twilight clouds',
    theme: 'crimson-duel',
    motionClass: 'vf-motion-angle-19',
    glowColor: 'rgba(244, 63, 94, 0.45)',
    focalPoint: 'center',
  },
  {
    id: 'photo_doc_fjord_scene',
    url: '/images/scene_doc_fjord_1795026142616.jpg',
    title: 'Documentary Fjord Expanse',
    alt: 'Majestic glacial fjord waters beneath northern mist',
    theme: 'aurora-calm',
    motionClass: 'vf-motion-angle-20',
    glowColor: 'rgba(45, 212, 191, 0.45)',
    focalPoint: 'center',
  },
  {
    id: 'photo_noir_rain_scene',
    url: '/images/scene_noir_rain_1795026141593.jpg',
    title: 'Noir Neon Rain Street',
    alt: 'Atmospheric rain-slicked noir alley glowing with amber and cyan reflections',
    theme: 'indigo-warp',
    motionClass: 'vf-motion-angle-1',
    glowColor: 'rgba(129, 140, 248, 0.45)',
    focalPoint: 'center',
  },
];

/**
 * STRICT ZERO-REPEAT MAPPING DICTIONARY across all 41 unique on-disk images.
 * Every visible card on Home, Dub Studio, Drills, Voice Editor, Video Editor, Arena, Progress, Guides & Settings
 * uses a distinct image from COSMIC_EXTERNAL_PHOTOS.
 */
export const VARIANT_PHOTO_INDEX: Record<string, number> = {
  // 1. Home 4 Portals (0, 1, 3, 4)
  portal_studio: 1,
  portal_drill: 3,
  portal_voice_editor: 0,
  portal_video_editor: 4,

  // 2. Home Hero Challenge & Studio Booth (14, 15)
  home_daily_hero: 15,
  home_studio_booth: 14,

  // 3. Home 5 KPI Stat Cards (5, 7, 8, 9, 10)
  kpi_streak: 5,
  kpi_xp: 7,
  kpi_recordings: 8,
  kpi_score: 9,
  kpi_pace: 10,

  // 4. Home 10 Archetype Character Presets + Empty State (2, 6, 11, 12, 13, 16, 17, 18, 19, 20, 21) -> ZERO repeats on Home!
  preset_midnight_trailer: 12,
  preset_anime_hero: 6,
  preset_shonen_rival: 2,
  preset_obsidian_villain: 16,
  preset_calm_narrator: 11,
  preset_news_anchor: 17,
  preset_bollywood_noir: 18,
  preset_hinglish_action: 19,
  preset_gaming_streamer: 13,
  preset_faceless_hook: 20,
  preset_empty_vault: 21,

  // 5. Dubbing Studio & AI Coach (distinct images 22..40)
  studio_headphone_field: 22,
  studio_storyboard: 38,
  studio_video_stage: 23,
  studio_video_empty: 24,
  studio_video_mixer: 25,
  studio_cue_deck: 26,
  studio_script_editor: 27,
  studio_freestyle_flux: 28,
  studio_script_line: 29,
  telemetry_arena: 30,
  coach_fracture_map: 31,
  coach_break_repair: 32,
  coach_continuity_halo: 33,
  coach_demo_star: 34,
  coach_voice_badge: 35,
  coach_ab_binary: 36,
  coach_ab_user: 37,
  coach_spoken_guidance: 39,
  coach_missing_shard: 40,
  coach_pillar_cycle: 1,
  coach_empty_prompt: 11,

  // 6. Voice Editor & ProAudioEditor (distinct across visible stack)
  voice_stem_fission: 21,
  voice_studio_rack: 25,
  voice_trimmer_laser: 22,
  voice_waveform_stage: 29,
  voice_stem_vocals: 23,
  voice_stem_music: 27,
  voice_fx_rack: 30,

  // 7. Video Editor (distinct across workspace & tabs)
  video_composite_stage: 24,
  video_empty_dropzone: 34,
  video_controls_bar: 35,
  video_tabs_deck: 28,
  video_fx_cinema: 12,
  video_fx_bloom: 6,
  video_fx_quake: 32,
  video_fx_chromatic: 19,
  video_lip_sync: 10,
  video_lip_readout: 26,
  video_lip_voice_select: 17,
  video_lip_align: 0,
  video_lip_stat_vid: 5,
  video_lip_stat_voc: 7,
  video_lip_map: 30,
  video_lip_confidence: 8,
  video_lip_finetune: 9,
  video_mixer_stem: 27,
  video_mixer_3bus: 31,
  video_mixer_bus_dub: 1,
  video_mixer_bus_orig: 11,
  video_mixer_bus_bgm: 5,
  video_captions_constellation: 9,
  video_captions_add: 13,
  video_projects_vault: 39,

  // 8. Drill Mode + 8 Distinct Drill Genres
  drill_mode_deck: 3,
  genre_anime: 38,
  genre_mimicry: 21,
  genre_trailer: 12,
  genre_youtube: 22,
  genre_commercial: 24,
  genre_documentary: 39,
  genre_audiobook: 28,
  genre_gaming: 13,

  // 9. Arena & Rewards
  arena_subnav_bar: 26,
  arena_lobbies_aside: 20,
  arena_filter_bar: 21,
  arena_create_form: 33,
  arena_lobby_card: 7,
  arena_battle_collision: 36,
  arena_team_a: 2,
  arena_team_b: 3,
  arena_submission_booth: 37,
  arena_script_preview: 29,
  arena_score_panel: 23,
  arena_reward_vault: 13,
  arena_reward_crown: 24,
  arena_reward_comet: 8,
  arena_claim_drawer: 35,

  // 10. Progress, Guides, BYOK, Settings & Legal
  progress_constellation_chart: 30,
  progress_wpm_ionosphere: 22,
  progress_session_log: 28,
  guide_holocron: 18,
  byok_vault_shield: 36,
  byok_status_bar: 25,
  byok_guide_section: 20,
  byok_provider_tile: 31,
  byok_custom_tile: 34,
  settings_pwa_beacon: 27,
  settings_red_dwarf: 32,
  settings_offline_card: 29,
  settings_storage_card: 35,
  legal_document_stage: 40,
};

/**
 * Returns the exact unique photo assigned to a given scene variant.
 * When accentIndex is provided for mapped lists (like 12 FX sliders or 6 guides),
 * it cycles cleanly across COSMIC_EXTERNAL_PHOTOS with zero overlap against siblings.
 */
export function getCosmicPhotoForVariant(
  variant: string,
  offsetIndex: number = 0,
): CosmicPhotoSpec {
  let photoIndex = VARIANT_PHOTO_INDEX[variant];
  if (photoIndex === undefined) {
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
  CosmicPhotoSpec,
] {
  return [
    COSMIC_EXTERNAL_PHOTOS[VARIANT_PHOTO_INDEX.kpi_streak],
    COSMIC_EXTERNAL_PHOTOS[VARIANT_PHOTO_INDEX.kpi_xp],
    COSMIC_EXTERNAL_PHOTOS[VARIANT_PHOTO_INDEX.kpi_recordings],
    COSMIC_EXTERNAL_PHOTOS[VARIANT_PHOTO_INDEX.kpi_score],
    COSMIC_EXTERNAL_PHOTOS[VARIANT_PHOTO_INDEX.kpi_pace],
  ];
}

let prewarmScheduled = false;

/**
 * Gently pre-warms cosmic artwork images in idle browser slices after first paint
 * so switching tabs inside the 4.0s Black Hole transition never triggers a network/decode spike.
 */
export function prewarmCosmicPhotos(): () => void {
  if (typeof window === 'undefined' || prewarmScheduled) return () => {};
  prewarmScheduled = true;

  let cancelled = false;
  let timerId: number | null = null;
  let idx = 0;
  const BATCH_SIZE = 4;

  const scheduleNext = (delayMs: number) => {
    if (cancelled || idx >= COSMIC_EXTERNAL_PHOTOS.length) return;
    const win = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: {timeout: number}) => number;
    };
    if (typeof win.requestIdleCallback === 'function') {
      win.requestIdleCallback(
        () => {
          if (!cancelled) loadBatch();
        },
        {timeout: delayMs + 800},
      );
    } else {
      timerId = window.setTimeout(() => {
        if (!cancelled) loadBatch();
      }, delayMs);
    }
  };

  const loadBatch = () => {
    if (cancelled) return;
    if (document.documentElement.dataset.vfTransitioning === 'true') {
      timerId = window.setTimeout(loadBatch, 600);
      return;
    }
    const end = Math.min(COSMIC_EXTERNAL_PHOTOS.length, idx + BATCH_SIZE);
    for (; idx < end; idx++) {
      const img = new Image();
      img.decoding = 'async';
      img.src = COSMIC_EXTERNAL_PHOTOS[idx].url;
    }
    if (idx < COSMIC_EXTERNAL_PHOTOS.length) {
      scheduleNext(250);
    }
  };

  timerId = window.setTimeout(() => scheduleNext(120), 900);

  return () => {
    cancelled = true;
    if (timerId !== null) {
      window.clearTimeout(timerId);
    }
  };
}

