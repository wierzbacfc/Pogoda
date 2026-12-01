'use client';

import { HourlyData } from '@/lib/types';
import { formatPrecipitationProbability, formatTemp, formatTime, getDateKeyFromHour, getDayLabel } from '@/lib/utils';
import { WeatherIcon } from '@/components/ui/WeatherIcon';
import { Clock, ChevronDown, ChevronUp, Droplets, Maximize2 } from 'lucide-react';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';

interface HourlyForecastProps {
  hourlyData: HourlyData;
  currentIdx: number;
  onOpenLandscape?: (hour?: string) => void;
}

function HourlyForecastComponent({ hourlyData, currentIdx, onOpenLandscape }: HourlyForecastProps) {
  const probabilityGradientId = useId();
  const scrollViewport = useRef<HTMLDivElement>(null);
  const scrollIndicator = useRef<HTMLDivElement>(null);
  const [showPrecipChart, setShowPrecipChart] = useState(false);

  const items = useMemo(() => {
    const arr = [];
    const todayDateKey = getDateKeyFromHour(hourlyData.time[currentIdx]);
    let currentDayStr = todayDateKey;

    // Range: current hour to +36 hours
    const endIdx = Math.min(currentIdx + 36, hourlyData.time.length);
    for (let i = currentIdx; i < endIdx; i++) {
      const timeStr = hourlyData.time[i];
      const dayStr = getDateKeyFromHour(timeStr);

      if (dayStr !== currentDayStr) {
        arr.push({ type: 'separator', key: `sep-${i}`, text: getDayLabel(dayStr, todayDateKey).toLocaleUpperCase('pl-PL') });
        currentDayStr = dayStr;
      }

      arr.push({ type: 'hour', key: `hr-${i}`, index: i });
    }

    return arr;
  }, [hourlyData, currentIdx]);

  useEffect(() => {
    const viewport = scrollViewport.current;
    const indicator = scrollIndicator.current;
    const thumb = indicator?.firstElementChild as HTMLDivElement | null;
    if (!viewport || !indicator || !thumb) return;

    let viewportWidth = 0;
    let maxScroll = 0;

    const updatePosition = () => {
      if (!maxScroll) return;
      const offset = Math.max(0, Math.min(viewport.scrollLeft, maxScroll));
      thumb.style.transform = `translateX(${(offset / viewportWidth) * 100}%)`;
    };

    const updateSize = () => {
      viewportWidth = viewport.clientWidth;
      const contentWidth = viewport.scrollWidth;
      maxScroll = Math.max(0, contentWidth - viewportWidth);
      indicator.hidden = !viewportWidth || !maxScroll;
      if (indicator.hidden) return;
      thumb.style.width = `${(viewportWidth / contentWidth) * 100}%`;
      updatePosition();
    };

    updateSize();
    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(viewport);
    viewport.addEventListener('scroll', updatePosition, { passive: true });
    return () => {
      resizeObserver.disconnect();
      viewport.removeEventListener('scroll', updatePosition);
    };
  }, [items]);

// Cubic Bezier Spline generator for smooth SVG curves
function getSvgSpline(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

  const next12Precip = useMemo(() => {
    const sliceEnd = Math.min(currentIdx + 12, hourlyData.time.length);
    const data: { time: string; prob: number | null; amount: number | null; code: number | undefined }[] = [];
    let showByDefault = false;
    let maxRain = 0;

    for (let i = currentIdx; i < sliceEnd; i++) {
      const prob = hourlyData.precipitation_probability?.[i] ?? null;
      const amount = hourlyData.precipitation?.[i] ?? null;
      if ((prob ?? 0) >= 15 || (amount ?? 0) >= 0.1) showByDefault = true;
      maxRain = Math.max(maxRain, amount ?? 0);
      data.push({
        time: formatTime(hourlyData.time[i]),
        prob,
        amount,
        code: hourlyData.weathercode?.[i],
      });
    }

    const hasMissingProb = data.some(col => col.prob === null);
    const hasMissingAmount = data.some(col => col.amount === null);
    const firstPrecip = data.find(col => (col.code ?? 0) >= 51 || (col.amount ?? 0) > 0)
      ?? data.find(col => (col.prob ?? 0) > 0);
    const partial = data.length < 12;
    let summary = 'Brak opadów przez najbliższe 12 h';
    if (firstPrecip) {
      const code = firstPrecip.code ?? 0;
      const phenomenon = code >= 95 ? 'Możliwa burza'
        : [71, 73, 75, 77, 85, 86].includes(code) ? 'Możliwy śnieg'
        : [56, 57, 66, 67].includes(code) ? 'Możliwe marznące opady'
        : [51, 53, 55].includes(code) ? 'Możliwa mżawka'
        : 'Możliwe opady';
      const timing = firstPrecip === data[0] ? 'teraz' : `od ${firstPrecip.time}`;
      summary = `${phenomenon} ${timing}${partial ? ` · dane na ${data.length} h` : ''}`;
    } else if (!data.length) {
      summary = 'Brak danych o opadach';
    } else if (hasMissingProb || hasMissingAmount || data.some(col => col.code == null)) {
      summary = `Niepełne dane o opadach${partial ? ` · dane na ${data.length} h` : ''}`;
    } else if (partial) {
      summary = `Brak opadów w prognozie na ${data.length} h`;
    }

    return { data, maxRain, showByDefault, hasMissingProb, hasMissingAmount, partial, summary };
  }, [hourlyData, currentIdx]);

  return (
    <div className="bg-zinc-950/75 backdrop-blur-2xl border border-white/15 rounded-3xl p-3.5 shadow-xl flex flex-col gap-2.5 glass-isolate">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-zinc-200 px-1">
        <div className="flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-blue-400" />
          <span className="text-[11px] uppercase tracking-wide font-bold">Prognoza godzinowa</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-zinc-300 font-medium whitespace-nowrap">36 h</span>
          {onOpenLandscape && (
            <button
              onClick={() => onOpenLandscape()}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-500/15 hover:bg-blue-500/25 active:scale-95 border border-blue-400/30 text-[11px] text-blue-200 font-semibold transition-all cursor-pointer shadow-xs"
              title="Otwórz pełny wykres szczegółowy"
            >
              <Maximize2 size={10} className="text-blue-400" />
              <span>Wykres</span>
            </button>
          )}
        </div>
      </div>

      <div
        ref={scrollViewport}
        role="region"
        aria-label="Prognoza godzinowa, przewijana lista"
        tabIndex={0}
        data-no-swipe="true"
        className="flex gap-1.5 overflow-x-auto scrollbar-hide py-0.5 px-0.5 rounded-xl focus-visible:outline-2 focus-visible:outline-blue-400"
      >
        {items.map((item) => {
          if (item.type === 'separator') {
            return (
              <div key={item.key} className="flex-shrink-0 flex items-center px-1">
                <div
                  className="text-[10px] uppercase tracking-wide text-zinc-300 font-bold border-l border-white/15 pl-1.5 py-2"
                  style={{ writingMode: 'vertical-rl' }}
                >
                  {item.text}
                </div>
              </div>
            );
          }

          const i = item.index as number;
          const isActive = i === currentIdx;
          const temp = hourlyData.temperature_2m[i];
          const timeLabel = isActive ? 'Teraz' : formatTime(hourlyData.time[i]);
          const isDay = hourlyData.is_day[i] === 1;
          const weatherCode = hourlyData.weathercode[i];
          const precipProb = hourlyData.precipitation_probability?.[i] ?? null;
          const missingPrecipAmount = hourlyData.precipitation?.[i] == null;

          return (
            <button
              type="button"
              onClick={onOpenLandscape ? () => onOpenLandscape(hourlyData.time[i]) : undefined}
              disabled={!onOpenLandscape}
              aria-label={`Szczegóły pogody o ${formatTime(hourlyData.time[i])}`}
              key={item.key}
              className={`flex-shrink-0 w-[calc((100%_-_2.25rem)/6.5)] min-w-10 max-w-16 flex flex-col items-center gap-1.5 py-2 px-0.5 rounded-2xl transition-all focus-visible:outline-2 focus-visible:outline-sky-300 focus-visible:-outline-offset-2 ${
                isActive
                  ? 'bg-blue-500/25 border border-blue-400/50 shadow-[0_0_16px_rgba(59,130,246,0.35)]'
                  : 'bg-white/[0.04] border border-white/[0.06] hover:bg-white/[0.08] active:scale-95 cursor-pointer'
              }`}
            >
              {/* Hour time */}
              <span className={`text-[11px] font-semibold tabular-nums ${isActive ? 'text-blue-200' : 'text-zinc-200'}`}>
                {timeLabel}
              </span>

              {/* Weather icon */}
              <div className="my-0.5">
                <WeatherIcon code={weatherCode} isDay={isDay} size={22} />
              </div>

              {/* Temperature */}
              <span className="text-xs font-bold text-white tabular-nums tracking-tight">
                {formatTemp(temp)}
              </span>

              {/* Micro badge: Clean Rain probability (no confusing 'k') */}
              {missingPrecipAmount ? (
                <span className="text-[10px] text-zinc-300 font-mono" title="Brak danych o ilości opadów">— mm</span>
              ) : precipProb === null ? (
                <span className="text-[10px] text-zinc-300 font-mono" title="Brak danych o szansie opadów">—</span>
              ) : precipProb >= 15 ? (
                <span className="text-[10px] text-cyan-300 font-bold tabular-nums flex items-center gap-0.5">
                  <Droplets size={8} className="shrink-0" />
                  {formatPrecipitationProbability(precipProb)}
                </span>
              ) : (
                <span className="text-[10px] text-zinc-400 font-mono">·</span>
              )}
            </button>
          );
        })}
      </div>
      <div ref={scrollIndicator} hidden aria-hidden="true" className="h-[3px] rounded-full bg-white/10 overflow-hidden">
        <div className="h-full rounded-full bg-blue-300/70" />
      </div>

      {/* Hybrid Precipitation Chart: Compact single-line summary when dry, full chart when rain is expected or expanded */}
      <div className="pt-2 border-t border-white/5 animate-in fade-in duration-300">
        {!next12Precip.showByDefault && !showPrecipChart ? (
          <button
            type="button"
            onClick={() => setShowPrecipChart(true)}
            disabled={!next12Precip.data.length}
            aria-expanded={false}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-black/15 hover:bg-black/25 border border-white/10 text-left transition-all cursor-pointer active:scale-[0.99]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Droplets size={13} className="text-zinc-400 shrink-0" />
              <span className="text-[11px] font-medium text-zinc-200">
                {next12Precip.summary}
              </span>
            </div>
            {next12Precip.data.length > 0 && <span className="text-[10px] font-semibold text-zinc-400 shrink-0 flex items-center gap-1">
              Wykres
              <ChevronDown size={12} />
            </span>}
          </button>
        ) : (
        /* Chart Card */
        <div className="bg-black/15 border border-white/10 rounded-2xl p-2 flex flex-col gap-1.5 relative overflow-hidden">
          {next12Precip.partial && next12Precip.showByDefault && (
            <p className="text-[11px] text-zinc-300">Dane o opadach na {next12Precip.data.length} h</p>
          )}
          {/* Main Visualizer Area (SVG + Overlayed Bars) */}
          <div className="relative h-20 w-full">
            <span className="absolute right-0 top-[15.8%] -translate-y-1/2 text-[10px] tabular-nums text-zinc-200">100%</span>
            <span className="absolute right-0 top-1/2 -translate-y-1/2 text-[10px] tabular-nums text-zinc-200">50%</span>
            {/* SVG Background Layer: Grid lines, scale labels, probability spline & glow area */}
            {(() => {
              const segments: { x: number; y: number; prob: number }[][] = [[]];
              for (const [idx, col] of next12Precip.data.entries()) {
                const segment = segments[segments.length - 1];
                if (col.prob === null) {
                  if (segment.length) segments.push([]);
                  continue;
                }
                const x = idx * 29 + 17; // Centers across 360 width
                const y = 64 - (col.prob / 100) * 52; // 0% -> 64, 50% -> 38, 100% -> 12
                segment.push({ x, y, prob: col.prob });
              }

              return (
                <svg
                  className="absolute top-0 left-0 w-[calc(100%_-_2rem)] h-full pointer-events-none"
                  viewBox="0 0 360 76"
                  preserveAspectRatio="none"
                >
                  <defs>
                    <linearGradient id={probabilityGradientId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.3" />
                      <stop offset="85%" stopColor="#22d3ee" stopOpacity="0.04" />
                      <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Reference Grid Lines (100% and 50%) */}
                  <line x1="8" y1="12" x2="352" y2="12" stroke="rgba(255,255,255,0.16)" strokeDasharray="3 3" />
                  <line x1="8" y1="38" x2="352" y2="38" stroke="rgba(255,255,255,0.14)" strokeDasharray="3 3" />

                  {/* 0% Baseline */}
                  <line x1="8" y1="64" x2="352" y2="64" stroke="rgba(255,255,255,0.08)" />

                  {/* Each line ends where the probability is missing. */}
                  {segments.map(points => {
                    if (!points.length) return null;
                    const first = points[0];
                    if (points.length === 1) return <circle key={first.x} cx={first.x} cy={first.y} r="2" fill="#22d3ee" />;
                    const spline = getSvgSpline(points);
                    const last = points[points.length - 1];
                    return (
                      <g key={first.x}>
                        {next12Precip.showByDefault && <path d={`${spline} L ${last.x} 64 L ${first.x} 64 Z`} fill={`url(#${probabilityGradientId})`} />}
                        <path
                          d={spline}
                          fill="none"
                          stroke="#22d3ee"
                          strokeWidth={next12Precip.showByDefault ? '2' : '1.2'}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className={next12Precip.showByDefault ? 'drop-shadow-[0_0_6px_rgba(34,211,238,0.8)]' : 'opacity-40'}
                        />
                      </g>
                    );
                  })}

                  {/* Probability Anchor Nodes and % Badges */}
                  {segments.flat().map((p) => {
                    if (p.prob < 20) return null;
                    return (
                      <g key={p.x}>
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r="2"
                          fill="#22d3ee"
                          stroke="#09090b"
                          strokeWidth="1"
                        />
                        {p.prob >= 35 && (
                          <text
                            x={p.x}
                            y={Math.max(9, p.y - 4)}
                            fill="#a5f3fc"
                            fontSize="8.5"
                            fontWeight="bold"
                            textAnchor="middle"
                          >
                            {formatPrecipitationProbability(p.prob)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              );
            })()}

            {/* Bars Overlay Layer: Translucent mm columns anchored to baseline */}
            <div className="absolute inset-y-0 left-0 right-8 grid grid-cols-12 items-end px-1 pb-3 pointer-events-none">
              {(() => {
                const maxRainCap = Math.max(1.5, Math.ceil((next12Precip.maxRain || 0) * 1.25 * 10) / 10);

                return next12Precip.data.map((col, idx) => {
                  const amount = col.amount ?? 0;
                  const hasAmount = amount > 0;
                  const barHeight = hasAmount
                    ? Math.max(8, Math.min(38, Math.round((amount / maxRainCap) * 36)))
                    : 3;
                  const mmLabel = col.amount === null ? '—' : hasAmount
                    ? amount < 0.1 ? '<0,1' : amount.toFixed(1)
                    : (col.prob ?? 0) >= 20
                    ? '0'
                    : '·';

                  return (
                    <div key={idx} className="flex flex-col items-center justify-end h-full gap-0.5">
                      {/* Exact mm amount label above bar */}
                      <span
                        className={`text-[9px] tabular-nums font-bold leading-none select-none ${
                          hasAmount
                            ? 'text-cyan-300 drop-shadow-[0_0_4px_rgba(34,211,238,0.5)]'
                            : (col.prob ?? 0) >= 20
                            ? 'text-cyan-300'
                            : 'text-zinc-400'
                        }`}
                      >
                        {mmLabel}
                      </span>

                      {/* Translucent Glass Bar for Rain Amount */}
                      <div
                        className={`w-3.5 rounded-t-md transition-all duration-300 ${
                          hasAmount
                            ? 'bg-gradient-to-t from-blue-700/80 to-blue-500/60 border-t border-x border-blue-400/40 shadow-[0_0_8px_rgba(59,130,246,0.3)]'
                            : 'bg-white/[0.04] rounded-full'
                        }`}
                        style={{ height: col.amount === null ? 0 : `${barHeight}px` }}
                      />
                    </div>
                  );
                });
              })()}
            </div>
          </div>

          {/* Hour Labels Row */}
          <div className="grid grid-cols-12 text-center pl-1 pr-9">
            {next12Precip.data.map((col, idx) => {
              const isHighlight = (col.prob ?? 0) >= 30 || (col.amount ?? 0) > 0;
              return (
                <span
                  key={idx}
                  className={`text-[10px] tabular-nums leading-none ${
                    isHighlight ? 'text-white font-semibold' : 'text-zinc-300'
                  }`}
                >
                  {col.time.split(':')[0]}
                </span>
              );
            })}
          </div>

          {/* Legend Row */}
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] text-zinc-200 px-1 pt-1.5 mt-0.5 border-t border-white/10 font-medium">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2 rounded-xs bg-blue-500/60 border border-blue-400/40 inline-block" />
              <span>Ilość opadów (mm/h)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-0.5 rounded-full bg-cyan-400 shadow-[0_0_4px_rgba(34,211,238,0.8)] inline-block" />
                <span>Szansa opadów (%)</span>
              </div>
              {!next12Precip.showByDefault && (
                <button
                  type="button"
                  onClick={() => setShowPrecipChart(false)}
                  aria-expanded={true}
                  className="text-[10px] font-semibold text-zinc-300 hover:text-white flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-white/5 hover:bg-white/10 cursor-pointer"
                >
                  Zwiń
                  <ChevronUp size={11} />
                </button>
              )}
            </div>
          </div>

          {next12Precip.hasMissingProb && (
            <p className="text-[11px] text-zinc-300">Przerwa na linii oznacza brak danych o szansie opadów.</p>
          )}
          {next12Precip.hasMissingAmount && (
            <p className="text-[11px] text-zinc-300">Kreska oznacza brak danych o ilości opadów.</p>
          )}
        </div>
        )}
      </div>
    </div>
  );
}

export const HourlyForecast = React.memo(HourlyForecastComponent);
