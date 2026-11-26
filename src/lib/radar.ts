export interface RadarFrame {
  time: number;
  path: string;
}

export interface RadarTimeline {
  host: string;
  frames: RadarFrame[];
}

const FRAME_PATH = /^\/v2\/radar\/[a-zA-Z0-9_-]+$/;
const RADAR_HOST = 'https://tilecache.rainviewer.com';
const RADAR_TIMELINE_URL = 'https://api.rainviewer.com/public/weather-maps.json';
const FORECAST_MAP_HOST = 'https://weathermaps.weatherapi.com';
const HOUR_SECONDS = 3600;

export const RADAR_COVERAGE_URL = `${RADAR_HOST}/v2/coverage/0/256/{z}/{x}/{y}/0/0_0.png`;

export function forecastMapTimes(now = Date.now()) {
  const currentHour = Math.floor(now / 1000 / HOUR_SECONDS) * HOUR_SECONDS;
  return Array.from({ length: 12 }, (_, index) => currentHour + (index + 1) * HOUR_SECONDS);
}

export function forecastTileUrl(time: number, revision: number) {
  const hour = new Date(time * 1000).toISOString().slice(0, 13).replace(/[-T]/g, '');
  return `${FORECAST_MAP_HOST}/precip/tiles/${hour}/{z}/{x}/{y}.png?v=${revision}`;
}

export function radarTileUrl(host: string, frame: RadarFrame) {
  return `${host}${frame.path}/256/{z}/{x}/{y}/2/1_1.png`;
}

function isRadarFrame(frame: unknown): frame is RadarFrame {
  if (!frame || typeof frame !== 'object' || !('time' in frame) || !('path' in frame)) return false;
  return typeof frame.time === 'number' && Number.isInteger(frame.time) && frame.time > 0 && frame.time < 8.64e12
    && typeof frame.path === 'string' && FRAME_PATH.test(frame.path);
}

export async function fetchRadarTimeline(signal: AbortSignal): Promise<RadarTimeline> {
  const response = await fetch(RADAR_TIMELINE_URL, { signal });
  if (!response.ok) throw new Error('Radar opadów jest chwilowo niedostępny.');

  const data = await response.json();
  const past = data?.radar?.past;
  if (data?.host !== RADAR_HOST || !Array.isArray(past)) {
    throw new Error('Brak dostępnych obrazów radarowych.');
  }

  const frames = [...new Map(past.filter(isRadarFrame).map(frame => [frame.time, frame])).values()]
    .sort((left, right) => left.time - right.time);
  if (!frames.length) throw new Error('Brak dostępnych obrazów radarowych.');

  return { host: data.host, frames };
}
