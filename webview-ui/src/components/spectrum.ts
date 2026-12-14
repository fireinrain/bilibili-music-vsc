import { html } from '../i18nHtml';
import { useEffect, useRef } from 'preact/hooks';

/** Mirrored frequency bars drawn behind the progress bar. */
export function Spectrum(props: { analyser: AnalyserNode | null; playing: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const analyser = props.analyser;
    if (!canvas || !analyser) {
      return;
    }
    const context = canvas.getContext('2d');
    if (!context) {
      return;
    }

    const data = new Uint8Array(analyser.frequencyBinCount);
    const reducedMotion =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let frame = 0;
    let accent = '';
    let accentReadAt = 0;

    const draw = (): void => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.floor(rect.width * dpr));
      const height = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, rect.width, rect.height);

      if (Date.now() - accentReadAt > 1000) {
        accent =
          getComputedStyle(document.documentElement).getPropertyValue('--bm-accent').trim() ||
          '#3794ff';
        accentReadAt = Date.now();
      }

      if (props.playing && !reducedMotion) {
        analyser.getByteFrequencyData(data);
      } else {
        data.fill(0);
      }

      const barCount = Math.max(20, Math.floor(rect.width / 4.5));
      const slot = rect.width / barCount;
      const barWidth = Math.max(1.5, slot * 0.72);
      context.fillStyle = accent;
      context.globalAlpha = 0.38;

      for (let index = 0; index < barCount; index += 1) {
        // Mirror around the center and favour the low frequencies.
        const normalized = Math.abs(index / (barCount - 1) - 0.5) * 2;
        const bin = Math.min(
          data.length - 1,
          Math.floor(normalized * data.length * 0.55),
        );
        const value = (data[bin] ?? 0) / 255;
        const barHeight = Math.max(1.5, value * rect.height);
        context.fillRect(
          index * slot + (slot - barWidth) / 2,
          rect.height - barHeight,
          barWidth,
          barHeight,
        );
      }
      context.globalAlpha = 1;
    };

    const loop = (): void => {
      draw();
      frame = window.requestAnimationFrame(loop);
    };
    loop();

    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [props.analyser, props.playing]);

  return html`<canvas
    ref=${canvasRef}
    class="pointer-events-none absolute inset-0 h-full w-full"
    aria-hidden="true"
  ></canvas>`;
}
