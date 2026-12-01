'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { reverseGeocode } from '@/lib/api';
import { gpsDistance, GPS_WEATHER_DISTANCE_KM } from '@/lib/utils';
import type { City } from '@/lib/types';

const LAST_KNOWN_GPS_KEY = 'wpwa_last_known_gps';
const DEFAULT_CITY: City = {
  id: 'gps',
  name: 'Poznań',
  latitude: 52.4064,
  longitude: 16.9252,
  isGps: true,
  locationSource: 'default',
};

function readLastLocation(): City {
  try {
    const stored = JSON.parse(localStorage.getItem(LAST_KNOWN_GPS_KEY) ?? 'null');
    if (!Number.isFinite(stored?.latitude) || !Number.isFinite(stored?.longitude)) return DEFAULT_CITY;
    const name = 'name' in stored ? stored.name : localStorage.getItem('wpwa_last_known_gps_city');
    return {
      ...DEFAULT_CITY,
      name: typeof name === 'string' && name.trim() ? name : 'Moja lokalizacja',
      latitude: stored.latitude,
      longitude: stored.longitude,
      locationSource: 'last',
    };
  } catch {
    return DEFAULT_CITY;
  }
}

export function useGeolocation() {
  const [city, setCity] = useState(DEFAULT_CITY);
  const [ready, setReady] = useState(false);
  const latestCity = useRef(DEFAULT_CITY);
  const requestId = useRef(0);

  const updateCity = useCallback((nextCity: City) => {
    latestCity.current = nextCity;
    setCity(nextCity);
  }, []);

  const retry = useCallback(() => {
    if (!navigator.geolocation || !window.isSecureContext) return;
    const id = ++requestId.current;

    navigator.geolocation.getCurrentPosition(
      async ({ coords: { latitude, longitude } }) => {
        if (id !== requestId.current) return;
        const previous = latestCity.current;
        const nearby = previous.latitude !== null && previous.longitude !== null &&
          gpsDistance(previous.latitude, previous.longitude, latitude, longitude) < GPS_WEATHER_DISTANCE_KM;
        const nextCity: City = {
          ...previous,
          name: nearby ? previous.name : 'Moja lokalizacja',
          latitude,
          longitude,
          locationSource: 'gps',
        };
        const save = (location: City) => {
          updateCity(location);
          try {
            localStorage.setItem(LAST_KNOWN_GPS_KEY, JSON.stringify({ latitude, longitude, name: location.name }));
          } catch {}
        };
        save(nextCity);
        const name = await reverseGeocode(latitude, longitude);
        if (name && id === requestId.current) save({ ...nextCity, name });
      },
      () => {
        if (id !== requestId.current) return;
        const previous = latestCity.current;
        if (previous.locationSource === 'gps') updateCity({ ...previous, locationSource: 'last' });
      },
      { timeout: 10_000, maximumAge: 300_000 },
    );
  }, [updateCity]);

  useEffect(() => {
    updateCity(readLastLocation());
    setReady(true);
    retry();
    return () => { requestId.current++; };
  }, [retry, updateCity]);

  return { city, ready, retry };
}
