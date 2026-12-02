'use client';

import React, { useMemo } from 'react';
import { getBgGradient, getWeatherEffectType } from '@/lib/weather-codes';

interface DynamicBackgroundProps {
  weatherCode: number;
  isDay: boolean;
  paused?: boolean;
}

interface RainParticle {
  id: number;
  left: number;
  height: number;
  duration: number;
  delay: number;
  opacity: number;
  isForeground: boolean;
}

interface DrizzleParticle {
  id: number;
  left: number;
  height: number;
  duration: number;
  delay: number;
  opacity: number;
}

interface SnowParticle {
  id: number;
  left: number;
  size: number;
  duration: number;
  delay: number;
  isBokeh: boolean;
}

interface StarParticle {
  id: number;
  left: number;
  top: number;
  size: number;
  duration: number;
  delay: number;
  isBright: boolean;
}

interface SunMote {
  id: number;
  left: number;
  top: number;
  size: number;
  duration: number;
  delay: number;
}

function DynamicBackgroundComponent({ weatherCode, isDay, paused = false }: DynamicBackgroundProps) {
  const gradient = getBgGradient(weatherCode, isDay);
  const effectType = getWeatherEffectType(weatherCode, isDay);

  // Pause particle computation and rendering when tab is hidden or phone screen is off
  const [isPageVisible, setIsPageVisible] = React.useState(true);
  React.useEffect(() => {
    const handleVisibility = () => {
      setIsPageVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const [isMobile, setIsMobile] = React.useState(false);
  const [reducedMotion, setReducedMotion] = React.useState(false);
  React.useEffect(() => {
    const mobile = window.matchMedia('(max-width: 768px), (pointer: coarse)');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      setIsMobile(mobile.matches);
      setReducedMotion(reduced.matches);
      setIsPageVisible(document.visibilityState === 'visible');
    };
    update();
    mobile.addEventListener('change', update);
    reduced.addEventListener('change', update);
    return () => {
      mobile.removeEventListener('change', update);
      reduced.removeEventListener('change', update);
    };
  }, []);
  const shouldAnimate = isPageVisible && !paused && !reducedMotion;

  // Rain particles: 2-plane depth (foreground crisp streaks + background fine blurred streaks)
  const rainParticles: RainParticle[] = useMemo(() => {
    if (!shouldAnimate || (effectType !== 'rain' && effectType !== 'storm')) return [];
    return Array.from({ length: 38 }).map((_, i) => ({
      id: i,
      left: (i * 2.65 + 1.2) % 100,
      height: i % 3 === 0 ? 32 + ((i * 5) % 22) : 20 + ((i * 4) % 16),
      duration: i % 3 === 0 ? 0.55 + ((i * 3) % 4) * 0.08 : 0.75 + ((i * 2) % 4) * 0.1,
      delay: ((i * 11) % 20) * 0.1,
      opacity: i % 3 === 0 ? 0.65 : 0.35,
      isForeground: i % 3 === 0,
    }))
    .filter((_, index) => !isMobile || index % 2 === 0);
  }, [effectType, shouldAnimate, isMobile]);

  // Drizzle particles (mżawka - drobne, świetliste kropelki)
  const drizzleParticles: DrizzleParticle[] = useMemo(() => {
    if (!shouldAnimate || effectType !== 'drizzle') return [];
    return Array.from({ length: 32 }).map((_, i) => ({
      id: i,
      left: (i * 3.1 + 1.5) % 98,
      height: 12 + ((i * 5) % 14),
      duration: 1.1 + ((i * 3) % 5) * 0.12,
      delay: ((i * 9) % 25) * 0.1,
      opacity: 0.35 + ((i * 4) % 3) * 0.15,
    }))
    .filter((_, index) => !isMobile || index % 2 === 0);
  }, [effectType, shouldAnimate, isMobile]);

  // Snow particles: 2-plane depth (large soft blurred bokeh flakes + crisp foreground flakes)
  const snowParticles: SnowParticle[] = useMemo(() => {
    if (!shouldAnimate || effectType !== 'snow') return [];
    return Array.from({ length: 30 }).map((_, i) => ({
      id: i,
      left: (i * 3.3 + 1.8) % 98,
      size: i % 4 === 0 ? 6 + ((i * 2) % 5) : 2.5 + ((i * 3) % 4),
      duration: i % 4 === 0 ? 4.5 + ((i * 3) % 3) : 3.2 + ((i * 5) % 4),
      delay: ((i * 7) % 30) * 0.1,
      isBokeh: i % 4 === 0,
    }))
    .filter((_, index) => !isMobile || index % 2 === 0);
  }, [effectType, shouldAnimate, isMobile]);

  // Star particles: bright glowing stars + faint twinkling background stars
  const starParticles: StarParticle[] = useMemo(() => {
    if (!shouldAnimate || (effectType !== 'starry' && effectType !== 'partly-night')) return [];
    const count = effectType === 'starry' ? 42 : 22;
    return Array.from({ length: count }).map((_, i) => ({
      id: i,
      left: (i * 2.4 + 1) % 98,
      top: ((i * 6.5) % 68) + 2,
      size: i % 5 === 0 ? 3 : (i % 2 === 0 ? 2 : 1.2),
      duration: 1.6 + ((i * 2) % 3),
      delay: ((i * 5) % 30) * 0.1,
      isBright: i % 5 === 0,
    }))
    .filter((_, index) => !isMobile || index % 2 === 0);
  }, [effectType, shouldAnimate, isMobile]);

  // Sun motes: golden floating light motes
  const sunMotes: SunMote[] = useMemo(() => {
    if (!shouldAnimate || effectType !== 'sunny') return [];
    return Array.from({ length: 18 }).map((_, i) => ({
      id: i,
      left: 35 + ((i * 4.2) % 62),
      top: 8 + ((i * 5.8) % 50),
      size: 2 + ((i % 3) * 1.8),
      duration: 3.5 + ((i * 2) % 4),
      delay: ((i * 7) % 20) * 0.2,
    }))
    .filter((_, index) => !isMobile || index % 2 === 0);
  }, [effectType, shouldAnimate, isMobile]);

  const hasClouds = ['partly', 'partly-night', 'cloudy', 'cloudy-night', 'storm', 'drizzle', 'fog'].includes(effectType);

  return (
    <div
      className="weather-background fixed inset-0 pointer-events-none overflow-hidden transition-all duration-1000 z-0"
      style={{
        background: gradient,
        contain: 'strict',
        transform: 'translateZ(0)',
      }}
    >
      {/* Soft atmospheric vignette - keeps status bar and bottom legible while letting vivid colors radiate */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/15 via-transparent to-black/35 pointer-events-none" />

      {isPageVisible && !paused && <>
      {/* ================= 1. SUNNY ================= */}
      {effectType === 'sunny' && (
        <>
          {/* Intense solar corona & golden glow - GPU-accelerated pure radial gradient */}
          <div
            className="absolute -top-20 -right-20 w-96 h-96 rounded-full pointer-events-none gpu-composited"
            style={{
              background: 'radial-gradient(circle, rgba(251, 191, 36, 0.45) 0%, rgba(245, 158, 11, 0.22) 40%, transparent 70%)',
              animation: 'sun-ray-pulse 6s ease-in-out infinite',
            }}
          />
          <div
            className="absolute top-4 right-4 w-56 h-56 rounded-full pointer-events-none gpu-composited"
            style={{
              background: 'radial-gradient(circle, rgba(253, 224, 71, 0.35) 0%, rgba(251, 191, 36, 0.15) 45%, transparent 70%)',
              animation: 'sun-ray-pulse 4.5s ease-in-out 1s infinite reverse',
            }}
          />
          <div
            className="absolute top-40 right-20 w-72 h-72 rounded-full pointer-events-none gpu-composited"
            style={{
              background: 'radial-gradient(circle, rgba(251, 146, 60, 0.2) 0%, transparent 70%)',
              animation: 'sun-ray-pulse 8s ease-in-out 2s infinite',
            }}
          />
          {/* Ambient warm light wash behind the cards */}
          <div
            className="absolute top-[40%] left-[-10%] w-[120%] h-80 rounded-full pointer-events-none gpu-composited"
            style={{
              background: 'radial-gradient(ellipse at center, rgba(96, 165, 250, 0.18) 0%, transparent 70%)',
            }}
          />

          {/* Golden luminous sun motes */}
          {sunMotes.map((m) => (
            <div
              key={m.id}
              className="absolute rounded-full bg-amber-100 pointer-events-none gpu-composited"
              style={{
                left: `${m.left}%`,
                top: `${m.top}%`,
                width: `${m.size}px`,
                height: `${m.size}px`,
                filter: 'drop-shadow(0 0 3px rgba(255,220,100,0.85))',
                animation: `sun-mote ${m.duration}s ease-in-out ${m.delay}s infinite`,
              }}
            />
          ))}
        </>
      )}

      {/* ================= 2. PARTLY CLOUDY ================= */}
      {effectType === 'partly' && (
        <>
          {/* Warm sunburst shining behind clouds */}
          <div
            className="absolute -top-16 -right-16 w-80 h-80 rounded-full pointer-events-none gpu-composited"
            style={{
              background: 'radial-gradient(circle, rgba(251, 191, 36, 0.38) 0%, rgba(245, 158, 11, 0.18) 40%, transparent 70%)',
              animation: 'sun-ray-pulse 8s ease-in-out infinite',
            }}
          />
          <div
            className="absolute top-[35%] right-[-10%] w-72 h-72 rounded-full pointer-events-none gpu-composited"
            style={{
              background: 'radial-gradient(circle, rgba(56, 189, 248, 0.22) 0%, transparent 70%)',
            }}
          />
        </>
      )}

      {/* ================= 3. CLOUDS (PARALLAX LAYERS) ================= */}
      {hasClouds && (
        <>
          <div
            className="absolute top-8 -left-24 w-[120%] h-56 rounded-full pointer-events-none gpu-composited"
            style={{
              background: 'radial-gradient(ellipse at center, rgba(255, 255, 255, 0.1) 0%, rgba(255, 255, 255, 0.03) 50%, transparent 75%)',
              animation: 'cloud-drift-horizontal 22s ease-in-out infinite',
            }}
          />
          <div
            className="absolute top-36 -right-20 w-[110%] h-52 rounded-full pointer-events-none gpu-composited"
            style={{
              background: 'radial-gradient(ellipse at center, rgba(191, 219, 254, 0.08) 0%, rgba(191, 219, 254, 0.02) 50%, transparent 75%)',
              animation: 'cloud-drift-slow 28s ease-in-out 2s infinite',
            }}
          />
          <div
            className="absolute top-72 -left-16 w-96 h-48 rounded-full pointer-events-none gpu-composited"
            style={{
              background: 'radial-gradient(ellipse at center, rgba(203, 213, 225, 0.06) 0%, transparent 70%)',
              animation: 'cloud-drift-horizontal 34s ease-in-out 5s infinite reverse',
            }}
          />
        </>
      )}

      {/* ================= 4. NIGHT (STARRY & PARTLY NIGHT) ================= */}
      {(effectType === 'starry' || effectType === 'partly-night') && (
        <>
          {/* Cosmic Aurora / Nebula glow behind cards */}
          <div
            className="absolute top-[20%] right-[-10%] w-80 h-80 rounded-full pointer-events-none gpu-composited"
            style={{
              background: 'radial-gradient(circle, rgba(99, 102, 241, 0.22) 0%, transparent 70%)',
            }}
          />
          <div
            className="absolute top-[50%] left-[-15%] w-96 h-96 rounded-full pointer-events-none gpu-composited"
            style={{
              background: 'radial-gradient(circle, rgba(37, 99, 235, 0.18) 0%, transparent 70%)',
            }}
          />

          {/* Twinkling star field */}
          {starParticles.map((p) => (
            <div
              key={p.id}
              className="absolute bg-white rounded-full pointer-events-none gpu-composited"
              style={{
                left: `${p.left}%`,
                top: `${p.top}%`,
                width: `${p.size}px`,
                height: `${p.size}px`,
                filter: p.isBright ? 'drop-shadow(0 0 3px rgba(255,255,255,0.95))' : 'drop-shadow(0 0 1.5px rgba(200,225,255,0.65))',
                animation: `twinkle ${p.duration}s ease-in-out ${p.delay}s infinite`,
              }}
            />
          ))}

          {/* Majestic shooting stars across the night sky */}
          <div
            className="absolute top-[16%] left-[20%] w-24 h-[1.8px] bg-gradient-to-r from-white via-cyan-200 to-transparent pointer-events-none shadow-[0_0_12px_rgba(255,255,255,0.9)] gpu-composited"
            style={{ animation: 'shooting-star 12s ease-in-out 3s infinite' }}
          />
          <div
            className="absolute top-[38%] left-[55%] w-16 h-[1.2px] bg-gradient-to-r from-white via-indigo-200 to-transparent pointer-events-none shadow-[0_0_8px_rgba(255,255,255,0.7)] gpu-composited"
            style={{ animation: 'shooting-star 18s ease-in-out 9s infinite' }}
          />
        </>
      )}

      {/* ================= 5. DRIZZLE ================= */}
      {effectType === 'drizzle' && (
        <>
          <div
            className="absolute top-[25%] inset-x-0 h-64 pointer-events-none gpu-composited"
            style={{
              background: 'radial-gradient(ellipse at center, rgba(34, 211, 238, 0.14) 0%, transparent 70%)',
            }}
          />
          {drizzleParticles.map((p) => (
            <div
              key={p.id}
              className="absolute top-[-25px] w-[1px] bg-gradient-to-b from-cyan-100 to-cyan-400 rounded-full pointer-events-none gpu-composited"
              style={{
                left: `${p.left}%`,
                height: `${p.height}px`,
                opacity: p.opacity,
                filter: 'drop-shadow(0 0 1.5px rgba(34,211,238,0.6))',
                animation: `drizzle-fall ${p.duration}s linear ${p.delay}s infinite`,
              }}
            />
          ))}
        </>
      )}

      {/* ================= 6. RAIN ================= */}
      {(effectType === 'rain' || effectType === 'storm') && (
        <>
          {/* Deep oceanic backlight glow */}
          <div
            className="absolute top-[30%] inset-x-0 h-80 pointer-events-none gpu-composited"
            style={{
              background: 'radial-gradient(ellipse at center, rgba(59, 130, 246, 0.2) 0%, transparent 75%)',
            }}
          />

          {/* Multi-depth rain streaks */}
          {rainParticles.map((p) => (
            <div
              key={p.id}
              className={`absolute top-[-40px] rounded-full pointer-events-none gpu-composited ${
                p.isForeground
                  ? 'w-[1.8px] bg-gradient-to-b from-cyan-100 via-blue-300 to-blue-400'
                  : 'w-[1px] bg-blue-200/50'
              }`}
              style={{
                left: `${p.left}%`,
                height: `${p.height}px`,
                opacity: p.opacity,
                filter: p.isForeground ? 'drop-shadow(0 0 2px rgba(56,189,248,0.7))' : undefined,
                animation: `rain-fall ${p.duration}s linear ${p.delay}s infinite`,
              }}
            />
          ))}
        </>
      )}

      {/* ================= 7. STORM ================= */}
      {effectType === 'storm' && (
        <>
          {/* Violet/Purple storm core glow */}
          <div
            className="absolute top-[15%] inset-x-0 h-72 pointer-events-none gpu-composited"
            style={{
              background: 'radial-gradient(ellipse at center, rgba(147, 51, 234, 0.28) 0%, transparent 75%)',
            }}
          />

          {/* Electric dual-stage lightning flashes */}
          <div
            className="absolute inset-0 bg-indigo-100/20 pointer-events-none gpu-composited"
            style={{ animation: 'lightning-flash 6.5s ease-in-out infinite' }}
          />
        </>
      )}

      {/* ================= 8. SNOW ================= */}
      {effectType === 'snow' && (
        <>
          {/* Crystalline frosty glow */}
          <div
            className="absolute top-[20%] right-[-5%] w-88 h-88 rounded-full pointer-events-none gpu-composited"
            style={{
              background: 'radial-gradient(circle, rgba(125, 211, 252, 0.24) 0%, transparent 70%)',
            }}
          />
          <div
            className="absolute top-[55%] left-[-10%] w-80 h-80 rounded-full pointer-events-none gpu-composited"
            style={{
              background: 'radial-gradient(circle, rgba(96, 165, 250, 0.2) 0%, transparent 70%)',
            }}
          />

          {/* 2-plane snowflakes: foreground bokeh + crisp flakes */}
          {snowParticles.map((p) => (
            <div
              key={p.id}
              className={`absolute top-[-25px] rounded-full pointer-events-none gpu-composited ${
                p.isBokeh
                  ? 'bg-white/40 blur-[0.8px]'
                  : 'bg-white/95'
              }`}
              style={{
                left: `${p.left}%`,
                width: `${p.size}px`,
                height: `${p.size}px`,
                filter: !p.isBokeh ? 'drop-shadow(0 0 2px rgba(255,255,255,0.85))' : undefined,
                animation: `snow-drift ${p.duration}s ease-in-out ${p.delay}s infinite`,
              }}
            />
          ))}
        </>
      )}

      {/* ================= 9. FOG ================= */}
      {effectType === 'fog' && (
        <>
          <div
            className="absolute top-[15%] inset-x-0 h-40 pointer-events-none gpu-composited"
            style={{
              background: 'linear-gradient(to bottom, transparent, rgba(255, 255, 255, 0.12), transparent)',
              animation: 'fog-shift 8s ease-in-out infinite',
            }}
          />
          <div
            className="absolute top-[40%] inset-x-0 h-52 pointer-events-none gpu-composited"
            style={{
              background: 'linear-gradient(to bottom, transparent, rgba(255, 255, 255, 0.09), transparent)',
              animation: 'fog-shift 12s ease-in-out 2s infinite reverse',
            }}
          />
          <div
            className="absolute top-[65%] inset-x-0 h-48 pointer-events-none gpu-composited"
            style={{
              background: 'linear-gradient(to bottom, transparent, rgba(226, 232, 240, 0.08), transparent)',
              animation: 'fog-shift 16s ease-in-out 4s infinite',
            }}
          />
        </>
      )}
      </>}
    </div>
  );
}

const DynamicBackground = React.memo(DynamicBackgroundComponent);
export default DynamicBackground;
