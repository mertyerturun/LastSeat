import { useRef, useState } from 'react';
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
  return (
    <section className="wrap showtimes" id="seats" aria-label="Showtimes">
      <div className="dates">
        <div className="when">
          <CalendarDays size={17} /> Date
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
                    ? 'Today'
                    : i === 1
                      ? 'Tomorrow'
                      : new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', {
                          weekday: 'short',
                          timeZone: 'UTC',
                        })}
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
          Time
        </div>
        <div className="slots">
          {times[Number(film.screen) - 1].map((time, i) => {
            const key = showKey(day, i, film.screen);
            return (
              <button
                key={key}
                disabled={disabled || !available(key)}
                aria-pressed={key === screening}
                onClick={() => select(key)}
              >
                {time}
              </button>
            );
          })}
        </div>
      </div>
      {!info && (
        <small>Private screening · {film.time}. Choose a date to join the public programme.</small>
      )}
      {info && !available(screening) && (
        <small>This screening has closed. Choose another date.</small>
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
  issued,
  reset,
  problem,
}: {
  screening: string;
  items: Item[];
  update: (items: Item[]) => void;
  disabled: boolean;
  checkout: (extras: Record<Extra, number>) => Promise<void>;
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
      (info ? shortDate(info.date) + ' · ' + info.time : 'Private · ' + film.time) +
      ' · Screen ' +
      film.screen;
  const count = items.length;
  if (issued.length)
    return (
      <div className="basket complete">
        <TicketCheck size={42} />
        <h2>You're booked!</h2>
        <p>
          {film.title} · {when}
        </p>
        <strong>{issued.map((t) => t.seat).join(' · ')}</strong>
        <p>
          {issued.length} {issued.length === 1 ? 'ticket' : 'tickets'} saved in My tickets · ₺
          {issued[0].total}
        </p>
        <button
          className="pill purple"
          onClick={() => {
            set({ Popcorn: 0, Drink: 0, Combo: 0 });
            reset();
          }}
        >
          Book more seats <ArrowRight size={17} />
        </button>
      </div>
    );
  return (
    <div className="basket">
      <div className="basket-title">
        <h2>Your booking</h2>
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
            <b>{seat}</b>
            <select
              aria-label={'Ticket type for ' + seat}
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
                <option key={f}>{f}</option>
              ))}
            </select>
            <span>₺{fares[fare]}</span>
            <button
              disabled={disabled}
              aria-label={'Remove ' + seat}
              onClick={() => update(items.filter((t) => t.seat !== seat))}
            >
              <X size={15} />
            </button>
          </div>
        ))}
        {!count && <p>Pick a seat on the map to get started.</p>}
      </div>
      <details className="concessions">
        <summary>
          <Popcorn size={17} /> Snacks & drinks{' '}
          <span>{Object.values(extras).reduce((a, b) => a + b, 0) || 'Optional'}</span>
        </summary>
        {options.map(([name, Icon]) => (
          <div key={name}>
            <Icon size={16} />
            <span>
              {name === 'Combo' ? 'Popcorn + drink' : name} · ₺{snacks[name]}
            </span>
            <button
              aria-label={'Remove ' + name}
              disabled={disabled || extras[name] === 0}
              onClick={() => set({ ...extras, [name]: extras[name] - 1 })}
            >
              <Minus size={14} />
            </button>
            <b>{extras[name]}</b>
            <button
              aria-label={'Add ' + name}
              disabled={disabled || extras[name] >= maxTickets}
              onClick={() => set({ ...extras, [name]: extras[name] + 1 })}
            >
              <Plus size={14} />
            </button>
          </div>
        ))}
      </details>
      <div className="sum">
        <span>Total</span>
        <strong aria-live="polite">₺{total}</strong>
      </div>
      {problem && <p role="alert">{problem}</p>}
      <button
        disabled={disabled || !count}
        className="pill purple"
        onClick={() => modal.current?.showModal()}
      >
        Review booking <ArrowRight size={17} />
      </button>
      <dialog
        className="review"
        ref={modal}
        aria-labelledby="review-title"
        onCancel={(e) => {
          if (disabled) e.preventDefault();
        }}
      >
        <div className="basket-title">
          <h2 id="review-title">Review booking</h2>
          <button
            disabled={disabled}
            aria-label="Edit booking"
            onClick={() => modal.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        <p>
          {film.title} · {when}
        </p>
        {items.map((t) => (
          <div className="line" key={t.seat}>
            <Armchair size={16} />
            {t.seat} · {t.fare}
            <b>₺{fares[t.fare]}</b>
          </div>
        ))}
        {options.map(
          ([k, Icon]) =>
            extras[k] > 0 && (
              <div className="line" key={k}>
                <Icon size={16} />
                {extras[k]} × {k}
                <b>₺{snacks[k] * extras[k]}</b>
              </div>
            ),
        )}
        <div className="sum">
          Total <strong>₺{total}</strong>
        </div>
        <p>Simulated checkout. No payment will be taken.</p>
        <button
          disabled={disabled || !count}
          className="pill purple"
          onClick={async () => {
            await checkout(extras);
            modal.current?.close();
          }}
        >
          {disabled ? 'Booking…' : 'Confirm booking'} <Check size={18} />
        </button>
      </dialog>
    </div>
  );
}
