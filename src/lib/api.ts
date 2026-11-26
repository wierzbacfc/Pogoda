import { GeocodingResult, OpenMeteoResponse, AirQualityData } from './types';
import { refineDailyWeatherCodes, refineHourlyWeatherData } from './weather-codes';

const GEO_BASE = 'https://geocoding-api.open-meteo.com/v1';
const WEATHER_BASE = 'https://api.open-meteo.com/v1';
const AIR_QUALITY_BASE = 'https://air-quality-api.open-meteo.com/v1';

function limitForecast<T extends { time: string[] }>(series: T, length: number): T {
  if (length < 0 || length >= series.time.length) return series;
  return Object.fromEntries(Object.entries(series).map(([key, values]) => [
    key, Array.isArray(values) ? values.slice(0, length) : values,
  ])) as T;
}

function trimMissingForecast<T extends { time: string[] }>(series: T, ...required: number[][]): T {
  const firstMissing = series.time.findIndex((_, index) =>
    required.some(values => !Number.isFinite(values?.[index])),
  );
  return limitForecast(series, firstMissing);
}

export function prepareWeatherData(data: OpenMeteoResponse | null | undefined): OpenMeteoResponse | null {
  if (!data?.hourly?.time?.length || !data.daily?.time?.length) return null;

  // Older offline data can include whole days with missing values after the model horizon.
  const lastDayWithData = trimMissingForecast(data.daily, data.daily.temperature_2m_min, data.daily.temperature_2m_max, data.daily.precipitation_sum);
  const lastDailyDate = lastDayWithData.time.at(-1);
  if (!lastDailyDate) return null;

  const hourlyWithinDailyRange = limitForecast(data.hourly, data.hourly.time.findIndex(time => time.slice(0, 10) > lastDailyDate));
  const hourly = trimMissingForecast(hourlyWithinDailyRange, data.hourly.temperature_2m, data.hourly.precipitation);
  const lastHourlyDate = hourly.time.at(-1)?.slice(0, 10);
  if (!lastHourlyDate) return null;

  const daily = limitForecast(lastDayWithData, lastDayWithData.time.findIndex(date => date > lastHourlyDate));
  if (!hourly.time.length || !daily.time.length) return null;

  refineHourlyWeatherData(hourly);
  daily.weathercode = refineDailyWeatherCodes(hourly, daily);
  return { ...data, hourly, daily };
}

export async function searchCity(query: string): Promise<GeocodingResult[]> {
  if (!query || query.length < 2) return [];
  
  const url = new URL(`${GEO_BASE}/search`);
  url.searchParams.append('name', query);
  url.searchParams.append('count', '8');
  url.searchParams.append('language', 'pl');
  url.searchParams.append('format', 'json');
  
  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error('Failed to search city');
  }
  
  const data = await res.json();
  return data.results || [];
}

export async function fetchWeatherData(lat: number, lon: number): Promise<OpenMeteoResponse> {
  const url = new URL(`${WEATHER_BASE}/forecast`);
  
  url.searchParams.append('latitude', lat.toString());
  url.searchParams.append('longitude', lon.toString());
  url.searchParams.append(
    'hourly',
    'temperature_2m,apparent_temperature,precipitation_probability,precipitation,weathercode,windspeed_10m,winddirection_10m,relativehumidity_2m,uv_index,visibility,surface_pressure,windgusts_10m,cloudcover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,is_day'
  );
  url.searchParams.append(
    'daily',
    'weathercode,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_sum,precipitation_probability_max,windspeed_10m_max,winddirection_10m_dominant,sunrise,sunset,uv_index_max'
  );
  url.searchParams.append('timezone', 'auto');
  // The default model selection spans the full 14-day view plus a day buffer.
  url.searchParams.append('forecast_days', '15');
  url.searchParams.append('wind_speed_unit', 'kmh');
  
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error('Nie udało się pobrać prognozy');

  const data = prepareWeatherData(await res.json());
  if (!data) throw new Error('Brak danych pogodowych');
  return data;
}

export async function fetchAirQuality(lat: number, lon: number): Promise<AirQualityData | null> {
  try {
    const url = new URL(`${AIR_QUALITY_BASE}/air-quality`);
    url.searchParams.append('latitude', lat.toString());
    url.searchParams.append('longitude', lon.toString());
    url.searchParams.append('current', 'european_aqi,pm10,pm2_5');
    url.searchParams.append('hourly', 'european_aqi,pm10,pm2_5');
    url.searchParams.append('forecast_days', '2');
    url.searchParams.append('timezone', 'auto');

    const res = await fetch(url.toString());
    if (!res.ok) return null;

    const data = await res.json();
    if (data && data.current) {
      return {
        european_aqi: data.current.european_aqi,
        pm10: data.current.pm10,
        pm2_5: data.current.pm2_5,
        hourly: data.hourly
          ? {
              time: data.hourly.time || [],
              european_aqi: data.hourly.european_aqi || [],
              pm10: data.hourly.pm10 || [],
              pm2_5: data.hourly.pm2_5 || [],
            }
          : undefined,
      };
    }
    return null;
  } catch (err) {
    console.warn('Air quality fetch fallback:', err);
    return null;
  }
}

export async function reverseGeocode(lat: number, lon: number): Promise<string | null> {
  try {
    const url = new URL('https://api.bigdatacloud.net/data/reverse-geocode-client');
    url.searchParams.append('latitude', lat.toString());
    url.searchParams.append('longitude', lon.toString());
    url.searchParams.append('localityLanguage', 'pl');
    
    const res = await fetch(url.toString());
    if (!res.ok) return null;
    
    const data = await res.json();
    return data.city || data.locality || data.principalSubdivision || null;
  } catch (error) {
    console.warn('Reverse geocode fallback:', error);
    return null;
  }
}
