export interface DeviceProfile {
  isMobile: boolean;
  isLowEnd: boolean;
  maxDpr: number;
  enableHeavyShaders: boolean;
  maxAnimatedCards: number;
}

export function getDeviceProfile(): DeviceProfile {
  if (typeof window === 'undefined') {
    return {
      isMobile: false,
      isLowEnd: false,
      maxDpr: 2,
      enableHeavyShaders: true,
      maxAnimatedCards: 20,
    };
  }

  const isMobile = window.innerWidth <= 768 || /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  
  // Check hardware concurrency or device memory if supported
  const nav = navigator as Navigator & {deviceMemory?: number; hardwareConcurrency?: number};
  const lowMem = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4;
  const lowCores = typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4;
  const isLowEnd = isMobile || lowMem || lowCores;

  return {
    isMobile,
    isLowEnd,
    maxDpr: isLowEnd ? 1.25 : 2,
    enableHeavyShaders: !isLowEnd,
    maxAnimatedCards: isLowEnd ? 3 : 15,
  };
}

export function downscaleImageUrl(url: string, isMobileOrLowEnd: boolean): string {
  if (!url || !isMobileOrLowEnd) return url;
  // If external Unsplash or asset URL, append mobile width parameter if applicable
  if (url.includes('images.unsplash.com') && !url.includes('w=')) {
    const separator = url.includes('?') ? '&' : '?';
    return `${url}${separator}w=640&q=75&auto=format&fit=crop`;
  }
  return url;
}
