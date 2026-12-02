'use client';

import { useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { forecastExtremum, type getSummaryForecast, type SummaryHour } from '@/lib/summary-forecast';
import { formatAirQualityValue, formatForecastDateTime, formatTime, getAqiStatus, getGappedChartPaths, getWindDirectionDetails } from '@/lib/utils';

export const metricText = (value: number | null) => value === null ? '—' : Math.round(value).toString();
const linePath = (points: { x: number; y: number }[]) => points.map((p, index) => `${index ? 'L' : 'M'}${p.x},${p.y}`).join(' ');

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return <div className="min-w-0 rounded-xl border border-white/5 bg-white/[0.03] p-2"><span className="block text-[10px] text-zinc-400">{label}</span><strong className="mt-0.5 block text-sm tabular-nums text-zinc-100">{children}</strong></div>;
}

interface Props {
  kind: 'wind' | 'aqi';
  hours: SummaryHour[];
  currentAir: ReturnType<typeof getSummaryForecast>['currentAir'];
  direction: number | null;
  onClose: () => void;
}

export function WindAirDetails({ kind, hours, currentAir, direction, onClose }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  const isWind = kind === 'wind';
  const first = hours[0];
  const active = selected === null ? null : hours[selected];
  const aqi = getAqiStatus(currentAir.value);
  const peakGust = forecastExtremum(hours, 'gusts', 'max');
  const lowestAqi = forecastExtremum(hours, 'aqi', 'min');
  const lastAqi = hours.at(-1);
  const incomplete = hours.some(hour => isWind ? hour.speed === null || hour.gusts === null : hour.aqi === null);
  const maxValue = Math.max(0, ...hours.flatMap(hour => isWind ? [hour.speed ?? 0, hour.gusts ?? 0] : [hour.aqi ?? 0]));
  const scale = isWind ? Math.max(25, Math.ceil(maxValue / 10) * 10) : Math.max(100, Math.ceil(maxValue / 20) * 20);
  const width = Math.max(312, hours.length * 26);
  const x = (index: number) => (index + 0.5) * width / Math.max(1, hours.length);
  const y = (value: number) => 100 - value / scale * 70;
  const path = (field: 'speed' | 'gusts') => getGappedChartPaths(hours.map((hour, index) => ({ x: x(index), y: y(hour[field] ?? 0) })), index => hours[index][field] !== null, linePath).line;
  const dataTime = isWind ? first?.time : currentAir.time;
  const directionLabel = direction === null ? '—' : getWindDirectionDetails(direction).code;
  const position = currentAir.value === null ? null : Math.min(110, currentAir.value) / 120 * 100;

  return (
    <section aria-label={isWind ? 'Szczegóły wiatru' : 'Szczegóły jakości powietrza'} className="flex flex-col gap-2.5 rounded-2xl border border-white/20 bg-zinc-950/85 p-3 shadow-xl backdrop-blur-2xl">
      <header className="flex items-center justify-between gap-2">
        <h4 className="text-[13px] font-bold text-white">{isWind ? 'Wiatr i porywy' : 'Jakość powietrza'}</h4>
        <button type="button" aria-label="Zamknij szczegóły" onClick={onClose} className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-sky-300"><X size={14} /></button>
      </header>

      {isWind ? (
        <div className="grid grid-cols-3 gap-1.5">
          <Stat label="Wiatr">{metricText(first?.speed ?? null)} <small className="text-[10px] font-normal">km/h</small></Stat>
          <Stat label="Porywy"><span className="text-blue-200">{metricText(first?.gusts ?? null)}</span> <small className="text-[10px] font-normal">km/h</small></Stat>
          <Stat label="Kierunek (skąd)">{directionLabel}</Stat>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <strong className="text-3xl leading-none font-bold tabular-nums" style={{ color: aqi.color }}>{metricText(currentAir.value)}</strong>
            <div className="min-w-0"><p className="text-xs font-semibold" style={{ color: aqi.color }}>{aqi.label}</p><p className="mt-0.5 text-[10px] text-zinc-400">Europejski indeks jakości powietrza</p></div>
          </div>
          <div className="pt-1.5" role="img" aria-label={`Skala jakości powietrza od bardzo dobrej do bardzo złej. ${aqi.label}${currentAir.value === null ? '' : `, indeks ${metricText(currentAir.value)}`}`}>
            <div className="relative grid h-1.5 grid-cols-6 gap-0.5">
              {[10, 30, 50, 70, 90, 110].map(value => <span key={value} className="rounded-sm" style={{ backgroundColor: getAqiStatus(value).color }} />)}
              {position !== null && <span className="absolute -top-2 -translate-x-1/2 border-x-[4px] border-t-[5px] border-x-transparent border-t-white" style={{ left: `${position}%` }} />}
            </div>
            <div className="mt-1 flex justify-between text-[9px] text-zinc-400"><span>Lepsza</span><span>Gorsza</span></div>
          </div>
        </>
      )}

      <div className="min-w-0 rounded-xl border border-white/5 bg-white/[0.025] px-1.5 pt-2 pb-1.5">
        <div className="mb-1 flex justify-between gap-1 px-1 text-[10px] text-zinc-300"><strong>Najbliższe {hours.length} godzin</strong><span>{isWind ? 'km/h' : 'EU AQI'} · 0–{scale}</span></div>
        {hours.length ? <div className="relative" data-summary-chart={kind}>
          <svg viewBox={`0 0 ${width} 142`} className="block w-full overflow-visible" aria-hidden="true">
            {[0, 0.5, 1].map(fraction => <line key={fraction} x1={0} x2={width} y1={y(scale * fraction)} y2={y(scale * fraction)} stroke="rgba(255,255,255,0.07)" strokeDasharray="2 4" />)}
            {isWind && <><path data-series="gusts" d={path('gusts')} stroke="#93c5fd" fill="none" strokeWidth={1.5} strokeDasharray="3 3" /><path data-series="speed" d={path('speed')} stroke="#34d399" fill="none" strokeWidth={2} /></>}
            {hours.map((hour, index) => {
              const label = index === 0 ? 'Teraz' : hour.time.slice(11, 13);
              return <g key={hour.time} className="font-mono tabular-nums">
                {selected === index && <rect x={index * width / hours.length} width={width / hours.length} height={142} rx={4} fill="rgba(125,211,252,0.08)" />}
                {isWind ? <>
                  {hour.gusts !== null && <><circle cx={x(index)} cy={y(hour.gusts)} r={2} fill="#93c5fd" /><text x={x(index)} y={y(hour.gusts) - 8} fontSize={10} textAnchor="middle" fill="#bfdbfe">{metricText(hour.gusts)}</text></>}
                  {hour.speed !== null && <><circle cx={x(index)} cy={y(hour.speed)} r={2} fill="#34d399" /><text x={x(index)} y={Math.max(y(hour.speed) + 15, hour.gusts === null ? 0 : y(hour.gusts) + 10)} fontSize={10} textAnchor="middle" fill="#6ee7b7">{metricText(hour.speed)}</text></>}
                  {hour.speed === null && <text x={x(index)} y={114} fontSize={10} textAnchor="middle" fill="#a1a1aa">—</text>}
                  {hour.gusts === null && <text x={x(index)} y={22} fontSize={10} textAnchor="middle" fill="#a1a1aa">—</text>}
                </> : hour.aqi !== null ? <>
                  <rect x={x(index) - 7} y={y(hour.aqi)} width={14} height={100 - y(hour.aqi)} rx={3} fill={getAqiStatus(hour.aqi).color} opacity={selected === index || index === 0 ? 1 : 0.7} />
                  <text x={x(index)} y={y(hour.aqi) - 7} fontSize={10} textAnchor="middle" fill={getAqiStatus(hour.aqi).color}>{metricText(hour.aqi)}</text>
                </> : <text x={x(index)} y={65} fontSize={10} textAnchor="middle" fill="#a1a1aa">—</text>}
                <text x={x(index)} y={136} fontSize={9} textAnchor="middle" fill={selected === index ? '#bae6fd' : '#94a3b8'}>{label}</text>
              </g>;
            })}
          </svg>
          <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${hours.length}, minmax(0,1fr))` }} role="group" aria-label="Wybierz godzinę prognozy">
            {hours.map((hour, index) => <button key={hour.time} type="button" aria-label={`${formatTime(hour.time)}: ${isWind ? `wiatr ${metricText(hour.speed)}, porywy ${metricText(hour.gusts)} km/h` : `indeks powietrza ${metricText(hour.aqi)}`}`} aria-pressed={selected === index} onClick={() => setSelected(index)} onKeyDown={event => {
              const next = event.key === 'ArrowRight' ? Math.min(hours.length - 1, index + 1) : event.key === 'ArrowLeft' ? Math.max(0, index - 1) : event.key === 'Home' ? 0 : event.key === 'End' ? hours.length - 1 : null;
              if (next !== null) { event.preventDefault(); setSelected(next); (event.currentTarget.parentElement?.children[next] as HTMLButtonElement)?.focus(); }
            }} className="cursor-pointer rounded-sm hover:bg-white/[0.04] focus-visible:outline-2 focus-visible:outline-sky-300" />)}
          </div>
        </div> : <p className="p-2 text-xs text-zinc-400">Brak prognozy godzinowej.</p>}
        {isWind && <div className="flex gap-3 px-1 text-[10px] text-zinc-300"><span><i className="mr-1 inline-block h-0.5 w-3 bg-emerald-400 align-middle" />Wiatr</span><span><i className="mr-1 inline-block h-0.5 w-3 bg-blue-300 align-middle" />Porywy</span></div>}
        {active && <p aria-live="polite" className="mt-1 border-t border-white/5 px-1 pt-1 text-[10px] text-sky-100">{formatTime(active.time)} · {isWind ? `wiatr ${metricText(active.speed)} km/h · porywy ${metricText(active.gusts)} km/h` : `EU AQI ${metricText(active.aqi)} · ${getAqiStatus(active.aqi).label}`}</p>}
      </div>

      {!isWind && <div className="grid grid-cols-2 gap-1.5"><Stat label="Pył PM2.5">{formatAirQualityValue(currentAir.pm25, 'µg/m³')}</Stat><Stat label="Pył PM10">{formatAirQualityValue(currentAir.pm10, 'µg/m³')}</Stat></div>}
      <div className="rounded-xl border border-sky-400/15 bg-sky-400/5 px-2.5 py-2 text-[11px] leading-relaxed text-zinc-300">
        {isWind ? peakGust ? <>Najsilniejsze {incomplete ? 'dostępne ' : ''}porywy: <strong className="text-zinc-100">{metricText(peakGust.gusts)} km/h o {formatTime(peakGust.time)}</strong>.</> : 'Brak danych o porywach.'
          : lowestAqi ? <>Najniższy {incomplete ? 'dostępny ' : ''}indeks: <strong className="text-zinc-100">{metricText(lowestAqi.aqi)} o {formatTime(lowestAqi.time)}</strong>.{lastAqi?.aqi !== null && lastAqi?.aqi !== undefined && <> Na koniec: <strong className="text-zinc-100">{metricText(lastAqi.aqi)} o {formatTime(lastAqi.time)}</strong>.</>}</> : 'Brak prognozy jakości powietrza.'}
        {incomplete && <p className="mt-0.5 text-[10px] text-zinc-400">Prognoza niepełna. Kreska oznacza brak danych.</p>}
      </div>
      <p className="text-[9px] text-zinc-400">Open-Meteo · prognoza{dataTime ? ` · ${formatForecastDateTime(dataTime)}` : ' · brak godziny danych'}</p>
    </section>
  );
}
