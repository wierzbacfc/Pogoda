import { HourlyData, AirQualityData } from './types';

export type CommuteVerdict = 'yes' | 'warning' | 'no';

export interface CommuteHours {
  departure: string;
  return: string;
}

export const DEFAULT_COMMUTE_HOURS: CommuteHours = { departure: '06:00', return: '14:00' };
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const COMMUTE_FORECAST_HOURS = 4;

export function isCommuteTime(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function toWholeHour(value: unknown, fallback: string): string {
  if (!isCommuteTime(value)) return fallback;
  return `${value.slice(0, 2)}:00`;
}

export function normalizeCommuteHours(hours: Partial<CommuteHours> | null | undefined): CommuteHours {
  return {
    departure: toWholeHour(hours?.departure, DEFAULT_COMMUTE_HOURS.departure),
    return: toWholeHour(hours?.return, DEFAULT_COMMUTE_HOURS.return),
  };
}

export interface CommuteHourDetail {
  index: number;
  timeStr: string; // np. "06:00", "07:00"
  dateStr: string; // np. "2026-09-26"
  hourNum: number; // np. 6, 7, 8, 9
  temp: number;
  feelsLike: number;
  precipitation: number; // mm
  precipProb: number | null; // %
  weatherCode: number;
  windSpeed: number; // km/h
  windGusts: number; // km/h
  isDay: boolean;
  score: number; // 0 - 100
  isRain: boolean;
}

export type CommuteWindowType = 'morning' | 'afternoon';

export interface CommuteWindow {
  type: CommuteWindowType;
  title: string; // "Dojazd do pracy" lub "Powrót z pracy"
  timeRange: string; // "06:00 – 09:00" lub "14:00 – 17:00"
  dateStr: string;
  hours: CommuteHourDetail[];

  // Agregaty
  totalPrecip: number;
  maxPrecipProb: number | null;
  maxRainHour: number;
  tempMin: number;
  tempMax: number;
  feelsMin: number;
  feelsMax: number;
  maxGusts: number;
  avgWind: number;

  // Ocena okna
  canRide: CommuteVerdict;
  verdictLabel: string;
  verdictDesc: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  dotColor: string;
}

export interface CommuteAnalysis {
  contextMode: 'today_both' | 'today_return' | 'tomorrow_both';
  contextTitle: string; // "Dojazdy dziś", "Powrót z pracy", "Dojazd jutro"
  targetDateStr: string; // "2026-09-26"
  targetDateFormatted: string; // np. "Jutro (26 września)"

  windows: CommuteWindow[]; // 1 lub 2 okna
  immediateHours: CommuteHourDetail[]; // 4 najbliższe godziny od teraz

  // Całościowa ocena
  canRideOverall: CommuteVerdict;
  overallScore: number;
  overallVerdict: string; // "Można jechać", "Ryzyko opadów", "Odradzamy rower"
  compactSchedule: string; // np. "14:00–17:00" lub "06–09, 14–17"
  compactReason: string; // np. "Można jechać" lub "Chłód (-5°C)"
  overallSummary: string; // krótki opis inline do kafelka
  detailedAdvice: string; // szczegółowy opis w dymku

  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
}

function formatCommuteDate(isoDate: string, prefix: string): string {
  try {
    const d = new Date(isoDate + 'T12:00:00Z');
    const months = [
      'stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca',
      'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'
    ];
    const dayNum = d.getUTCDate();
    const monthName = months[d.getUTCMonth()];
    return `${prefix}, ${dayNum} ${monthName}`;
  } catch {
    return prefix;
  }
}

function findHourIndex(hourlyData: HourlyData, dateStr: string, hour: number): number {
  const hourPadded = hour < 10 ? `0${hour}` : `${hour}`;
  const prefix = `${dateStr}T${hourPadded}`;
  const idx = hourlyData.time.findIndex((t) => t.startsWith(prefix));
  return idx;
}

function findHourlyAqi(rawTime: string, airQuality?: AirQualityData, fallbackCurrent = false): number | null | undefined {
  if (rawTime && airQuality?.hourly?.time?.length) {
    const idx = airQuality.hourly.time.indexOf(rawTime);
    if (idx !== -1) return airQuality.hourly.european_aqi?.[idx];
  }
  return fallbackCurrent ? airQuality?.european_aqi : undefined;
}

function calculateHourDetail(
  hourlyData: HourlyData,
  idx: number,
  fallbackHour: number,
  fallbackDateStr: string,
  airQuality?: AirQualityData,
  useCurrentAqiFallback = false
): CommuteHourDetail {
  const rawTime = hourlyData.time[idx] || '';
  const timeStr = rawTime.length >= 16 ? rawTime.slice(11, 16) : `${fallbackHour < 10 ? '0' : ''}${fallbackHour}:00`;
  const dateStr = rawTime.length >= 10 ? rawTime.slice(0, 10) : fallbackDateStr;

  const temp = Math.round(hourlyData.temperature_2m[idx] ?? 15);
  const feelsLike = Math.round(hourlyData.apparent_temperature[idx] ?? temp);
  const precipitation = Number((hourlyData.precipitation[idx] ?? 0).toFixed(1));
  const precipProb = hourlyData.precipitation_probability?.[idx] ?? null;
  const weatherCode = hourlyData.weathercode[idx] ?? 0;
  const windSpeed = Math.round(hourlyData.windspeed_10m[idx] ?? 0);
  const windGusts = Math.round(hourlyData.windgusts_10m?.[idx] ?? windSpeed * 1.35);
  const isDay = (hourlyData.is_day?.[idx] ?? 1) === 1;
  const aqi = findHourlyAqi(rawTime, airQuality, useCurrentAqiFallback);

  let score = 100;
  let isRain = false;

  // 1. Deszcz i zjawiska niebezpieczne
  if (weatherCode >= 95) {
    score = 0;
    isRain = true;
  } else if ([56, 57, 66, 67, 71, 73, 75, 77, 85, 86].includes(weatherCode)) {
    score = Math.min(score, 10);
    isRain = true;
  } else if (precipitation >= 1.5 || [65, 82].includes(weatherCode)) {
    score = Math.min(score, 10);
    isRain = true;
  } else if (precipitation >= 0.5 || [63, 81].includes(weatherCode)) {
    score = Math.min(score, 30);
    isRain = true;
  } else if (precipitation > 0.1 || [51, 53, 55, 61, 80].includes(weatherCode)) {
    score = Math.min(score, 50);
    isRain = true;
  } else if (precipProb !== null && precipProb >= 65) {
    score -= 25;
  } else if (precipProb !== null && precipProb >= 35) {
    score -= 10;
  }

  // 2. Wiatr
  if (windGusts >= 55 || windSpeed >= 38) {
    score = Math.min(score, 15);
  } else if (windGusts >= 42 || windSpeed >= 28) {
    score -= 25;
  } else if (windSpeed >= 18) {
    score -= 10;
  }

  // 3. Temperatura
  if (feelsLike < 0) {
    score = Math.min(score, 20);
  } else if (feelsLike <= 5) {
    score -= 20;
  } else if (feelsLike <= 10) {
    score -= 10;
  } else if (feelsLike > 32) {
    score -= 25;
  }

  // 4. Jakość powietrza
  if (aqi != null && aqi > 75) {
    score = Math.min(score, 30);
  } else if (aqi != null && aqi > 50) {
    score -= 12;
  }

  score = Math.max(0, Math.min(100, score));

  return {
    index: idx,
    timeStr,
    dateStr,
    hourNum: fallbackHour,
    temp,
    feelsLike,
    precipitation,
    precipProb,
    weatherCode,
    windSpeed,
    windGusts,
    isDay,
    score,
    isRain,
  };
}

function calculateCommuteWindow(
  hourlyData: HourlyData,
  startTime: number,
  type: CommuteWindowType,
  airQuality?: AirQualityData
): CommuteWindow {
  const title = type === 'morning' ? 'Dojazd do pracy' : 'Powrót z pracy';
  const start = new Date(startTime).toISOString();
  const end = new Date(startTime + (COMMUTE_FORECAST_HOURS - 1) * HOUR_MS).toISOString();
  const dateStr = start.slice(0, 10);
  const timeRange = `${start.slice(11, 16)} – ${end.slice(11, 16)}${end.slice(0, 10) === dateStr ? '' : ' (+1 dzień)'}`;

  const hourDetails: CommuteHourDetail[] = [];

  for (let offset = 0; offset < COMMUTE_FORECAST_HOURS; offset++) {
    const slot = new Date(startTime + offset * HOUR_MS);
    const slotDate = slot.toISOString().slice(0, 10);
    const hour = slot.getUTCHours();
    const idx = findHourIndex(hourlyData, slotDate, hour);
    if (idx >= 0) hourDetails.push(calculateHourDetail(hourlyData, idx, hour, slotDate, airQuality));
  }

  // Obliczenie agregatów
  const totalPrecip = Number(hourDetails.reduce((sum, h) => sum + h.precipitation, 0).toFixed(1));
  const knownProbabilities = hourDetails.flatMap(h => h.precipProb === null ? [] : [h.precipProb]);
  const maxPrecipProb = knownProbabilities.length ? Math.max(...knownProbabilities) : null;
  const elevatedRainChance = maxPrecipProb !== null && maxPrecipProb >= 40;
  const missingHours = hourDetails.length < COMMUTE_FORECAST_HOURS;
  const missingRainChance = knownProbabilities.length < hourDetails.length;
  const maxRainHour = Math.max(0, ...hourDetails.map(h => h.precipitation));
  const tempMin = hourDetails.length ? Math.min(...hourDetails.map(h => h.temp)) : 0;
  const tempMax = hourDetails.length ? Math.max(...hourDetails.map(h => h.temp)) : 0;
  const feelsMin = hourDetails.length ? Math.min(...hourDetails.map(h => h.feelsLike)) : 0;
  const feelsMax = hourDetails.length ? Math.max(...hourDetails.map(h => h.feelsLike)) : 0;
  const maxGusts = Math.max(0, ...hourDetails.map(h => h.windGusts));
  const avgWind = hourDetails.length ? Math.round(hourDetails.reduce((sum, h) => sum + h.windSpeed, 0) / hourDetails.length) : 0;
  const anyStorm = hourDetails.some((h) => h.weatherCode >= 95);
  const anySnow = hourDetails.some((h) => [56, 57, 66, 67, 71, 73, 75, 77, 85, 86].includes(h.weatherCode));

  let canRide: CommuteVerdict = 'yes';
  let verdictLabel = 'Sucho i stabilnie';
  let verdictDesc = 'Brak opadów deszczu, umiarkowany wiatr – idealne warunki na trasie.';
  let badgeBg = 'bg-emerald-500/20';
  let badgeBorder = 'border-emerald-400/40';
  let badgeText = 'text-emerald-300';
  let dotColor = 'bg-emerald-400';

  // Weryfikacja przeszkód – priorytet: OPADY i BEZPIECZEŃSTWO
  if (totalPrecip >= 1.5 || maxRainHour >= 1.0 || anyStorm || anySnow || maxGusts >= 55) {
    canRide = 'no';
    badgeBg = 'bg-rose-500/20';
    badgeBorder = 'border-rose-400/40';
    badgeText = 'text-rose-300';
    dotColor = 'bg-rose-400';

    if (anyStorm) {
      verdictLabel = 'Burza z piorunami';
      verdictDesc = 'Zagrożenie wyładowaniami atmosferycznymi – odradzamy rower!';
    } else if (totalPrecip >= 1.5 || maxRainHour >= 1.0) {
      verdictLabel = `Ulewa (${totalPrecip.toFixed(1)} mm)`;
      verdictDesc = `Prognozowany intensywny deszcz (${totalPrecip.toFixed(1)} mm) – mocno zmokniesz.`;
    } else if (maxGusts >= 55) {
      verdictLabel = `Wichura (${maxGusts} km/h)`;
      verdictDesc = `Niebezpieczne porywy wiatru utrudniające panowanie nad rowerem.`;
    } else {
      verdictLabel = 'Śnieg / oblodzenie';
      verdictDesc = 'Śliska nawierzchnia – wysokie ryzyko upadku.';
    }
  } else if (totalPrecip > 0.1 || elevatedRainChance || maxGusts >= 38 || feelsMin < 2 || missingRainChance || missingHours) {
    canRide = 'warning';
    badgeBg = 'bg-amber-500/20';
    badgeBorder = 'border-amber-400/40';
    badgeText = 'text-amber-300';
    dotColor = 'bg-amber-400';

    if (!hourDetails.length) {
      verdictLabel = 'Brak prognozy';
      verdictDesc = 'Brak danych dla wybranej godziny.';
    } else if (totalPrecip > 0.1) {
      verdictLabel = `Deszcz (${totalPrecip.toFixed(1)} mm)`;
      verdictDesc = `Możliwe opady deszczu (${totalPrecip.toFixed(1)} mm) – przygotuj błotniki i pelerynę.`;
    } else if (elevatedRainChance) {
      verdictLabel = `Ryzyko opadów (${maxPrecipProb}%)`;
      verdictDesc = `Podwyższone ryzyko deszczu (${maxPrecipProb}%) – miej przy sobie kurtkę.`;
    } else if (maxGusts >= 38) {
      verdictLabel = `Porywy wiatru (${maxGusts} km/h)`;
      verdictDesc = `Odczuwalny opór wiatru na otwartych przestrzeniach.`;
    } else if (feelsMin < 2) {
      verdictLabel = `Chłód (${feelsMin}°C)`;
      verdictDesc = `Niska temperatura odczuwalna – załóż cieplejsze rękawiczki.`;
    } else {
      verdictLabel = 'Niepełna prognoza';
      verdictDesc = missingHours ? 'Brakuje prognozy dla części godzin.' : 'Brak danych o szansie opadów dla części trasy.';
    }
  }

  return {
    type,
    title,
    timeRange,
    dateStr,
    hours: hourDetails,
    totalPrecip,
    maxPrecipProb,
    maxRainHour,
    tempMin,
    tempMax,
    feelsMin,
    feelsMax,
    maxGusts,
    avgWind,
    canRide,
    verdictLabel,
    verdictDesc,
    badgeBg,
    badgeBorder,
    badgeText,
    dotColor,
  };
}

export function getCommuteAnalysis(
  hourlyData: HourlyData,
  currentIdx: number,
  airQuality?: AirQualityData,
  hours: CommuteHours = DEFAULT_COMMUTE_HOURS,
): CommuteAnalysis {
  const currentTimeStr = hourlyData.time[currentIdx] || '';
  const currentDateStr = currentTimeStr ? currentTimeStr.split('T')[0] : new Date().toISOString().split('T')[0];
  let simulatedHour: number | null = null;
  if (typeof window !== 'undefined') {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const qHour = urlParams.get('commuteHour');
      if (qHour !== null) {
        simulatedHour = parseInt(qHour, 10);
      }
    } catch {}
  }

  const currentHour = simulatedHour !== null && simulatedHour >= 0 && simulatedHour < 24
    ? simulatedHour
    : (currentTimeStr ? parseInt(currentTimeStr.split('T')[1]?.slice(0, 2) || '12', 10) : new Date().getHours());

  // Forecast timestamps are local to the chosen city. Use UTC here only for calendar arithmetic.
  const dayStart = Date.parse(`${currentDateStr}T00:00:00Z`);
  const currentSlot = dayStart + currentHour * HOUR_MS;
  const schedule = normalizeCommuteHours(hours);
  let slots: { type: CommuteWindowType; start: number }[] = [];
  for (const day of [-1, 0, 1]) {
    const date = new Date(dayStart + day * DAY_MS).toISOString().slice(0, 10);
    const departure = Date.parse(`${date}T${schedule.departure}:00Z`);
    const returnTime = Date.parse(`${date}T${schedule.return}:00Z`);
    const planned: typeof slots = [
      { type: 'morning', start: departure },
      { type: 'afternoon', start: returnTime < departure ? returnTime + DAY_MS : returnTime },
    ];
    slots = planned.filter(({ start }) => currentSlot < (Math.floor(start / HOUR_MS) + COMMUTE_FORECAST_HOURS) * HOUR_MS);
    if (slots.length) break;
  }

  const windows = slots.map(({ start, type }) => calculateCommuteWindow(hourlyData, start, type, airQuality));
  const targetDateStr = windows[0]?.dateStr ?? currentDateStr;
  const isTomorrow = targetDateStr > currentDateStr;
  const isOvernight = targetDateStr < currentDateStr;
  const returnOnly = windows.length === 1 && windows[0].type === 'afternoon';
  const contextMode = isTomorrow ? 'tomorrow_both' : returnOnly ? 'today_return' : 'today_both';
  const contextTitle = returnOnly ? 'Powrót z pracy' : isTomorrow ? 'Dojazd jutro' : isOvernight ? 'Dojazdy nocne' : 'Dojazdy dziś';
  const targetDateFormatted = formatCommuteDate(targetDateStr, isTomorrow ? 'Jutro' : isOvernight ? 'Wczoraj' : 'Dziś');

  // Całościowy werdykt (agregacja okien)
  const hasNo = windows.some((w) => w.canRide === 'no');
  const warningWindows = windows.filter(w => w.canRide === 'warning');

  let canRideOverall: CommuteVerdict = 'yes';
  let overallVerdict = 'Można jechać';
  let badgeBg = 'bg-emerald-500/20';
  let badgeBorder = 'border-emerald-400/40';
  let badgeText = 'text-emerald-300';

  if (hasNo) {
    canRideOverall = 'no';
    overallVerdict = 'Odradzamy rower';
    badgeBg = 'bg-rose-500/20';
    badgeBorder = 'border-rose-400/40';
    badgeText = 'text-rose-300';
  } else if (warningWindows.length) {
    canRideOverall = 'warning';
    overallVerdict = 'Możliwe utrudnienia';
    badgeBg = 'bg-amber-500/20';
    badgeBorder = 'border-amber-400/40';
    badgeText = 'text-amber-300';
  }

  // Krótkie podsumowanie inline do kafelka
  let overallSummary = '';
  if (!windows.length || windows.some(window => !window.hours.length)) {
    overallSummary = 'Brak prognozy dla części dojazdów';
  } else if (windows.length === 1) {
    const w = windows[0];
    overallSummary = `${w.timeRange}: ${w.tempMin}–${w.tempMax}° • ${w.totalPrecip > 0 ? w.totalPrecip.toFixed(1) + ' mm' : 'sucho'}`;
  } else {
    const m = windows[0];
    const a = windows[1];
    overallSummary = `Wyjazd: ${m.totalPrecip > 0 ? m.totalPrecip.toFixed(1) + 'mm' : '0mm'} (${m.tempMin}–${m.tempMax}°) • Powrót: ${a.totalPrecip > 0 ? a.totalPrecip.toFixed(1) + 'mm' : '0mm'} (${a.tempMin}–${a.tempMax}°)`;
  }

  // Szczegółowy opis werdyktu do rozwiniętego dymka
  let detailedAdvice = '';
  if (canRideOverall === 'yes') {
    detailedAdvice = 'W prognozowanych oknach dojazdowych panują doskonałe, bezdeszczowe warunki. Sucha nawierzchnia i umiarkowany wiatr sprzyjają komfortowej jeździe rowerem.';
  } else if (canRideOverall === 'warning') {
    detailedAdvice = warningWindows.map(w => `${w.title}: ${w.verdictDesc}`).join(' ');
  } else {
    detailedAdvice = 'W kluczowych godzinach dojazdu prognozowane są intensywne opady lub niebezpieczne warunki. Ze względu na komfort i bezpieczeństwo zalecamy wybór innego transportu.';
  }

  // 4 najbliższe godziny od teraz (bieżące warunki + kolejne 3h)
  const immediateHours: CommuteHourDetail[] = [];
  for (let i = 0; i < 4; i++) {
    const idx = currentIdx + i;
    if (idx < hourlyData.time.length) {
      const rawTime = hourlyData.time[idx] || '';
      const hourNum = rawTime.length >= 13 ? parseInt(rawTime.slice(11, 13), 10) : (currentHour + i) % 24;
      const dStr = rawTime.length >= 10 ? rawTime.slice(0, 10) : currentDateStr;
      const detail = calculateHourDetail(hourlyData, idx, hourNum, dStr, airQuality, i === 0);
      if (i === 0) {
        detail.timeStr = 'Teraz';
      }
      immediateHours.push(detail);
    }
  }

  // Całościowy score
  const avgScore = Math.round(
    windows.reduce((sum, w) => sum + w.hours.reduce((hSum, h) => hSum + h.score, 0), 0) /
      Math.max(1, windows.reduce((count, window) => count + window.hours.length, 0))
  );

  // Zwięzły podpis godzin oraz konkretny powód dla zwiniętego paska Rower
  const formatCompactSpan = (win: CommuteWindow) => {
    const clean = win.timeRange.replace(' (+1 dzień)', '');
    const [from, to] = clean.split(' – ');
    return `${from.slice(0, 2)}–${to.slice(0, 2)}`;
  };
  const compactSchedule = windows.length === 1
    ? windows[0].timeRange.replace(' (+1 dzień)', '').replace(' – ', '–')
    : windows.length >= 2
    ? `${isTomorrow ? 'Jutro ' : ''}${formatCompactSpan(windows[0])}, ${formatCompactSpan(windows[1])}`
    : schedule.departure;
  const primaryIssueWindow = windows.find(w => w.canRide === 'no') ?? warningWindows[0];
  const compactReason = canRideOverall === 'yes'
    ? 'Można jechać'
    : (primaryIssueWindow?.verdictLabel || overallVerdict);

  return {
    contextMode,
    contextTitle,
    targetDateStr,
    targetDateFormatted,
    windows,
    immediateHours,
    canRideOverall,
    overallScore: avgScore,
    overallVerdict,
    compactSchedule,
    compactReason,
    overallSummary,
    detailedAdvice,
    badgeBg,
    badgeBorder,
    badgeText,
  };
}

// Kompatybilność wsteczna dla getCyclingAnalysis (jeśli gdzieś byłby odwołany)
export const getCyclingAnalysis = getCommuteAnalysis;
