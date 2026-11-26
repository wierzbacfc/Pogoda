'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, Pause, Play, RefreshCw, X } from 'lucide-react';
import { fetchRadarTimeline, RADAR_COVERAGE_URL, radarTileUrl, type RadarTimeline } from '@/lib/radar';
import type { City } from '@/lib/types';

type TileStatus = 'loading' | 'ready' | 'error';

const RADAR_LAYER_OPTIONS: L.TileLayerOptions = {
  maxNativeZoom: 7,
  updateWhenIdle: true,
  keepBuffer: 0,
  noWrap: true,
};

const MAP_ZOOM = 8;
const CONTROL_STYLE = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-zinc-900/95 text-zinc-100 transition hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-sky-400 disabled:opacity-40';

interface RadarMapProps {
  latitude: number;
  longitude: number;
  tileUrl?: string;
  reload: number;
  onTileStatus: (status: TileStatus) => void;
}

function RadarMap({ latitude, longitude, tileUrl, reload, onTileStatus }: RadarMapProps) {
  const mapNode = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const radarRef = useRef<L.TileLayer | null>(null);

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
    L.tileLayer(RADAR_COVERAGE_URL, { ...RADAR_LAYER_OPTIONS, opacity: 0.38, zIndex: 2 }).addTo(map);

    const radar = L.tileLayer('', { ...RADAR_LAYER_OPTIONS, opacity: 0.8, zIndex: 3, className: 'radar-tiles' });
    radarRef.current = radar;
    let tileFailed = false;
    radar.on('loading', () => {
      tileFailed = false;
      onTileStatus('loading');
    });
    radar.on('tileerror', () => { tileFailed = true; });
    radar.on('load', () => { onTileStatus(tileFailed ? 'error' : 'ready'); });

    L.circleMarker(center, { radius: 7, color: '#fff', weight: 2, fillColor: '#0284c7', fillOpacity: 1, interactive: false }).addTo(map);
    const resize = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    resize.observe(mapNode.current);

    return () => {
      resize.disconnect();
      radar.off();
      map.remove();
      radarRef.current = null;
      mapRef.current = null;
    };
  }, [latitude, longitude, onTileStatus]);

  useEffect(() => {
    const map = mapRef.current;
    const radar = radarRef.current;
    if (!map || !radar || !tileUrl) return;
    onTileStatus('loading');
    radar.setUrl(tileUrl, false);
    if (!map.hasLayer(radar)) radar.addTo(map);
  }, [tileUrl, reload, latitude, longitude, onTileStatus]);

  return (
    <div className="relative isolate flex-1 min-h-0 overflow-hidden bg-zinc-800">
      <div ref={mapNode} className="absolute inset-0" aria-label="Mapa z radarem opadów" />
      <button
        type="button"
        aria-label="Wyśrodkuj mapę na mieście"
        onClick={() => mapRef.current?.setView([latitude, longitude], MAP_ZOOM)}
        className={`${CONTROL_STYLE} absolute right-3 top-3 z-[500] shadow-lg`}
      >
        <Crosshair size={18} aria-hidden="true" />
      </button>
      <a
        className="absolute bottom-0 right-0 z-[500] bg-white/90 px-1.5 py-0.5 text-[10px] text-zinc-900 underline"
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
  const [timeline, setTimeline] = useState<RadarTimeline | null>(null);
  const [frameIndex, setFrameIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tileStatus, setTileStatus] = useState<TileStatus>('loading');
  const [playing, setPlaying] = useState(false);
  const [requestId, setRequestId] = useState(0);
  const latitude = city.latitude;
  const longitude = city.longitude;
  const hasCoordinates = latitude !== null && longitude !== null && Number.isFinite(latitude) && Number.isFinite(longitude);
  const cityName = city.isGps ? city.subtitle || city.name : city.name;
  const currentFrame = timeline?.frames[frameIndex];
  const lastIndex = (timeline?.frames.length ?? 1) - 1;
  const latestFrame = timeline?.frames[lastIndex];
  const timeFormatter = new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit', timeZone: timezone });

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    if (!hasCoordinates) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12_000);
    let disposed = false;
    setLoading(true);
    setError(null);

    fetchRadarTimeline(controller.signal).then(data => {
      if (disposed) return;
      setTimeline(data);
      setFrameIndex(data.frames.length - 1);
    }).catch(() => {
      if (!disposed) setError(navigator.onLine ? 'Nie udało się pobrać obrazów radarowych.' : 'Radar wymaga połączenia z internetem.');
    }).finally(() => {
      window.clearTimeout(timeout);
      if (!disposed) setLoading(false);
    });

    return () => {
      disposed = true;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [requestId, hasCoordinates]);

  useEffect(() => {
    if (!playing || loading || tileStatus === 'loading') return;
    const timer = window.setTimeout(() => {
      if (frameIndex >= lastIndex || tileStatus === 'error') setPlaying(false);
      else setFrameIndex(frameIndex + 1);
    }, 950);
    return () => window.clearTimeout(timer);
  }, [playing, loading, frameIndex, lastIndex, tileStatus]);

  const currentTime = currentFrame ? timeFormatter.format(currentFrame.time * 1000) : '';
  const latestTime = latestFrame ? timeFormatter.format(latestFrame.time * 1000) : '';
  const status = !hasCoordinates ? 'Brak współrzędnych dla tego miasta.'
    : error ?? (loading ? 'Pobieranie radaru…' : tileStatus === 'error' ? 'Nie udało się wczytać części obrazu radarowego.' : null);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="radar-title"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className="fixed m-auto w-[94vw] max-w-[650px] rounded-[26px] border border-white/20 bg-zinc-950 p-0 text-white shadow-2xl backdrop:bg-black/75"
    >
      <div className="flex h-[84dvh] max-h-[700px] min-h-0 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="min-w-0">
            <h2 id="radar-title" className="text-base font-bold">Radar opadów</h2>
            <p className="truncate text-xs text-zinc-300">{cityName}</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              aria-label="Odśwież radar"
              disabled={loading || !hasCoordinates}
              onClick={() => { setPlaying(false); setRequestId(id => id + 1); }}
              className={CONTROL_STYLE}
            >
              <RefreshCw size={17} aria-hidden="true" />
            </button>
            <button type="button" aria-label="Zamknij radar" onClick={onClose} className={CONTROL_STYLE}>
              <X size={19} aria-hidden="true" />
            </button>
          </div>
        </header>

        {hasCoordinates && (
          <RadarMap
            latitude={latitude}
            longitude={longitude}
            tileUrl={timeline && currentFrame ? radarTileUrl(timeline.host, currentFrame) : undefined}
            reload={requestId}
            onTileStatus={setTileStatus}
          />
        )}

        <footer className="shrink-0 space-y-2 border-t border-white/10 px-4 py-3">
          {status && <p role="status" className="text-xs text-zinc-200">{status}</p>}
          {currentFrame && latestFrame && (
            <>
              <div className="flex flex-wrap justify-between gap-1 text-xs tabular-nums">
                <span>Obraz <time dateTime={new Date(currentFrame.time * 1000).toISOString()} className="font-bold">{currentTime}</time></span>
                <span className="text-zinc-300">Najnowszy obraz {latestTime}</span>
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
                  aria-label="Godzina obrazu radarowego"
                  aria-valuetext={currentTime}
                  disabled={loading || lastIndex < 1}
                  onChange={event => { setPlaying(false); setFrameIndex(Number(event.currentTarget.value)); }}
                  className="min-w-0 flex-1 cursor-pointer accent-sky-400"
                />
              </div>
            </>
          )}
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-[11px] text-zinc-300">
            {hasCoordinates && <span>Ciemny obszar oznacza brak zasięgu</span>}
            <a className="underline underline-offset-2" href="https://www.rainviewer.com/" target="_blank" rel="noreferrer">Dane radarowe RainViewer</a>
          </div>
        </footer>
      </div>
    </dialog>
  );
}
