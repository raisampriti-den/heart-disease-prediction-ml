import { useEffect, useMemo, useRef } from 'react';
import { buildEcgPath, bpmToFrequency, sampleEcgVoltage } from '../utils/cardiacMath';

interface EcgWaveformProps {
  mode?: 'live' | 'divider';
  bpm?: number;
  height?: number;
  strokeColor?: string;
  secondaryColor?: string;
  background?: 'dark' | 'light';
  className?: string;
  externalPhaseRef?: React.MutableRefObject<number>;
}

/**
 * Renders either a calm static/animated SVG ECG divider or a live sweeping
 * Lead-II P-Q-R-S-T waveform synced to the beating 3D heart phase.
 */
export function EcgWaveform({
  mode = 'live',
  bpm = 68,
  height = 76,
  strokeColor = '#F4B6C2',
  secondaryColor = '#4D9E9B',
  background = 'dark',
  className = '',
  externalPhaseRef,
}: EcgWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bpmRef = useRef(bpm);
  bpmRef.current = bpm;

  const dividerPath = useMemo(() => buildEcgPath(640, 40, 2.2, 180, 0.1), []);

  useEffect(() => {
    if (mode !== 'live') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTime = performance.now();
    let internalPhase = 0;

    const drawFrame = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(120, Math.floor(rect.width));
      const h = Math.max(48, Math.floor(rect.height));

      if (canvas.width !== width * dpr || canvas.height !== h * dpr) {
        canvas.width = width * dpr;
        canvas.height = h * dpr;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, h);

      // Faint grid lines reminiscent of calibrated ECG paper
      ctx.strokeStyle =
        background === 'dark' ? 'rgba(244, 182, 194, 0.09)' : 'rgba(13, 27, 42, 0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const gridStep = 24;
      for (let x = 0; x <= width; x += gridStep) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, h);
      }
      for (let y = 0; y <= h; y += gridStep) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();

      internalPhase = (internalPhase + dt * bpmToFrequency(bpmRef.current)) % 1;
      const activePhase = externalPhaseRef ? externalPhaseRef.current : internalPhase;

      const cycles = width > 420 ? 3.2 : 2.1;
      const baselineY = h * 0.64;
      const amplitudeY = h * 0.44;
      const leadX = width * ((activePhase % 1) * 0.88 + 0.06);

      // Base soft trace
      const gradient = ctx.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, `${secondaryColor}33`);
      gradient.addColorStop(0.55, strokeColor);
      gradient.addColorStop(1, `${secondaryColor}AA`);

      ctx.strokeStyle = gradient;
      ctx.lineWidth = 2.1;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();

      const steps = Math.min(260, Math.max(120, Math.floor(width / 2)));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = t * width;
        const v = sampleEcgVoltage(t * cycles - activePhase * 0.9);
        const y = baselineY - v * amplitudeY;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Subtle glowing moving marker synchronized to current cardiac beat
      const markerT = leadX / width;
      const markerV = sampleEcgVoltage(markerT * cycles - activePhase * 0.9);
      const markerY = baselineY - markerV * amplitudeY;

      const halo = ctx.createRadialGradient(leadX, markerY, 1, leadX, markerY, 12);
      halo.addColorStop(0, '#FCEBEF');
      halo.addColorStop(0.45, `${strokeColor}AA`);
      halo.addColorStop(1, `${strokeColor}00`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(leadX, markerY, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(leadX, markerY, 2.8, 0, Math.PI * 2);
      ctx.fill();

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [mode, background, strokeColor, secondaryColor, externalPhaseRef]);

  if (mode === 'divider') {
    return (
      <div className={`w-full overflow-hidden ${className}`} aria-hidden="true">
        <svg
          viewBox="0 0 640 40"
          className="w-full h-9"
          preserveAspectRatio="none"
          fill="none"
        >
          <path
            d="M0 25.6 H640"
            stroke="rgba(13, 27, 42, 0.08)"
            strokeWidth="1"
          />
          <path
            d={dividerPath}
            stroke={strokeColor}
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.72"
          />
        </svg>
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      style={{ height: `${height}px` }}
      className={`w-full block ${className}`}
      aria-label="Animated cardiac ECG waveform synchronized with the beating heart"
    />
  );
}
