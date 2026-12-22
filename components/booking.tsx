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
import { recommend } from '@/lib/sightlines';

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
  save: (t: Ticket) => void;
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
  function pick(s: string) {
    notify('');
    choose(s);
    finish([]);
  }
  async function load() {
    const id = ++version.current;
    try {
      const data = await inventory(screening);
      if (version.current !== id) return;
      setStock(data);
      pick([favorite || 'D6', 'D6', ...data.seats].find((s) => !data.taken.includes(s)) || '');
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
    if (!bus || busy) return;
    let active = true;
    async function refresh() {
      const check = version.current;
      try {
        const data = await inventory(screening);
        if (!active || check !== version.current) return;
        setStock(data);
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
    bus.onmessage = refresh;
    return () => {
      active = false;
      bus.onmessage = null;
    };
  }, [seat, busy, done, preset]);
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
          {film.time} <i /> 2D · English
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
      <section className="wrap booking" id="seats">
        <div className="theatre">
          <div className="section-head flex items-center justify-between">
            <h2>Select a seat</h2>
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
                      current = seat === s;
                    const label = s + (taken ? ' booked' : current ? ' selected' : ' available');
                    return (
                      <button
                        className={current ? 'picked' : taken ? 'taken' : ''}
                        key={s}
                        disabled={busy || taken || error}
                        aria-label={label}
                        title={label}
                        aria-pressed={current}
                        onClick={() => pick(s)}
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
          {notice && (
            <p className="notice" role="status">
              {notice}
            </p>
          )}
        </div>
        <div className="checkout">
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
                            ? ' ' + results.filter((r) => r.status === 409).length + ' conflicts.'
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
                disabled={busy || !open.length || !ready}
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
        </div>
      </section>
      {races.length > 0 && <Replay key={races[0].list[0]?.id || races[0].time} races={races} />}
      <Perspective
        film={film}
        preset={preset}
        setPreset={setPreset}
        seat={seat || 'D6'}
        open={open}
        disabled={busy || error}
        pick={pick}
      />
    </>
  );
}
