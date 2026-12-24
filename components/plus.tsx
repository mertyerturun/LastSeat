import { tr } from '@/lib/locale';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ArrowLeft,
  BarChart3,
  Clapperboard,
  DoorOpen,
  Ticket,
  Wallet,
  Pause,
  Play,
} from 'lucide-react';
import { Brand, SeatMark } from './ui/brand';
import { films, filmFor } from '@/lib/films';
import { calendar, available } from '../src/boxoffice';
import { shortDate } from '@/lib/schedule';
import type { Member } from '@/lib/account';

export function Premiere() {
  const [visible, set] = useState(
    () =>
      !localStorage.getItem('ls:intro') &&
      !location.hash &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches &&
      !performance.getEntriesByType('navigation')[0]?.name.includes('screening='),
  );
  useEffect(() => {
    if (!visible) return;
    localStorage.setItem('ls:intro', '1');
    const timer = setTimeout(() => set(false), 2850);
    const skip = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Tab') set(false);
    };
    window.addEventListener('keydown', skip);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', skip);
    };
  }, [visible]);
  if (!visible) return null;
  return (
    <div className="premiere">
      <div className="house-rows" aria-hidden>
        {Array.from({ length: 55 }, (_, i) => (
          <i
            key={i}
            style={{ animationDelay: Math.floor(i / 11) * 85 + Math.abs((i % 11) - 5) * 48 + 'ms' }}
          />
        ))}
      </div>
      <div className="opening-sign">
        <Brand />
      </div>
      <button onClick={() => set(false)}>
        {tr('Skip intro')} <ArrowUpRight size={15} />
      </button>
    </div>
  );
}

export function ClubExtras({ member: m }: { member: Member }) {
  const points = m.tickets.reduce((s, t) => s + Math.floor((t.price ?? 0) / 10), 0);
  const levels = ['Bronze', 'Silver', 'Gold', 'Platinum'],
    goals = [0, 50, 125, 250];
  const rank = goals.filter((n) => points >= n).length - 1;
  const visits = m.tickets.filter((t) => t.usedAt);
  const year = (stamp: number) => new Date(stamp + 10800000).getUTCFullYear();
  const [season, change] = useState(year(Date.now()));
  const watched = visits.filter((t) => year(t.usedAt!) === season);
  const unique = new Map(watched.map((t) => [t.screening, filmFor(t.screening)]));
  const hours = Array.from(unique.values()).reduce((n, f) => {
    const [h, min] = f.runtime.match(/\d+/g)!.map(Number);
    return n + h * 60 + min;
  }, 0);
  return (
    <div className="perks">
      <div className="loyalty" data-rank={rank}>
        <SeatMark />
        <b>{tr(levels[rank])}</b>
        <span>
          {points} {tr('pts')}
        </span>
        <progress
          value={rank === 3 ? 1 : points - goals[rank]}
          max={rank === 3 ? 1 : goals[rank + 1] - goals[rank]}
        />
        <small>
          {rank === 3
            ? tr('Top tier')
            : goals[rank + 1] - points + tr(' pts → ') + tr(levels[rank + 1])}
        </small>
      </div>
      <details>
        <summary>
          <Clapperboard size={16} /> {tr('My year in cinema')} <b>{season}</b>
        </summary>
        <div className="year-switch">
          {Array.from(new Set([year(Date.now()), ...visits.map((t) => year(t.usedAt!))])).map(
            (y) => (
              <button key={y} aria-pressed={season === y} onClick={() => change(y)}>
                {y}
              </button>
            ),
          )}
        </div>
        <p>
          {unique.size} {tr('visits ·')} {Math.floor(hours / 60)}
          {tr('h')} {hours % 60}
          {tr('m ·')} {watched.length} {tr('admissions')}
        </p>
        <div className="shelf">
          {films.map((f) => {
            const count = Array.from(unique.values()).filter((movie) => movie.id === f.id).length;
            return (
              <div
                key={f.id}
                data-seen={!!count}
                style={{
                  backgroundImage: 'linear-gradient(transparent,#090712),url(' + f.art + ')',
                }}
              >
                <b>{f.title}</b>
                {count ? '× ' + count : '—'}
              </div>
            );
          })}
        </div>
        <p>
          {tr(
            'Checked-in screenings count once. Earn 1 point per ₺10 of ticket price. Cancelled tickets earn no points.',
          )}
        </p>
      </details>
    </div>
  );
}

type Show = { key: string; time: string; free: number; held: number; paused: boolean };
type Stats = {
  entries: number;
  cancelled: number;
  daily: { day: string; count: number; revenue: number }[];
  heat: Record<string, number>;
  films: number[];
  shows: Show[];
};
export function Manager({ exit }: { exit: () => void }) {
  const [date, day] = useState(calendar()[0]),
    [data, set] = useState<Stats>(),
    [error, fail] = useState(''),
    [pending, busy] = useState(false);
  const [metric, select] = useState<'count' | 'revenue'>('revenue');
  const version = useRef(0);
  async function refresh(s?: Show) {
    const seq = ++version.current;
    if (s) busy(true);
    try {
      const r = await fetch('/api/manager', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          date,
          ...(s && { action: 'sales', screening: s.key, paused: !s.paused }),
        }),
        signal: AbortSignal.timeout(8000),
      });
      const response = await r.json();
      if (seq !== version.current) return;
      if (!r.ok) {
        if (r.status === 403) set(undefined);
        fail(
          response.error === 'active_holds'
            ? tr('A customer is checking out. Wait for the hold to end.')
            : tr('Manager access required.'),
        );
      } else {
        fail('');
        set(response);
      }
    } catch {
      if (seq === version.current) fail(tr('Unable to refresh. Retrying…'));
    } finally {
      if (s) busy(false);
    }
  }
  useEffect(() => {
    if (pending) return;
    if (!data) void refresh();
    const t = setInterval(() => void refresh(), 5000);
    return () => clearInterval(t);
  }, [date, pending]);
  const latest = data?.daily.at(-1);
  const max = Math.max(1, ...(data?.daily.map((row) => row[metric]) ?? []));
  const heatMax = Math.max(1, ...Object.values(data?.heat ?? {}));
  return (
    <div className="manager">
      <div className="manager-bar">
        <Brand />
        <button onClick={exit}>
          <ArrowLeft size={16} /> {tr('Back to cinema')}
        </button>
      </div>
      <div className="manager-title">
        <div>
          <div className="overline">{tr('BOX OFFICE / ISTANBUL')}</div>
          <h1>{tr('Cinema Manager')}</h1>
        </div>
        <span>● {error ? tr('Paused') : tr('Live · 5s')}</span>
      </div>
      {error && <p role="alert">{error}</p>}
      {data && latest && (
        <>
          <div className="kpis">
            {[
              [Wallet, tr('Ticket revenue'), '₺' + latest.revenue],
              [Ticket, tr('Tickets sold'), latest.count],
              [DoorOpen, tr('Admissions'), data.entries],
              [BarChart3, tr('Cancellations'), data.cancelled],
            ].map(([Icon, label, n]) => {
              const Glyph = Icon as typeof Wallet;
              return (
                <div key={String(label)}>
                  <Glyph size={20} />
                  <span>{String(label)}</span>
                  <strong>{String(n)}</strong>
                </div>
              );
            })}
          </div>
          <div className="mgr-grid">
            <article>
              <div className="mgr-row">
                <h2>{tr('Last 7 days')}</h2>
                <div>
                  {(['revenue', 'count'] as const).map((k) => (
                    <button key={k} aria-pressed={metric === k} onClick={() => select(k)}>
                      {k === 'count' ? tr('Tickets') : tr('Revenue')}
                    </button>
                  ))}
                </div>
              </div>
              <div className="bars">
                {data.daily.map((r) => (
                  <div key={r.day}>
                    <b>
                      {metric === 'revenue' ? '₺' : ''}
                      {r[metric]}
                    </b>
                    <i style={{ height: 4 + (115 * r[metric]) / max }} />
                    {shortDate(r.day)}
                  </div>
                ))}
              </div>
              <p>
                {tr(
                  'Net public ticket sales by purchase date. Excludes snacks and race simulations.',
                )}
              </p>
            </article>
            <article>
              <h2>{tr('Popular films')}</h2>
              {films
                .map((f, i) => ({ f, n: data.films[i] }))
                .sort((a, b) => b.n - a.n)
                .map(({ f, n }) => (
                  <div className="popular" key={f.id}>
                    <i style={{ backgroundImage: 'url(' + f.art + ')' }} />
                    <strong>{f.title}</strong>
                    <b style={{ color: f.accent }}>{n}</b>
                  </div>
                ))}
            </article>
            <article>
              <h2>{tr('Seat heatmap')}</h2>
              <p>{tr('Tickets per seat · 7 days')}</p>
              <div className="heat">
                {Array.from({ length: 60 }, (_, i) => {
                  const seat = 'ABCDEF'[Math.floor(i / 10)] + ((i % 10) + 1),
                    n = data.heat[seat] ?? 0;
                  return (
                    <span
                      key={seat}
                      title={seat + ' · ' + n}
                      style={{
                        backgroundColor: 'rgba(186,148,255,' + (0.07 + (0.85 * n) / heatMax) + ')',
                        color: n / heatMax > 0.5 ? '#100c1c' : 'white',
                      }}
                    >
                      {seat}
                    </span>
                  );
                })}
              </div>
              <p>0 — {heatMax}+</p>
            </article>
            <article>
              <div className="mgr-row">
                <h2>{tr('Showtimes')}</h2>
                <select
                  value={date}
                  disabled={pending}
                  aria-label={tr('Date')}
                  onChange={(e) => {
                    set(undefined);
                    day(e.target.value);
                  }}
                >
                  {calendar().map((d) => (
                    <option key={d} value={d}>
                      {shortDate(d)}
                    </option>
                  ))}
                </select>
              </div>
              <p>{tr('Free seats / capacity')}</p>
              {data.shows.map((s) => (
                <div className="mgr-show" key={s.key}>
                  <b>{s.time}</b>
                  <span>{filmFor(s.key).title}</span>
                  <small>{s.free}/60</small>
                  <button
                    disabled={pending || !available(s.key) || !!s.held}
                    onClick={() => {
                      if (!pending) void refresh(s);
                    }}
                  >
                    {s.paused ? <Play size={12} /> : <Pause size={12} />}
                    {!available(s.key) ? tr('Ended') : s.paused ? tr('Resume') : tr('Pause')}
                  </button>
                </div>
              ))}
            </article>
          </div>
        </>
      )}
    </div>
  );
}
