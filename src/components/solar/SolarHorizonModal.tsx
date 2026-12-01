'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { AlertCircle, RefreshCw, Sun, X } from 'lucide-react';
import type { City } from '@/lib/types';
import { getCityDisplayName, getLocationSourceLabel } from '@/lib/utils';
import {
  calculateSolarPosition, getTwoHourSunshineNowcast, type SunshineInterval, type TwoHourSunshineNowcast,
} from '@/lib/solar-ray';
import { useBottomSheetGestures } from '@/hooks/useBottomSheetGestures';

interface SolarHorizonModalProps {
  isOpen: boolean;
  onClose: () => void;
  city: City;
}

const minuteFormat = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 1 });

function formatSunshineInterval({ sunshineMinutes, uncertainDueToClouds }: SunshineInterval) {
  if (uncertainDueToClouds) return 'Słońce niepewne przez chmury';
  return sunshineMinutes === null ? 'Brak danych' : `${minuteFormat.format(sunshineMinutes)} min słońca`;
}

export default function SolarHorizonModal({ isOpen, onClose, city }: SolarHorizonModalProps) {
  const { latitude, longitude } = city;
  const locationKey = `${latitude}:${longitude}`;
  const [forecast, setForecast] = useState<{ locationKey: string; data: TwoHourSunshineNowcast | null } | null>(null);
  const [selectedIntervalIndex, setSelectedIntervalIndex] = useState(0);
  const currentRequest = useRef<AbortController | null>(null);
  const nowcast = forecast?.locationKey === locationKey ? forecast.data : null;
  const loading = forecast?.locationKey !== locationKey;
  const solarPos = latitude !== null && longitude !== null ? calculateSolarPosition(latitude, longitude) : null;
  const activeInterval = nowcast?.intervals[selectedIntervalIndex];
  const hasUncertainClouds = nowcast?.intervals.some(interval => interval.uncertainDueToClouds);
  const forecastEnd = nowcast?.intervals.at(-1)?.end;
  const sunriseDuringForecast = nowcast?.sunrise && forecastEnd !== undefined && nowcast.sunrise.time < forecastEnd
    ? nowcast.sunrise : null;
  const locationLabel = getLocationSourceLabel(city.locationSource);

  const { dialogRef, sheetStyle, backdropOpacity, dragHandlers, handlePointerDown } = useBottomSheetGestures({
    isOpen,
    onClose,
    modalId: 'sunshine-probability',
    threshold: 80,
  });

  const loadData = useCallback(async () => {
    currentRequest.current?.abort();
    const request = new AbortController();
    currentRequest.current = request;
    setForecast(null);
    setSelectedIntervalIndex(0);
    if (latitude === null || longitude === null) {
      setForecast({ locationKey, data: null });
      return;
    }
    try {
      const data = await getTwoHourSunshineNowcast(latitude, longitude, new Date(), request.signal);
      if (!request.signal.aborted) setForecast({ locationKey, data });
    } catch {
      if (!request.signal.aborted) setForecast({ locationKey, data: null });
    }
  }, [latitude, longitude, locationKey]);

  useEffect(() => {
    if (!isOpen) return;
    void loadData();
    return () => currentRequest.current?.abort();
  }, [isOpen, loadData]);

  // Lock background body scroll when open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const displayCityName = getCityDisplayName(city);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="sunshine-heading"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="fixed inset-0 m-0 h-dvh w-full max-h-none max-w-none flex items-end sm:items-center justify-center p-0 sm:p-4 select-none overflow-hidden bg-transparent text-inherit backdrop:bg-transparent"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-md transition-opacity duration-300"
        style={{ opacity: backdropOpacity }}
        onClick={onClose}
      />

      {/* Main Sheet Container */}
      <div
        style={sheetStyle}
        className="relative w-full max-w-lg max-h-[92vh] sm:max-h-[88vh] bg-zinc-950/90 text-white rounded-t-3xl sm:rounded-3xl border border-white/15 shadow-[0_-12px_48px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden backdrop-blur-2xl transition-transform"
      >
        {/* Drag Handle for mobile */}
        <div
          {...dragHandlers}
          onPointerDown={handlePointerDown}
          className="w-full flex flex-col items-center pt-3 pb-1 cursor-grab active:cursor-grabbing sm:hidden shrink-0 touch-none"
        >
          <div className="w-12 h-1.5 rounded-full bg-white/25" />
        </div>

        {/* Header Bar */}
        <div className="px-4 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between gap-2 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-tr from-amber-500/25 to-yellow-400/20 border border-amber-400/35 flex items-center justify-center text-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.25)] shrink-0">
              <Sun size={20} className="animate-spin-slow" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center flex-wrap gap-x-2 gap-y-1">
                <h2 id="sunshine-heading" className="text-sm sm:text-base font-semibold text-white tracking-tight leading-snug">
                  Nasłonecznienie
                </h2>
                <span className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/30 text-amber-300 whitespace-nowrap shrink-0">
                  Prognoza na 2 h
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                {displayCityName}{locationLabel ? ` • ${locationLabel}` : ''}{nowcast ? ` • ${nowcast.rangeLabel}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="p-2 rounded-full bg-white/5 hover:bg-white/15 text-zinc-300 hover:text-white transition-all cursor-pointer active:scale-95 disabled:opacity-50"
              title="Odśwież dane"
              aria-label="Odśwież dane"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin text-amber-400' : ''} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full bg-white/5 hover:bg-white/15 text-zinc-300 hover:text-white transition-all cursor-pointer active:scale-95"
              title="Zamknij"
              aria-label="Zamknij okno"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 overscroll-contain scrollbar-hide">
          {loading ? (
            <p role="status" className="py-5 text-center text-sm text-zinc-300">Pobieram prognozę nasłonecznienia…</p>
          ) : nowcast?.isNight ? (
            <section className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center">
              <h3 className="text-xs font-semibold text-zinc-200">Najbliższy wschód słońca</h3>
              <p className="mt-1 text-2xl font-bold text-amber-300 tabular-nums">
                {nowcast.sunrise?.label ?? 'Brak godziny w prognozie'}
              </p>
              <p className="mt-1 text-xs text-zinc-300">Najbliższe 2 godziny po zmroku</p>
            </section>
          ) : nowcast && activeInterval ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0 rounded-2xl border border-white/10 bg-white/5 p-3">
                  <p className="text-xs text-zinc-300">Najbliższe 2 godziny</p>
                  <p className="mt-1 text-sm font-bold text-white tabular-nums">
                    {nowcast.totalSunshineMinutes === null
                      ? (hasUncertainClouds ? 'Niepewna prognoza' : 'Brak pełnych danych')
                      : `${minuteFormat.format(nowcast.totalSunshineMinutes)} min słońca`}
                  </p>
                </div>
                <div className="min-w-0 rounded-2xl border border-white/10 bg-white/5 p-3">
                  <p className="text-xs text-zinc-300">
                    {sunriseDuringForecast ? 'Wschód słońca'
                      : nowcast.totalSunshineMinutes === null ? 'Najlepsze z dostępnych okien' : 'Najlepsze okno'}
                  </p>
                  <p className="mt-1 text-sm font-bold text-amber-300 tabular-nums">
                    {sunriseDuringForecast?.label ?? nowcast.bestWindow?.label
                      ?? (nowcast.totalSunshineMinutes === null ? 'Brak potwierdzonego okna' : 'Brak przejaśnień')}
                  </p>
                </div>
              </div>

              <section className="rounded-2xl border border-white/10 bg-white/5 p-3 space-y-3">
                <h3 className="text-xs font-semibold text-zinc-200">Minuty słońca w każdym kwadransie</h3>
                {sunriseDuringForecast && nowcast.bestWindow && (
                  <p className="text-xs text-zinc-300">
                    {nowcast.totalSunshineMinutes === null ? 'Najlepsze z dostępnych okien' : 'Najlepsze okno'}{' '}
                    <strong className="text-amber-300 tabular-nums">{nowcast.bestWindow.label}</strong>
                  </p>
                )}
                <SunshineChart forecast={nowcast} selectedIndex={selectedIntervalIndex} onSelect={setSelectedIntervalIndex} />
                <p aria-live="polite" className="flex justify-between gap-2 text-sm px-1">
                  <span className="text-zinc-300">{activeInterval.label}</span>
                  <strong className="text-amber-300">
                    {formatSunshineInterval(activeInterval)}
                  </strong>
                </p>
              </section>
            </>
          ) : (
            <div role="status" className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-white/5 p-4">
              <AlertCircle size={16} className="shrink-0 text-amber-300" aria-hidden="true" />
              <p className="flex-1 text-sm text-zinc-200">Dane o nasłonecznieniu są niedostępne.</p>
              <button
                type="button"
                onClick={() => void loadData()}
                className="px-3 py-2 rounded-xl border border-white/15 text-xs font-semibold text-white hover:bg-white/10"
              >
                Spróbuj ponownie
              </button>
            </div>
          )}

          {solarPos && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-zinc-300 tabular-nums">
              <span>Wysokość słońca {minuteFormat.format(solarPos.elevation)}°</span>
              {nowcast?.sunset && <span>Zachód słońca {nowcast.sunset.label}</span>}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}

function SunshineChart({ forecast, selectedIndex, onSelect }: {
  forecast: TwoHourSunshineNowcast;
  selectedIndex: number;
  onSelect: (index: number) => void;
}) {
  const { bestWindow, intervals, sunset } = forecast;
  const start = intervals[0].start;
  const end = intervals[intervals.length - 1].end;
  const sunsetPosition = sunset && sunset.time >= start && sunset.time <= end
    ? ((sunset.time - start) / (end - start)) * 100 : null;

  return (
    <div className="relative">
      {sunsetPosition !== null && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-10 top-0 h-16 border-l border-dashed border-orange-400"
          style={{ left: `${sunsetPosition}%` }}
        />
      )}
      <div className="grid grid-cols-8 rounded-xl bg-zinc-950/50">
        {intervals.map((interval, index) => {
          const { start, label, sunshineMinutes } = interval;
          const isBestWindow = bestWindow && start >= bestWindow.start && start < bestWindow.end;
          return (
            <button
              key={start}
              type="button"
              onClick={() => onSelect(index)}
              aria-pressed={selectedIndex === index}
              aria-label={`${label}, ${formatSunshineInterval(interval)}${isBestWindow ? ', w najlepszym oknie' : ''}`}
              className={`min-w-0 rounded-lg flex flex-col items-center gap-1 py-1.5 focus-visible:outline-2 focus-visible:outline-sky-300 ${
                selectedIndex === index ? 'bg-sky-400/20 text-sky-200' : 'text-zinc-300 hover:bg-white/5'
              }`}
            >
              <span className="h-14 w-3/5 flex items-end justify-center border-b border-white/20">
                {sunshineMinutes === null ? <span aria-hidden="true" className="text-xs">—</span> : (
                  <span
                    aria-hidden="true"
                    className={`w-full rounded-t ${isBestWindow ? 'bg-amber-400/80' : 'bg-sky-300/70'}`}
                    style={{ height: `${(sunshineMinutes / 15) * 100}%` }}
                  />
                )}
              </span>
              <span aria-hidden="true" className="text-[9px] tabular-nums">{label.slice(0, 5)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
