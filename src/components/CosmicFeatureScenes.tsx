import React from 'react';
import {getCosmicPhotoForVariant, getHomePortalPhotos} from '../utils/cosmicAssetRegistry';

export type CosmicThemeName =
  | 'crimson-duel'
  | 'solar-flare'
  | 'cyan-wave'
  | 'emerald-crown'
  | 'violet-void'
  | 'magma-shatter'
  | 'sapphire-prism'
  | 'gold-core'
  | 'indigo-warp'
  | 'rose-fault'
  | 'aurora-calm'
  | 'plasma-fusion';

export type CosmicSceneVariant =
  // Home hero + launchpads + KPIs + 10 presets + empty state
  | 'home_daily_hero'
  | 'home_studio_booth'
  | 'kpi_streak'
  | 'kpi_xp'
  | 'kpi_recordings'
  | 'kpi_score'
  | 'kpi_pace'
  | 'preset_midnight_trailer'
  | 'preset_anime_hero'
  | 'preset_shonen_rival'
  | 'preset_obsidian_villain'
  | 'preset_calm_narrator'
  | 'preset_news_anchor'
  | 'preset_bollywood_noir'
  | 'preset_hinglish_action'
  | 'preset_gaming_streamer'
  | 'preset_faceless_hook'
  | 'preset_empty_vault'
  // Dubbing Studio + Telemetry + Coach
  | 'studio_storyboard'
  | 'studio_video_stage'
  | 'studio_video_empty'
  | 'studio_video_mixer'
  | 'studio_headphone_field'
  | 'studio_cue_deck'
  | 'studio_script_editor'
  | 'studio_freestyle_flux'
  | 'studio_script_line'
  | 'telemetry_arena'
  | 'coach_fracture_map'
  | 'coach_break_repair'
  | 'coach_continuity_halo'
  | 'coach_demo_star'
  | 'coach_voice_badge'
  | 'coach_ab_binary'
  | 'coach_ab_user'
  | 'coach_spoken_guidance'
  | 'coach_missing_shard'
  | 'coach_pillar_cycle'
  | 'coach_empty_prompt'
  // Voice Editor + DSP Controls
  | 'voice_trimmer_laser'
  | 'voice_stem_fission'
  | 'voice_studio_rack'
  | 'voice_waveform_stage'
  | 'voice_stem_vocals'
  | 'voice_stem_music'
  | 'voice_fx_rack'
  // Video Editor
  | 'video_composite_stage'
  | 'video_empty_dropzone'
  | 'video_controls_bar'
  | 'video_tabs_deck'
  | 'video_fx_cinema'
  | 'video_fx_bloom'
  | 'video_fx_quake'
  | 'video_fx_chromatic'
  | 'video_lip_sync'
  | 'video_lip_readout'
  | 'video_lip_voice_select'
  | 'video_lip_align'
  | 'video_lip_stat_vid'
  | 'video_lip_stat_voc'
  | 'video_lip_map'
  | 'video_lip_confidence'
  | 'video_lip_finetune'
  | 'video_mixer_stem'
  | 'video_mixer_3bus'
  | 'video_mixer_bus_dub'
  | 'video_mixer_bus_orig'
  | 'video_mixer_bus_bgm'
  | 'video_captions_constellation'
  | 'video_captions_add'
  | 'video_projects_vault'
  // Drill Genres (8 distinct)
  | 'drill_mode_deck'
  | 'genre_anime'
  | 'genre_mimicry'
  | 'genre_trailer'
  | 'genre_youtube'
  | 'genre_commercial'
  | 'genre_documentary'
  | 'genre_audiobook'
  | 'genre_gaming'
  // Arena & Leaderboard
  | 'arena_subnav_bar'
  | 'arena_lobbies_aside'
  | 'arena_filter_bar'
  | 'arena_create_form'
  | 'arena_lobby_card'
  | 'arena_team_a'
  | 'arena_team_b'
  | 'arena_submission_booth'
  | 'arena_script_preview'
  | 'arena_score_panel'
  | 'arena_battle_collision'
  | 'arena_reward_crown'
  | 'arena_reward_vault'
  | 'arena_reward_comet'
  | 'arena_claim_drawer'
  // Progress, Guides, Settings, BYOK & Legal
  | 'progress_constellation_chart'
  | 'progress_wpm_ionosphere'
  | 'progress_session_log'
  | 'guide_holocron'
  | 'byok_vault_shield'
  | 'byok_status_bar'
  | 'byok_guide_section'
  | 'byok_provider_tile'
  | 'byok_custom_tile'
  | 'settings_pwa_beacon'
  | 'settings_red_dwarf'
  | 'settings_offline_card'
  | 'settings_storage_card'
  | 'legal_document_stage';

interface CosmicSceneBackdropProps {
  variant: CosmicSceneVariant;
  accentIndex?: number;
  className?: string;
}

/**
 * Full-bleed opaque, unblurred, video-looping cosmic artwork backdrop for every card,
 * stat box, banner, and container. Uses `.vf-scene-backdrop` so unlayered card rules
 * never collapse its absolute positioning.
 */
export const CosmicSceneBackdrop: React.FC<CosmicSceneBackdropProps> = React.memo(
  ({variant, accentIndex = 0, className = ''}) => {
    const photo = getCosmicPhotoForVariant(variant, accentIndex);

    return (
      <div
        aria-hidden="true"
        className={`vf-scene-backdrop ${className}`}
      >
        <div className="vf-photo-card-surface">
          <img
            src={photo.url}
            alt=""
            role="presentation"
            className={`vf-photo-artwork ${photo.motionClass}`}
            style={{
              objectPosition: photo.focalPoint || 'center',
            }}
            loading="eager"
            decoding="async"
          />
          <div className="vf-photo-contrast-scrim" />
        </div>
      </div>
    );
  },
);

interface PortalCosmicStageProps {
  portal: 'studio' | 'drill' | 'voice_editor' | 'video_editor';
}

/**
 * Clean high-resolution image asset foundation inside each of the 4 Home Launchpad Portals.
 */
export const PortalCosmicStage: React.FC<PortalCosmicStageProps> = React.memo(({portal}) => {
  const portalPhotos = getHomePortalPhotos();
  const photo = portalPhotos[portal];

  return (
    <div aria-hidden="true" className="vf-scene-backdrop rounded-xl">
      <div className="vf-photo-card-surface">
        <img
          src={photo.url}
          alt=""
          role="presentation"
          className={`vf-photo-artwork ${photo.motionClass}`}
          style={{
            objectPosition: photo.focalPoint || 'center',
          }}
          loading="eager"
          decoding="async"
        />
        <div className="vf-photo-contrast-scrim" />
      </div>
    </div>
  );
});

export function getPresetCosmicTheme(presetId: string): {
  theme: CosmicThemeName;
  scene: CosmicSceneVariant;
} {
  switch (presetId) {
    case 'midnight_trailer':
      return {theme: 'magma-shatter', scene: 'preset_midnight_trailer'};
    case 'anime_hero':
      return {theme: 'solar-flare', scene: 'preset_anime_hero'};
    case 'shonen_rival':
      return {theme: 'crimson-duel', scene: 'preset_shonen_rival'};
    case 'obsidian_villain':
      return {theme: 'violet-void', scene: 'preset_obsidian_villain'};
    case 'calm_narrator':
      return {theme: 'aurora-calm', scene: 'preset_calm_narrator'};
    case 'news_anchor':
      return {theme: 'sapphire-prism', scene: 'preset_news_anchor'};
    case 'bollywood_noir':
      return {theme: 'rose-fault', scene: 'preset_bollywood_noir'};
    case 'hinglish_action':
      return {theme: 'plasma-fusion', scene: 'preset_hinglish_action'};
    case 'gaming_streamer':
      return {theme: 'cyan-wave', scene: 'preset_gaming_streamer'};
    case 'faceless_hook':
      return {theme: 'indigo-warp', scene: 'preset_faceless_hook'};
    default:
      return {theme: 'cyan-wave', scene: 'preset_anime_hero'};
  }
}

export function getGenreCosmicTheme(genreId: string): {
  theme: CosmicThemeName;
  scene: CosmicSceneVariant;
} {
  switch (genreId) {
    case 'anime':
      return {theme: 'solar-flare', scene: 'genre_anime'};
    case 'mimicry':
      return {theme: 'plasma-fusion', scene: 'genre_mimicry'};
    case 'trailer':
      return {theme: 'magma-shatter', scene: 'genre_trailer'};
    case 'youtube':
      return {theme: 'cyan-wave', scene: 'genre_youtube'};
    case 'commercial':
      return {theme: 'gold-core', scene: 'genre_commercial'};
    case 'documentary':
      return {theme: 'aurora-calm', scene: 'genre_documentary'};
    case 'audiobook':
      return {theme: 'indigo-warp', scene: 'genre_audiobook'};
    case 'gaming':
      return {theme: 'emerald-crown', scene: 'genre_gaming'};
    default:
      return {theme: 'cyan-wave', scene: 'genre_anime'};
  }
}
