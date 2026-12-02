'use client';

import React, { useState, useEffect, useRef } from 'react';
import { City, HourlyData, DailyData, AirQualityData } from '@/lib/types';
import { formatTemp, formatPrecipitationProbability, getWeatherStoryline, getWindDirectionDetails, getAqiStatus, getWindColorTheme, getLocationSourceLabel, scrollElementIntoViewAboveToolbar } from '@/lib/utils';
import { getWeatherInfo } from '@/lib/weather-codes';
import { WeatherIcon } from '@/components/ui/WeatherIcon';
import {
  MapPin,
  Navigation2,
  ArrowUp,
  ArrowDown,
  Sparkles,
  RefreshCw,
  ChevronDown,
  X,
  Bike,
  Sunrise,
  Sunset,
  Droplets,
  Clock,
  WifiOff,
} from 'lucide-react';
import { getSummaryForecast, validMetric } from '@/lib/summary-forecast';
import { WindAirDetails, metricText } from './WindAirDetails';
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

function WeatherSummaryTile({ label, value, children, expanded, onToggle, activeBorder, activeColor, kind }: {
  label: string; value: React.ReactNode; children: React.ReactNode; expanded: boolean;
  onToggle: () => void; activeBorder: string; activeColor?: string; kind: 'wind' | 'aqi';
}) {
  return (
    <button type="button" data-summary-tile={kind} aria-expanded={expanded} onClick={onToggle}
      style={expanded && activeColor ? { borderColor: activeColor } : undefined}
      className={`flex h-12 min-w-0 cursor-pointer flex-col justify-center gap-0.5 rounded-2xl border bg-white/[0.04] px-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-sky-300 ${expanded ? activeBorder : 'border-white/10 hover:border-white/20'}`}>
      <span className="flex w-full min-w-0 items-center justify-between gap-1">
        <span className="text-[10px] font-semibold text-zinc-300">{label}</span>
        <span className="ml-auto flex items-baseline gap-0.5 text-lg leading-5 font-bold tabular-nums text-zinc-100">{value}</span>
        <ChevronDown size={10} aria-hidden="true" className={`shrink-0 text-zinc-400 ${expanded ? 'rotate-180' : ''}`} />
      </span>
      <span className="block w-full truncate text-[10px] leading-3 text-zinc-300">{children}</span>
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
  const summaryTilesRef = useRef<HTMLDivElement | null>(null);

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

  const summary = getSummaryForecast(hourlyData, currentIdx, airQuality);
  const windSpeed = summary.hours[0]?.speed ?? null;
  const windGusts = summary.hours[0]?.gusts ?? null;
  const windDir = validMetric(hourlyData.winddirection_10m[currentIdx]);
  const windDirDetails = windDir === null ? null : getWindDirectionDetails(windDir);
  const windTheme = getWindColorTheme(windSpeed ?? 0, windGusts ?? 0);
  const windArrowRotation = ((windDir ?? 0) + 180) % 360;
  const aqiValue = summary.currentAir.value;
  const aqiStatus = getAqiStatus(aqiValue);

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

      <div ref={summaryTilesRef} className="grid grid-cols-2 gap-2">
        <WeatherSummaryTile label="Wiatr" kind="wind" expanded={expandedCard === 'wind'}
          onToggle={() => setExpandedCard(prev => prev === 'wind' ? null : 'wind')} activeBorder={windTheme.borderGlow}
          value={<>{windDir !== null && <Navigation2 size={12} aria-hidden="true" className={`self-center fill-current ${windTheme.textColor}`} style={{ transform: `rotate(${windArrowRotation}deg)` }} />}{metricText(windSpeed)}<small className="text-[9px] font-normal text-zinc-400">km/h</small></>}>
          Porywy <strong className="font-semibold text-blue-200">{metricText(windGusts)}</strong> km/h · {windDirDetails?.code ?? '—'}
        </WeatherSummaryTile>
        <WeatherSummaryTile label="Powietrze" kind="aqi" expanded={expandedCard === 'aqi'}
          onToggle={() => setExpandedCard(prev => prev === 'aqi' ? null : 'aqi')} activeBorder="border-white/30" activeColor={aqiStatus.color}
          value={<span style={{ color: aqiStatus.color }}>{metricText(aqiValue)}</span>}>
          <span style={{ color: aqiStatus.color }}>{aqiStatus.label}</span><span className="text-zinc-400"> · EU AQI</span>
        </WeatherSummaryTile>
      </div>

      {(expandedCard === 'wind' || expandedCard === 'aqi') && (
        <div ref={bubbleRef} className="relative mt-1">
          <WindAirDetails key={expandedCard} kind={expandedCard} hours={summary.hours} currentAir={summary.currentAir} direction={windDir}
            onClose={() => {
              const kind = expandedCard;
              setExpandedCard(null);
              requestAnimationFrame(() => summaryTilesRef.current?.querySelector<HTMLButtonElement>(`[data-summary-tile="${kind}"]`)?.focus());
            }} />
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
