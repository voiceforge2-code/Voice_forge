/**
 * Central Google AdSense & Interstitial Cooldown Configuration.
 *
 * Keep `ENABLE_AD_COOLDOWN = false` during Google AdSense site review so
 * crawlers and reviewers never encounter forced 30-second timers or blocking pop-ups.
 * Flip to `true` only after AdSense approval if you choose to enable cooldowns.
 */
export const ENABLE_AD_COOLDOWN = false;
export const AD_COOLDOWN_SECONDS = 30;
export const ENABLE_ADSENSE_SLOTS = false;
