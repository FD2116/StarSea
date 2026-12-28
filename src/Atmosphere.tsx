import { useEffect, useRef } from 'react';

/** A local Canvas scene. Scroll and pointer movement never trigger React renders. */
export default function Atmosphere({ scene }: { scene: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const surface = canvas.current;
    const context = surface?.getContext('2d', { alpha: false });
    if (!surface || !context) return;
    const ctx = context;
    const root = document.documentElement;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let width = 1, height = 1, ratio = 1, frame = 0, lastTime = -100;
    let progress = 0, smoothedProgress = 0, scrollY = 0;
    let pointerX = 0, pointerY = 0, smoothX = 0, smoothY = 0;
    let disposed = false;
    const stars = Array.from({ length: 190 }, (_, i) => {
      const random = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
      return { x: random(i + 1), y: random(i + 501), r: .3 + random(i + 801) * 1.15, depth: .25 + random(i + 901), phase: random(i + 1201) * Math.PI * 2 };
    });
    const updateScroll = (event?: Event) => {
      const target = event?.target;
      const inner = target instanceof HTMLElement && target !== document.body && target !== root && target.scrollHeight > target.clientHeight + 80;
      const position = inner ? target.scrollTop : window.scrollY;
      const range = inner ? target.scrollHeight - target.clientHeight : Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
      scrollY = position;
      progress = Math.min(1, Math.max(0, position / range));
      if (layer.current) { layer.current.dataset.progress = progress.toFixed(3); layer.current.dataset.reducedMotion = String(reducedMotion.matches); }
      root.dataset.scrolled = String(window.scrollY > 36);
      root.style.setProperty('--scroll-progress', progress.toFixed(4));
      if (reducedMotion.matches) draw(0);
    };
    const resize = () => {
      width = window.innerWidth; height = window.innerHeight;
      ratio = Math.min(window.devicePixelRatio || 1, width < 700 ? 1.25 : 1.5);
      surface.width = Math.round(width * ratio); surface.height = Math.round(height * ratio);
      updateScroll(); draw(0);
    };
    const pointer = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || reducedMotion.matches) return;
      pointerX = event.clientX / width - .5;
      pointerY = event.clientY / height - .5;
      root.style.setProperty('--light-x', `${event.clientX / width * 100}%`);
      root.style.setProperty('--light-y', `${event.clientY / height * 100}%`);
    };
    function draw(time: number) {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const still = reducedMotion.matches;
      const p = still ? 0 : smoothedProgress;
      const t = still ? 0 : time * .000045;
      const px = still ? 0 : smoothX * 14;
      const py = still ? 0 : smoothY * 10;
      const base = ctx.createLinearGradient(0, 0, width * .7, height);
      base.addColorStop(0, '#070b11'); base.addColorStop(.55, '#101a25'); base.addColorStop(1, '#15212a');
      ctx.fillStyle = base; ctx.fillRect(0, 0, width, height);

      const glow = (x: number, y: number, radius: number, color: string) => {
        const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
        gradient.addColorStop(0, color); gradient.addColorStop(1, 'transparent');
        ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
      };
      glow(width * (.78 - p * .4) + px, height * (.68 - p * .35) + py, width * .68, `rgba(117,155,163,${.23 + p * .05})`);
      glow(width * (.77 - p * .12), height * (.96 - p * .55), width * .51, `rgba(180,133,89,${.22 - p * .06})`);
      glow(width * (.15 + p * .48), height * (.29 + p * .3), width * .45, 'rgba(72,94,127,.13)');

      // Different depths move at different rates as the page scrolls.
      for (const star of stars) {
        const x = (star.x * width + px * star.depth + Math.sin(t + star.phase) * 2 + width) % width;
        const y = (star.y * height - (still ? 0 : scrollY * .045 * star.depth) + py * star.depth + height * 100) % height;
        const alpha = (.13 + (Math.sin(t * 5 + star.phase) + 1) * .13) * (star.y < .8 ? 1 : .5);
        ctx.fillStyle = `rgba(229,236,239,${alpha})`;
        ctx.beginPath(); ctx.arc(x, y, star.r * (width < 600 ? .7 : 1), 0, Math.PI * 2); ctx.fill();
      }

      // A luminous sea horizon shifts upward and tilts with scroll.
      ctx.save();
      const horizonY = height * (1.55 - p * .48) + py;
      ctx.translate(width * (.6 - p * .08) + px, horizonY);
      ctx.rotate(-.13 + p * .12);
      const radiusX = width * 1.18, radiusY = height * (.68 + p * .08);
      const horizon = ctx.createLinearGradient(-radiusX, 0, radiusX, 0);
      horizon.addColorStop(0, 'rgba(163,195,207,0)'); horizon.addColorStop(.35, 'rgba(150,190,201,.26)');
      horizon.addColorStop(.67, 'rgba(244,213,175,.5)'); horizon.addColorStop(1, 'rgba(186,181,164,0)');
      ctx.strokeStyle = horizon; ctx.lineWidth = 1; ctx.shadowColor = '#b5d4da'; ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.ellipse(0, 0, radiusX, radiusY, 0, Math.PI, Math.PI * 2); ctx.stroke();
      ctx.shadowBlur = 0;
      for (let i = 1; i < 5; i++) {
        ctx.globalAlpha = .18 / i; ctx.lineWidth = .7;
        ctx.beginPath(); ctx.ellipse(0, i * 15, radiusX + i * 18, radiusY + i * 9, 0, Math.PI, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
      const shade = ctx.createLinearGradient(0, 0, 0, height);
      shade.addColorStop(0, 'rgba(4,7,12,.18)'); shade.addColorStop(.5, 'rgba(4,7,12,0)'); shade.addColorStop(1, 'rgba(4,7,12,.22)');
      ctx.fillStyle = shade; ctx.fillRect(0, 0, width, height);
    }
    const animate = (time: number) => {
      if (disposed) return;
      if (!document.hidden && !reducedMotion.matches && time - lastTime >= 32) {
        smoothedProgress += (progress - smoothedProgress) * .065;
        smoothX += (pointerX - smoothX) * .03; smoothY += (pointerY - smoothY) * .03;
        draw(time); lastTime = time;
      }
      if (!reducedMotion.matches) frame = window.requestAnimationFrame(animate);
    };
    const preferenceChanged = () => {
      window.cancelAnimationFrame(frame);
      if (layer.current) layer.current.dataset.reducedMotion = String(reducedMotion.matches);
      draw(0);
      if (!reducedMotion.matches) frame = window.requestAnimationFrame(animate);
    };
    resize(); if (!reducedMotion.matches) frame = window.requestAnimationFrame(animate);
    window.addEventListener('resize', resize);
    window.addEventListener('scroll', updateScroll, { passive: true, capture: true });
    window.addEventListener('pointermove', pointer, { passive: true });
    reducedMotion.addEventListener('change', preferenceChanged);
    return () => {
      disposed = true; window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize); window.removeEventListener('scroll', updateScroll, true);
      window.removeEventListener('pointermove', pointer); reducedMotion.removeEventListener('change', preferenceChanged);
      delete root.dataset.scrolled; root.style.removeProperty('--scroll-progress'); root.style.removeProperty('--light-x'); root.style.removeProperty('--light-y');
    };
  }, []);

  useEffect(() => { window.dispatchEvent(new Event('scroll')); }, [scene]);
  return <div className="atmosphere" ref={layer} aria-hidden="true" data-scene={scene} data-progress="0"><canvas ref={canvas} /><div className="atmosphere-grain" /></div>;
}
