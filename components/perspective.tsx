import { tr } from '@/lib/locale';
import { useEffect, useState, useRef } from 'react';
import {
  Lamp,
  Maximize2,
  Minimize2,
  Move,
  Scan,
  ArrowUp,
  Sparkles,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { geometry, profiles, recommend } from '@/lib/sightlines';
import type { auditorium } from '@/lib/auditorium';

import type { Film } from '@/lib/films';
type Room = ReturnType<typeof auditorium>;
type Props = {
  selected: boolean;
  film: Film;
  preset: number;
  setPreset: (preset: number) => void;
  seat: string;
  open: string[];
  pick: (code: string) => void;
  disabled: boolean;
};
export function Perspective({
  film,
  preset,
  setPreset,
  seat,
  open,
  pick,
  disabled,
  selected,
}: Props) {
  function choosePreset(i: number) {
    if (disabled) return;
    const next = recommend(open, i, seat);
    if (!next) return;
    setPreset(i);
    pick(next);
  }
  const [lit, light] = useState(false);
  const [large, expand] = useState(false);
  const [status, state] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const node = useRef<HTMLCanvasElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const room = useRef<Room | null>(null);
  const current = useRef(seat);
  current.current = seat;
  const pos = geometry(seat);
  const best = recommend(open, preset, seat);
  const index = open.indexOf(seat);
  const jump = (step: number) => {
    if (open.length)
      pick(
        open[
          index === -1
            ? step === 1
              ? 0
              : open.length - 1
            : (index + step + open.length) % open.length
        ],
      );
  };
  useEffect(() => {
    const canvas = node.current!;
    let live = true;
    const observer = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        try {
          const { auditorium } = await import('@/lib/auditorium');
          if (!live) return;
          room.current = auditorium(canvas, current.current, film);
          room.current.lights(false);
          state('ready');
        } catch {
          if (live) state('fallback');
        }
      },
      { rootMargin: '360px' },
    );
    observer.observe(canvas);
    return () => {
      live = false;
      observer.disconnect();
      room.current?.dispose();
      room.current = null;
    };
  }, []);
  useEffect(() => {
    room.current?.move(seat);
  }, [seat]);
  useEffect(() => {
    if (!large) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') expand(false);
    };
    document.addEventListener('keydown', escape);
    document.body.classList.add('watching');
    return () => {
      document.removeEventListener('keydown', escape);
      document.body.classList.remove('watching');
    };
  }, [large]);
  const fallback = status === 'fallback';
  return (
    <section className="wrap perspective" id="view">
      <div className="overline">
        <span />
        {tr('Screen')} {film.screen} · {film.title}
      </div>
      <div className="feature-title">
        <h2>{tr('From your seat')}</h2>
        <a href="#seats">
          {tr('Seat map')} <ArrowUp size={15} />
        </a>
      </div>
      <div className="experience">
        <div
          ref={host}
          className={'viewport ' + (large ? 'wide' : '')}
          onKeyDown={(e) => {
            if (disabled) return;
            if (e.key === 'ArrowLeft') jump(-1);
            if (e.key === 'ArrowRight') jump(1);
          }}
        >
          <canvas aria-label={'Virtual view from ' + seat} ref={node} tabIndex={0} />
          {status !== 'ready' && (
            <div className="standby">
              {fallback
                ? tr('3D unavailable · Viewing angles below')
                : tr('Opening the auditorium…')}
            </div>
          )}
          <div className="view-hud">
            <strong>
              {tr('Seat')} {seat}
            </strong>
            <div>
              {status === 'ready' && (
                <>
                  <button
                    title={tr('House lights')}
                    aria-label={tr('House lights')}
                    aria-pressed={lit}
                    onClick={() => {
                      light(!lit);
                      room.current?.lights(!lit);
                    }}
                  >
                    <Lamp />
                  </button>
                  <button
                    title={tr('Center camera')}
                    aria-label={tr('Center camera')}
                    onClick={() => room.current?.center()}
                  >
                    <Scan />
                  </button>
                </>
              )}
              <button
                title={large ? 'Exit wide view' : 'Wide view'}
                aria-label={large ? 'Exit wide view' : 'Wide view'}
                onClick={() => expand(!large)}
              >
                {large ? <Minimize2 /> : <Maximize2 />}
              </button>
            </div>
          </div>
          <div className="bottom-hud">
            <button
              disabled={disabled || !open.length}
              onClick={() => jump(-1)}
              aria-label={tr('Previous open seat')}
            >
              <ChevronLeft />
            </button>
            <span>
              {!fallback && <Move size={15} />}{' '}
              {fallback ? tr('Browse seats') : tr('Drag to look around')}
            </span>
            <button
              disabled={disabled || !open.length}
              onClick={() => jump(1)}
              aria-label={tr('Next open seat')}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
        <div className="guide">
          <h3>{tr('Find your sweet spot')}</h3>
          <div className="switches">
            {profiles.map((p, i) => (
              <button
                key={tr(p.title)}
                aria-pressed={preset === i}
                disabled={disabled || !open.length}
                onClick={() => choosePreset(i)}
              >
                {tr(p.title)}
              </button>
            ))}
          </div>
          <p>{tr(profiles[preset].description)}</p>
          <div className="reading" aria-live="polite" aria-atomic="true" key={seat}>
            <span className="sr-only">
              {tr('Seat')} {seat}
            </span>
            <div>
              <b>{pos.distance.toFixed(1)} m</b>
              {tr('To screen')}
            </div>
            <div>
              <b>{pos.angle.toFixed(0)}°</b>
              {tr('Screen width')}
            </div>
            <div>
              <b>{pos.offset.toFixed(0)}°</b>
              {tr('Off center')}
            </div>
          </div>
          {selected && best && best === seat ? (
            <a className="pill glass" href="#seats">
              <Sparkles size={16} />
              {tr('Best match ·')} {seat}
              <ArrowUp size={15} />
            </a>
          ) : (
            <button className="pill glass" disabled={disabled || !best} onClick={() => pick(best)}>
              <Sparkles size={16} />
              {!best ? tr('Sold out') : tr('Select best match · ') + best}
            </button>
          )}
          <small>
            {tr('Model estimates · Targets')} {profiles[preset].target}
            {tr('° and favors central seats.')}
          </small>
        </div>
      </div>
    </section>
  );
}
