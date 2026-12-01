'use client';

import React, { useState, useEffect, useRef } from 'react';
import { City, HourlyData, DailyData, AirQualityData } from '@/lib/types';
import { formatTemp, formatAirQualityValue, formatPrecipitationProbability, getWeatherStoryline, getWindDirectionDetails, getAqiStatus, getWindColorTheme, getLocationSourceLabel, scrollElementIntoViewAboveToolbar } from '@/lib/utils';
import { getWeatherInfo } from '@/lib/weather-codes';
import { WeatherIcon } from '@/components/ui/WeatherIcon';
import {
  MapPin,
  Navigation2,
  ArrowUp,
  ArrowDown,
  Wind,
  Sparkles,
  RefreshCw,
  Activity,
  ChevronDown,
  X,
  Bike,
  Sunrise,
  Sunset,
  Droplets,
  Clock,
  WifiOff,
} from 'lucide-react';
import { DEFAULT_COMMUTE_HOURS, getCommuteAnalysis, type CommuteHours } from '@/lib/cycling';

interface HeroSectionProps {
  city: City;
  hourlyData: HourlyData;
  dailyData: DailyData;
  currentIdx: number;
  dailyIdx: number;
  lastUpdated?: number;
  isFromCache?: boolean;
  isFallback?: boolean;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  airQuality?: AirQualityData;
  commuteHours?: CommuteHours;
  onOpenCommuteHours?: () => void;
}

function WeatherSummaryTile({
  label, children, expanded, onToggle, activeBorder,
}: {
  label: string;
  children: React.ReactNode;
  expanded: boolean;
  onToggle: () => void;
  activeBorder: string;
}) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      onClick={onToggle}
      className={`grid min-h-[60px] min-w-0 grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_1fr] content-start items-center gap-y-1 rounded-2xl border bg-white/[0.04] px-2.5 py-2 text-left transition-colors max-[380px]:px-2 ${
        expanded ? activeBorder : 'border-white/10 hover:border-white/20'
      }`}
    >
      <span className="text-[11px] font-bold leading-4 text-zinc-200">{label}</span>
      <ChevronDown
        size={12}
        aria-hidden="true"
        className={`text-zinc-400 ${expanded ? 'rotate-180' : ''}`}
      />
      <span className="col-span-2 flex min-h-5 min-w-0 items-center gap-1.5 text-sm font-bold leading-4">
        {children}
      </span>
    </button>
  );
}

function HeroSectionComponent({
  city,
  hourlyData,
  dailyData,
  currentIdx,
  dailyIdx,
  lastUpdated,
  isFromCache = false,
  isFallback = false,
  onRefresh,
  isRefreshing,
  airQuality,
  commuteHours = DEFAULT_COMMUTE_HOURS,
  onOpenCommuteHours,
}: HeroSectionProps) {
  const [expandedCard, setExpandedCard] = useState<'wind' | 'aqi' | 'bike' | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll speech bubble into view
  useEffect(() => {
    if (expandedCard) {
      const timer = setTimeout(() => {
        scrollElementIntoViewAboveToolbar(bubbleRef.current, {
          topMargin: 20,
          bottomMargin: 95,
          padding: 20,
        });
      }, 70);
      return () => clearTimeout(timer);
    }
  }, [expandedCard]);
  const currentTemp = hourlyData.temperature_2m[currentIdx] ?? null;
  const feelsLike = hourlyData.apparent_temperature[currentIdx] || 0;
  const weatherCode = hourlyData.weathercode[currentIdx] || 0;
  const isDay = hourlyData.is_day[currentIdx] === 1;
  const weatherInfo = getWeatherInfo(weatherCode, isDay);

  const minTemp = dailyData.temperature_2m_min[dailyIdx] ?? null;
  const maxTemp = dailyData.temperature_2m_max[dailyIdx] ?? null;

  const storyline = getWeatherStoryline(hourlyData, currentIdx);
  const LocationIcon = city.locationSource === 'gps' ? Navigation2 : MapPin;

  // Deduplicate subtitle if identical to city name
  const displaySubtitle = (() => {
    if (city.isGps) return getLocationSourceLabel(city.locationSource);
    if (!city.subtitle) return '';
    if (city.subtitle.trim().toLowerCase() === city.name.trim().toLowerCase()) {
      return city.admin1 || '';
    }
    return city.subtitle;
  })();

  // Dynamic aura styling based on current weather code
  const storylineAura = (() => {
    if (weatherCode === 0 || weatherCode === 1) {
      return 'bg-amber-500/10 border-amber-400/20 text-amber-200/90 [&>svg]:text-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.1)]';
    }
    if ((weatherCode >= 51 && weatherCode <= 67) || (weatherCode >= 80 && weatherCode <= 82)) {
      return 'bg-cyan-500/10 border-cyan-400/20 text-cyan-200/90 [&>svg]:text-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.1)]';
    }
    if (weatherCode >= 95) {
      return 'bg-purple-500/10 border-purple-400/20 text-purple-200/90 [&>svg]:text-purple-400 shadow-[0_0_12px_rgba(168,85,247,0.15)]';
    }
    if ((weatherCode >= 71 && weatherCode <= 77) || (weatherCode >= 85 && weatherCode <= 86)) {
      return 'bg-sky-400/10 border-sky-300/20 text-sky-200/90 [&>svg]:text-sky-300 shadow-[0_0_12px_rgba(56,189,248,0.1)]';
    }
    return 'bg-blue-500/10 border-blue-400/15 text-blue-200/90 [&>svg]:text-blue-400';
  })();

// Wind metrics & 12h forecast
  const windSpeed = hourlyData.windspeed_10m[currentIdx] || 0;
  const windDir = hourlyData.winddirection_10m[currentIdx] || 0;
  const forecastGust = hourlyData.windgusts_10m?.[currentIdx];
  const windGusts = Math.round(forecastGust ?? windSpeed * 1.35);
  const windDirDetails = getWindDirectionDetails(windDir);
  const windTheme = getWindColorTheme(windSpeed, windGusts);
  const windArrowRotation = (windDir + 180) % 360;

  // 12-hour Wind and Gusts forecast
  const next12Wind = (() => {
    return Array.from({ length: 12 }).map((_, i) => {
      const idx = currentIdx + i;
      const speed = Math.round(hourlyData.windspeed_10m[idx] || 0);
      const gusts = Math.round(hourlyData.windgusts_10m?.[idx] || speed * 1.3);
      let hourLabel = `+${i}`;
      if (i === 0) {
        hourLabel = 'Ter';
      } else if (hourlyData.time?.[idx]) {
        const raw = hourlyData.time[idx];
        hourLabel = raw.length >= 13 ? raw.slice(11, 13) : `+${i}`;
      }
      return { speed, gusts, hour: hourLabel };
    });
  })();

  const max12hGust = Math.max(...next12Wind.map(w => w.gusts));
  const windTrend = next12Wind[11].speed > windSpeed + 3
    ? { label: '↗ Wzrost siły', color: 'text-amber-400' }
    : next12Wind[11].speed < windSpeed - 3
    ? { label: '↘ Słabnący', color: 'text-emerald-400' }
    : { label: '→ Stabilny', color: 'text-cyan-400' };

  // Outdoor activity & wind chill comfort advice
  const windAdvice = (() => {
    if (windGusts >= 50) {
      return {
        title: 'Bardzo porywisty i silny wiatr',
        badge: 'Ostrzeżenie',
        badgeColor: 'bg-rose-500/20 text-rose-300 border-rose-400/30',
        desc: 'Silne podmuchy mogą utrudniać marsz i łamać gałęzie. Niezalecana jazda na rowerze ani aktywności na otwartej przestrzeni.',
      };
    }
    if (windGusts >= 30 || windSpeed >= 20) {
      return {
        title: 'Odczuwalny wyraźny opór wiatru',
        badge: 'Umiarkowane',
        badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
        desc: 'Wiatr zauważalnie obniża temperaturę odczuwalną. Utrudniona jazda pod wiatr na rowerze. Zabezpiecz luźne przedmioty na zewnątrz.',
      };
    }
    if (windSpeed >= 12) {
      return {
        title: 'Umiarkowany, rześki wiatr',
        badge: 'Dobre warunki',
        badgeColor: 'bg-teal-500/20 text-teal-300 border-teal-400/30',
        desc: 'Przyjemny powiew sprzyjający wietrzeniu mieszkań. Dobre warunki do biegania i spacerów, lekki opór podczas jazdy na rowerze.',
      };
    }
    return {
      title: 'Spokojna, łagodna aura',
      badge: 'Idealne warunki',
      badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
      desc: 'Wiatr niemal niewyczuwalny. Doskonałe warunki do wszelkich aktywności na świeżym powietrzu, spacerów i treningów.',
    };
  })();

  // Air Quality metrics & 12h forecast
  const aqiValue = airQuality?.european_aqi ?? null;
  const aqiStatus = getAqiStatus(aqiValue);

  const aqiForecast = airQuality?.hourly;
  const currentHour = hourlyData.time[currentIdx];
  const aqiByTime = new Map(aqiForecast?.time?.map((time, index) => [time, aqiForecast.european_aqi?.[index]]));
  const next12Aqi = hourlyData.time.slice(currentIdx, currentIdx + 12).map(time => ({
    value: aqiByTime.get(time) ?? null,
    hour: time === currentHour ? 'Ter' : time.slice(11, 13),
  }));
  const hasAqiForecast = next12Aqi.some(item => item.value !== null);
  const firstAqi = next12Aqi[0]?.value;
  const lastAqi = next12Aqi.at(-1)?.value;
  const aqiTrend = next12Aqi.length < 2 || firstAqi == null || lastAqi == null ? null
    : lastAqi <= firstAqi - 3 ? { label: '↘ Poprawa', color: 'text-emerald-400' }
    : lastAqi >= firstAqi + 3 ? { label: '↗ Pogorszenie', color: 'text-amber-400' }
    : { label: '→ Stabilna', color: 'text-cyan-400' };

  const commuteAnalysis = getCommuteAnalysis(hourlyData, currentIdx, airQuality, commuteHours);

  const isOlderDay = (() => {
    if (!lastUpdated) return false;
    const d = new Date(lastUpdated);
    const now = new Date();
    return d.getFullYear() !== now.getFullYear() || d.getMonth() !== now.getMonth() || d.getDate() !== now.getDate();
  })();
  const formattedUpdatedAt = lastUpdated
    ? isOlderDay || isFallback
      ? new Date(lastUpdated).toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
      : new Date(lastUpdated).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })
    : '';
  const isStaleCache = isFromCache && (!lastUpdated || Date.now() - lastUpdated > 15 * 60 * 1000);
  const isOffline = isFallback && typeof navigator !== 'undefined' && !navigator.onLine;
  const isSaved = isFallback || isStaleCache;
  const refreshLabel = isSaved
    ? [isOffline ? 'Offline' : 'Zapis', formattedUpdatedAt].filter(Boolean).join(' · ')
    : formattedUpdatedAt || 'Odśwież';

  return (
    <div className="relative overflow-hidden bg-gradient-to-b from-zinc-900/85 via-zinc-950/75 to-zinc-950/85 backdrop-blur-2xl border border-white/15 shadow-[0_16px_48px_rgba(0,0,0,0.6)] flex flex-col p-3.5 sm:p-5 gap-2 rounded-3xl transition-all duration-300 ease-out glass-isolate">
      {/* Specular top light rim */}
      <div className="absolute top-0 inset-x-8 h-[1px] bg-gradient-to-r from-transparent via-white/30 to-transparent opacity-100" />

      {/* 1. Header: City info */}
      <div className="flex items-center justify-between gap-2">
        {/* Left Side: Pin + City Name */}
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-7 h-7 rounded-xl bg-blue-500/15 border border-blue-400/25 flex items-center justify-center shrink-0 shadow-[0_0_10px_rgba(59,130,246,0.2)]">
            <LocationIcon className="w-3.5 h-3.5 text-blue-400" />
          </div>
          <div className="flex flex-col min-w-0">
            <h1 className="text-xl font-bold text-white tracking-tight truncate leading-tight">
              {city.name}
            </h1>
            {displaySubtitle && (
              <p className="text-[11px] text-zinc-300 truncate leading-none mt-0.5">
                {displaySubtitle}
              </p>
            )}
          </div>
        </div>

        {/* Freshness / Refresh button */}
        <div className="flex items-center gap-1.5 shrink-0">
          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={isRefreshing}
              className={`flex items-center gap-1.5 text-[11px] px-2 py-1 rounded-full border active:scale-95 transition-all cursor-pointer ${
                isSaved
                  ? 'bg-amber-500/10 border-amber-400/25 text-amber-200/90 hover:bg-amber-500/20'
                  : 'bg-white/[0.04] border-white/10 text-zinc-200 hover:text-white hover:bg-white/10'
              }`}
              title={
                isFallback
                  ? 'Odświeżenie nie powiodło się. Wyświetlane są zapisane dane.'
                  : isStaleCache
                  ? 'Dane z pamięci podręcznej. Dotknij, aby odświeżyć.'
                  : 'Aktualna prognoza. Dotknij, aby odświeżyć.'
              }
            >
              {isRefreshing ? (
                <RefreshCw size={11} className="animate-spin text-blue-400 shrink-0" />
              ) : isOffline ? (
                <WifiOff size={11} className="text-amber-300 shrink-0" />
              ) : (
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isSaved
                      ? 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.8)]'
                      : 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]'
                  }`}
                />
              )}
              <span className="tabular-nums font-mono leading-none">
                {refreshLabel}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Central Core: Grand Temperature & Weather Visual */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        {/* Left: Huge Temp & Rebuilt Secondary Temperatures */}
        <div className="flex flex-col justify-center">
          <div className="flex items-baseline">
            <span className="text-6xl sm:text-7xl font-extralight text-white tabular-nums tracking-tighter leading-none drop-shadow-md">
              {currentTemp === null ? '—' : Math.round(currentTemp)}
            </span>
            {currentTemp !== null && <span className="text-3xl sm:text-4xl font-light text-cyan-400 ml-1">°</span>}
          </div>

          <div className="flex flex-col gap-1 mt-1.5">
            {/* Feels Like Temperature */}
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-zinc-200 font-medium">Odczuwalna</span>
              <span className="font-bold text-white tabular-nums">{formatTemp(feelsLike)}</span>
            </div>

            {/* Daily Min / Max Thermal Capsule */}
            {(() => {
              if (minTemp === null && maxTemp === null) return null;
              const hasRange = minTemp !== null && maxTemp !== null;
              const currentPos = currentTemp !== null && hasRange
                ? Math.max(0, Math.min(100, ((currentTemp - minTemp) / Math.max(1, maxTemp - minTemp)) * 100))
                : null;
              return (
                <div className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-white/[0.04] border border-white/10 shadow-[0_4px_16px_rgba(0,0,0,0.35)] backdrop-blur-md w-fit">
                  {/* Max Temp */}
                  <div className="flex items-center gap-1 text-amber-300 text-[11px] font-extrabold tabular-nums">
                    <div className="w-3.5 h-3.5 rounded-full bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-400 shrink-0">
                      <ArrowUp size={9} />
                    </div>
                    <span>{formatTemp(maxTemp)}</span>
                  </div>

                  {/* Micro Thermal Gradient Spectrum Track */}
                  <div className="w-9 h-1 bg-white/10 rounded-full relative overflow-hidden flex items-center">
                    {hasRange && <div className="absolute inset-0 bg-gradient-to-r from-cyan-400 via-emerald-400 to-amber-400 opacity-80" />}
                    {currentPos !== null && <div
                      className="absolute top-0 bottom-0 w-1.5 bg-white rounded-full shadow-[0_0_4px_rgba(255,255,255,1)]"
                      style={{ left: `calc(${currentPos}% - 3px)` }}
                    />}
                  </div>

                  {/* Min Temp */}
                  <div className="flex items-center gap-1 text-cyan-300 text-[11px] font-extrabold tabular-nums">
                    <div className="w-3.5 h-3.5 rounded-full bg-cyan-500/20 border border-cyan-400/30 flex items-center justify-center text-cyan-400 shrink-0">
                      <ArrowDown size={9} />
                    </div>
                    <span>{formatTemp(minTemp)}</span>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

        {/* Right: Weather Icon with Condition Description Placed Directly Below */}
        <div className="min-w-0 flex-1 flex flex-col items-end justify-center pr-1 select-none">
          <div className="flex flex-col items-center">
            <div className="relative flex items-center justify-center">
              {/* Atmospheric ambient glow blooming directly behind 3D icon */}
              <div className={`absolute inset-0 rounded-full blur-2xl -z-10 scale-110 pointer-events-none ${
                isDay ? 'bg-amber-400/15' : 'bg-indigo-400/15'
              }`} />
              <WeatherIcon
                code={weatherCode}
                isDay={isDay}
                size={80}
                className="sm:size-[105px]! drop-shadow-[0_12px_24px_rgba(0,0,0,0.55)] hover:scale-105"
              />
            </div>

            {/* Weather condition label placed directly under icon */}
            <span className="text-xs sm:text-sm font-bold text-zinc-100 tracking-tight text-center max-w-[140px] leading-snug drop-shadow-sm mt-1">
              {weatherInfo.label}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <WeatherSummaryTile
          label="Wiatr"
          expanded={expandedCard === 'wind'}
          onToggle={() => setExpandedCard(prev => prev === 'wind' ? null : 'wind')}
          activeBorder={windTheme.borderGlow}
        >
          <Navigation2
            size={19}
            strokeWidth={1.6}
            aria-hidden="true"
            className={`shrink-0 fill-current ${windTheme.textColor}`}
            style={{ transform: `rotate(${windArrowRotation}deg)` }}
          />
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-1">
            <span className="whitespace-nowrap">
              {Math.round(windSpeed)} <span className="text-[11px] font-medium">km/h</span>
            </span>
            <span className={`whitespace-nowrap text-[11px] font-medium ${windTheme.textColor}`}>{windDirDetails.code}</span>
          </span>
        </WeatherSummaryTile>
        <WeatherSummaryTile
          label="Powietrze"
          expanded={expandedCard === 'aqi'}
          onToggle={() => setExpandedCard(prev => prev === 'aqi' ? null : 'aqi')}
          activeBorder="border-emerald-400/60"
        >
          <span
            aria-hidden="true"
            className={`mx-0.5 size-[7px] shrink-0 rounded-full ${aqiValue === null ? 'border border-current' : 'bg-current'}`}
            style={{ color: aqiStatus.color }}
          />
          <span>{aqiStatus.label}</span>
        </WeatherSummaryTile>
      </div>

      {/* Expanded Speech Bubble for Wind and AQI */}
      {(expandedCard === 'wind' || expandedCard === 'aqi') && (
        <div
          ref={bubbleRef}
          className="relative mt-1 animate-in fade-in zoom-in-95 slide-in-from-top-2 transition-all duration-200"
        >
          {/* Pointer triangle */}
          <div
            className="absolute -top-2 w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-b-[8px] border-b-white/25 z-20"
            style={{ left: expandedCard === 'wind' ? '25%' : '75%', transform: 'translateX(-50%)' }}
          />
          <div
            className="absolute -top-[6.5px] w-0 h-0 border-l-[7px] border-l-transparent border-r-[7px] border-r-transparent border-b-[7px] border-b-zinc-900/95 z-20"
            style={{ left: expandedCard === 'wind' ? '25%' : '75%', transform: 'translateX(-50%)' }}
          />

          <div className="rounded-2xl bg-zinc-950/90 backdrop-blur-2xl border border-white/20 p-4 shadow-[0_16px_40px_rgba(0,0,0,0.7)] flex flex-col gap-3">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {expandedCard === 'wind' ? (
                  <Wind size={15} className={windTheme.textColor} />
                ) : (
                  <Activity size={15} className="text-emerald-400" />
                )}
                <h4 className="text-xs font-bold text-white tracking-tight truncate">
                  {expandedCard === 'wind' ? 'Wiatr i porywy' : 'Jakość powietrza'}
                </h4>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${
                  expandedCard === 'wind'
                    ? `${windTheme.badgeBg} ${windTheme.badgeBorder} ${windTheme.textColor}`
                    : 'bg-white/10 text-zinc-300 border-white/10'
                }`}>
                  {expandedCard === 'wind' ? `${Math.round(windSpeed)} km/h • ${windTheme.levelLabel}` : aqiValue === null ? aqiStatus.label : `AQI ${Math.round(aqiValue)} • ${aqiStatus.label}`}
                </span>
              </div>
              <button
                onClick={() => setExpandedCard(null)}
                className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 active:scale-90 flex items-center justify-center text-zinc-400 hover:text-white transition-all cursor-pointer"
                aria-label="Zamknij"
              >
                <X size={13} />
              </button>
            </div>

            {expandedCard === 'wind' ? (
              <div className="flex flex-col gap-3">
                {/* 3 Stats Grid */}
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/5 flex flex-col">
                    <span className="text-[10px] text-zinc-400 uppercase font-bold">Prędkość</span>
                    <span className="text-sm font-bold text-white mt-0.5">{Math.round(windSpeed)} km/h</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/5 flex flex-col">
                    <span className="text-[10px] text-zinc-400 uppercase font-bold">Maks. porywy</span>
                    <span className={`text-sm font-bold mt-0.5 ${windGusts > windSpeed ? windTheme.textColor : 'text-zinc-300'}`}>
                      {windGusts} km/h
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/5 flex flex-col">
                    <span className="text-[10px] text-zinc-400 uppercase font-bold">Kierunek</span>
                    <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                      <Navigation2
                        size={12}
                        style={{ transform: `rotate(${windArrowRotation}deg)` }}
                        className={`fill-current ${windTheme.textColor} shrink-0`}
                      />
                      <span className="text-sm font-bold text-white truncate">
                        {windDirDetails.code}
                      </span>
                      <span className="text-[10px] text-zinc-400 font-mono">
                        {windDir}°
                      </span>
                    </div>
                  </div>
                </div>

                {/* 12-hour Wind & Gusts Forecast Chart */}
                <div className="p-3 rounded-xl bg-white/[0.04] border border-white/5 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white">Prognoza wiatru i porywów na 12h</span>
                    <span className={`font-bold text-xs ${windTrend.color}`}>{windTrend.label}</span>
                  </div>

                  {/* 12-column chart with speed bars and gust indicators */}
                  <div className="grid grid-cols-12 gap-1 items-end h-16 w-full pt-4 pb-1">
                    {next12Wind.map((item, idx) => {
                      const maxChartVal = Math.max(35, max12hGust);
                      const barH = Math.max(16, Math.min(90, (item.speed / maxChartVal) * 100));

                      return (
                        <div key={idx} className="flex flex-col items-center h-full justify-end relative group">
                          {/* Gust peak value */}
                          <span className="text-[8px] text-cyan-300 font-mono font-semibold mb-0.5 leading-none">
                            {item.gusts}
                          </span>
                          {/* Gust marker line */}
                          <div
                            className="w-full h-0.5 bg-cyan-300 rounded-full mb-0.5 shadow-[0_0_4px_rgba(34,211,238,0.8)]"
                          />
                          {/* Wind speed bar */}
                          <div
                            className="w-full rounded-t-sm bg-gradient-to-t from-blue-600 to-blue-400 transition-all shadow-sm"
                            style={{ height: `${barH}%`, opacity: idx === 0 ? 1 : 0.85 }}
                            title={`${item.hour}: Wiatr ${item.speed} km/h, porywy ${item.gusts} km/h`}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Hours row */}
                  <div className="grid grid-cols-12 gap-1 text-[8px] text-zinc-500 font-mono text-center border-t border-white/5 pt-1">
                    {next12Wind.map((item, idx) => (
                      <span key={idx} className="leading-none">
                        {item.hour}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center justify-between text-[9px] text-zinc-400 pt-0.5">
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-xs bg-blue-500 inline-block" /> Wiatr [km/h]
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-0.5 bg-cyan-300 inline-block" /> Porywy
                    </span>
                  </div>
                </div>

                {/* Practical Outdoor / Wind Chill advice */}
                <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-400/20 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-blue-200">{windAdvice.title}</span>
                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${windAdvice.badgeColor}`}>
                      {windAdvice.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-300 leading-relaxed">
                    {windAdvice.desc}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {/* 12h Detailed Micro-bars Chart */}
                <div className="p-3 rounded-xl bg-white/[0.04] border border-white/5 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white">Prognoza indeksu AQI na 12 godzin</span>
                    {aqiTrend && <span className={`font-bold text-xs ${aqiTrend.color}`}>{aqiTrend.label}</span>}
                  </div>

                  {hasAqiForecast ? (
                    <>
                      {/* 12-bar chart with values and hours */}
                      <div className="grid grid-cols-12 gap-1 items-end h-16 w-full pt-4 pb-1">
                        {next12Aqi.map((item, idx) => {
                          if (item.value === null) {
                            return <span key={idx} className="text-center text-[9px] text-zinc-400" title="Brak prognozy AQI">—</span>;
                          }
                          const barH = Math.max(25, Math.min(100, (item.value / 80) * 100));
                          const barColor = item.value <= 20
                            ? 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.4)]'
                            : item.value <= 40
                            ? 'bg-teal-400 shadow-[0_0_8px_rgba(45,212,191,0.4)]'
                            : item.value <= 60
                            ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.4)]'
                            : 'bg-rose-400 shadow-[0_0_8px_rgba(244,63,94,0.4)]';

                          return (
                            <div key={idx} className="flex flex-col items-center h-full justify-end group">
                              <span className="text-[9px] text-zinc-400 font-mono mb-1 leading-none">{Math.round(item.value)}</span>
                              <div
                                className={`w-full rounded-t-sm transition-all ${barColor}`}
                                style={{ height: `${barH}%`, opacity: idx === 0 ? 1 : 0.85 }}
                              />
                            </div>
                          );
                        })}
                      </div>

                      {/* Hours row */}
                      <div className="grid grid-cols-12 gap-1 text-[8px] text-zinc-500 font-mono text-center border-t border-white/5 pt-1">
                        {next12Aqi.map((item, idx) => (
                          <span key={idx} className="leading-none">
                            {item.hour}
                          </span>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-zinc-400">Brak prognozy AQI</p>
                  )}
                </div>

                {/* Pollutants + Health Advice */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/5 flex flex-col">
                    <span className="text-[10px] text-zinc-400 uppercase font-bold">Pył PM2.5</span>
                    <span className="text-sm font-bold text-white mt-0.5">{formatAirQualityValue(airQuality?.pm2_5, 'µg/m³')}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/5 flex flex-col">
                    <span className="text-[10px] text-zinc-400 uppercase font-bold">Pył PM10</span>
                    <span className="text-sm font-bold text-white mt-0.5">{formatAirQualityValue(airQuality?.pm10, 'µg/m³')}</span>
                  </div>
                </div>

                <p className="text-xs text-zinc-300 bg-emerald-500/10 border border-emerald-400/20 rounded-xl p-2.5 leading-relaxed">
                  {aqiStatus.advice}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Module 3: Commute / Bike Bar (Minimal Height) */}
      <button
        type="button"
        aria-expanded={expandedCard === 'bike'}
        onClick={() => setExpandedCard((prev) => (prev === 'bike' ? null : 'bike'))}
        className={`bg-white/[0.04] border flex items-center justify-between shadow-sm transition-all cursor-pointer active:scale-[0.99] px-3 py-1.5 rounded-2xl mt-1 min-h-[36px] ${
          expandedCard === 'bike'
            ? 'border-emerald-400/60 ring-1 ring-emerald-400/40 bg-white/[0.08]'
            : 'border-white/10 hover:border-emerald-400/30'
        }`}
      >
        {/* Left Side: Bike Icon + Schedule */}
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-5 h-5 rounded-md bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0 shadow-[0_0_8px_rgba(16,185,129,0.2)]">
            <Bike size={12} className="text-emerald-400" />
          </div>
          <span className="text-[11px] font-semibold text-zinc-200 truncate tabular-nums">
            Rower &bull; {commuteAnalysis.compactSchedule}
          </span>
        </div>

        {/* Right Side: Reason Badge + Chevron */}
        <div className="flex items-center gap-1.5 shrink-0 ml-2">
          <span
            className={`text-[9.5px] font-bold px-2 py-0.5 rounded-md border leading-none shrink-0 ${commuteAnalysis.badgeBg} ${commuteAnalysis.badgeBorder} ${commuteAnalysis.badgeText}`}
          >
            {commuteAnalysis.compactReason}
          </span>
          <ChevronDown
            size={13}
            className={`transition-transform duration-200 ${
              expandedCard === 'bike' ? 'rotate-180 text-emerald-400' : 'text-zinc-400'
            }`}
          />
        </div>
      </button>

      {/* Bike Speech Bubble (visible only when expandedCard === 'bike') */}
      {expandedCard === 'bike' && (
        <div
          ref={bubbleRef}
          className="relative mt-1 animate-in fade-in zoom-in-95 slide-in-from-top-2 transition-all duration-200"
        >
          {/* Pointer triangle pointing up to the bike card */}
          <div
            className="absolute -top-2 w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-b-[8px] border-b-white/25 z-20"
            style={{ left: '24px', transform: 'translateX(-50%)' }}
          />
          <div
            className="absolute -top-[6.5px] w-0 h-0 border-l-[7px] border-l-transparent border-r-[7px] border-r-transparent border-b-[7px] border-b-zinc-900/95 z-20"
            style={{ left: '24px', transform: 'translateX(-50%)' }}
          />

          <div className="rounded-2xl bg-zinc-950/90 backdrop-blur-2xl border border-white/20 p-3.5 shadow-[0_16px_40px_rgba(0,0,0,0.7)] flex flex-col gap-3">
            {/* Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Bike size={15} className="shrink-0 text-emerald-400" />
                <h4 className="text-xs font-bold leading-tight text-white">
                  Rower &bull; {commuteAnalysis.contextTitle}
                </h4>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {onOpenCommuteHours && (
                  <button
                    type="button"
                    onClick={onOpenCommuteHours}
                    aria-haspopup="dialog"
                    aria-label="Ustaw godziny dojazdów"
                    className="flex min-h-9 items-center gap-1 rounded-lg bg-white/5 px-2 text-[11px] font-semibold text-zinc-200 hover:bg-white/10 cursor-pointer"
                  >
                    <Clock size={13} className="text-emerald-300" aria-hidden="true" />
                    Godziny
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setExpandedCard(null)}
                  className="size-7 rounded-full bg-white/10 hover:bg-white/20 active:scale-90 flex items-center justify-center text-zinc-300 hover:text-white transition-all cursor-pointer"
                  aria-label="Zamknij"
                >
                  <X size={13} />
                </button>
              </div>
            </div>

            {/* Section 1: Najbliższe godziny (kolejne 4h) */}
            <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                  <Clock size={11} className="text-emerald-400" />
                  Najbliższe godziny
                </span>
                <span className="text-[9px] text-zinc-400 font-mono">
                  Bieżące warunki
                </span>
              </div>

              {/* 4-Column Immediate Hours Grid */}
              <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                {commuteAnalysis.immediateHours.map((h, hIdx) => (
                  <div
                    key={hIdx}
                    className="p-1.5 rounded-lg bg-white/[0.03] border border-white/5 flex flex-col items-center justify-between text-center min-w-0"
                  >
                    <span className="text-[10px] font-bold text-white font-mono leading-none">
                      {h.timeStr}
                    </span>

                    <div className="my-1">
                      <WeatherIcon code={h.weatherCode} isDay={h.isDay} size={20} />
                    </div>

                    <span className="text-[11px] font-extrabold text-white tabular-nums leading-none">
                      {formatTemp(h.temp)}
                    </span>
                    <span className="text-[8px] text-zinc-400 leading-tight mb-1">
                      odcz. {formatTemp(h.feelsLike)}
                    </span>

                    {/* Precipitation Visual Badge */}
                    <div
                      className={`w-full py-0.5 px-1 rounded flex items-center justify-center gap-0.5 text-[8px] font-mono font-bold leading-none ${
                        (h.precipitation ?? 0) > 0
                          ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/30'
                          : 'bg-white/[0.02] text-zinc-400 border border-white/5'
                      }`}
                      title={`Opady: ${h.precipitation ?? "—"} mm, szansa: ${formatPrecipitationProbability(h.precipProb)}`}
                    >
                      <Droplets size={7} className={(h.precipitation ?? 0) > 0 ? 'text-cyan-300 shrink-0' : 'text-zinc-500 shrink-0'} />
                      <span>
                        {h.precipitation === null ? '— mm' : (h.precipitation ?? 0) > 0 ? `${h.precipitation}mm` : '0 mm'}
                      </span>
                    </div>

                    {/* Wind */}
                    <span className="text-[8px] text-zinc-400 font-mono mt-0.5 truncate">
                      💨 {h.windSpeed} km/h
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Section 2: Okna dojazdów (Commute Windows) */}
            <div className="flex flex-col gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                <Bike size={11} className="text-blue-400" />
                Okna dojazdów &bull; {commuteAnalysis.targetDateFormatted}
              </span>

              {commuteAnalysis.windows.map((win, wIdx) => {
                const WinIcon = win.type === 'morning' ? Sunrise : Sunset;
                return (
                  <div
                    key={wIdx}
                    className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 flex flex-col gap-1.5"
                  >
                    {/* Window Title & Status Badge */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <WinIcon size={13} className={win.type === 'morning' ? 'text-amber-400 shrink-0' : 'text-orange-400 shrink-0'} />
                        <span className="text-[11px] font-bold text-white truncate">
                          {win.title}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-400">
                          ({win.timeRange}{win.dateStr !== commuteAnalysis.targetDateStr ? ', następnego dnia' : ''})
                        </span>
                      </div>
                      <span
                        className={`text-[8px] font-extrabold px-1.5 py-0.5 rounded border leading-none shrink-0 ${win.badgeBg} ${win.badgeBorder} ${win.badgeText}`}
                      >
                        {win.verdictLabel}
                      </span>
                    </div>

                    {/* 4-Hour Visual Grid */}
                    <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                      {win.hours.map((h, hIdx) => (
                        <div
                          key={hIdx}
                          className="p-1.5 rounded-lg bg-white/[0.03] border border-white/5 flex flex-col items-center justify-between text-center min-w-0"
                        >
                          <span className="text-[10px] font-bold text-white font-mono leading-none">
                            {h.timeStr}
                          </span>

                          <div className="my-1">
                            <WeatherIcon code={h.weatherCode} isDay={h.isDay} size={20} />
                          </div>

                          <span className="text-[11px] font-extrabold text-white tabular-nums leading-none">
                            {formatTemp(h.temp)}
                          </span>
                          <span className="text-[8px] text-zinc-400 leading-tight mb-1">
                            odcz. {formatTemp(h.feelsLike)}
                          </span>

                          {/* Precipitation Visual Badge */}
                          <div
                            className={`w-full py-0.5 px-1 rounded flex items-center justify-center gap-0.5 text-[8px] font-mono font-bold leading-none ${
                              (h.precipitation ?? 0) > 0
                                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/30'
                                : 'bg-white/[0.02] text-zinc-400 border border-white/5'
                            }`}
                            title={`Opady: ${h.precipitation ?? "—"} mm, szansa: ${formatPrecipitationProbability(h.precipProb)}`}
                          >
                            <Droplets size={7} className={(h.precipitation ?? 0) > 0 ? 'text-cyan-300 shrink-0' : 'text-zinc-500 shrink-0'} />
                            <span>
                              {h.precipitation === null ? '— mm' : (h.precipitation ?? 0) > 0 ? `${h.precipitation}mm` : '0 mm'}
                            </span>
                          </div>

                          {/* Wind Speed */}
                          <span className="text-[8px] text-zinc-400 font-mono mt-0.5 truncate">
                            💨 {h.windSpeed} km/h
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export const HeroSection = React.memo(HeroSectionComponent);
