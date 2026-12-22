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
// Only the active, visible poster draws frames. All motion is independent of the still.
export function Weather({ film, running }: { film: Film; running: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const rain = film.id === 'nightshift';
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d');
    if (!ctx || !running) return;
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
      previous = ms;
      const time = ms / 1000;
      ctx.clearRect(0, 0, w, h);
      if (rain) {
        ctx.strokeStyle = '#b5efff';
        for (const drop of seeds) {
          const d = drop.depth,
            speed = 520 + d * 530;
          const y = (drop.y * h + time * speed) % (h + 40);
          const x = (drop.x * w + w - y * 0.19) % w;
          ctx.globalAlpha = 0.08 + d * 0.25;
          ctx.lineWidth = 0.5 + d * 0.8;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 1.4 + d * 3.6, y - 8 - d * 18);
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
          const y = h * 0.37 + Math.sin(i * 7.74) * 31 + Math.sin(time * 0.8 + i) * 7;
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
      resize.disconnect();
      ctx.clearRect(0, 0, w, h);
    };
  }, [rain, running]);
  return (
    <div className="weather" style={{ backgroundImage: 'url(' + film.art + ')' }}>
      <div className="atmosphere" />
      <canvas ref={ref} />
    </div>
  );
}
