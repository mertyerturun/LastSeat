import { Component, type ReactNode, useEffect, useState, useRef } from 'react';
import type { Application } from '@splinetool/runtime';
import { Pause, Play, ArrowDown, Volume2, VolumeX, X } from 'lucide-react';
import { SplineScene } from '@/components/ui/splite';
import { Card } from '@/components/ui/card';
import { Spotlight } from '@/components/ui/spotlight';

import { StepFilm, Weather } from './films';
import type { Film } from '@/lib/films';
const scene = 'https://prod.spline.design/kZDDjO5HuC9GJUM2/scene.splinecode';
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function soundtrack(film: Film) {
  const ctx = new AudioContext();
  const out = ctx.createGain();
  out.gain.value = 0.14;
  out.connect(ctx.destination);
  const play = (pitch: number, at: number, length: number, level: number) => {
    const tone = ctx.createOscillator(),
      gain = ctx.createGain(),
      t = ctx.currentTime + at;
    tone.frequency.value = pitch;
    tone.type = 'sine';
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + length * 0.18);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    tone.connect(gain).connect(out);
    tone.start(t);
    tone.stop(t + length);
  };
  film.notes.forEach((base, i) => {
    if (film.id === 'nightshift') {
      for (let n = 0; n < 16; n++)
        play(base * (n % 4 === 3 ? 3 : 2), i * 4 + n * 0.25, 0.24, n % 4 === 0 ? 0.52 : 0.23);
    } else if (film.id === 'sunward') {
      [4, 5, 6, 8, 10, 8, 6, 5].forEach((tone, n) =>
        play(base * tone, i * 4 + n * 0.48, 1.25, 0.21),
      );
    }
    [1, 2, 3, 4.005, 6, 8].forEach((ratio, k) =>
      play(base * ratio, i * 4 + k * 0.095, 6, 0.5 / (k + 1)),
    );
    [8, 12, 16].forEach((ratio, k) => play(base * ratio, i * 4 + k * 0.78 + 0.6, 2.8, 0.08));
  });
  return {
    mute: (value: boolean) => out.gain.setTargetAtTime(value ? 0 : 0.14, ctx.currentTime, 0.05),
    end: () => ctx.close(),
  };
}

export function SplineSceneBasic({
  film,
  change,
  disabled,
}: {
  film: Film;
  change: (index: number) => void;
  disabled: boolean;
}) {
  const captions = [...film.captions, film.title.toUpperCase()];
  const host = useRef<HTMLDivElement>(null);
  const [app, loaded] = useState<Application>();
  const [paused, pause] = useState(
    () =>
      document.body.classList.contains('paused') ||
      matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [visible, show] = useState(true);
  const [teaser, setTeaser] = useState(false);
  const [shot, setShot] = useState(0);
  const [silent, mute] = useState(false);
  const sound = useRef<ReturnType<typeof soundtrack> | null>(null);
  const trailerButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const io = new IntersectionObserver(([entry]) => show(entry.isIntersecting));
    io.observe(host.current!);
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => pause(media.matches);
    media.addEventListener('change', sync);
    return () => {
      io.disconnect();
      media.removeEventListener('change', sync);
    };
  }, []);
  useEffect(() => {
    if (!app) return;
    const update = () => {
      if (!visible || paused || document.hidden) app.stop();
      else app.play();
    };
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, [visible, paused, app]);
  useEffect(() => {
    document.body.classList.toggle('paused', paused);
  }, [paused]);
  useEffect(() => {
    if (!teaser) return;
    document.body.classList.add('watching');
    closeButton.current?.focus();
    const start = performance.now();
    const tick = setInterval(() => {
      const next = Math.floor((performance.now() - start) / 4000);
      if (next > 3) setTeaser(false);
      else setShot(next);
    }, 120);
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') setTeaser(false);
      if (e.key === 'Tab') {
        e.preventDefault();
        const btn = closeButton.current;
        const other = btn?.previousElementSibling as HTMLButtonElement;
        (document.activeElement === btn ? other : btn)?.focus();
      }
    }
    document.addEventListener('keydown', key);
    return () => {
      clearInterval(tick);
      document.removeEventListener('keydown', key);
      document.body.classList.remove('watching');
      void sound.current?.end();
      sound.current = null;
      trailerButton.current?.focus({ preventScroll: true });
    };
  }, [teaser]);
  function start() {
    setShot(0);
    mute(false);
    if (window.AudioContext) sound.current = soundtrack(film);
    setTeaser(true);
  }
  return (
    <div ref={host} className="hero-wrap">
      <Card
        className={'hero rounded-none ' + (teaser ? 'teaser shot-' + shot : '')}
        role={teaser ? 'dialog' : undefined}
        aria-modal={teaser || undefined}
        aria-label={film.title + (teaser ? ' teaser' : '')}
      >
        <div className="universe" aria-hidden>
          {film.id === 'afterlight' ? (
            <>
              <div className="nebula" />
              <Spotlight fill="#d5baff" className="opacity-40" />
              <div className="eclipse">
                <i />
                <b />
              </div>
              <div className="stars">
                {Array.from({ length: 44 }, (_, i) => (
                  <i
                    key={i}
                    style={{
                      left: ((i * 77.13) % 100) + '%',
                      top: ((i * 57.35) % 91) + '%',
                      animationDelay: -i * 0.6 + 's',
                    }}
                  />
                ))}
              </div>
              <div className={'android ' + (app ? 'lit' : '')}>
                <img className="standin" src="/android.png" alt="" />
                <SceneBoundary>
                  <SplineScene
                    scene={scene}
                    className="h-full w-full"
                    onLoad={(a) => {
                      a.setGlobalEvents(true);
                      loaded(a);
                    }}
                  />
                </SceneBoundary>
              </div>
            </>
          ) : (
            <Weather film={film} running={visible && !paused} />
          )}
        </div>
        <div className="shade" />
        {teaser ? (
          <div className="trailer flex items-center justify-center">
            <div className="flex items-center gap-3 absolute top-6 right-6">
              <button
                className="round"
                aria-label={silent ? 'Unmute' : 'Mute'}
                onClick={() => {
                  sound.current?.mute(!silent);
                  mute(!silent);
                }}
              >
                {silent ? <VolumeX /> : <Volume2 />}
              </button>
              <button
                className="round"
                aria-label="Close teaser"
                ref={closeButton}
                onClick={() => setTeaser(false)}
              >
                <X />
              </button>
            </div>
            <div className="caption" key={shot}>
              {captions[shot]}
            </div>
            <div className="progress" />
          </div>
        ) : (
          <div className="wrap film">
            <div className="kicker flex items-center gap-3">
              <span />
              Now showing <StepFilm film={film} change={change} disabled={disabled} />
            </div>
            <h1 aria-live="polite">{film.title}</h1>
            <div className="meta flex items-center">
              <b>{film.rating}</b>2026
              <i />
              {film.genre}
              <i />
              {film.runtime}
              <i />
              English
            </div>
            <p>{film.description}</p>
            <div className="flex items-center actions">
              <a className="white pill" href="#seats">
                Choose seat <ArrowDown size={17} />
              </a>
              <button ref={trailerButton} className="glass pill" onClick={start}>
                <Play size={15} fill="currentColor" />
                Play teaser
              </button>
            </div>
            <button
              className="round motion"
              aria-label={paused ? 'Play animations' : 'Pause animations'}
              onClick={() => pause(!paused)}
            >
              {paused ? <Play /> : <Pause />}
            </button>
          </div>
        )}
      </Card>
    </div>
  );
}
