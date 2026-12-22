import { useEffect, useRef } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { films, type Film } from '@/lib/films';

type Selector = { change: (i: number) => void; disabled: boolean };
export function StepFilm({ film, change, disabled }: Selector & { film: Film }) {
  const index = films.indexOf(film);
  return (
    <div className="film-step">
      <button
        disabled={disabled}
        aria-label="Previous film"
        onClick={() => change((index + films.length - 1) % films.length)}
      >
        <ChevronLeft size={16} />
      </button>
      <span>
        {film.screen} / 0{films.length}
      </span>
      <button
        disabled={disabled}
        aria-label="Next film"
        onClick={() => change((index + 1) % films.length)}
      >
        <ChevronRight size={16} />
      </button>
    </div>
  );
}
export function FilmStrip({ index, change, disabled }: Selector & { index: number }) {
  return (
    <div className="wrap programme" role="group" aria-label="Choose a film">
      {films.map((movie, i) => (
        <button
          key={movie.id}
          data-movie={movie.id}
          disabled={disabled}
          onClick={() => change(i)}
          aria-pressed={index === i}
        >
          <span className="mini-scene" style={{ backgroundImage: 'url(' + movie.art + ')' }}>
            {i === 0 && <img src="/android.png" alt="" />}
          </span>
          <span className="programme-copy">
            <strong>{movie.title}</strong>
            <small>
              {movie.genre} <i /> {movie.time}
            </small>
          </span>
          {i === index ? (
            <span className="film-check">
              <Check size={14} />
            </span>
          ) : (
            <ChevronRight size={17} />
          )}
        </button>
      ))}
    </div>
  );
}
// Only the active, visible poster draws frames.
export function Weather({ film, running }: { film: Film; running: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const object = useRef<HTMLCanvasElement>(null);
  const view = useRef<ReturnType<typeof import('@/lib/vehicles').vehicle> | null>(null);
  const rain = film.id === 'nightshift';
  useEffect(() => {
    const canvas = object.current!,
      stage = canvas.parentElement!;
    let alive = true;
    const plate = new Image();
    plate.src = '/' + film.id + '-plate.webp';
    const restore = () => {
      stage.style.backgroundImage = 'url(' + film.art + ')';
      canvas.style.visibility = 'hidden';
    };
    canvas.addEventListener('webglcontextlost', restore);
    const observer = new ResizeObserver(() => view.current?.render(0, 0, 0));
    Promise.all([import('@/lib/vehicles'), plate.decode()])
      .then(([{ vehicle }]) => {
        if (!alive) return;
        view.current = vehicle(canvas, rain);
        view.current.render(0, 0, 0);
        stage.style.backgroundImage = 'url(' + plate.src + ')';
        canvas.style.visibility = 'visible';
        observer.observe(canvas);
      })
      .catch(() => {
        if (alive) restore();
      });
    return () => {
      alive = false;
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', restore);
      view.current?.dispose();
      view.current = null;
    };
  }, [film, rain]);
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d');
    if (!ctx || !running) return;
    const hero = canvas.closest<HTMLElement>('.hero')!;
    const stage = canvas.parentElement!;
    const rays = stage.querySelector<HTMLElement>('.atmosphere')!;
    let targetX = 0.5,
      targetY = 0.5,
      px = 0.5,
      py = 0.5,
      active = false,
      strength = 0;
    function follow(event: PointerEvent) {
      const bounds = hero.getBoundingClientRect();
      if (!bounds.width || !h || hero.classList.contains('teaser')) return;
      targetX = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
      targetY = Math.max(0, Math.min(1, (event.clientY - bounds.top) / h));
      active = true;
    }
    function reset() {
      active = false;
      targetX = targetY = 0.5;
    }
    function release(e: PointerEvent) {
      if (e.pointerType !== 'mouse') reset();
    }
    hero.addEventListener('pointermove', follow);
    hero.addEventListener('pointerdown', follow);
    hero.addEventListener('pointerleave', reset);
    hero.addEventListener('pointercancel', reset);
    hero.addEventListener('pointerup', release);
    window.addEventListener('blur', reset);
    let w = 0,
      h = 0,
      frame = 0,
      previous = 0;
    const resize = new ResizeObserver(() => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      const scale = Math.min(1.5, window.devicePixelRatio);
      canvas.width = w * scale;
      canvas.height = h * scale;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    });
    resize.observe(canvas);
    const seeds = Array.from({ length: rain ? 480 : 84 }, () => ({
      x: Math.random(),
      y: Math.random(),
      depth: Math.random(),
    }));
    const ripples = seeds.slice(0, 50);
    const paint = (ms: number) => {
      frame = requestAnimationFrame(paint);
      if (ms - previous < 30 || !w || !h) return;
      const ease = 1 - Math.exp(-(ms - previous) / 145);
      previous = ms;
      if (hero.classList.contains('teaser') && active) reset();
      px += (targetX - px) * ease;
      py += (targetY - py) * ease;
      strength += ((active ? 1 : 0) - strength) * ease;
      const dx = px * 2 - 1,
        dy = py * 2 - 1;
      stage.style.transform = 'translate3d(' + -dx * 1.8 + '%,' + -dy * 2.4 + '%,0) scale(1.055)';
      rays.style.rotate = dx * (rain ? 2 : 13) + 'deg';
      const time = ms / 1000;
      const box = object.current!;
      const orbit = Math.max(
        -1,
        Math.min(1, ((px * w - box.offsetLeft) / box.offsetWidth) * 2 - 1),
      );
      view.current?.render((orbit * 0.74 + dx * 0.26) * strength, dy, time);
      ctx.clearRect(0, 0, w, h);
      const mx = px * w,
        my = py * h;
      if (strength > 0.005) {
        ctx.save();
        ctx.globalAlpha = strength;
        ctx.translate(mx, my);
        ctx.scale(1, rain ? 0.43 : 1);
        const radius = Math.min(205, w * 0.32);
        const light = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
        light.addColorStop(0, rain ? '#78efff99' : '#ffefaccc');
        light.addColorStop(0.32, rain ? '#23caff46' : '#ffb43161');
        light.addColorStop(1, 'transparent');
        ctx.fillStyle = light;
        ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
        ctx.restore();
      }
      if (rain) {
        ctx.strokeStyle = '#b5efff';
        for (const drop of seeds) {
          const d = drop.depth,
            speed = 520 + d * 530;
          const y = (drop.y * h + time * speed) % (h + 40);
          const slope = 0.19 - dx * 0.25;
          const x = (drop.x * w + w + (h * 0.5 - y) * slope) % w;
          ctx.globalAlpha = 0.08 + d * 0.25;
          ctx.lineWidth = 0.5 + d * 0.8;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + slope * (8 + d * 18), y - 8 - d * 18);
          ctx.stroke();
        }
        for (const ripple of ripples) {
          const t = (time * 1.9 + ripple.depth) % 1;
          ctx.globalAlpha = 0.38 * (1 - t);
          ctx.beginPath();
          ctx.ellipse(
            ripple.x * w,
            h * (0.79 + ripple.y * 0.2),
            t * 15,
            t * 2.5,
            0,
            0,
            Math.PI * 2,
          );
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = '#ffe39b';
        // Wind carries a cluster of motes around the pointer.
        for (let i = 0; i < 22 && strength > 0.005; i++) {
          const angle = i * 2.4 + time * (0.75 + seeds[i].depth);
          const radius = 14 + seeds[i].x * 78;
          ctx.globalAlpha = strength * (0.6 + 0.4 * Math.sin(time * 3 + i));
          ctx.beginPath();
          ctx.arc(
            mx + Math.cos(angle) * radius,
            my + Math.sin(angle) * radius * 0.68,
            1 + seeds[i].depth * 2,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
        for (const seed of seeds) {
          const x = (seed.x * w + time * (14 + seed.depth * 26)) % w;
          const y = (seed.y * h + h - ((time * 18) % h) + Math.sin(time + seed.x * 9) * 14) % h;
          ctx.globalAlpha = 0.5 + 0.36 * Math.sin(seed.y * 54 + time * 2);
          ctx.beginPath();
          ctx.arc(x, y, seed.depth * 2 + 0.4, 0, 7);
          ctx.fill();
        }
        // Individual wing beats, with a slower glide for the trailing birds.
        ctx.globalAlpha = 0.79;
        ctx.fillStyle = '#502319';
        for (let i = 0; i < 7; i++) {
          const x = w + 80 - ((time * 44 + 180) % (w + 360)) + i * 31;
          const y = h * (0.37 + dy * 0.23) + Math.sin(i * 7.74) * 31 + Math.sin(time * 0.8 + i) * 7;
          const s = 6 + ((i * 13) % 6),
            beat = Math.sin(time * 6 + i * 3) * s * 0.7;
          ctx.beginPath();
          ctx.moveTo(x - s, y - beat);
          ctx.quadraticCurveTo(x - s * 0.4, y - 4, x, y);
          ctx.quadraticCurveTo(x + s * 0.4, y - 4, x + s, y - beat);
          ctx.quadraticCurveTo(x + s * 0.3, y - 1, x, y + 2);
          ctx.quadraticCurveTo(x - s * 0.3, y - 1, x - s, y - beat);
          ctx.fill();
        }
      }
    };
    frame = requestAnimationFrame(paint);
    return () => {
      cancelAnimationFrame(frame);
      hero.removeEventListener('pointermove', follow);
      hero.removeEventListener('pointerdown', follow);
      hero.removeEventListener('pointerleave', reset);
      hero.removeEventListener('pointercancel', reset);
      hero.removeEventListener('pointerup', release);
      window.removeEventListener('blur', reset);
      stage.style.transform = '';
      view.current?.render(0, 0, 0);
      rays.style.rotate = '';
      resize.disconnect();
      ctx.clearRect(0, 0, w, h);
    };
  }, [rain, running]);
  return (
    <div className="weather" style={{ backgroundImage: 'url(' + film.art + ')' }}>
      <div className="atmosphere" />
      <canvas className="vehicle" ref={object} />
      <canvas ref={ref} />
    </div>
  );
}
