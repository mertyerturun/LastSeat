import { tr } from '@/lib/locale';
import { category, partner, priceFor } from '../src/boxoffice';
import { useRef, useState, useEffect } from 'react';
import {
  CalendarDays,
  Clock3,
  Check,
  ArrowRight,
  Popcorn,
  CupSoda,
  Minus,
  Plus,
  X,
  TicketCheck,
  Armchair,
  Clapperboard,
} from 'lucide-react';
import {
  available,
  calendar,
  showInfo,
  showKey,
  times,
  fares,
  snacks,
  quote,
  maxTickets,
} from '../src/boxoffice';
import { filmFor } from '@/lib/films';
import { shortDate, upcoming } from '@/lib/schedule';
import type { Ticket } from '@/lib/cinema';

export function Schedule({
  screening,
  select,
  disabled,
}: {
  screening: string;
  select: (key: string) => void;
  disabled: boolean;
}) {
  const film = filmFor(screening),
    info = showInfo(screening),
    days = calendar(),
    day = info?.date ?? showInfo(upcoming(film.screen))!.date;
  const [availability, show] = useState<
    { key: string; free: number; paused: boolean; time: string }[]
  >([]);
  useEffect(() => {
    let active = true;
    show([]);
    const reload = () =>
      fetch('/api/programme?screen=' + film.screen + '&date=' + day)
        .then((r) => r.json())
        .then((r) => {
          if (active) show(r.shows ?? []);
        })
        .catch(() => {});
    void reload();
    const id = setInterval(reload, 6000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [film.screen, day, screening]);
  const alternatives = availability
    .filter((a) => available(a.key) && a.key !== screening && !a.paused && a.free)
    .sort((a, b) => b.free - a.free);
  return (
    <section className="wrap showtimes" id="seats" aria-label={tr('Showtimes')}>
      <div className="dates">
        <div className="when">
          <CalendarDays size={17} /> {tr('Date')}
        </div>
        <div className="days">
          {days.map((date, i) => {
            const next = upcoming(film.screen, date);
            const same = showKey(date, info?.slot ?? -1, film.screen);
            return (
              <button
                key={date}
                aria-pressed={info?.date === date}
                disabled={disabled || !next}
                onClick={() => select(available(same) ? same : next)}
              >
                <small>
                  {i === 0
                    ? tr('Today')
                    : i === 1
                      ? tr('Tomorrow')
                      : new Date(date + 'T12:00:00Z').toLocaleDateString(
                          document.documentElement.lang,
                          {
                            weekday: 'short',
                            timeZone: 'UTC',
                          },
                        )}
                </small>
                <strong>{shortDate(date)}</strong>
              </button>
            );
          })}
        </div>
      </div>
      <div className="times">
        <div className="when">
          <Clock3 size={17} />
          {tr('Time')}
        </div>
        <div className="slots">
          {times[Number(film.screen) - 1].map((time, i) => {
            const key = showKey(day, i, film.screen);
            const status = availability.find((a) => a.key === key);
            return (
              <button
                key={key}
                disabled={disabled || !available(key) || status?.paused || status?.free === 0}
                aria-pressed={key === screening}
                onClick={() => select(key)}
              >
                {time}
                <small className="fill-stat">
                  {status
                    ? status.paused
                      ? tr('Paused')
                      : new Intl.NumberFormat(document.documentElement.lang, {
                          style: 'percent',
                        }).format((60 - status.free) / 60) + tr(' full')
                    : '…'}
                </small>
              </button>
            );
          })}
        </div>
      </div>
      {alternatives[0] && (
        <button
          className="suggest-show"
          disabled={disabled}
          onClick={() => select(alternatives[0].key)}
        >
          {tr('More options ·')} {alternatives[0].time} · {alternatives[0].free}{' '}
          {tr('seats available ↗')}
        </button>
      )}
      {!info && (
        <small>
          {tr('Private screening ·')} {film.time}
          {tr('. Choose a date to join the public programme.')}
        </small>
      )}
      {info && !available(screening) && (
        <small>{tr('This screening has closed. Choose another date.')}</small>
      )}
    </section>
  );
}

export type Item = { seat: string; fare: keyof typeof fares };
type Extra = keyof typeof snacks;
const options = [
  ['Popcorn', Popcorn],
  ['Drink', CupSoda],
  ['Combo', Clapperboard],
] as const;
export function Order({
  screening,
  items,
  update,
  disabled,
  checkout,
  reviewState,
  issued,
  reset,
  problem,
}: {
  screening: string;
  items: Item[];
  update: (items: Item[]) => void;
  disabled: boolean;
  checkout: (extras: Record<Extra, number>, hold: string) => Promise<void>;
  reviewState: (state: boolean) => void;
  issued: Ticket[];
  reset: () => void;
  problem: string;
}) {
  const [extras, set] = useState({ Popcorn: 0, Drink: 0, Combo: 0 });
  const modal = useRef<HTMLDialogElement>(null);
  const film = filmFor(screening),
    info = showInfo(screening);
  const total = quote(items, extras),
    when =
      (info ? shortDate(info.date) + ' · ' + info.time : tr('Private · ') + film.time) +
      ' · ' +
      tr('Screen') +
      ' ' +
      film.screen;
  const count = items.length;
  const [waiting, wait] = useState(false),
    [issue, report] = useState(''),
    [left, tick] = useState(0);
  const lock = useRef(''),
    end = useRef(0),
    live = useRef(true);
  function release() {
    const token = lock.current;
    lock.current = '';
    reviewState(false);
    if (token)
      void fetch('/api/bookings', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'hold', screening, release: token }),
        keepalive: true,
      }).catch(() => {});
  }
  useEffect(() => {
    live.current = true;
    const id = setInterval(() => {
      if (!lock.current) return;
      const seconds = Math.ceil((end.current - Date.now()) / 1000);
      tick(seconds);
      if (seconds <= 0) {
        modal.current?.close();
        release();
        report(tr('Hold expired. Review your seats again.'));
      }
    }, 500);
    return () => {
      live.current = false;
      clearInterval(id);
      release();
    };
  }, []);
  async function review() {
    if (waiting || disabled) return;
    wait(true);
    report('');
    tick(0);
    reviewState(true);
    modal.current?.showModal();
    try {
      const start = Date.now();
      const r = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ screening, action: 'hold', selection: items.map((t) => t.seat) }),
        signal: AbortSignal.timeout(8000),
      });
      const data = await r.json();
      if (!r.ok)
        throw Error(
          data.error === 'show_closed'
            ? tr('Sales closed. Choose another show.')
            : tr('These seats are unavailable. Check the map again.'),
        );
      lock.current = data.token;
      if (!live.current || !modal.current?.open) {
        release();
        return;
      }
      end.current = start + data.remaining;
      tick(Math.ceil((end.current - Date.now()) / 1000));
    } catch (e) {
      modal.current?.close();
      release();
      report(e instanceof Error ? e.message : 'Please try again.');
    } finally {
      wait(false);
    }
  }
  if (issued.length)
    return (
      <div className="basket complete">
        <TicketCheck size={42} />
        <h2>{tr("You're booked!")}</h2>
        <p>
          {film.title} · {when}
        </p>
        <strong>{issued.map((t) => t.seat).join(' · ')}</strong>
        <p>
          {issued.length} {tr(issued.length === 1 ? 'ticket' : 'tickets')}{' '}
          {tr('saved in My tickets · ₺')}
          {issued[0].total}
        </p>
        <button
          className="pill purple"
          onClick={() => {
            set({ Popcorn: 0, Drink: 0, Combo: 0 });
            reset();
          }}
        >
          {tr('Book more seats')} <ArrowRight size={17} />
        </button>
      </div>
    );
  return (
    <div className="basket">
      <div className="basket-title">
        <h2>{tr('Your booking')}</h2>
        <span>
          {count} / {maxTickets}
        </span>
      </div>
      <div
        className="film-slip"
        data-film={film.id}
        style={{
          backgroundImage:
            'linear-gradient(90deg,#0d0c16ef 5%,#141222a6 48%,transparent),url(' + film.art + ')',
        }}
      >
        {film.screen === '01' && <img alt="" src="/android.png" />}
        <strong>{film.title}</strong>
        <small>{when}</small>
      </div>
      <div className="seat-items">
        {items.map(({ seat, fare }) => (
          <div key={seat} className="seat-item">
            <b>
              {seat}
              <small className="seat-kind">{tr(category(seat))}</small>
            </b>
            <select
              aria-label={tr('Ticket type for ') + seat}
              disabled={disabled}
              value={fare}
              onChange={(e) =>
                update(
                  items.map((t) =>
                    t.seat === seat ? { ...t, fare: e.target.value as Item['fare'] } : t,
                  ),
                )
              }
            >
              {Object.keys(fares).map((f) => (
                <option key={f} value={f}>
                  {tr(f)}
                </option>
              ))}
            </select>
            <span>₺{priceFor(seat, fare)}</span>
            <button
              disabled={disabled}
              aria-label={tr('Remove ') + seat}
              onClick={() =>
                update(items.filter((t) => t.seat !== seat && t.seat !== partner(seat)))
              }
            >
              <X size={15} />
            </button>
          </div>
        ))}
        {!count && <p>{tr('Pick a seat on the map to get started.')}</p>}
      </div>
      <details className="concessions">
        <summary>
          <Popcorn size={17} /> {tr('Snacks & drinks')}{' '}
          <span>{Object.values(extras).reduce((a, b) => a + b, 0) || tr('Optional')}</span>
        </summary>
        {options.map(([name, Icon]) => (
          <div key={name}>
            <Icon size={16} />
            <span>
              {name === 'Combo' ? tr('Popcorn + drink') : tr(name)} · ₺{snacks[name]}
            </span>
            <button
              aria-label={tr('Remove ') + name}
              disabled={disabled || extras[name] === 0}
              onClick={() => set({ ...extras, [name]: extras[name] - 1 })}
            >
              <Minus size={14} />
            </button>
            <b>{extras[name]}</b>
            <button
              aria-label={tr('Add ') + name}
              disabled={disabled || extras[name] >= maxTickets}
              onClick={() => set({ ...extras, [name]: extras[name] + 1 })}
            >
              <Plus size={14} />
            </button>
          </div>
        ))}
      </details>
      <div className="sum">
        <span>{tr('Total')}</span>
        <strong aria-live="polite">₺{total}</strong>
      </div>
      {issue && <p role="alert">{issue}</p>}
      {problem && <p role="alert">{problem}</p>}
      <button
        disabled={disabled || waiting || !count}
        className="pill purple"
        onClick={review}
        aria-busy={waiting}
      >
        {tr('Review booking')} <ArrowRight size={17} />
      </button>
      <dialog
        className="review"
        onClose={release}
        ref={modal}
        aria-labelledby="review-title"
        onCancel={(e) => {
          if (disabled || waiting) e.preventDefault();
        }}
      >
        <div className="basket-title">
          <h2 id="review-title">{tr('Review booking')}</h2>
          <button
            disabled={disabled || waiting}
            aria-label={tr('Edit booking')}
            aria-busy={waiting}
            onClick={() => modal.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        <p>
          {film.title} · {when}
        </p>
        <div className="hold-clock">
          <Clock3 size={16} /> {waiting ? tr('Reserving…') : tr('Seats held for you')}{' '}
          <strong>
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
          </strong>
        </div>
        {items.map((t) => (
          <div className="line" key={t.seat}>
            <Armchair size={16} />
            {t.seat} · {tr(t.fare)}
            <b>₺{priceFor(t.seat, t.fare)}</b>
          </div>
        ))}
        {options.map(
          ([k, Icon]) =>
            extras[k] > 0 && (
              <div className="line" key={k}>
                <Icon size={16} />
                {extras[k]} × {tr(k)}
                <b>₺{snacks[k] * extras[k]}</b>
              </div>
            ),
        )}
        <div className="sum">
          {tr('Total')} <strong>₺{total}</strong>
        </div>
        <p>{tr('Simulated checkout. No payment will be taken.')}</p>
        <button
          disabled={disabled || waiting || !count}
          className="pill purple"
          onClick={async () => {
            if (lock.current && Date.now() < end.current) await checkout(extras, lock.current);
            else report(tr('Hold expired. Review your seats again.'));
            release();
            modal.current?.close();
          }}
        >
          {disabled ? tr('Booking…') : tr('Confirm booking')} <Check size={18} />
        </button>
      </dialog>
    </div>
  );
}
