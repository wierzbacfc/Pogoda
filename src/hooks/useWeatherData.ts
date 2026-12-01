'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { fetchWeatherData, fetchAirQuality, prepareWeatherData } from '@/lib/api';
import { gpsDistance, GPS_WEATHER_DISTANCE_KM } from '@/lib/utils';
import type { City, WeatherResult } from '@/lib/types';

const CACHE_TTL = 600_000; // 10 minutes
const WEATHER_CACHE_VERSION = 2;

function matchesLocation(city: City, lat?: number, lon?: number) {
  if (!city.isGps) return true;
  return city.latitude !== null && city.longitude !== null &&
    typeof lat === 'number' && typeof lon === 'number' &&
    gpsDistance(city.latitude, city.longitude, lat, lon) < GPS_WEATHER_DISTANCE_KM;
}

function readWeatherCache(city: City) {
  try {
    const stored = JSON.parse(localStorage.getItem(`wpwa_weather_${city.id}`) ?? 'null');
    if (!stored || !matchesLocation(city, stored.coords?.latitude, stored.coords?.longitude)) return null;
    const data = prepareWeatherData(stored.data);
    if (!data) return null;
    const result: WeatherResult = {
      hourly: data.hourly,
      daily: data.daily,
      timezone: data.timezone,
      utc_offset_seconds: data.utc_offset_seconds,
      airQuality: stored.airQuality || undefined,
      meta: {
        fetchedAt: Number.isFinite(stored.timestamp) ? stored.timestamp : 0,
        fromCache: true,
        lat: stored.coords?.latitude ?? city.latitude ?? 0,
        lon: stored.coords?.longitude ?? city.longitude ?? 0,
      },
    };
    return { result, fresh: stored.version === WEATHER_CACHE_VERSION &&
      Date.now() - result.meta.fetchedAt < CACHE_TTL };
  } catch {
    return null;
  }
}

export function getSavedForecastCount(cities: City[]) {
  return cities.filter(city => readWeatherCache(city) !== null).length;
}

type FetchOutcome = 'updated' | 'cached' | 'failed' | 'superseded';

interface CityWeatherState {
  lat: number;
  lon: number;
  weather?: WeatherResult;
  loading: boolean;
  failed: boolean;
}

export function useWeatherData(cities: City[], gpsCoordsReady: boolean) {
  const recordsRef = useRef(new Map<City['id'], CityWeatherState>());
  const [records, setRecords] = useState(recordsRef.current);
  const requests = useRef(new Map<City['id'], { lat: number; lon: number; done: Promise<FetchOutcome> }>());
  const lastRefreshTimeRef = useRef(0);

  const saveRecord = useCallback((id: City['id'], state: CityWeatherState) => {
    recordsRef.current = new Map(recordsRef.current).set(id, state);
    setRecords(recordsRef.current);
  }, []);

  const { weatherMap, statusMap, loading } = useMemo(() => {
    const weatherMap = new Map<City['id'], WeatherResult>();
    const statusMap = new Map<City['id'], { loading: boolean; failed: boolean }>();
    for (const city of cities) {
      const record = records.get(city.id);
      const sameRequest = record && record.lat === city.latitude && record.lon === city.longitude;
      if (record?.weather && matchesLocation(city, record.weather.meta.lat, record.weather.meta.lon)) {
        weatherMap.set(city.id, record.weather);
      }
      statusMap.set(city.id, {
        loading: sameRequest ? record.loading : city.latitude !== null && city.longitude !== null,
        failed: sameRequest ? record.failed : city.latitude === null || city.longitude === null,
      });
    }
    return { weatherMap, statusMap, loading: [...statusMap.values()].some(status => status.loading) };
  }, [cities, records]);

  const fetchForCity = useCallback((city: City, force = false): Promise<FetchOutcome> => {
    const { latitude: lat, longitude: lon } = city;
    if (lat === null || lon === null) return Promise.resolve('failed');

    const previousRequest = requests.current.get(city.id);
    if (previousRequest?.lat === lat && previousRequest.lon === lon) return previousRequest.done;
    // A response from the previous GPS position must never overwrite the new one.
    requests.current.delete(city.id);

    const previous = recordsRef.current.get(city.id)?.weather;
    const cached = readWeatherCache(city);
    const matchingPrevious = previous && matchesLocation(city, previous.meta.lat, previous.meta.lon) ? previous : undefined;
    const saved = matchingPrevious && matchingPrevious.meta.fetchedAt >= (cached?.result.meta.fetchedAt ?? 0)
      ? matchingPrevious
      : cached?.result;
    const fresh = saved && (cached?.fresh || (!saved.meta.fromCache && Date.now() - saved.meta.fetchedAt < CACHE_TTL));
    if (fresh && !force && !saved.meta.isFallback) {
      saveRecord(city.id, { lat, lon, weather: saved, loading: false, failed: false });
      return Promise.resolve('cached');
    }
    saveRecord(city.id, { lat, lon, weather: saved, loading: true, failed: false });

    const isLatest: () => boolean = () => requests.current.get(city.id)?.done === done;
    const done: Promise<FetchOutcome> = Promise.all([fetchWeatherData(lat, lon), fetchAirQuality(lat, lon)])
      .then(([data, airQuality]): FetchOutcome => {
        if (!isLatest()) return 'superseded';
        const timestamp = Date.now();
        const weather: WeatherResult = {
          hourly: data.hourly,
          daily: data.daily,
          timezone: data.timezone,
          utc_offset_seconds: data.utc_offset_seconds,
          airQuality: airQuality || undefined,
          meta: { fetchedAt: timestamp, fromCache: false, lat, lon },
        };
        try {
          localStorage.setItem(`wpwa_weather_${city.id}`, JSON.stringify({
            version: WEATHER_CACHE_VERSION,
            data,
            airQuality,
            timestamp,
            coords: city.isGps ? { latitude: lat, longitude: lon } : undefined,
          }));
        } catch {}
        saveRecord(city.id, { lat, lon, weather, loading: false, failed: false });
        return 'updated';
      })
      .catch((): FetchOutcome => {
        if (!isLatest()) return 'superseded';
        const weather = saved && { ...saved, meta: { ...saved.meta, fromCache: true, isFallback: true } };
        saveRecord(city.id, { lat, lon, weather, loading: false, failed: true });
        return 'failed';
      })
      .finally(() => {
        if (isLatest()) requests.current.delete(city.id);
      });

    requests.current.set(city.id, { lat, lon, done });
    return done;
  }, [saveRecord]);

  const refreshAll = useCallback(async (force = true) => {
    lastRefreshTimeRef.current = Date.now();
    return Promise.all(cities.map(city => fetchForCity(city, force)));
  }, [cities, fetchForCity]);

  const citiesKey = cities.map(city => `${city.id}:${city.latitude}:${city.longitude}`).join('|');
  useEffect(() => {
    if (gpsCoordsReady) void refreshAll(false);
    // An updated place name alone does not need another weather request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [citiesKey, gpsCoordsReady]);

  useEffect(() => {
    if (!gpsCoordsReady) return;
    const handleOnline = () => { void refreshAll(false); };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastRefreshTimeRef.current > 300_000) {
        void refreshAll(false);
      }
    };
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [gpsCoordsReady, refreshAll]);

  return { weatherMap, statusMap, loading, refreshAll, fetchForCity };
}
