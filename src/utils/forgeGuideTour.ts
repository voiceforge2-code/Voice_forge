import {driver, type DriveStep} from 'driver.js';
import 'driver.js/dist/driver.css';
import type {ForgeGuideTourStep} from '../data/forgeGuideKB';

let activeDriver: ReturnType<typeof driver> | null = null;

function resolveTarget(step: ForgeGuideTourStep): HTMLElement | null {
  const primary = document.querySelector<HTMLElement>(step.selector);
  if (primary) return primary;
  if (step.fallbackSelector) {
    return document.querySelector<HTMLElement>(step.fallbackSelector);
  }
  return null;
}

export function launchSpotlightTour(
  steps: ForgeGuideTourStep[],
  labels: {nextBtn: string; prevBtn: string; doneBtn: string},
): boolean {
  if (typeof document === 'undefined' || steps.length === 0) return false;

  const validSteps: DriveStep[] = [];
  for (const step of steps) {
    const el = resolveTarget(step);
    if (!el) continue;
    validSteps.push({
      element: el,
      popover: {
        title: step.title,
        description: step.description,
        side: step.side || 'bottom',
        align: 'center',
      },
    });
  }

  if (validSteps.length === 0) return false;

  if (activeDriver) {
    try {
      activeDriver.destroy();
    } catch {
      // ignore destroy errors
    }
    activeDriver = null;
  }

  const instance = driver({
    showProgress: true,
    animate: true,
    smoothScroll: true,
    allowClose: true,
    overlayOpacity: 0.68,
    stagePadding: 6,
    stageRadius: 10,
    popoverClass: 'vf-guide-popover',
    nextBtnText: labels.nextBtn,
    prevBtnText: labels.prevBtn,
    doneBtnText: labels.doneBtn,
    steps: validSteps,
    onDestroyed: () => {
      if (activeDriver === instance) activeDriver = null;
    },
  });

  activeDriver = instance;
  instance.drive();
  return true;
}

export function waitForElementAndStartTour(
  steps: ForgeGuideTourStep[],
  labels: {nextBtn: string; prevBtn: string; doneBtn: string},
  maxWaitMs = 1600,
): void {
  const startedAt = performance.now();
  const attempt = () => {
    const launched = launchSpotlightTour(steps, labels);
    if (launched) return;
    if (performance.now() - startedAt < maxWaitMs) {
      window.setTimeout(attempt, 140);
    }
  };
  window.setTimeout(attempt, 120);
}
