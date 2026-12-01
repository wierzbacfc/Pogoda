'use client';

import { useState, useEffect, useCallback } from 'react';

export function useLandscape() {
  const [isLandscape, setIsLandscape] = useState(false);

  const checkLandscape = useCallback((): boolean => {
    if (typeof window === 'undefined') return false;

    const phoneScreen = Math.min(window.screen.width, window.screen.height) < 600;
    return phoneScreen && window.matchMedia('(any-pointer: coarse)').matches
      && window.innerWidth > window.innerHeight;
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let exitTimer: NodeJS.Timeout | null = null;
    let firstCheck: ReturnType<typeof setTimeout>;
    let secondCheck: ReturnType<typeof setTimeout>;

    const update = () => {
      const nextLandscape = checkLandscape();
      if (nextLandscape) {
        if (exitTimer) {
          clearTimeout(exitTimer);
          exitTimer = null;
        }
        setIsLandscape(true);
      } else {
        // Debounce exiting landscape (120ms) to prevent accidental close on micro-tilts or sensor jitter
        if (!exitTimer) {
          exitTimer = setTimeout(() => {
            if (!checkLandscape()) {
              setIsLandscape(false);
            }
            exitTimer = null;
          }, 120);
        }
      }
    };

    // Initial check (immediate)
    setIsLandscape(checkLandscape());

    // Delayed checks to compensate for mobile browser rendering and resize debouncing
    const handleRotation = () => {
      update();
      clearTimeout(firstCheck);
      clearTimeout(secondCheck);
      firstCheck = setTimeout(update, 60);
      secondCheck = setTimeout(update, 200);
    };

    // Event listeners
    window.addEventListener('resize', handleRotation);
    window.addEventListener('orientationchange', handleRotation);

    const screenOrientation = window.screen?.orientation;
    if (screenOrientation && screenOrientation.addEventListener) {
      screenOrientation.addEventListener('change', handleRotation);
    }

    let mql: MediaQueryList | null = null;
    try {
      mql = window.matchMedia('(orientation: landscape)');
      if (mql.addEventListener) {
        mql.addEventListener('change', handleRotation);
      } else if ((mql as any).addListener) {
        (mql as any).addListener(handleRotation);
      }
    } catch (_) {}

    return () => {
      if (exitTimer) clearTimeout(exitTimer);
      clearTimeout(firstCheck);
      clearTimeout(secondCheck);
      window.removeEventListener('resize', handleRotation);
      window.removeEventListener('orientationchange', handleRotation);
      if (screenOrientation && screenOrientation.removeEventListener) {
        screenOrientation.removeEventListener('change', handleRotation);
      }
      if (mql) {
        if (mql.removeEventListener) {
          mql.removeEventListener('change', handleRotation);
        } else if ((mql as any).removeListener) {
          (mql as any).removeListener(handleRotation);
        }
      }
    };
  }, [checkLandscape]);

  return isLandscape;
}
