import { useEffect, useRef } from 'react';

export function Embers() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cvEl: HTMLCanvasElement = cv;

    const cx = cvEl.getContext('2d')!;
    let W = 0, H = 0;
    const dpr = Math.min(devicePixelRatio || 1, 2);

    type Particle = { x: number; y: number; r: number; v: number; dx: number; a: number; ph: number };
    const P: Particle[] = [];

    function size() {
      const r = cvEl.getBoundingClientRect();
      W = r.width;
      H = r.height;
      cvEl.width = W * dpr;
      cvEl.height = H * dpr;
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function mk(init: boolean): Particle {
      return {
        x: Math.random() * W,
        y: init ? Math.random() * H : H + 10,
        r: Math.random() * 1.8 + 0.5,
        v: Math.random() * 0.5 + 0.2,
        dx: (Math.random() - 0.5) * 0.3,
        a: Math.random() * 0.6 + 0.2,
        ph: Math.random() * 6,
      };
    }

    size();
    for (let i = 0; i < 46; i++) P.push(mk(true));
    const onResize = () => size();
    addEventListener('resize', onResize);

    let vis = true;
    const io = new IntersectionObserver((e) => { vis = e[0].isIntersecting; });
    io.observe(cv);

    let rafId: number;
    function loop(t: number) {
      rafId = requestAnimationFrame(loop);
      if (!vis) return;
      cx.clearRect(0, 0, W, H);
      P.forEach((p, i) => {
        p.y -= p.v;
        p.x += p.dx + Math.sin(t / 900 + p.ph) * 0.25;
        if (p.y < -10) { P[i] = mk(false); return; }
        const k = Math.max(0, Math.min(1, p.y / H));
        cx.beginPath();
        cx.fillStyle = `rgba(255,${(120 + k * 90) | 0},70,${p.a * k})`;
        cx.arc(p.x, p.y, p.r, 0, 6.283);
        cx.fill();
      });
    }
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      removeEventListener('resize', onResize);
      io.disconnect();
    };
  }, []);

  return <canvas id="embers" aria-hidden="true" ref={canvasRef} />;
}
