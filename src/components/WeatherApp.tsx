'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { City } from '@/lib/types';
import { DEFAULT_COMMUTE_HOURS, normalizeCommuteHours, type CommuteHours } from '@/lib/cycling';
import { getCurrentHourIndex, gpsDistance } from '@/lib/utils';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { useGeolocation } from '@/hooks/useGeolocation';
import { getSavedForecastCount, useWeatherData } from '@/hooks/useWeatherData';
import { useToast } from '@/hooks/useToast';

import DynamicBackground from '@/components/DynamicBackground';
import { BottomToolbar } from '@/components/BottomToolbar';
import { Toast } from '@/components/ui/Toast';
import { UpdatePrompt, usePwaUpdate } from '@/components/ui/UpdatePrompt';
import { CitySlide } from '@/components/dashboard/CitySlide';
import { CommuteHoursDialog } from '@/components/settings/CommuteHoursDialog';

import dynamic from 'next/dynamic';
import { useLandscape } from '@/hooks/useLandscape';
import { RefreshCw } from 'lucide-react';

const CitiesSheet = dynamic(() => import('@/components/cities/CitiesSheet'), {
  ssr: false,
});

const SettingsModal = dynamic(() => import('@/components/settings/SettingsModal'), {
  ssr: false,
});

const LandscapeChart = dynamic(
  () => import('@/components/dashboard/LandscapeChart').then(mod => mod.LandscapeChart),
  { ssr: false }
);

const SolarHorizonModal = dynamic(
  () => import('@/components/solar/SolarHorizonModal'),
  { ssr: false }
);

const RadarModal = dynamic(() => import('@/components/radar/RadarModal'), { ssr: false });

const INITIAL_CITIES: City[] = [
  {
    id: 756135,
    name: 'Warszawa',
    country_code: 'PL',
    admin1: 'Województwo mazowieckie',
    latitude: 52.2297,
    longitude: 21.0122,
    isGps: false,
    order: 1,
  },
  {
    id: 3094802,
    name: 'Kraków',
    country_code: 'PL',
    admin1: 'Województwo małopolskie',
    latitude: 50.0614,
    longitude: 19.9366,
    isGps: false,
    order: 2,
  },
];

const LAST_ACTIVE_CITY_KEY = 'wpwa_last_active_city_id';

export default function WeatherApp() {
  const [savedCities, setSavedCities] = useLocalStorage<City[]>('wpwa_cities', INITIAL_CITIES);
  const [showSecondWeek, setShowSecondWeek] = useLocalStorage('wpwa_show_second_week', false);
  const [savedCommuteHours, setCommuteHours] = useLocalStorage('wpwa_commute_hours', DEFAULT_COMMUTE_HOURS);
  const commuteHours = useMemo(() => normalizeCommuteHours(savedCommuteHours), [savedCommuteHours]);
  const [commuteHoursOpen, setCommuteHoursOpen] = useState(false);
  const openCommuteHours = useCallback(() => setCommuteHoursOpen(true), []);
  const saveCommuteHours = useCallback((hours: CommuteHours) => {
    setCommuteHours(hours);
    setCommuteHoursOpen(false);
  }, [setCommuteHours]);

  const { city: gpsCity, ready: gpsCoordsReady, retry: retryGps } = useGeolocation();

  // Unique cities list: ensure no duplicate IDs
  const cities = useMemo(() => [
    gpsCity,
    ...(savedCities || []),
  ].filter((city, index, self) => index === self.findIndex(other => other.id === city.id)), [gpsCity, savedCities]);

  // Restore last active city synchronously from localStorage so UI mounts on the exact city
  const [activeCityIndex, setActiveCityIndex] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      try {
        const lastActiveId = localStorage.getItem(LAST_ACTIVE_CITY_KEY);
        if (lastActiveId !== null) {
          const foundIdx = cities.findIndex(c => String(c.id) === String(lastActiveId));
          if (foundIdx !== -1) {
            return foundIdx;
          }
        }
      } catch (_) {}
    }
    return 0;
  });

  const [citiesSheetOpen, setCitiesSheetOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const pwaUpdate = usePwaUpdate();
  const [solarModalOpen, setSolarModalOpen] = useState(false);
  const [radarOpen, setRadarOpen] = useState(false);
  const { toasts, showToast, dismissToast } = useToast();
  
  const isLandscape = useLandscape();
  const [hideLandscapeChart, setHideLandscapeChart] = useState(false);
  const [manualLandscapeOpen, setManualLandscapeOpen] = useState(false);
  const [selectedForecastHour, setSelectedForecastHour] = useState<string>();
  const prevIsLandscapeRef = useRef(isLandscape);

  // When rotating phone upright to portrait, automatically return to main screen
  useEffect(() => {
    if (prevIsLandscapeRef.current && !isLandscape) {
      setManualLandscapeOpen(false);
      setSelectedForecastHour(undefined);
    }
    setHideLandscapeChart(false);
    prevIsLandscapeRef.current = isLandscape;
  }, [isLandscape]);

  const showLandscapeChart = !radarOpen && (manualLandscapeOpen || (isLandscape && !hideLandscapeChart));

  // Smooth mounting & dissolving transition for LandscapeChart (eliminates visual snapping during rotation)
  const [isLandscapeMounted, setIsLandscapeMounted] = useState(false);
  const [isLandscapeVisible, setIsLandscapeVisible] = useState(false);
  const landscapeDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (showLandscapeChart) {
      setIsLandscapeMounted(true);
      const frame = requestAnimationFrame(() => {
        setIsLandscapeVisible(true);
      });
      return () => cancelAnimationFrame(frame);
    } else {
      setIsLandscapeVisible(false);
      const timer = setTimeout(() => {
        setIsLandscapeMounted(false);
      }, 280);
      return () => clearTimeout(timer);
    }
  }, [showLandscapeChart]);

  useEffect(() => {
    if (isLandscapeMounted) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isLandscapeMounted]);

  useEffect(() => {
    const dialog = landscapeDialogRef.current;
    if (!isLandscapeMounted || !dialog) return;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement) {
        requestAnimationFrame(() => { if (opener.isConnected) opener.focus({ preventScroll: true }); });
      }
    };
  }, [isLandscapeMounted]);

  const isLandscapeRef = useRef(isLandscape);
  isLandscapeRef.current = isLandscape;

  const handleOpenLandscape = useCallback((hour?: string) => {
    setSelectedForecastHour(hour);
    setManualLandscapeOpen(true);
    setHideLandscapeChart(false);
  }, []);

  const handleCloseLandscape = useCallback(() => {
    setManualLandscapeOpen(false);
    setSelectedForecastHour(undefined);
    if (isLandscapeRef.current) {
      setHideLandscapeChart(true);
    }
  }, []);

  const mainRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  // Interactive horizontal city swipe refs (Direct DOM manipulation - zero React re-renders)
  const swipeOffsetRef = useRef<number>(0);
  const isSwipingRef = useRef<boolean>(false);
  const isHorizontalGestureRef = useRef<boolean | null>(null);
  const swipeStartPosRef = useRef<{ x: number; y: number; time: number }>({ x: 0, y: 0, time: 0 });
  const dragStartRef = useRef<{ x: number; y: number; time: number; target: EventTarget | null }>({ x: 0, y: 0, time: 0, target: null });
  const activeCityIndexRef = useRef<number>(activeCityIndex);
  const containerWidthRef = useRef<number>(392);
  const rafIdRef = useRef<number | null>(null);

  // Synchronize track position and persist last active city when activeCityIndex changes
  useEffect(() => {
    activeCityIndexRef.current = activeCityIndex;
    const currentCity = cities[activeCityIndex];
    if (currentCity && typeof window !== 'undefined') {
      try {
        localStorage.setItem(LAST_ACTIVE_CITY_KEY, String(currentCity.id));
      } catch (_) {}
    }
    if (trackRef.current && !isSwipingRef.current) {
      trackRef.current.style.transition = 'none';
      trackRef.current.style.transform = `translate3d(${-activeCityIndex * 100}%, 0, 0)`;
    }
  }, [activeCityIndex, cities]);

  // Clamp active index if cities array shrinks
  useEffect(() => {
    if (activeCityIndex >= cities.length && cities.length > 0) {
      setActiveCityIndex(cities.length - 1);
    }
  }, [cities.length, activeCityIndex]);

  // Native non-passive touch listener to prevent vertical scroll jitter during horizontal swipe
  useEffect(() => {
    const mainEl = mainRef.current;
    if (!mainEl) return;

    const onNativeTouchMove = (e: TouchEvent) => {
      if (isHorizontalGestureRef.current === true) {
        if (e.cancelable) {
          e.preventDefault();
        }
      }
    };

    mainEl.addEventListener('touchmove', onNativeTouchMove, { passive: false });
    return () => {
      mainEl.removeEventListener('touchmove', onNativeTouchMove);
    };
  }, []);

  // Pull to refresh states
  const [pullDistance, setPullDistance] = useState(0);
  const [isPullRefreshing, setIsPullRefreshing] = useState(false);
  const pullStartRef = useRef<{ y: number; active: boolean }>({ y: 0, active: false });

  // Weather data
  const { weatherMap, statusMap, loading: weatherLoading, refreshAll, fetchForCity } = useWeatherData(cities, gpsCoordsReady);
  const savedForecastCount = settingsModalOpen ? getSavedForecastCount(cities) : 0;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const updateClock = () => setNow(Date.now());
    const timer = window.setInterval(updateClock, 60_000);
    document.addEventListener('visibilitychange', updateClock);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', updateClock);
    };
  }, []);

  // Active city & weather
  const activeCity = cities[activeCityIndex] || cities[0];
  const activeWeather = weatherMap.get(activeCity?.id);

  let currentWeatherCode = 0;
  let currentIsDay = true;

  if (activeWeather && activeWeather.hourly) {
    const curIdx = getCurrentHourIndex(activeWeather.hourly.time, activeWeather.timezone, new Date(now));
    if (curIdx >= 0) {
      currentWeatherCode = activeWeather.hourly.weathercode[curIdx];
      currentIsDay = activeWeather.hourly.is_day[curIdx] === 1;
    }
  }

  const handleRefreshAll = useCallback(async () => {
    const outcomes = await refreshAll();
    const updated = outcomes.filter(outcome => outcome === 'updated').length;
    if (outcomes.length && updated === outcomes.length) {
      showToast('Odświeżono pogodę we wszystkich miastach', 'success');
    } else if (updated > 0) {
      showToast(`Odświeżono prognozę dla ${updated} z ${outcomes.length} miast`, 'info');
    } else if (outcomes.some(outcome => outcome === 'failed')) {
      showToast('Nie udało się odświeżyć pogody', 'error');
    }
  }, [refreshAll, showToast]);

  const handleRefreshCity = useCallback((city: City) => {
    void fetchForCity(city, true);
  }, [fetchForCity]);

  // Swipe & Touch Gesture Engine with interactive horizontal tracking (Direct DOM + 120 FPS RAF)
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    swipeStartPosRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    dragStartRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now(), target: e.target };
    isHorizontalGestureRef.current = null;
    swipeOffsetRef.current = 0;
    isSwipingRef.current = false;

    if (mainRef.current) {
      containerWidthRef.current = mainRef.current.clientWidth || window.innerWidth || 392;
    }

    if (typeof window !== 'undefined' && (document.getElementById('city-slide-' + cities[activeCityIndex]?.id)?.scrollTop || 0) <= 2) {
      pullStartRef.current = { y: touch.clientY, active: true };
    } else {
      pullStartRef.current.active = false;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - swipeStartPosRef.current.x;
    const dy = touch.clientY - swipeStartPosRef.current.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    const target = dragStartRef.current.target as HTMLElement | null;
    const isNoSwipe = !!(target && target.closest('[data-no-swipe="true"]'));

    // Determine gesture intent once moved past 6px
    if (isHorizontalGestureRef.current === null && (absX > 6 || absY > 6)) {
      if (absX > absY && !isNoSwipe && cities.length > 1) {
        isHorizontalGestureRef.current = true;
        isSwipingRef.current = true;
        pullStartRef.current.active = false;
        if (trackRef.current) {
          trackRef.current.style.transition = 'none';
          trackRef.current.classList.add('pointer-events-none', 'is-swiping');
        }
      } else {
        isHorizontalGestureRef.current = false;
      }
    }

    // 1. Horizontal City Swipe Mode (Direct DOM + 120 FPS RAF with Pixel Precision)
    if (isHorizontalGestureRef.current === true) {
      if (e.cancelable) {
        try {
          e.preventDefault();
        } catch (_) {}
      }

      const curIdx = activeCityIndexRef.current;
      // Elastic rubber-band resistance when dragging beyond list boundaries
      let offset = dx;
      if (curIdx === 0 && dx > 0) {
        offset = dx * 0.28;
      } else if (curIdx === cities.length - 1 && dx < 0) {
        offset = dx * 0.28;
      }

      swipeOffsetRef.current = offset;

      if (rafIdRef.current === null) {
        rafIdRef.current = requestAnimationFrame(() => {
          if (trackRef.current) {
            const width = containerWidthRef.current;
            const currentX = -curIdx * width + swipeOffsetRef.current;
            trackRef.current.style.transform = `translate3d(${currentX}px, 0, 0)`;
          }
          rafIdRef.current = null;
        });
      }
      return;
    }

    // 2. Vertical Pull-To-Refresh Mode
    if (pullStartRef.current.active && !isPullRefreshing && isHorizontalGestureRef.current === false) {
      const diffY = touch.clientY - pullStartRef.current.y;
      if (diffY > 0 && typeof window !== 'undefined' && (document.getElementById('city-slide-' + cities[activeCityIndex]?.id)?.scrollTop || 0) <= 2) {
        const damped = Math.min(85, Math.pow(diffY, 0.82));
        setPullDistance(damped);
      } else {
        setPullDistance(0);
      }
    }
  };

  const handleTouchEnd = async () => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    const finalOffset = swipeOffsetRef.current;
    const elapsed = Math.max(1, Date.now() - swipeStartPosRef.current.time);
    const velocity = Math.abs(finalOffset) / elapsed;
    const width = containerWidthRef.current;
    const curIdx = activeCityIndexRef.current;

    if (isSwipingRef.current) {
      isSwipingRef.current = false;

      const swipeThreshold = Math.min(50, width * 0.15);
      const isFlick = velocity > 0.25 && Math.abs(finalOffset) > 20;

      if ((finalOffset < -swipeThreshold || (finalOffset < 0 && isFlick)) && curIdx < cities.length - 1) {
        // Swiped Left -> Advance to next city
        const nextIdx = curIdx + 1;
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          try { navigator.vibrate(10); } catch (_) {}
        }
        if (trackRef.current) {
          trackRef.current.style.transition = 'transform 300ms cubic-bezier(0.2, 0.9, 0.3, 1)';
          trackRef.current.style.transform = `translate3d(${-nextIdx * width}px, 0, 0)`;
        }
        swipeOffsetRef.current = 0;

        // Keep .is-swiping and pointer-events-none during the 300ms glide so GPU doesn't stutter!
        setTimeout(() => {
          if (trackRef.current) {
            trackRef.current.classList.remove('pointer-events-none', 'is-swiping');
          }
          setActiveCityIndex(nextIdx);
          if (typeof window !== 'undefined' && window.scrollY > 40) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }, 280);
        return;
      } else if ((finalOffset > swipeThreshold || (finalOffset > 0 && isFlick)) && curIdx > 0) {
        // Swiped Right -> Go to previous city
        const prevIdx = curIdx - 1;
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          try { navigator.vibrate(10); } catch (_) {}
        }
        if (trackRef.current) {
          trackRef.current.style.transition = 'transform 300ms cubic-bezier(0.2, 0.9, 0.3, 1)';
          trackRef.current.style.transform = `translate3d(${-prevIdx * width}px, 0, 0)`;
        }
        swipeOffsetRef.current = 0;

        setTimeout(() => {
          if (trackRef.current) {
            trackRef.current.classList.remove('pointer-events-none', 'is-swiping');
          }
          setActiveCityIndex(prevIdx);
          if (typeof window !== 'undefined' && window.scrollY > 40) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }, 280);
        return;
      }

      // Spring back smoothly if threshold wasn't reached or boundary bounce
      if (trackRef.current) {
        trackRef.current.style.transition = 'transform 240ms cubic-bezier(0.25, 1, 0.5, 1)';
        trackRef.current.style.transform = `translate3d(${-curIdx * width}px, 0, 0)`;
      }
      swipeOffsetRef.current = 0;
      setTimeout(() => {
        if (trackRef.current) {
          trackRef.current.classList.remove('pointer-events-none', 'is-swiping');
        }
      }, 240);
      return;
    }

    // Handle pull-to-refresh trigger
    if (pullDistance > 55 && !isPullRefreshing) {
      setIsPullRefreshing(true);
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate(20); } catch (_) {}
      }
      try {
        await handleRefreshAll();
      } catch (err) {
        showToast('Nie udało się odświeżyć pogody', 'error');
      } finally {
        setTimeout(() => {
          setIsPullRefreshing(false);
          setPullDistance(0);
        }, 300);
      }
    } else {
      setPullDistance(0);
    }
    pullStartRef.current.active = false;
  };

  // Pointer events for desktop testing and mouse drag
  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target && target.closest('[data-no-swipe="true"]')) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const startTime = Date.now();
    let isHorizontal: boolean | null = null;
    let swiping = false;

    if (mainRef.current) {
      containerWidthRef.current = mainRef.current.clientWidth || window.innerWidth || 392;
    }
    const width = containerWidthRef.current;
    const curIdx = activeCityIndexRef.current;

    const onPointerMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      if (isHorizontal === null && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
        if (Math.abs(dx) > Math.abs(dy) && cities.length > 1) {
          isHorizontal = true;
          swiping = true;
          isSwipingRef.current = true;
          if (trackRef.current) {
            trackRef.current.style.transition = 'none';
            trackRef.current.classList.add('pointer-events-none', 'is-swiping');
          }
        } else {
          isHorizontal = false;
        }
      }

      if (isHorizontal) {
        let offset = dx;
        if (curIdx === 0 && dx > 0) offset = dx * 0.28;
        else if (curIdx === cities.length - 1 && dx < 0) offset = dx * 0.28;
        swipeOffsetRef.current = offset;

        if (rafIdRef.current === null) {
          rafIdRef.current = requestAnimationFrame(() => {
            if (trackRef.current) {
              const currentX = -curIdx * width + swipeOffsetRef.current;
              trackRef.current.style.transform = `translate3d(${currentX}px, 0, 0)`;
            }
            rafIdRef.current = null;
          });
        }
      }
    };

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);

      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }

      if (swiping) {
        isSwipingRef.current = false;
        const finalOffset = swipeOffsetRef.current;
        const elapsed = Math.max(1, Date.now() - startTime);
        const velocity = Math.abs(finalOffset) / elapsed;
        const isFlick = velocity > 0.25 && Math.abs(finalOffset) > 20;

        if ((finalOffset < -40 || (finalOffset < 0 && isFlick)) && curIdx < cities.length - 1) {
          const nextIdx = curIdx + 1;
          if (trackRef.current) {
            trackRef.current.style.transition = 'transform 300ms cubic-bezier(0.2, 0.9, 0.3, 1)';
            trackRef.current.style.transform = `translate3d(${-nextIdx * width}px, 0, 0)`;
          }
          swipeOffsetRef.current = 0;
          setTimeout(() => {
            if (trackRef.current) {
              trackRef.current.classList.remove('pointer-events-none', 'is-swiping');
            }
            setActiveCityIndex(nextIdx);
            if (typeof window !== 'undefined' && window.scrollY > 40) {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }, 280);
        } else if ((finalOffset > 40 || (finalOffset > 0 && isFlick)) && curIdx > 0) {
          const prevIdx = curIdx - 1;
          if (trackRef.current) {
            trackRef.current.style.transition = 'transform 300ms cubic-bezier(0.2, 0.9, 0.3, 1)';
            trackRef.current.style.transform = `translate3d(${-prevIdx * width}px, 0, 0)`;
          }
          swipeOffsetRef.current = 0;
          setTimeout(() => {
            if (trackRef.current) {
              trackRef.current.classList.remove('pointer-events-none', 'is-swiping');
            }
            setActiveCityIndex(prevIdx);
            if (typeof window !== 'undefined' && window.scrollY > 40) {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }, 280);
        } else {
          if (trackRef.current) {
            trackRef.current.style.transition = 'transform 240ms cubic-bezier(0.25, 1, 0.5, 1)';
            trackRef.current.style.transform = `translate3d(${-curIdx * width}px, 0, 0)`;
          }
          swipeOffsetRef.current = 0;
          setTimeout(() => {
            if (trackRef.current) {
              trackRef.current.classList.remove('pointer-events-none', 'is-swiping');
            }
          }, 240);
        }
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  // City selection & management
  const handleSelectCity = useCallback((index: number) => {
    if (index !== activeCityIndexRef.current) {
      const width = mainRef.current?.clientWidth || window.innerWidth || 392;
      if (trackRef.current) {
        trackRef.current.classList.add('is-swiping');
        trackRef.current.style.transition = 'transform 300ms cubic-bezier(0.2, 0.9, 0.3, 1)';
        trackRef.current.style.transform = `translate3d(${-index * width}px, 0, 0)`;
      }
      swipeOffsetRef.current = 0;
      setTimeout(() => {
        if (trackRef.current) {
          trackRef.current.classList.remove('is-swiping');
        }
        setActiveCityIndex(index);
        if (typeof window !== 'undefined' && window.scrollY > 40) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }, 280);
    }
  }, []);

  const handleDeleteCity = useCallback((index: number) => {
    const cityToDelete = cities[index];
    if (!cityToDelete || cityToDelete.isGps) return;

    setSavedCities(prev => (prev || []).filter(c => c.id !== cityToDelete.id));

    if (activeCityIndex >= cities.length - 1) {
      setActiveCityIndex(Math.max(0, cities.length - 2));
    }

    showToast(`Usunięto ${cityToDelete.name}`, 'success');
  }, [cities, activeCityIndex, setSavedCities, showToast]);

  const handleAddCity = useCallback((newCity: City) => {
    const isSameLocation = (c: City) => {
      if (c.id === newCity.id) return true;
      if (c.latitude != null && c.longitude != null && newCity.latitude != null && newCity.longitude != null) {
        const dist = gpsDistance(c.latitude, c.longitude, newCity.latitude, newCity.longitude);
        return dist < 15;
      }
      return false;
    };
    const existingNearby = cities.find(isSameLocation);

    if (existingNearby) {
      showToast(`Ta okolica (${existingNearby.name}) jest już na Twojej liście`, 'info');
      return;
    }

    setSavedCities(prev => {
      const list = prev || [];
      if (list.some(isSameLocation)) return list;
      return [...list, { ...newCity, isGps: false, order: list.length + 1 }];
    });
    fetchForCity(newCity);
    showToast(`Dodano ${newCity.name}`, 'success');
  }, [cities, setSavedCities, fetchForCity, showToast]);
  return (
    <div className="h-screen w-full bg-zinc-950 flex justify-center text-zinc-100 font-sans selection:bg-blue-500/30 overflow-hidden">
      {/* Mobile-first centered app container tailored for Xiaomi 11 and modern phones */}
      <div className="w-full max-w-[420px] h-full relative flex flex-col justify-between overflow-hidden shadow-2xl">
        {/* Dynamic gradient background */}
        <DynamicBackground weatherCode={currentWeatherCode} isDay={currentIsDay} paused={radarOpen || isLandscapeMounted} />

        {/* Pull to refresh spinner indicator */}
        {(pullDistance > 0 || isPullRefreshing) && (
          <div
            className="fixed top-3 left-1/2 -translate-x-1/2 z-50 transition-all pointer-events-none"
            style={{
              transform: `translate(-50%, ${Math.min(48, pullDistance * 0.65)}px)`,
              opacity: Math.min(1, Math.max(0.4, pullDistance / 40)),
            }}
          >
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-zinc-900/90 border border-white/20 backdrop-blur-xl shadow-2xl text-white text-xs font-semibold">
              <RefreshCw
                size={13}
                className={`text-blue-400 ${isPullRefreshing ? 'animate-spin' : ''}`}
                style={{ transform: !isPullRefreshing ? `rotate(${pullDistance * 5}deg)` : undefined }}
              />
              <span className="text-[11px] text-zinc-300">
                {isPullRefreshing ? 'Odświeżanie...' : pullDistance > 55 ? 'Puść, aby odświeżyć' : 'Pociągnij, aby odświeżyć'}
              </span>
            </div>
          </div>
        )}

        {/* Toast notifications */}
        <Toast toasts={toasts} onDismiss={dismissToast} />

        {/* Main Weather Screen Track (Horizontal City Pager) */}
        <main
          ref={mainRef}
          className="relative z-10 flex-1 min-h-0 overflow-hidden select-none touch-pan-y"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onPointerDown={handlePointerDown}
        >
          <div
            ref={trackRef}
            className="flex w-full h-full flex-nowrap items-stretch will-change-transform"
            style={{
              transform: `translate3d(${-activeCityIndex * 100}%, 0, 0)`,
              transition: 'transform 300ms cubic-bezier(0.2, 0.9, 0.3, 1)',
            }}
          >
            {cities.map((city, index) => {
              const distance = Math.abs(index - activeCityIndex);
              // Virtualization: unmount heavy slide DOM for cities further than ±1
              if (distance > 1) {
                return (
                  <div
                    key={city.id}
                    className="w-full min-w-full flex-shrink-0"
                    style={{ minHeight: '100vh', pointerEvents: 'none' }}
                    aria-hidden="true"
                  />
                );
              }

              return (
                <CitySlide
                  key={city.id}
                  city={city}
                  weather={weatherMap.get(city.id)}
                  weatherLoading={statusMap.get(city.id)?.loading ?? true}
                  weatherFailed={statusMap.get(city.id)?.failed ?? false}
                  now={now}
                  onRefresh={handleRefreshCity}
                  onOpenLandscape={handleOpenLandscape}
                  showSecondWeek={showSecondWeek === true}
                  onShowSecondWeekChange={setShowSecondWeek}
                  commuteHours={commuteHours}
                  onOpenCommuteHours={openCommuteHours}
                  isActive={index === activeCityIndex}
                />
              );
            })}
          </div>
        </main>

        <BottomToolbar
          cities={cities}
          weatherMap={weatherMap}
          cityCount={cities.length}
          activeCityIndex={activeCityIndex}
          onSelectCity={handleSelectCity}
          onOpenCities={() => setCitiesSheetOpen(true)}
          onOpenLandscape={handleOpenLandscape}
          onOpenRadar={() => setRadarOpen(true)}
          onOpenSolarHorizon={() => setSolarModalOpen(true)}
        />

        {/* Fluid Cities Bottom Sheet with integrated search and settings button */}
        <CitiesSheet
          isOpen={citiesSheetOpen}
          onClose={() => setCitiesSheetOpen(false)}
          cities={cities}
          weatherMap={weatherMap}
          statusMap={statusMap}
          now={now}
          activeCityIndex={activeCityIndex}
          onSelectCity={handleSelectCity}
          onDeleteCity={handleDeleteCity}
          onAddCity={handleAddCity}
          onOpenSettings={() => setSettingsModalOpen(true)}
          onRetryGps={() => {
            retryGps();
            showToast('Odświeżam pozycję GPS...', 'info');
          }}
        />

        {/* PWA Update Banner with automatic detection */}
        <UpdatePrompt {...pwaUpdate} />

        {/* Dedicated Settings Modal */}
        <SettingsModal
          isOpen={settingsModalOpen}
          onClose={() => setSettingsModalOpen(false)}
          onRefreshAll={handleRefreshAll}
          onRetryGps={() => {
            retryGps();
            showToast('Wyszukuję pozycję GPS...', 'info');
          }}
          weatherLoading={weatherLoading}
          citiesCount={cities.length}
          savedForecastCount={savedForecastCount}
          update={pwaUpdate}
          onClearCache={() => refreshAll()}
          showToast={showToast}
        />

        {/* Dedicated Solar Horizon & Sun Ray Tracer Modal */}
        <SolarHorizonModal
          isOpen={solarModalOpen}
          onClose={() => setSolarModalOpen(false)}
          city={activeCity}
        />

        {radarOpen && <RadarModal city={activeCity} timezone={activeWeather?.timezone} onClose={() => setRadarOpen(false)} />}
        {commuteHoursOpen && (
          <CommuteHoursDialog hours={commuteHours} onSave={saveCommuteHours} onClose={() => setCommuteHoursOpen(false)} />
        )}
      </div>

      {/* Landscape Mode Chart (Full Viewport Overlay with Smooth Crossfade Transition) */}
      {isLandscapeMounted && (
        <dialog
          ref={landscapeDialogRef}
          aria-label="Wykres pogodowy"
          onCancel={(event) => { event.preventDefault(); handleCloseLandscape(); }}
          className={`fixed inset-0 m-0 h-dvh w-full max-h-none max-w-none overflow-hidden bg-transparent p-0 text-inherit transition-opacity duration-300 ease-out ${
            isLandscapeVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <LandscapeChart 
            city={activeCity} 
            weather={activeWeather} 
            onClose={handleCloseLandscape} 
            isManualOpen={manualLandscapeOpen && !selectedForecastHour}
            initialHour={selectedForecastHour}
          />
        </dialog>
      )}
    </div>
  );
}
