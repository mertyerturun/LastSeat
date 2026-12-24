import { tr } from '@/lib/locale';
import { useState, useEffect } from 'react';
import { ArrowUpRight, Play, Pause, RotateCcw, SkipBack, SkipForward } from 'lucide-react';
import { modes, type Result } from '@/lib/cinema';

export type Race = { seat: string; mode: number; list: Result[]; time: string };
export function savedRaces(key: string): Race[] {
  try {
    return JSON.parse(sessionStorage.getItem(key) || '[]');
  } catch {
    return [];
  }
}
export function Replay({ races }: { races: Race[] }) {
  const [which, set] = useState(0);
  return (
    <section id="replay" className="wrap replay">
      <div className="overline">
        <span />
        {tr('Transaction replay')}
      </div>
      <div className="feature-title">
        <h2>{tr('Inside the race')}</h2>
        <select
          aria-label={tr('Race history')}
          value={which}
          onChange={(e) => set(Number(e.target.value))}
        >
          {races.map((r, i) => (
            <option value={i} key={i}>
              {r.seat} · {tr(modes[r.mode].name)} · {r.time}
            </option>
          ))}
        </select>
      </div>
      <Timeline key={which} race={races[which]} />
    </section>
  );
}
function Timeline({ race }: { race: Race }) {
  const events = race.list
    .flatMap((r) => (r.events || []).map((e) => ({ ...e, r })))
    .sort((a, b) => a.at - b.at);
  const [index, seek] = useState(Math.max(0, events.length - 1));
  const [playing, play] = useState(false);
  useEffect(() => {
    if (!playing) return;
    if (index >= events.length - 1) {
      play(false);
      return;
    }
    const timer = setTimeout(() => seek((i) => i + 1), events.length > 15 ? 130 : 600);
    return () => clearTimeout(timer);
  }, [index, playing, events.length]);
  if (!events.length)
    return <p>{tr('No database steps were returned. Check the HTTP responses above.')}</p>;
  const now = events[index],
    commit = events.slice(0, index + 1).find((e) => e.step === 'Commit');
  const done = index === events.length - 1;
  const descriptions: Record<string, string> = {
    Lock: 'SQLite granted a write lock to this request.',
    Insert: 'The ticket row exists inside a transaction. It can still be undone.',
    'Payment failed': 'The payment drill interrupted checkout before commit.',
    Conflict: 'The screening and seat already have a ticket. No new row was inserted.',
    Rollback:
      now.r.status === 503
        ? 'The uncommitted sale was undone. The seat is free again.'
        : 'The failed attempt closed without creating another ticket.',
    Commit: 'The database saved the ticket. Other buyers can no longer claim this seat.',
  };
  const finished = events.slice(0, index + 1).filter((e) => e.step === 'Conflict').length;
  const scrub = (to: number) => {
    play(false);
    seek(to);
  };
  return (
    <div className="timeline">
      <div className="trace-main">
        <div className="trace-title">
          <span>
            {race.seat} · {commit ? tr('Sold to ') + commit.r.client : tr('No commit yet')}
          </span>
          <span>+{(now.at - events[0].at).toFixed(3)} ms</span>
        </div>
        <div className="markers">
          {events.map((e, i) => (
            <button
              key={i}
              aria-label={tr('Buyer ') + e.r.client + ' · ' + e.step}
              aria-current={i === index ? 'step' : undefined}
              title={e.r.client + ' · ' + e.step}
              className={
                (i > index ? 'ahead ' : '') +
                (e.step === 'Commit'
                  ? 'success'
                  : ['Rollback', 'Payment failed', 'Conflict'].includes(e.step)
                    ? 'reject'
                    : 'normal')
              }
              onClick={() => scrub(i)}
            />
          ))}
        </div>
        <input
          className="scrub"
          type="range"
          min="0"
          max={events.length - 1}
          value={index}
          aria-label={tr('Replay step')}
          onChange={(e) => scrub(+e.target.value)}
        />
        <div className="transport">
          <button
            aria-label={tr('Previous step')}
            disabled={index === 0}
            onClick={() => scrub(index - 1)}
          >
            <SkipBack size={17} />
          </button>
          <button
            aria-label={playing ? tr('Pause replay') : tr('Play replay')}
            className="playback"
            onClick={() => {
              if (done) seek(0);
              play(!playing);
            }}
          >
            {playing ? <Pause size={17} /> : done ? <RotateCcw size={18} /> : <Play size={16} />}
          </button>
          <button aria-label={tr('Next step')} disabled={done} onClick={() => scrub(index + 1)}>
            <SkipForward size={17} />
          </button>
          <small>
            {tr('Step')} {index + 1} / {events.length} · {finished} {tr('conflicts')}
          </small>
        </div>
        <small>{tr('Server timestamps · Steps spaced evenly for playback.')}</small>
      </div>
      <div className="trace-info">
        <span>
          {tr('Buyer')} {now.r.client} · HTTP {now.r.status}
        </span>
        <h3>{now.step}</h3>
        <p>{tr(descriptions[now.step])}</p>
        {now.r.traceId && (
          <a href={'http://127.0.0.1:16686/trace/' + now.r.traceId} target="_blank" rel="noopener">
            Jaeger <ArrowUpRight size={15} />
          </a>
        )}
        <a
          href={
            'http://127.0.0.1:' +
            (location.port === '8181' ? '3011' : '3000') +
            '/d/lastseat/lastseat?from=now-24h&to=now&var-search=' +
            encodeURIComponent(now.r.id)
          }
          target="_blank"
          rel="noopener"
        >
          {tr('Find request in Grafana')} <ArrowUpRight size={15} />
        </a>
      </div>
    </div>
  );
}
