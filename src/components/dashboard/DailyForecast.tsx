'use client';

import { useState, useId, memo } from 'react';
import { DailyData, HourlyData } from '@/lib/types';
import { formatPrecipitationProbability, getDayLabel, getDateKeyFromHour, isWeekendDay } from '@/lib/utils';
import { WeatherIcon } from '@/components/ui/WeatherIcon';
import { getRepresentativeDailyWeatherCode } from '@/lib/weather-codes';
import { Calendar, ChevronDown, ChevronRight } from 'lucide-react';
import dynamic from 'next/dynamic';

const DayDetailChart = dynamic(
  () => import('./DayDetailChart').then((mod) => mod.DayDetailChart),
  { ssr: false }
);

interface DailyForecastProps {
  dailyData: DailyData;
  hourlyData: HourlyData;
  currentIdx: number;
  dailyStartIdx: number;
  isExpanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
}

function formatShortDate(dateStr: string): string {
  if (!dateStr || dateStr.length < 10) return '';
  return `${dateStr.slice(8, 10)}.${dateStr.slice(5, 7)}`;
}

function DailyForecastComponent({
  dailyData, hourlyData, currentIdx, dailyStartIdx, isExpanded, onExpandedChange,
}: DailyForecastProps) {
  const uid = useId();
  const [expandedDayDate, setExpandedDayDate] = useState<string | null>(null);

  const totalDays = Math.min(14, dailyData.time.length - dailyStartIdx);
  const visibleDaysCount = isExpanded ? totalDays : Math.min(7, totalDays);
  
  let globalMin = Infinity;
  let globalMax = -Infinity;
  
  for (let i = 0; i < visibleDaysCount; i++) {
    const idx = dailyStartIdx + i;
    const min = dailyData.temperature_2m_min[idx];
    const max = dailyData.temperature_2m_max[idx];
    if (min != null) globalMin = Math.min(globalMin, min);
    if (max != null) globalMax = Math.max(globalMax, max);
  }

  const rangeSpan = Math.max(1, globalMax - globalMin);
  const todayDateKey = getDateKeyFromHour(hourlyData.time[currentIdx]);
  const currentTemp = hourlyData.temperature_2m[currentIdx] ?? null;

  const getDotGlowColor = (temp: number) => {
    if (temp < 10) return 'rgba(56, 189, 248, 0.95)';
    if (temp < 18) return 'rgba(45, 212, 191, 0.95)';
    if (temp < 24) return 'rgba(251, 191, 36, 0.95)';
    return 'rgba(249, 115, 22, 0.95)';
  };


  return (
    <div className="bg-zinc-900/50 backdrop-blur-2xl border border-white/10 rounded-3xl p-4 shadow-xl flex flex-col glass-isolate">
      {/* Section Header */}
      <div className="flex items-center justify-between text-zinc-400 mb-2.5 px-1">
        <div className="flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-blue-400" />
          <span className="text-[10px] uppercase tracking-wider font-bold">
            Prognoza {visibleDaysCount}-dniowa
          </span>
        </div>
      </div>

      {/* Days List */}
      <div className="flex flex-col">
        {Array.from({ length: visibleDaysCount }).map((_, i) => {
          const idx = dailyStartIdx + i;
          const dateStr = dailyData.time[idx];
          const minTemp = dailyData.temperature_2m_min[idx];
          const maxTemp = dailyData.temperature_2m_max[idx];
          const weatherCode = getRepresentativeDailyWeatherCode(dateStr, idx, dailyData, hourlyData);
          const precipProb = dailyData.precipitation_probability_max?.[idx] ?? null;
          const precipSum = dailyData.precipitation_sum?.[idx] ?? 0;
          const missingPrecipSum = dailyData.precipitation_sum?.[idx] == null;
          const isToday = dateStr === todayDateKey;
          const isDayExpanded = expandedDayDate === dateStr;
          const shortDate = formatShortDate(dateStr);
          const dropClipId = `${uid}-drop-clip-${idx}`;
          const dropGradId = `${uid}-drop-grad-${idx}`;

          // Bar positioning
          const hasRange = minTemp != null && maxTemp != null;
          const leftPercent = hasRange ? Math.max(0, Math.min(100, ((minTemp - globalMin) / rangeSpan) * 100)) : 0;
          const widthPercent = hasRange ? Math.max(8, Math.min(100 - leftPercent, ((maxTemp - minTemp) / rangeSpan) * 100)) : 0;

          // Current temp dot on Today's bar
          const currentDotPercent = isToday && hasRange && currentTemp !== null
            ? Math.max(0, Math.min(100, ((currentTemp - minTemp) / Math.max(1, maxTemp - minTemp)) * 100))
            : null;

          return (
            <div key={dateStr} className="flex flex-col">
              {i === 7 && (
                <div className="flex items-center gap-2 pt-2.5 pb-1" role="separator">
                  <span className="h-px flex-1 bg-white/15" />
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Drugi tydzień
                  </span>
                  <span className="h-px flex-1 bg-white/15" />
                </div>
              )}
              <button
                type="button"
                aria-expanded={isDayExpanded}
                onClick={() => setExpandedDayDate(prev => prev === dateStr ? null : dateStr)}
                className={`flex items-center gap-1.5 py-2.5 hover:bg-white/[0.04] active:bg-white/[0.06] transition-all px-1.5 -mx-1.5 rounded-xl cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-sky-300 ${
                  i > 0 && i !== 7 ? 'border-t border-white/5' : ''
                } ${
                  isDayExpanded ? 'bg-white/[0.03]' : ''
                }`}
              >
                {/* Day label + short date */}
                {(() => {
                  const isWeekend = isWeekendDay(dateStr);
                  const dayName = getDayLabel(dateStr, todayDateKey);
                  return (
                    <div className="w-[74px] shrink-0 flex items-baseline gap-1 min-w-0">
                      <span
                        className={`text-xs truncate ${
                          isToday
                            ? 'text-blue-400 font-bold'
                            : isWeekend
                            ? 'text-amber-300/90 font-semibold'
                            : 'text-zinc-200 font-semibold'
                        }`}
                      >
                        {dayName}
                      </span>
                      {shortDate && (
                        <span
                          className={`text-[10px] tabular-nums shrink-0 ${
                            isToday
                              ? 'text-blue-300/80 font-semibold'
                              : isWeekend
                              ? 'text-amber-200/70'
                              : 'text-zinc-400'
                          }`}
                        >
                          {shortDate}
                        </span>
                      )}
                    </div>
                  );
                })()}

                {/* Weather icon */}
                <div className="w-5.5 flex justify-center shrink-0">
                  <WeatherIcon code={weatherCode} isDay={true} size={20} />
                </div>

                {/* Radar Droplet Gauge (Slightly enlarged, distinct droplet, Ring = %, Liquid = mm) */}
                <div className="w-[60px] shrink-0 flex items-center gap-1 pl-0.5" title={precipProb === null ? 'Brak danych o szansie opadów' : undefined}>
                  {missingPrecipSum ? (
                    <span className="text-[10px] text-zinc-300" title="Brak danych o ilości opadów">— mm · {formatPrecipitationProbability(precipProb)}</span>
                  ) : (precipProb ?? 0) >= 15 || precipSum > 0 ? (
                    <>
                      {/* Circular Progress Ring + Centered Vivid Liquid Droplet */}
                      <div className="relative w-5.5 h-5.5 flex items-center justify-center shrink-0">
                        {/* Outer probability ring */}
                        <svg className="w-5.5 h-5.5 -rotate-90" viewBox="0 0 36 36">
                          <circle
                            cx="18"
                            cy="18"
                            r="15.9155"
                            fill="none"
                            stroke="rgba(255,255,255,0.15)"
                            strokeWidth="3"
                          />
                          {precipProb !== null && <circle
                            cx="18"
                            cy="18"
                            r="15.9155"
                            fill="none"
                            stroke={precipProb >= 60 ? '#22d3ee' : '#38bdf8'}
                            strokeWidth="3.2"
                            strokeDasharray={`${precipProb}, 100`}
                            strokeLinecap="round"
                            className="drop-shadow-[0_0_4px_rgba(34,211,238,0.85)] transition-all duration-300"
                          />}
                        </svg>

                        {/* Centered Vivid Liquid Droplet for precipitation mm */}
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <svg viewBox="0 0 16 22" className="w-3 h-3.5 overflow-visible">
                            <defs>
                              <clipPath id={dropClipId}>
                                <path d="M8 1.5 C8 1.5 2 9.5 2 14.5 A6 6 0 0 0 14 14.5 C14 9.5 8 1.5 8 1.5 Z" />
                              </clipPath>
                              <linearGradient id={dropGradId} x1="0" y1="1" x2="0" y2="0">
                                <stop offset="0%" stopColor={precipSum >= 8 ? '#e11d48' : '#0284c7'} />
                                <stop offset="100%" stopColor={precipSum >= 8 ? '#fb7185' : '#38bdf8'} />
                              </linearGradient>
                            </defs>
                            {/* Glass droplet contour */}
                            <path
                              d="M8 1.5 C8 1.5 2 9.5 2 14.5 A6 6 0 0 0 14 14.5 C14 9.5 8 1.5 8 1.5 Z"
                              fill="rgba(255,255,255,0.12)"
                              stroke={precipSum >= 5 ? 'rgba(56,189,248,0.85)' : 'rgba(255,255,255,0.4)'}
                              strokeWidth="1.3"
                            />
                            {/* Vivid liquid fill level */}
                            <g clipPath={`url(#${dropClipId})`}>
                              <rect
                                x="0"
                                y={22 - Math.max(3, Math.min(21, (Math.min(precipSum, 15) / 15) * 19 + 3))}
                                width="16"
                                height="22"
                                fill={`url(#${dropGradId})`}
                                className="drop-shadow-[0_0_3px_rgba(56,189,248,0.9)]"
                              />
                            </g>
                            {/* Specular glass reflection highlight */}
                            <circle cx="5.5" cy="11.5" r="1" fill="#ffffff" opacity="0.85" />
                          </svg>
                        </div>
                      </div>

                      {/* Probability and Amount */}
                      <div className="flex flex-col justify-center leading-none">
                        <span className="text-[10px] text-cyan-300 font-extrabold tabular-nums leading-tight">
                          {formatPrecipitationProbability(precipProb)}
                        </span>
                        {precipSum >= 0.05 ? (
                          <span className="text-[8px] text-zinc-100 font-semibold tabular-nums leading-tight whitespace-nowrap">
                            {precipSum >= 10 ? Math.round(precipSum) : precipSum.toFixed(1)} mm
                          </span>
                        ) : (
                          <span className="text-[7.5px] text-zinc-400 font-medium tabular-nums leading-tight whitespace-nowrap">
                            &lt;0.1 mm
                          </span>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="w-full text-center text-[10px] text-zinc-500 font-medium">{formatPrecipitationProbability(precipProb)}</div>
                  )}
                </div>

                {/* Min Temp */}
                <div className="text-xs text-zinc-400 font-medium tabular-nums w-6 text-right shrink-0">
                  {minTemp == null ? '—' : `${Math.round(minTemp)}°`}
                </div>

                {/* Dynamic Range Bar */}
                <div className="flex-1 h-1.5 bg-white/10 rounded-full relative mx-1">
                  <div
                    className="absolute h-full rounded-full bg-gradient-to-r from-teal-400 via-amber-400 to-orange-500 shadow-sm"
                    style={{
                      left: `${leftPercent}%`,
                      width: `${widthPercent}%`,
                    }}
                  />

                  {/* Current temperature dot on today's row with dynamic glow */}
                  {currentTemp !== null && currentDotPercent !== null && (
                    <div
                      className="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 bg-white rounded-full border-2 border-zinc-900 z-10 transition-all"
                      style={{
                        left: `calc(${leftPercent}% + (${widthPercent}% * ${currentDotPercent / 100}) - 5px)`,
                        boxShadow: `0 0 10px ${getDotGlowColor(currentTemp)}`,
                      }}
                    />
                  )}
                </div>

                {/* Max Temp */}
                <div className="text-xs text-zinc-100 font-bold tabular-nums w-6 text-left shrink-0">
                  {maxTemp == null ? '—' : `${Math.round(maxTemp)}°`}
                </div>

                {/* Expand chevron */}
                <div className="shrink-0 w-3 text-right">
                  <ChevronRight
                    size={11}
                    className={`text-zinc-500 transition-transform duration-200 ${
                      isDayExpanded ? 'rotate-90 text-blue-400' : ''
                    }`}
                  />
                </div>
              </button>

              {/* Inline Day 24h Detail Chart (Temperature, Clouds, Rain) */}
              {isDayExpanded && (
                <DayDetailChart
                  dateStr={dateStr}
                  isToday={isToday}
                  currentIdx={currentIdx}
                  hourlyData={hourlyData}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Expand / Collapse toggle button */}
      {totalDays > 7 && (
        <button
          type="button"
          onClick={() => onExpandedChange(!isExpanded)}
          aria-expanded={isExpanded}
          className="w-full mt-2.5 pt-2 border-t border-white/5 text-xs font-semibold text-blue-400 hover:text-blue-300 active:scale-98 transition-all flex items-center justify-center gap-1 py-1 rounded-xl bg-white/[0.02]"
        >
          <span>{isExpanded ? 'Zwiń do 7 dni' : totalDays === 8 ? 'Pokaż kolejny dzień' : `Pokaż kolejne ${totalDays - 7} dni`}</span>
          <ChevronDown
            size={14}
            className={`transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`}
          />
        </button>
      )}
    </div>
  );
}

export const DailyForecast = memo(DailyForecastComponent);
