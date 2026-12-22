import { useEffect, useState, useRef } from 'react';
import {
  ArrowRight,
  RotateCcw,
  ScanEye,
  Link2,
  History,
  Check,
  ChevronDown,
  LoaderCircle,
  Copy,
  UsersRound,
} from 'lucide-react';
import { inventory, runRace, modes, type Inventory, type Result, type Ticket } from '@/lib/cinema';
import { Pass } from '@/components/ticket';
import { Perspective } from './perspective';
import { Replay, savedRaces } from './replay';
import { filmFor, programme } from '@/lib/films';
import { recommend, together } from '@/lib/sightlines';
import { Order, type Item } from './order';
import { available, maxTickets, showInfo } from '../src/boxoffice';
import { shortDate } from '@/lib/schedule';

function Receipt({ r }: { r: Result }) {
  const [copied, set] = useState(false);
  return (
    <details className={r.status === 201 ? 'won' : ''}>
      <summary>
        Buyer {r.client}
        <span>
          {r.status || '—'}{' '}
          {r.status === 201
            ? 'Created'
            : r.status === 409
              ? 'Conflict'
              : !r.status
                ? 'Disconnected'
                : 'Error'}
        </span>
        <ChevronDown size={14} />
      </summary>
      {r.id && (
        <div className="request">
          {r.ms} ms · {r.id}
          <button
            aria-label="Copy request ID"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(r.id);
                set(true);
                setTimeout(() => set(false), 1600);
              } catch {
                set(false);
              }
            }}
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
          </button>
        </div>
      )}
    </details>
  );
}
export function Booking({
  screening,
  busy,
  setBusy,
  save,
  member,
  favorite,
  ready,
  onChanged,
}: {
  screening: string;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  save: (t: Ticket | Ticket[]) => void;
  member: string | null;
  favorite?: string | null;
  ready: boolean;
  onChanged: () => void;
}) {
  const historyKey = 'lastseat:' + screening;
  const [races, remember] = useState(() => (member ? [] : savedRaces(historyKey)));
  const [mode, change] = useState(0);
  const [copied, copy] = useState(false);
  const channel = useRef<BroadcastChannel | null>(null);
  const version = useRef(0);
  const [notice, notify] = useState('');
  const [stock, setStock] = useState<Inventory>({ taken: [], seats: [] });
  const [seat, choose] = useState('');
  const film = filmFor(screening);
  const [preset, setPreset] = useState(1);
  const [error, fail] = useState(false);
  const [results, finish] = useState<Result[]>([]);
  const open = stock.seats.filter((s) => !stock.taken.includes(s));
  const winner = results.find((r) => r.status === 201);
  const done = results.length > 0;
  const [lab, toggleLab] = useState(false);
  const [items, update] = useState<Item[]>([]);
  const [issued, confirm] = useState<Ticket[]>([]);
  const [problem, warn] = useState('');
  const [party, setParty] = useState(2);
  const group = together(open, party, preset);
  const show = showInfo(screening);
  const closed = !available(screening);
  function edit(next: Item[]) {
    update(next);
    warn('');
    confirm([]);
    notify('');
    choose(next.at(-1)?.seat || '');
  }
  function toggle(s: string) {
    if (lab) {
      pick(s);
      return;
    }
    if (items.some((i) => i.seat === s)) return edit(items.filter((i) => i.seat !== s));
    if (items.length >= maxTickets) return notify('Maximum 8 tickets per booking.');
    edit([...items, { seat: s, fare: 'Standard' }]);
  }
  function pick(s: string) {
    notify('');
    choose(s);
    finish([]);
    if (!lab) {
      const previous = items.find((i) => i.seat === seat);
      const keep = items.filter((i) => i.seat !== seat);
      update(
        !s
          ? []
          : items.some((i) => i.seat === s)
            ? items
            : [...keep, { seat: s, fare: previous?.fare ?? 'Standard' }],
      );
      confirm([]);
      warn('');
    }
  }
  async function checkout(extras: object) {
    if (busy || closed || !items.length) return;
    setBusy(true);
    warn('');
    version.current++;
    try {
      const r = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'checkout', screening, items, extras, member }),
        signal: AbortSignal.timeout(9000),
      });
      const result = await r.json();
      if (result.error === 'session_changed') {
        onChanged();
        return;
      }
      if (r.ok) {
        confirm(result.tickets);
        save(result.tickets);
        update([]);
        setStock({ ...stock, taken: [...stock.taken, ...items.map((t) => t.seat)] });
        channel.current?.postMessage('order');
      } else if (result.error === 'seat_taken') {
        const fresh = await inventory(screening);
        setStock(fresh);
        const lost = items.filter((t) => fresh.taken.includes(t.seat));
        edit(items.filter((t) => !fresh.taken.includes(t.seat)));
        warn(
          lost.map((t) => t.seat).join(', ') + ' just sold. No tickets issued. Review your seats.',
        );
      } else
        warn(
          result.error === 'show_closed'
            ? 'This screening has closed. Choose another time.'
            : 'Unable to book this selection.',
        );
    } catch {
      warn('Connection lost. Check My tickets and refresh before retrying.');
    } finally {
      setBusy(false);
    }
  }
  async function load() {
    const id = ++version.current;
    try {
      const data = await inventory(screening);
      if (version.current !== id) return;
      setStock(data);
      const first =
        [favorite || 'D6', 'D6', ...data.seats].find((s) => !data.taken.includes(s)) || '';
      choose(first);
      if (!lab && first && first === favorite && !closed)
        update([{ seat: first, fare: 'Standard' }]);
      fail(false);
    } catch {
      if (version.current === id) fail(true);
    }
  }
  useEffect(() => {
    void load();
    if (!('BroadcastChannel' in window)) return;
    const bus = new BroadcastChannel('lastseat:' + screening);
    channel.current = bus;
    return () => {
      channel.current = null;
      bus.close();
    };
  }, []);
  useEffect(() => {
    const bus = channel.current;
    if (busy) return;
    let active = true;
    async function refresh() {
      const check = version.current;
      try {
        const data = await inventory(screening);
        if (!active || check !== version.current) return;
        setStock(data);
        if (!lab) {
          const remaining = items.filter((t) => !data.taken.includes(t.seat));
          if (remaining.length !== items.length) {
            edit(remaining);
            warn('Another tab booked a selected seat. Review your selection.');
          }
          return;
        }
        if (!done && seat && data.taken.includes(seat)) {
          pick(
            recommend(
              data.seats.filter((s) => !data.taken.includes(s)),
              preset,
            ) || '',
          );
          notify(seat + ' was just booked in another tab. The map has refreshed.');
        }
      } catch {
        /* Keep the last confirmed snapshot. The server still validates the next sale. */
      }
    }
    function release(code: string) {
      confirm((current) => (current.some((t) => t.code === code) ? [] : current));
      finish((current) => (current.some((r) => r.ticket === code) ? [] : current));
      void refresh();
    }
    const handle = (event: Event) => {
      const { screening: key, code } = (event as CustomEvent).detail;
      if (key === screening) release(code);
    };
    window.addEventListener('lastseat-release', handle);
    if (bus) bus.onmessage = (e) => (e.data?.released ? release(e.data.released) : void refresh());
    return () => {
      active = false;
      window.removeEventListener('lastseat-release', handle);
      if (bus) bus.onmessage = null;
    };
  }, [seat, busy, done, preset, lab, items]);
  async function race() {
    if (busy || !seat) return;
    version.current++;
    setBusy(true);
    const [list] = await Promise.all([
      runRace(screening, seat, mode, member),
      new Promise((res) => setTimeout(res, document.body.classList.contains('paused') ? 0 : 780)),
    ]);
    const hit = list.find((r) => r.status === 201);
    if (!hit && list.some((r) => r.error === 'session_changed')) {
      setBusy(false);
      onChanged();
      return;
    }
    if (hit?.ticket) {
      save({ code: hit.ticket, seat, screening, buyer: hit.client });
      channel.current?.postMessage(seat);
    }
    const latest = [
      { seat, mode, list, time: new Date().toLocaleTimeString('en-GB') },
      ...races,
    ].slice(0, 8);
    remember(latest);
    try {
      if (!member) sessionStorage.setItem(historyKey, JSON.stringify(latest));
    } catch {
      /* in-memory history */
    }
    try {
      setStock(await inventory(screening));
    } catch {
      fail(true);
    }
    finish(list);
    setBusy(false);
  }
  return (
    <>
      <div className="wrap show-strip">
        <span>
          <b />
          Screen {film.screen} <i />
          {show ? shortDate(show.date) + ' · ' + show.time : film.time} <i /> 2D · English
        </span>
        <a href="#view">
          <ScanEye size={17} /> View from {seat || 'seat'}
        </a>
        {races.length > 0 && (
          <a href="#replay">
            <History size={16} /> Replay
          </a>
        )}
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(location.origin + '/?screening=' + screening);
              copy(true);
              setTimeout(() => copy(false), 1800);
            } catch {
              notify('Copy the screening URL from your address bar.');
            }
          }}
        >
          {copied ? <Check size={16} /> : <Link2 size={16} />}{' '}
          {copied ? (
            'Link copied'
          ) : (
            <>
              <span className="wide-label">Share screening</span>
              <em className="narrow-label not-italic">Share</em>
            </>
          )}
        </button>
      </div>
      <section className="wrap booking">
        <div className="theatre">
          <div className="section-head flex items-center justify-between">
            <h2>{lab ? 'Select a seat' : 'Select your seats'}</h2>
            <div className="key flex items-center">
              <span>
                <i />
                Available
              </span>
              <span>
                <i className="picked" />
                Selected
              </span>
              <span>
                <i className="taken" />
                Booked
              </span>
            </div>
          </div>
          {!lab && (
            <div className="together">
              <label>
                <UsersRound size={17} /> Sit together
                <select
                  value={party}
                  disabled={busy || closed}
                  onChange={(e) => setParty(Number(e.target.value))}
                >
                  {[2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} seats
                    </option>
                  ))}
                </select>
              </label>
              <button
                disabled={busy || closed || !group.length || items.length > party}
                onClick={() =>
                  edit(group.map((s, i) => ({ seat: s, fare: items[i]?.fare ?? 'Standard' })))
                }
              >
                {!group.length
                  ? 'No adjacent seats'
                  : items.length > party
                    ? 'Reduce selection'
                    : 'Select ' + group[0] + ' – ' + group.at(-1)}
                <ArrowRight size={15} />
              </button>
            </div>
          )}
          <div className="screen">
            <svg viewBox="0 0 600 54" preserveAspectRatio="none" aria-hidden>
              <path
                d="M1 32 Q300 -22 599 32"
                fill="none"
                strokeWidth="3"
                strokeLinecap="round"
                stroke="currentColor"
              />
            </svg>
            <span>Screen {film.screen}</span>
          </div>
          <div className="grid-seats" aria-label="Seat selection">
            {'ABCDEF'.split('').map((row) => (
              <div className="row" key={row}>
                <i>{row}</i>
                {stock.seats
                  .filter((s) => s.startsWith(row))
                  .map((s) => {
                    const taken = stock.taken.includes(s),
                      current = lab ? seat === s : items.some((i) => i.seat === s);
                    const label = s + (taken ? ' booked' : current ? ' selected' : ' available');
                    return (
                      <button
                        className={current ? 'picked' : taken ? 'taken' : ''}
                        key={s}
                        disabled={busy || taken || error || closed}
                        aria-label={label}
                        title={label}
                        aria-pressed={current}
                        onClick={() => toggle(s)}
                      >
                        <span>{current ? s : s.slice(1)}</span>
                      </button>
                    );
                  })}
                <i>{row}</i>
              </div>
            ))}
          </div>
          <div className="hall-info flex items-center justify-between">
            <span>
              {stock.seats.length
                ? open.length + ' of ' + stock.seats.length + ' seats available'
                : 'Looking for seats…'}
            </span>
            <a href="#view" className="flex items-center gap-2">
              <ScanEye size={17} /> Preview {seat} in 3D
            </a>
          </div>
          {!lab && (
            <div className="seat-tip">
              Tap to add or remove seats. Up to eight per order.
              <button disabled={busy || closed || !items.length} onClick={() => edit([])}>
                Clear selection
              </button>
            </div>
          )}
          {notice && (
            <p className="notice" role="status">
              {notice}
            </p>
          )}
        </div>
        <div className="checkout">
          <div className="switches checkout-tabs">
            {['Book tickets', 'Race lab'].map((label, i) => (
              <button
                key={label}
                disabled={busy}
                aria-pressed={lab === !!i}
                onClick={() => {
                  if (lab === !!i) return;
                  toggleLab(!!i);
                  finish([]);
                  notify('');
                  const next = open.includes(seat) ? seat : recommend(open, preset) || '';
                  choose(next);
                  if (!i) {
                    const keep = items.filter((t) => open.includes(t.seat));
                    if (keep.length) {
                      update(keep);
                      choose(keep.at(-1)!.seat);
                    } else update([]);
                  }
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {!lab ? (
            error ? (
              <button className="pill purple" onClick={load}>
                Reconnect
              </button>
            ) : (
              <Order
                screening={screening}
                items={items}
                update={edit}
                checkout={checkout}
                issued={issued}
                problem={problem}
                disabled={busy || !ready || closed}
                reset={() => edit([])}
              />
            )
          ) : (
            <>
              <Pass
                seat={seat}
                code={winner?.ticket || ''}
                screening={screening}
                buyer={winner?.client || ''}
              />
              <div className="race">
                <div className="flex items-center justify-between">
                  <h2>{done ? (winner ? 'Seat secured' : 'Race complete') : 'Seat race'}</h2>
                  <span className="flex items-center gap-2 text-sm text-[#b7adc9]">
                    <UsersRound size={16} /> {mode === 1 ? 20 : 2} buyers
                  </span>
                </div>
                {!done && (
                  <div className="switches">
                    {modes.map((m, i) => (
                      <button
                        key={m.name}
                        disabled={busy}
                        aria-pressed={mode === i}
                        onClick={() => change(i)}
                      >
                        {m.name}
                      </button>
                    ))}
                  </div>
                )}
                <div aria-live="polite">
                  <p>
                    {error
                      ? 'Could not refresh availability. Reconnect and try again.'
                      : busy
                        ? 'Processing requests for ' + seat + '…'
                        : results[0]?.status === 403
                          ? 'Payment drills are disabled. Start the Compose stack to try this mode.'
                          : winner
                            ? (mode === 2 ? 'A’s payment failed. ' : '') +
                              'Buyer ' +
                              winner.client +
                              ' got the only ticket for ' +
                              seat +
                              '.' +
                              (mode === 1
                                ? ' ' +
                                  results.filter((r) => r.status === 409).length +
                                  ' conflicts.'
                                : '')
                            : done
                              ? results.every((r) => r.status === 409)
                                ? 'This seat was already booked.'
                                : 'Check the responses before trying again.'
                              : open.length || !stock.seats.length
                                ? modes[mode].hint
                                : 'This screening is sold out.'}
                  </p>
                  {done && (
                    <a className="see-replay" href="#replay">
                      <History size={16} />
                      Replay this race
                      <ArrowRight size={15} />
                    </a>
                  )}
                  <div className="receipts">
                    {results.map((r) => (
                      <Receipt r={r} key={r.client} />
                    ))}
                  </div>
                </div>
                {error ? (
                  <button className="pill purple" onClick={load}>
                    Reconnect
                  </button>
                ) : (
                  <button
                    id="run"
                    className="pill purple"
                    disabled={busy || !open.length || !ready || closed}
                    onClick={() => (done ? pick(recommend(open, preset)) : race())}
                  >
                    {busy ? (
                      <>
                        <LoaderCircle className="animate-spin" />
                        Racing…
                      </>
                    ) : !stock.seats.length ? (
                      'Loading…'
                    ) : !open.length ? (
                      'Sold out'
                    ) : done ? (
                      'Next available seat'
                    ) : (
                      (mode === 2 ? 'Test rollback on ' : 'Race for ') + seat
                    )}
                    {!busy && <ArrowRight size={19} />}
                  </button>
                )}
                <button
                  className="reset"
                  disabled={busy}
                  onClick={() =>
                    location.assign(
                      '/?screening=' +
                        programme(crypto.randomUUID().slice(0, 8))[Number(film.screen) - 1],
                    )
                  }
                >
                  <RotateCcw size={15} /> New screening
                </button>
              </div>
            </>
          )}
        </div>
      </section>
      {races.length > 0 && <Replay key={races[0].list[0]?.id || races[0].time} races={races} />}
      <Perspective
        film={film}
        preset={preset}
        setPreset={setPreset}
        seat={seat || recommend(open, preset) || 'D6'}
        selected={lab || items.some((i) => i.seat === seat)}
        open={open}
        disabled={busy || error || closed}
        pick={pick}
      />
    </>
  );
}
