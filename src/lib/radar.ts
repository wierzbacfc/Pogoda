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
export const CLOUD_MAP_URL = 'https://geo.weather.gc.ca/geomet';
export const CLOUD_LAYER = 'GDPS_15km_TotalCloudCover';

export interface CloudTimeline {
  times: number[];
  referenceTime: string;
}

// Cloud forecasts are hourly. Never substitute a future or unrelated frame
// for a radar observation, or silently show the server's default time.
export function cloudTimeForFrame(times: number[], time?: number) {
  if (time === undefined) return undefined;
  return times.find(candidate => candidate <= time && time - candidate < HOUR_SECONDS);
}

export function cloudMapUrl(time: number, referenceTime: string) {
  const params = new URLSearchParams({ TIME: new Date(time * 1000).toISOString().replace('.000Z', 'Z'), DIM_REFERENCE_TIME: referenceTime });
  return `${CLOUD_MAP_URL}?${params}`;
}

export async function fetchCloudTimeline(signal: AbortSignal): Promise<CloudTimeline> {
  const response = await fetch(`${CLOUD_MAP_URL}?service=WMS&version=1.3.0&request=GetCapabilities&layer=${CLOUD_LAYER}`, { signal });
  if (!response.ok) throw new Error('Zachmurzenie jest chwilowo niedostępne.');
  const document = new DOMParser().parseFromString(await response.text(), 'application/xml');
  const layer = Array.from(document.getElementsByTagNameNS('*', 'Layer')).find(element =>
    Array.from(element.children).some(child => child.localName === 'Name' && child.textContent === CLOUD_LAYER));
  const dimensions = Array.from(layer?.children ?? []).filter(child => child.localName === 'Dimension');
  const values = dimensions.find(child => child.getAttribute('name') === 'time')?.textContent;
  const referenceTime = dimensions.find(child => child.getAttribute('name') === 'reference_time')?.getAttribute('default');
  const times = [...new Set((values ?? '').split(',').map(value => Date.parse(value) / 1000).filter(Number.isFinite))].sort((a, b) => a - b);
  if (!times.length || !referenceTime || !Number.isFinite(Date.parse(referenceTime))) throw new Error('Brak dostępnej prognozy zachmurzenia.');
  return { times, referenceTime };
}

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
