import { City, HourlyData, DailyData, TemperatureUnit } from './types';

export function formatTemp(celsius: number | null | undefined, unit: TemperatureUnit = 'C') {
  if (celsius == null || !Number.isFinite(celsius)) return '—';
  if (unit === 'F') {
    return `${Math.round(celsius * 9 / 5 + 32)}°`;
  }
  return `${Math.round(celsius)}°`;
}

export function getGappedChartPaths(
  points: { x: number; y: number }[],
  hasPoint: (index: number) => boolean,
  spline: (points: { x: number; y: number }[]) => string,
) {
  const segments: { x: number; y: number }[][] = [];
  let segment: { x: number; y: number }[] = [];
  points.forEach((point, index) => {
    if (hasPoint(index)) {
      if (!segment.length) segments.push(segment);
      segment.push(point);
    } else {
      segment = [];
    }
  });
  const paths = segments.map(points => ({ points, line: spline(points) }));
  return {
    line: paths.map(({ line }) => line).join(' '),
    area: (baseline: number) => paths.map(({ points, line }) =>
      `${line} L ${points[points.length - 1].x} ${baseline} L ${points[0].x} ${baseline} Z`,
    ).join(' '),
  };
}

export function formatTime(isoString: string) {
  if (!isoString) return '';
  return isoString.slice(11, 16);
}

// The forecast sends calendar times without a zone. Use UTC to compare those clock readings.
export function forecastWallTime(isoString: string) {
  return Date.parse(`${isoString.slice(0, 16)}:00Z`);
}

export function formatForecastDateTime(isoString: string) {
  const [year, month, day] = getDateKeyFromHour(isoString).split('-');
  return `${day}.${month}.${year}, ${formatTime(isoString)}`;
}

export function getDateKeyFromHour(isoString: string) {
  if (!isoString) return '';
  return isoString.split('T')[0];
}

export function getCurrentHourKey(timezone?: string, now = new Date()) {
  const opts: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  };
  if (timezone) opts.timeZone = timezone;
  
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat('sv-SE', opts);
  } catch {
    formatter = new Intl.DateTimeFormat('sv-SE', { ...opts, timeZone: 'UTC' });
  }
  const parts = formatter.formatToParts(now);
  let y = '', m = '', d = '', h = '';
  
  for (const part of parts) {
    if (part.type === 'year') y = part.value;
    else if (part.type === 'month') m = part.value;
    else if (part.type === 'day') d = part.value;
    else if (part.type === 'hour') h = part.value;
  }
  
  if (!y || !m || !d || !h) {
    return now.toISOString().substring(0, 13) + ':00';
  }
  return `${y}-${m}-${d}T${h}:00`;
}

export function getCurrentHourIndex(hourlyTimes: string[], timezone?: string, now?: Date) {
  const currentKey = getCurrentHourKey(timezone, now);
  return hourlyTimes.findIndex(t => t.startsWith(currentKey));
}

export function getLastWeatherHourIndex(hourlyTimes: string[], timezone?: string, now?: Date) {
  const currentKey = getCurrentHourKey(timezone, now);
  for (let i = hourlyTimes.length - 1; i >= 0; i--) {
    if (hourlyTimes[i].slice(0, 16) < currentKey) return i;
  }
  return -1;
}

export function getDayLabel(isoDate: string, todayDateKey: string) {
  const offset = getDayOffset(todayDateKey, isoDate);
  if (offset === 0) return 'Dziś';
  if (offset === 1) return 'Jutro';
  
  const date = new Date(isoDate + 'T12:00:00Z');
  const days = ['Niedz.', 'Pon.', 'Wt.', 'Śr.', 'Czw.', 'Pt.', 'Sob.'];
  return days[date.getUTCDay()];
}

export function getWeekdayLabel(dateKey: string) {
  const date = new Date(dateKey);
  const days = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];
  return days[date.getUTCDay()];
}

export function getDayOffset(todayDateKey: string, dateKey: string) {
  return (dateKeyToUtcTime(dateKey) - dateKeyToUtcTime(todayDateKey)) / (1000 * 60 * 60 * 24);
}

export function dateKeyToUtcTime(dateKey: string) {
  return new Date(dateKey + 'T12:00:00Z').getTime();
}

export function getDailyIndexForDate(dailyData: DailyData, dateKey: string) {
  return dailyData.time.findIndex(t => t === dateKey);
}

export function degreesToCardinal(deg: number) {
  const dirs = ['Pn', 'Pn-Wsch', 'Wsch', 'Pd-Wsch', 'Pd', 'Pd-Zach', 'Zach', 'Pn-Zach'];
  return dirs[Math.round(deg / 45) % 8];
}

export function getWindDirectionDetails(deg: number) {
  const dirs = [
    { short: 'N', pl: 'Północny', code: 'Pn' },
    { short: 'NE', pl: 'Płn.-Wsch.', code: 'Pn-Wsch' },
    { short: 'E', pl: 'Wschodni', code: 'Wsch' },
    { short: 'SE', pl: 'Płd.-Wsch.', code: 'Pd-Wsch' },
    { short: 'S', pl: 'Południowy', code: 'Pd' },
    { short: 'SW', pl: 'Płd.-Zach.', code: 'Pd-Zach' },
    { short: 'W', pl: 'Zachodni', code: 'Zach' },
    { short: 'NW', pl: 'Płn.-Zach.', code: 'Pn-Zach' },
  ];
  const idx = Math.round(deg / 45) % 8;
  return {
    ...dirs[idx],
    deg: Math.round(deg),
  };
}

export function getMoonPhaseInfo(date: Date = new Date()) {
  const lp = 2551442.877; // Lunar synodic period in seconds
  const now = date.getTime() / 1000;
  const newMoonRef = 947163600; // Jan 6, 2000 18:14 UTC
  const phase = (((now - newMoonRef) % lp) + lp) % lp / lp;

  if (phase < 0.03 || phase > 0.97) return { icon: '🌑', label: 'Nów', percent: 0 };
  if (phase < 0.22) return { icon: '🌒', label: 'Młody księżyc', percent: Math.round(phase * 100 * 2) };
  if (phase < 0.28) return { icon: '🌓', label: 'Pierwsza kwadra', percent: 50 };
  if (phase < 0.47) return { icon: '🌔', label: 'Przybywający', percent: Math.round(50 + (phase - 0.25) * 200) };
  if (phase < 0.53) return { icon: '🌕', label: 'Pełnia', percent: 100 };
  if (phase < 0.72) return { icon: '🌖', label: 'Ubywający', percent: Math.round(100 - (phase - 0.5) * 200) };
  if (phase < 0.78) return { icon: '🌗', label: 'Ostatnia kwadra', percent: 50 };
  return { icon: '🌘', label: 'Stary księżyc', percent: Math.round((1 - phase) * 100 * 2) };
}

export function isWeekendDay(isoDate: string) {
  if (!isoDate) return false;
  const d = new Date(isoDate + 'T12:00:00Z');
  const day = d.getUTCDay();
  return day === 0 || day === 6; // Sunday or Saturday
}

export function degreesToArrow(deg: number) {
  const dirs = ['↓', '↙', '←', '↖', '↑', '↗', '→', '↘'];
  return dirs[Math.round(deg / 45) % 8];
}

export function getWindDisplay(speed: number, direction: number) {
  if (speed == null || direction == null) return null;
  return {
    speed: Math.round(speed),
    arrow: degreesToArrow(direction)
  };
}

export interface WindColorTheme {
  levelLabel: string;
  textColor: string;
  fillColor: string;
  badgeBg: string;
  badgeBorder: string;
  bgGlow: string;
  borderGlow: string;
  shadowGlow: string;
}

export function getWindColorTheme(speedKmh: number, gustsKmh: number = 0): WindColorTheme {
  const speed = Math.max(0, speedKmh || 0);
  const gusts = Math.max(speed, gustsKmh || 0);

  // Wichura / Sztorm (speed >= 55 km/h lub porywy >= 72 km/h)
  if (speed >= 55 || gusts >= 72) {
    return {
      levelLabel: 'Wichura',
      textColor: 'text-rose-400',
      fillColor: 'fill-rose-400',
      badgeBg: 'bg-rose-500/20',
      badgeBorder: 'border-rose-400/40',
      bgGlow: 'bg-rose-500/15',
      borderGlow: 'border-rose-400/35',
      shadowGlow: 'shadow-[0_0_12px_rgba(244,63,94,0.35)]',
    };
  }

  // Silny wiatr (speed >= 38 km/h lub porywy >= 55 km/h)
  if (speed >= 38 || gusts >= 55) {
    return {
      levelLabel: 'Silny wiatr',
      textColor: 'text-orange-400',
      fillColor: 'fill-orange-400',
      badgeBg: 'bg-orange-500/20',
      badgeBorder: 'border-orange-400/40',
      bgGlow: 'bg-orange-500/15',
      borderGlow: 'border-orange-400/35',
      shadowGlow: 'shadow-[0_0_12px_rgba(251,146,60,0.3)]',
    };
  }

  // Porywisty / dość silny wiatr (speed >= 25 km/h lub porywy >= 38 km/h)
  if (speed >= 25 || gusts >= 38) {
    return {
      levelLabel: 'Porywisty',
      textColor: 'text-amber-400',
      fillColor: 'fill-amber-400',
      badgeBg: 'bg-amber-500/20',
      badgeBorder: 'border-amber-400/40',
      bgGlow: 'bg-amber-500/15',
      borderGlow: 'border-amber-400/35',
      shadowGlow: 'shadow-[0_0_12px_rgba(251,191,36,0.3)]',
    };
  }

  // Umiarkowany wiatr (speed >= 12 km/h lub porywy >= 22 km/h)
  if (speed >= 12 || gusts >= 22) {
    return {
      levelLabel: 'Umiarkowany',
      textColor: 'text-cyan-400',
      fillColor: 'fill-cyan-400',
      badgeBg: 'bg-cyan-500/20',
      badgeBorder: 'border-cyan-400/40',
      bgGlow: 'bg-cyan-500/15',
      borderGlow: 'border-cyan-400/35',
      shadowGlow: 'shadow-[0_0_12px_rgba(34,211,238,0.25)]',
    };
  }

  // Łagodny / słaby wiatr (< 12 km/h)
  return {
    levelLabel: 'Łagodny',
    textColor: 'text-emerald-400',
    fillColor: 'fill-emerald-400',
    badgeBg: 'bg-emerald-500/20',
    badgeBorder: 'border-emerald-400/40',
    bgGlow: 'bg-emerald-500/15',
    borderGlow: 'border-emerald-400/35',
    shadowGlow: 'shadow-[0_0_12px_rgba(16,185,129,0.25)]',
  };
}

// Reuse the GPS forecast only while the new position is near the saved request.
export const GPS_WEATHER_DISTANCE_KM = 5;

export function gpsDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371; 
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
            Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

export function uvColor(index: number) {
  if (index < 3) return '#34d399'; 
  if (index < 6) return '#fbbf24'; 
  if (index < 8) return '#f97316'; 
  if (index < 11) return '#ef4444'; 
  return '#8b5cf6'; 
}

export function uvDescription(index: number) {
  if (index < 3) return 'Niski';
  if (index < 6) return 'Umiarkowany';
  if (index < 8) return 'Wysoki';
  if (index < 11) return 'Bardzo wysoki';
  return 'Ekstremalny';
}

export function getDaySummary(hourlyData: HourlyData, currentIdx: number) {
  if (!hourlyData || currentIdx < 0 || currentIdx >= hourlyData.time.length) return '';
  
  const endOfDayIdx = currentIdx + (24 - (currentIdx % 24));
  const remainingHours = hourlyData.weathercode.slice(currentIdx, endOfDayIdx);
  
  const rainHours = remainingHours.filter(code => [61,63,65,66,67,80,81,82].includes(code)).length;
  const snowHours = remainingHours.filter(code => [71,73,75,77,85,86].includes(code)).length;
  
  if (rainHours > 3) return 'Spodziewaj się opadów deszczu przez większość dnia.';
  if (rainHours > 0) return 'Możliwe przelotne opady deszczu.';
  if (snowHours > 0) return 'Możliwe opady śniegu.';
  
  const cloudyHours = remainingHours.filter(code => [3,45,48].includes(code)).length;
  if (cloudyHours > remainingHours.length / 2) return 'Przewaga chmur do końca dnia.';
  
  return 'Dobra pogoda do końca dnia.';
}

export function getWeatherStoryline(hourlyData: HourlyData, currentIdx: number): string {
  if (!hourlyData || currentIdx < 0 || currentIdx >= hourlyData.time.length) return 'Dobre warunki pogodowe';
  return getDaySummary(hourlyData, currentIdx) || 'Stabilna pogoda w ciągu najbliższych godzin';
}

export function getSunArcProgress(sunriseIso?: string, sunsetIso?: string, utcOffsetSeconds = 0, now = Date.now()) {
  if (!sunriseIso || !sunsetIso) {
    return { progress: 0.5, isDay: true, countdown: 'Dzień', daylightStr: '--', solarPhase: 'Dzień' };
  }
  const offsetMs = utcOffsetSeconds * 1000;
  const rise = forecastWallTime(sunriseIso) - offsetMs;
  const set = forecastWallTime(sunsetIso) - offsetMs;
  const isDay = now >= rise && now <= set;
  let progress = 0;
  let countdown = '';

  const daylightMs = Math.max(0, set - rise);
  const dHours = Math.floor(daylightMs / (1000 * 60 * 60));
  const dMins = Math.floor((daylightMs % (1000 * 60 * 60)) / (1000 * 60));
  const daylightStr = `${dHours}h ${dMins < 10 ? '0' : ''}${dMins}m`;

  let solarPhase = isDay ? 'Dzień' : 'Noc';
  const goldenMargin = 45 * 60 * 1000;

  if (Math.abs(now - rise) <= goldenMargin) {
    solarPhase = now < rise ? 'Świt' : 'Złota godzina';
  } else if (Math.abs(now - set) <= goldenMargin) {
    solarPhase = now < set ? 'Złota godzina' : 'Zmierzch';
  }

  if (isDay) {
    progress = Math.max(0, Math.min(1, (now - rise) / Math.max(1, set - rise)));
    const diffMs = set - now;
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    countdown = `Zachód za ${hours}h ${mins}m`;
  } else if (now < rise) {
    progress = 0;
    const diffMs = rise - now;
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    countdown = `Wschód za ${hours}h ${mins}m`;
  } else {
    progress = 1;
    countdown = 'Noc';
  }
  return { progress, isDay, countdown, daylightStr, solarPhase };
}

export function getMoonPhase() {
  const date = new Date();
  let year = date.getFullYear();
  let month = date.getMonth() + 1;
  const day = date.getDate();
  if (month < 3) {
    year--;
    month += 12;
  }
  const c = 365.25 * year;
  const e = 30.6 * month;
  const jd = c + e + day - 694039.09;
  let phase = (jd / 29.53058867) % 1;
  if (phase < 0) phase += 1;
  
  const illumination = Math.round((1 - Math.cos(phase * 2 * Math.PI)) / 2 * 100);
  
  if (phase < 0.03 || phase > 0.97) return { name: 'Nów', icon: '🌑', phase, illumination };
  if (phase < 0.22) return { name: 'Przybywający sierp', icon: '🌒', phase, illumination };
  if (phase < 0.28) return { name: 'Pierwsza kwadra', icon: '🌓', phase, illumination };
  if (phase < 0.47) return { name: 'Przybywający garb', icon: '🌔', phase, illumination };
  if (phase < 0.53) return { name: 'Pełnia', icon: '🌕', phase, illumination };
  if (phase < 0.72) return { name: 'Ubywający garb', icon: '🌖', phase, illumination };
  if (phase < 0.78) return { name: 'Ostatnia kwadra', icon: '🌗', phase, illumination };
  return { name: 'Ubywający sierp', icon: '🌘', phase, illumination };
}

export function formatPrecipitationProbability(probability: number | null | undefined) {
  return probability == null ? '—' : `${Math.round(probability)}%`;
}

export function formatAirQualityValue(value: number | null | undefined, unit?: string) {
  if (value == null) return '—';
  return unit ? `${Math.round(value)} ${unit}` : String(Math.round(value));
}

export function getAqiStatus(aqi: number | null) {
  if (aqi === null) return { label: 'Brak danych', color: '#a1a1aa', bgColor: 'bg-zinc-500/10', desc: 'Brak aktualnego indeksu AQI.', advice: 'Brak aktualnych danych o jakości powietrza.' };
  if (aqi <= 20) return { label: 'Bardzo dobra', color: '#10b981', bgColor: 'bg-emerald-500/10', desc: 'Jakość powietrza jest idealna.', advice: 'Świetny czas na aktywność na świeżym powietrzu.' };
  if (aqi <= 40) return { label: 'Dobra', color: '#34d399', bgColor: 'bg-emerald-500/10', desc: 'Jakość powietrza jest zadowalająca.', advice: 'Dobre warunki do przebywania na zewnątrz.' };
  if (aqi <= 60) return { label: 'Umiarkowana', color: '#fbbf24', bgColor: 'bg-amber-500/10', desc: 'Akceptowalna jakość powietrza.', advice: 'Wrażliwe osoby powinny ograniczyć dłuższy wysiłek.' };
  if (aqi <= 80) return { label: 'Dostateczna', color: '#f97316', bgColor: 'bg-orange-500/10', desc: 'Wrażliwe osoby mogą odczuwać objawy.', advice: 'Zalecane ograniczenie dłuższego przebywania na zewnątrz.' };
  if (aqi <= 100) return { label: 'Zła', color: '#ef4444', bgColor: 'bg-red-500/10', desc: 'Zalecane ograniczenie aktywności.', advice: 'Ogranicz przebywanie na zewnątrz do minimum.' };
  return { label: 'Bardzo zła', color: '#8b5cf6', bgColor: 'bg-purple-500/10', desc: 'Poważne zanieczyszczenie powietrza.', advice: 'Pozostań w pomieszczeniu i zamknij okna.' };
}

export function getBeaufortInfo(speedKmh: number) {
  const kmh = Math.max(0, speedKmh || 0);
  if (kmh < 1) return { bft: 0, label: 'Cisza', percent: 2, desc: 'Dym unosi się pionowo.' };
  if (kmh <= 5) return { bft: 1, label: 'Powiew', percent: 8, desc: 'Ruch powietrza ledwo wyczuwalny.' };
  if (kmh <= 11) return { bft: 2, label: 'Słaby wiatr', percent: 16, desc: 'Liście szeleszczą, wiatr czuć na twarzy.' };
  if (kmh <= 19) return { bft: 3, label: 'Łagodny wiatr', percent: 25, desc: 'Liście i małe gałązki w ciągłym ruchu.' };
  if (kmh <= 28) return { bft: 4, label: 'Umiarkowany', percent: 34, desc: 'Podnosi kurz i kawałki papieru.' };
  if (kmh <= 38) return { bft: 5, label: 'Dość silny', percent: 45, desc: 'Małe drzewa kołyszą się.' };
  if (kmh <= 49) return { bft: 6, label: 'Silny wiatr', percent: 55, desc: 'Grube gałęzie w ruchu, trudność z parasolem.' };
  if (kmh <= 61) return { bft: 7, label: 'Bardzo silny', percent: 68, desc: 'Całe drzewa w ruchu, opór przy chodzeniu.' };
  if (kmh <= 74) return { bft: 8, label: 'Wichura', percent: 80, desc: 'Łamie gałęzie, utrudniony chód pod wiatr.' };
  if (kmh <= 88) return { bft: 9, label: 'Silna wichura', percent: 90, desc: 'Drobne uszkodzenia budynków, dachówki.' };
  return { bft: 10, label: 'Sztorm', percent: 100, desc: 'Wyrywa drzewa z korzeniami, znaczne szkody.' };
}

export function getVisibilityInfo(m: number | null | undefined) {
  if (m == null) return { km: '—', label: 'Brak danych', color: 'text-zinc-400', advice: 'Brak danych o widoczności.' };
  const km = (m / 1000).toFixed(1);
  if (m >= 10000) return { km: '10+', label: 'Doskonała', color: 'text-emerald-400', advice: 'Idealna widoczność na drodze i w podróży.' };
  if (m >= 5000) return { km, label: 'Dobra', color: 'text-teal-300', advice: 'Warunki w pełni bezpieczne.' };
  if (m >= 2000) return { km, label: 'Umiarkowana', color: 'text-amber-300', advice: 'Lekkie zamglenie w oddali.' };
  if (m >= 1000) return { km, label: 'Słaba (Zamglenie)', color: 'text-orange-400', advice: 'Zachowaj ostrożność podczas jazdy.' };
  return { km, label: 'Gęsta mgła', color: 'text-rose-400', advice: 'Bardzo niebezpieczne warunki na drodze!' };
}

export function getCloudCoverInfo(percent?: number) {
  const val = Math.min(100, Math.max(0, percent ?? 0));
  if (val < 15) return { percent: val, label: 'Bezchmurnie', desc: 'Czyste niebo z pełnym nasłonecznieniem.' };
  if (val < 40) return { percent: val, label: 'Małe zachmurzenie', desc: 'Pojedyncze obłoki, dużo słońca.' };
  if (val < 70) return { percent: val, label: 'Częściowe zachm.', desc: 'Słońce na przemian z chmurami.' };
  if (val < 90) return { percent: val, label: 'Duże zachmurzenie', desc: 'Niebo w większości przesłonięte chmurami.' };
  return { percent: val, label: 'Całkowite zachm.', desc: 'Jednolita, gęsta pokrywa chmur.' };
}

export function cn(...classes: (string | undefined | null | false)[]) {
  return classes.filter(Boolean).join(' ');
}

export function getCityDisplayName(city: City): string {
  if (city.isGps && city.subtitle) {
    if (city.subtitle === 'Brak uprawnień GPS') return 'Poznań (GPS niedostępny)';
    return city.subtitle.includes(',') ? city.subtitle.split(',')[0].trim() : city.subtitle;
  }
  return city.name;
}

export function getLocationSourceLabel(source: City['locationSource']) {
  if (source === 'gps') return 'Pozycja GPS';
  if (source === 'last') return 'Ostatnia pozycja';
  if (source === 'default') return 'Lokalizacja domyślna';
  return '';
}

export function getScrollableParent(element: HTMLElement | null): HTMLElement | null {
  if (typeof window === 'undefined') return null;
  let el = element?.parentElement ?? null;
  while (el && el !== document.body && el !== document.documentElement) {
    const style = window.getComputedStyle(el);
    const canScrollY = style.overflowY === 'auto' || style.overflowY === 'scroll';
    if (canScrollY && el.scrollHeight > el.clientHeight) {
      return el;
    }
    el = el.parentElement;
  }
  return null;
}

export function scrollElementBy(element: HTMLElement | null, deltaY: number) {
  if (typeof window === 'undefined' || deltaY === 0) return;
  const scrollParent = getScrollableParent(element);
  if (!scrollParent) {
    window.scrollBy({ top: deltaY, behavior: 'smooth' });
    return;
  }

  const start = scrollParent.scrollTop;
  const maxScroll = Math.max(0, scrollParent.scrollHeight - scrollParent.clientHeight);
  const target = Math.max(0, Math.min(maxScroll, start + deltaY));
  if (Math.abs(target - start) < 1) return;

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    scrollParent.scrollTop = target;
    return;
  }

  const duration = 260;
  const startTime = performance.now();
  const animate = (now: number) => {
    const progress = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    scrollParent.scrollTop = start + (target - start) * eased;
    if (progress < 1) {
      window.requestAnimationFrame(animate);
    }
  };
  window.requestAnimationFrame(animate);
}

export function scrollElementIntoViewAboveToolbar(
  element: HTMLElement | null,
  { topMargin = 65, bottomMargin = 95, padding = 20 }: { topMargin?: number; bottomMargin?: number; padding?: number } = {}
) {
  if (!element || typeof window === 'undefined') return;
  const scrollParent = getScrollableParent(element);
  const rect = element.getBoundingClientRect();
  const containerRect = scrollParent?.getBoundingClientRect();
  const containerTop = containerRect ? containerRect.top : 0;
  const containerBottom = containerRect ? containerRect.bottom : window.innerHeight;
  const visibleBottom = Math.min(window.innerHeight, containerBottom) - bottomMargin;
  const visibleTop = Math.max(0, containerTop) + topMargin;

  let delta = 0;
  if (rect.bottom > visibleBottom) {
    delta = rect.bottom - visibleBottom + padding;
  } else if (rect.top < visibleTop) {
    delta = rect.top - visibleTop - 10;
  }

  if (delta !== 0) {
    scrollElementBy(element, delta);
  }
}
