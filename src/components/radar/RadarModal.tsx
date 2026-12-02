'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, Pause, Play, RefreshCw, X } from 'lucide-react';
import { CLOUD_LAYER, cloudMapUrl, cloudTimeForFrame, fetchCloudTimeline, fetchRadarTimeline, forecastMapTimes, forecastTileUrl, RADAR_COVERAGE_URL, radarTileUrl, type CloudTimeline, type RadarTimeline } from '@/lib/radar';
import type { City } from '@/lib/types';

type TileStatus = 'loading' | 'ready' | 'error';
type MapMode = 'forecast' | 'radar';

const OVERLAY_OPTIONS: L.TileLayerOptions = {
  updateWhenIdle: true,
  keepBuffer: 0,
  noWrap: true,
};

const MAP_ZOOM = 8;
const CONTROL_STYLE = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-zinc-900/95 text-zinc-100 transition hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-sky-400 disabled:opacity-40';
const MODE_LABELS = { forecast: 'Prognoza 12 h', radar: 'Ostatnie pomiary' } as const;

interface RadarMapProps {
  latitude: number;
  longitude: number;
  mode: MapMode;
  tileUrl?: string;
  cloudUrl?: string;
  onTileStatus: (status: TileStatus) => void;
  onCloudStatus: (status: TileStatus) => void;
}

function RadarMap({ latitude, longitude, mode, tileUrl, cloudUrl, onTileStatus, onCloudStatus }: RadarMapProps) {
  const mapNode = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const coverageRef = useRef<L.TileLayer | null>(null);

  useEffect(() => {
    if (!mapNode.current) return;
    const center: L.LatLngTuple = [latitude, longitude];
    const map = L.map(mapNode.current, {
      center,
      zoom: MAP_ZOOM,
      minZoom: 3,
      maxZoom: 11,
      zoomControl: false,
      attributionControl: false,
    });
    mapRef.current = map;

    L.control.zoom({ zoomInTitle: 'Przybliż mapę', zoomOutTitle: 'Oddal mapę' }).addTo(map);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      updateWhenIdle: true,
      noWrap: true,
    }).addTo(map);
    coverageRef.current = L.tileLayer(RADAR_COVERAGE_URL, {
      ...OVERLAY_OPTIONS, maxNativeZoom: 7, opacity: 0.38, zIndex: 2,
    });

    L.circleMarker(center, { radius: 7, color: '#fff', weight: 2, fillColor: '#0284c7', fillOpacity: 1, interactive: false }).addTo(map);
    const resize = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    resize.observe(mapNode.current);

    return () => {
      resize.disconnect();
      map.remove();
      coverageRef.current = null;
      mapRef.current = null;
    };
  }, [latitude, longitude]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !tileUrl) return;
    const coverage = mode === 'radar' ? coverageRef.current : null;
    coverage?.addTo(map);

    onTileStatus('loading');
    const overlay = L.tileLayer(tileUrl, {
      ...OVERLAY_OPTIONS,
      maxNativeZoom: mode === 'forecast' ? 6 : 7,
      // Białe tło prognozy przepuszcza rysunek mapy.
      className: mode === 'forecast' ? 'mix-blend-multiply' : '',
      opacity: 0.8,
      zIndex: 4,
    });
    let tileFailed = false;
    overlay.on('loading', () => {
      tileFailed = false;
      onTileStatus('loading');
    });
    overlay.on('tileerror', () => { tileFailed = true; });
    overlay.on('load', () => { onTileStatus(tileFailed ? 'error' : 'ready'); });
    overlay.addTo(map);

    return () => {
      overlay.off();
      overlay.remove();
    };
  }, [mode, tileUrl, latitude, longitude, onTileStatus]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !cloudUrl) return;
    onCloudStatus('loading');
    const overlay = L.tileLayer.wms(cloudUrl, {
      ...OVERLAY_OPTIONS,
      layers: CLOUD_LAYER,
      styles: 'CLOUD',
      format: 'image/png',
      transparent: true,
      version: '1.3.0',
      maxNativeZoom: 6,
      opacity: 0.6,
      zIndex: 3,
      className: 'radar-cloud-layer',
    });
    let failed = false;
    overlay.on('loading', () => { failed = false; onCloudStatus('loading'); });
    overlay.on('tileerror', () => { failed = true; });
    overlay.on('load', () => onCloudStatus(failed ? 'error' : 'ready'));
    overlay.addTo(map);
    return () => { overlay.off(); overlay.remove(); };
  }, [cloudUrl, latitude, longitude, onCloudStatus]);

  useEffect(() => {
    if (mode === 'forecast') coverageRef.current?.remove();
  }, [mode]);

  return (
    <div className="relative isolate flex-1 min-h-0 overflow-hidden bg-zinc-800">
      <div ref={mapNode} className="radar-leaflet-map absolute inset-0" aria-label={`${mode === 'forecast' ? 'Mapa prognozy opadów' : 'Mapa radarowa opadów'}${cloudUrl ? ' i prognozy zachmurzenia' : ''}`} />
      <button
        type="button"
        aria-label="Wyśrodkuj mapę na mieście"
        onClick={() => mapRef.current?.setView([latitude, longitude], MAP_ZOOM)}
        className={`${CONTROL_STYLE} absolute right-3 top-3 z-[500] shadow-lg`}
      >
        <Crosshair size={18} aria-hidden="true" />
      </button>
      <a
        className="absolute bottom-0 right-0 z-[500] rounded-tl-lg border-t border-l border-white/15 bg-zinc-950/85 px-2 py-0.5 text-[10px] text-zinc-200 underline"
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
      >
        © OpenStreetMap
      </a>
    </div>
  );
}

interface RadarModalProps {
  city: City;
  timezone?: string;
  onClose: () => void;
}

export default function RadarModal({ city, timezone, onClose }: RadarModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<MapMode>('forecast');
  const [forecastStart, setForecastStart] = useState(() => Date.now());
  const [forecastIndex, setForecastIndex] = useState(0);
  const [timeline, setTimeline] = useState<RadarTimeline | null>(null);
  const [radarIndex, setRadarIndex] = useState(0);
  const [radarLoading, setRadarLoading] = useState(true);
  const [radarError, setRadarError] = useState<string | null>(null);
  const [tileStatus, setTileStatus] = useState<TileStatus>('loading');
  const [playing, setPlaying] = useState(false);
  const [radarRequest, setRadarRequest] = useState(0);
  const [showClouds, setShowClouds] = useState(true);
  const [cloudTimeline, setCloudTimeline] = useState<CloudTimeline | null>(null);
  const [cloudLoading, setCloudLoading] = useState(true);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudStatus, setCloudStatus] = useState<TileStatus>('loading');
  const [cloudRequest, setCloudRequest] = useState(0);
  const latitude = city.latitude;
  const longitude = city.longitude;
  const hasCoordinates = latitude !== null && longitude !== null && Number.isFinite(latitude) && Number.isFinite(longitude);
  const cityName = city.isGps ? city.subtitle || city.name : city.name;
  const isForecast = mode === 'forecast';
  const frameIndex = isForecast ? forecastIndex : radarIndex;
  const setFrameIndex = isForecast ? setForecastIndex : setRadarIndex;
  const forecastTimes = forecastMapTimes(forecastStart);
  const radarFrame = timeline?.frames[radarIndex];
  const time = isForecast ? forecastTimes[frameIndex] : radarFrame?.time;
  const lastIndex = isForecast ? forecastTimes.length - 1 : (timeline?.frames.length ?? 1) - 1;
  const lastTime = isForecast ? forecastTimes[lastIndex] : timeline?.frames[lastIndex]?.time;
  const loading = !isForecast && radarLoading;
  const tileUrl = isForecast
    ? forecastTileUrl(forecastTimes[forecastIndex], forecastStart)
    : !loading && timeline && radarFrame ? radarTileUrl(timeline.host, radarFrame) : undefined;
  const cloudTime = cloudTimeForFrame(cloudTimeline?.times ?? [], time);
  const cloudUrl = showClouds && !cloudLoading && !cloudError && cloudTime !== undefined && cloudTimeline
    ? cloudMapUrl(cloudTime, cloudTimeline.referenceTime) : undefined;
  const timeFormatter = new Intl.DateTimeFormat('pl-PL', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: timezone,
  });

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    if (!hasCoordinates || !radarRequest) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12_000);
    let disposed = false;
    setRadarLoading(true);
    setRadarError(null);

    fetchRadarTimeline(controller.signal).then(data => {
      if (disposed) return;
      setTimeline(data);
      setRadarIndex(data.frames.length - 1);
    }).catch(() => {
      if (!disposed) setRadarError(navigator.onLine ? 'Nie udało się pobrać obrazów radarowych.' : 'Radar wymaga połączenia z internetem.');
    }).finally(() => {
      window.clearTimeout(timeout);
      if (!disposed) setRadarLoading(false);
    });

    return () => {
      disposed = true;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [radarRequest, hasCoordinates]);

  useEffect(() => {
    if (!hasCoordinates || !showClouds) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12_000);
    let disposed = false;
    setCloudLoading(true);
    setCloudError(null);
    fetchCloudTimeline(controller.signal).then(data => {
      if (!disposed) setCloudTimeline(data);
    }).catch(() => {
      if (!disposed) setCloudError('Nie udało się pobrać zachmurzenia. Spróbuj odświeżyć mapę.');
    }).finally(() => {
      window.clearTimeout(timeout);
      if (!disposed) setCloudLoading(false);
    });
    return () => { disposed = true; controller.abort(); window.clearTimeout(timeout); };
  }, [hasCoordinates, showClouds, cloudRequest]);

  useEffect(() => {
    if (!playing || loading || tileStatus === 'loading' || (showClouds && cloudLoading) || (cloudUrl && cloudStatus === 'loading')) return;
    const timer = window.setTimeout(() => {
      if (frameIndex >= lastIndex || tileStatus === 'error' || (cloudUrl && cloudStatus === 'error')) setPlaying(false);
      else setFrameIndex(frameIndex + 1);
    }, 950);
    return () => window.clearTimeout(timer);
  }, [playing, loading, frameIndex, lastIndex, setFrameIndex, tileStatus, showClouds, cloudLoading, cloudUrl, cloudStatus]);

  function selectMode(nextMode: MapMode) {
    if (nextMode === mode) return;
    setPlaying(false);
    if (nextMode === 'radar' && !radarRequest) setRadarRequest(1);
    setMode(nextMode);
  }

  function refreshMap() {
    setPlaying(false);
    setCloudRequest(id => id + 1);
    if (isForecast) {
      setForecastStart(Date.now());
      setForecastIndex(0);
    } else {
      setRadarRequest(id => id + 1);
    }
  }

  const currentTime = time !== undefined ? timeFormatter.format(time * 1000) : '';
  const endTime = lastTime !== undefined ? timeFormatter.format(lastTime * 1000) : '';
  const tileError = tileStatus === 'error' && (isForecast
    ? 'Nie udało się wczytać całej mapy prognozy.'
    : 'Nie udało się wczytać części obrazu radarowego.');
  const status = !hasCoordinates ? 'Brak współrzędnych dla tego miasta.'
    : isForecast ? tileError : radarError ?? (loading ? 'Pobieranie radaru…' : tileError);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="radar-title"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className="fixed m-auto w-[94vw] max-w-[650px] max-h-[96dvh] overflow-hidden rounded-[26px] border border-white/20 bg-zinc-950 p-0 text-white shadow-2xl backdrop:bg-black/75"
    >
      <div className="radar-modal-content flex h-[84dvh] max-h-[700px] min-h-0 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="min-w-0">
            <h2 id="radar-title" className="text-base font-bold">Opady i chmury</h2>
            <p className="truncate text-xs text-zinc-300">{cityName}</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              aria-label="Odśwież mapę opadów"
              disabled={loading || !hasCoordinates}
              onClick={refreshMap}
              className={CONTROL_STYLE}
            >
              <RefreshCw size={17} aria-hidden="true" />
            </button>
            <button type="button" aria-label="Zamknij mapę opadów" onClick={onClose} className={CONTROL_STYLE}>
              <X size={19} aria-hidden="true" />
            </button>
          </div>
        </header>

        {hasCoordinates && (
          <RadarMap
            latitude={latitude}
            longitude={longitude}
            mode={mode}
            tileUrl={tileUrl}
            cloudUrl={cloudUrl}
            onTileStatus={setTileStatus}
            onCloudStatus={setCloudStatus}
          />
        )}

        <footer className="shrink-0 space-y-2 border-t border-white/10 px-4 py-3">
          {hasCoordinates && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button type="button" aria-pressed={showClouds} onClick={() => { setPlaying(false); setShowClouds(value => !value); }} className="rounded-lg border border-white/15 px-3 py-1.5 font-semibold text-zinc-300 aria-pressed:bg-slate-300/20 aria-pressed:text-white focus-visible:outline-2 focus-visible:outline-sky-400">
                Chmury {showClouds ? '✓' : ''}
              </button>
              <span role="img" aria-label="Zachmurzenie: od ciemnego 0% do jasnego 100%" className="flex items-center gap-1 text-[10px] text-zinc-300">
                0% <span className="h-2 w-16 rounded-full border border-white/20 bg-gradient-to-r from-zinc-900 to-white" /> 100%
              </span>
            </div>
          )}
          {showClouds && hasCoordinates && (
            <p role="status" className="text-[11px] text-zinc-300">
              {cloudLoading ? 'Pobieranie zachmurzenia…' : cloudError ? cloudError
                : cloudTime === undefined ? 'Brak prognozy chmur dla tej godziny.'
                : cloudStatus === 'error' ? 'Nie udało się wczytać mapy zachmurzenia.'
                : <>Chmury · prognoza {timeFormatter.format(cloudTime * 1000)}{cloudStatus === 'loading' ? ' · wczytywanie…' : ''} · <a href="https://eccc-msc.github.io/open-data/msc-data/nwp_gdps/readme_gdps-geomet_en/" target="_blank" rel="noreferrer" className="underline">ECCC / GDPS</a></>}
            </p>
          )}
          {hasCoordinates && (
            <div role="group" aria-label="Rodzaj mapy opadów" className="flex gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
              {(['forecast', 'radar'] as const).map(option => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={mode === option}
                  onClick={() => selectMode(option)}
                  className="flex-1 rounded-lg px-2 py-1.5 text-sm font-semibold text-zinc-300 focus-visible:outline-2 focus-visible:outline-sky-400 aria-pressed:bg-sky-400/20 aria-pressed:text-sky-100"
                >
                  {MODE_LABELS[option]}
                </button>
              ))}
            </div>
          )}
          {status && <p role="status" className="text-xs text-zinc-200">{status}</p>}
          {hasCoordinates && time !== undefined && (
            <>
              <div className="flex flex-wrap justify-between gap-1 text-xs tabular-nums">
                <span>{isForecast ? 'Prognoza' : 'Pomiar'} <time dateTime={new Date(time * 1000).toISOString()} className="font-bold">{currentTime}</time></span>
                <span className="text-zinc-300">{isForecast ? 'Do' : 'Najnowszy obraz'} {endTime}</span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label={playing ? 'Zatrzymaj animację opadów' : 'Odtwórz animację opadów'}
                  disabled={loading || lastIndex < 1}
                  onClick={() => {
                    if (!playing && frameIndex === lastIndex) setFrameIndex(0);
                    setPlaying(!playing);
                  }}
                  className={CONTROL_STYLE}
                >
                  {playing ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={lastIndex}
                  value={frameIndex}
                  aria-label={isForecast ? 'Godzina prognozy opadów' : 'Godzina obrazu radarowego'}
                  aria-valuetext={currentTime}
                  disabled={loading || lastIndex < 1}
                  onChange={event => { setPlaying(false); setFrameIndex(Number(event.currentTarget.value)); }}
                  className="min-w-0 flex-1 cursor-pointer accent-sky-400"
                />
              </div>
            </>
          )}
          {hasCoordinates && (
            <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-300">
              {isForecast ? (
                <>
                  <div role="img" aria-label="Skala natężenia opadów od 0 do 64 mm/h" className="min-w-0 max-w-56 flex-1 tabular-nums">
                    {/* Kolory według legendy mapy opadów WeatherAPI.com; nieliniowy podział uwydatnia słabe i umiarkowane opady (0–16 mm/h). */}
                    <div className="h-2 rounded-full border border-white/10" style={{ background: 'linear-gradient(to right, #eff6ff 0%, #50aaff 25%, #329bff 45%, #008cff 65%, #ffc800 83%, #ff5000 100%)' }} />
                    <div className="relative mt-0.5 h-3.5 text-[10px] text-zinc-300">
                      <span className="absolute left-0">0</span>
                      <span className="absolute left-[25%] -translate-x-1/2">4</span>
                      <span className="absolute left-[45%] -translate-x-1/2">8</span>
                      <span className="absolute left-[65%] -translate-x-1/2">16</span>
                      <span className="absolute right-0">64 mm/h</span>
                    </div>
                  </div>
                  <a className="underline underline-offset-2" href="https://www.weatherapi.com/docs/weather-maps/" target="_blank" rel="noreferrer">WeatherAPI.com</a>
                </>
              ) : (
                <>
                  <span>Ciemny obszar oznacza brak zasięgu</span>
                  <a className="underline underline-offset-2" href="https://www.rainviewer.com/" target="_blank" rel="noreferrer">RainViewer</a>
                </>
              )}
            </div>
          )}
        </footer>
      </div>
    </dialog>
  );
}
