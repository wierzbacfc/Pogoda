'use client';

import React from 'react';
import { City, WeatherResult } from '@/lib/types';
import type { CommuteHours } from '@/lib/cycling';
import { formatForecastDateTime, formatTemp, getCityDisplayName, getCurrentHourIndex, getDateKeyFromHour, getDailyIndexForDate, getLastWeatherHourIndex } from '@/lib/utils';
import { HeroSection } from './HeroSection';
import { HourlyForecast } from './HourlyForecast';
import { DailyForecast } from './DailyForecast';
import { DetailsGrid } from './DetailsGrid';
import { WeatherSkeleton } from '@/components/ui/Skeleton';
import { AlertCircle, RefreshCw } from 'lucide-react';

export interface CitySlideProps {
  city: City;
  weather?: WeatherResult;
  weatherLoading: boolean;
  weatherFailed: boolean;
  now: number;
  onRefresh: (city: City) => void;
  onOpenLandscape?: (hour?: string) => void;
  showSecondWeek: boolean;
  onShowSecondWeekChange: (show: boolean) => void;
  commuteHours?: CommuteHours;
  onOpenCommuteHours?: () => void;
  isActive?: boolean;
}

export const CitySlide = React.memo(function CitySlide({
  city,
  weather,
  weatherLoading,
  weatherFailed,
  now,
  onRefresh,
  onOpenLandscape,
  showSecondWeek,
  onShowSecondWeekChange,
  commuteHours,
  onOpenCommuteHours,
  isActive = true,
}: CitySlideProps) {
  const displayCity: City = {
    ...city,
    name: getCityDisplayName(city),
  };

  let currentIdx = -1;
  let dailyIdx = 0;

  if (weather && weather.hourly) {
    currentIdx = getCurrentHourIndex(weather.hourly.time, weather.timezone, new Date(now));
    if (currentIdx >= 0) {
      const dateKey = getDateKeyFromHour(weather.hourly.time[currentIdx]);
      dailyIdx = getDailyIndexForDate(weather.daily, dateKey);
    }
  }

  const hasWeather = !!(weather && weather.hourly && currentIdx >= 0);
  const historicalIdx = !hasWeather && weather
    ? getLastWeatherHourIndex(weather.hourly.time, weather.timezone, new Date(now))
    : -1;
  const historicalTime = weather?.hourly.time[historicalIdx];
  const historicalTemp = weather?.hourly.temperature_2m[historicalIdx];
  const refreshCity = () => onRefresh(city);

  return (
    <div
      id={`city-slide-${city.id}`}
      inert={!isActive}
      className="w-full h-full min-w-full flex-shrink-0 select-none glass-isolate overflow-y-auto relative scrollbar-hide overscroll-y-contain"
    >
      <div className="w-full min-h-full px-3.5 pt-7 pb-28 flex flex-col gap-3.5 relative">
        {!hasWeather ? (
          (weatherFailed || weather) && (!weatherLoading || historicalTime) ? (
            <div className="bg-zinc-900/60 backdrop-blur-xl border border-red-500/20 rounded-3xl p-6 text-center flex flex-col items-center gap-4 mt-12 shadow-2xl">
              <div className="w-12 h-12 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400">
                <AlertCircle size={24} />
              </div>
              <div>
                <h1 className="text-base font-semibold text-white mb-1">{displayCity.name}</h1>
                <p className="text-xs text-zinc-300">Brak aktualnej prognozy</p>
                {historicalTime && (
                  <p className="mt-2 text-xs text-amber-200">
                    Ostatni zapis · {formatForecastDateTime(historicalTime)}
                    {historicalTemp != null && ` · ${formatTemp(historicalTemp)}`}
                  </p>
                )}
              </div>
              <button
                onClick={refreshCity}
                disabled={weatherLoading}
                className="px-5 py-2.5 rounded-xl bg-blue-600/30 hover:bg-blue-600/40 active:scale-95 border border-blue-500/30 text-blue-300 text-xs font-semibold flex items-center gap-2 transition-all disabled:opacity-60"
              >
                <RefreshCw size={14} className={weatherLoading ? 'animate-spin' : ''} />
                <span>{weatherLoading ? 'Odświeżam…' : 'Spróbuj ponownie'}</span>
              </button>
            </div>
          ) : (
            <WeatherSkeleton />
          )
        ) : (
          <>
            <HeroSection
              city={displayCity}
              hourlyData={weather.hourly}
              dailyData={weather.daily}
              currentIdx={currentIdx}
              dailyIdx={dailyIdx}
              lastUpdated={weather.meta?.fetchedAt}
              isFromCache={weather.meta?.fromCache}
              isFallback={weather.meta?.isFallback}
              onRefresh={refreshCity}
              isRefreshing={weatherLoading}
              airQuality={weather.airQuality}
              commuteHours={commuteHours}
              onOpenCommuteHours={onOpenCommuteHours}
            />

            <HourlyForecast
              hourlyData={weather.hourly}
              currentIdx={currentIdx}
              onOpenLandscape={onOpenLandscape}
            />

            {dailyIdx >= 0 && <DailyForecast
              dailyData={weather.daily}
              hourlyData={weather.hourly}
              currentIdx={currentIdx}
              dailyStartIdx={dailyIdx}
              isExpanded={showSecondWeek}
              onExpandedChange={onShowSecondWeekChange}
            />}

            <DetailsGrid
              hourlyData={weather.hourly}
              dailyData={weather.daily}
              currentIdx={currentIdx}
              dailyIdx={dailyIdx}
              utcOffsetSeconds={weather.utc_offset_seconds}
              now={now}
              airQuality={weather.airQuality}
            />

          </>
        )}
      </div>
    </div>
  );
});
