import { useEffect, useState } from 'react';
import {
  ArrowRight,
  RotateCcw,
  AudioLines,
  Check,
  ChevronDown,
  LoaderCircle,
  Copy,
  UsersRound,
} from 'lucide-react';
import { screening, inventory, book, type Inventory, type Result, type Ticket } from '@/lib/cinema';
import { Pass } from '@/components/ticket';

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
export function Booking({ save }: { save: (t: Ticket) => void }) {
  const [stock, setStock] = useState<Inventory>({ taken: [], seats: [] });
  const [seat, choose] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState(false);
  const [results, finish] = useState<Result[]>([]);
  const open = stock.seats.filter((s) => !stock.taken.includes(s));
  const winner = results.find((r) => r.status === 201);
  const done = results.length > 0;
  function pick(s: string) {
    choose(s);
    finish([]);
  }
  async function load() {
    try {
      const data = await inventory();
      setStock(data);
      pick(['D6', ...data.seats].find((s) => !data.taken.includes(s)) || '');
      fail(false);
    } catch {
      fail(true);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function race() {
    if (busy || !seat) return;
    setBusy(true);
    const [response] = await Promise.all([
      Promise.allSettled(['A', 'B'].map((c) => book(seat, c))),
      new Promise((res) => setTimeout(res, document.body.classList.contains('paused') ? 0 : 780)),
    ]);
    const list = response.map((item, i) =>
      item.status === 'fulfilled'
        ? item.value
        : { client: i ? 'B' : 'A', status: 0, id: '', ms: '' },
    );
    const hit = list.find((r) => r.status === 201);
    if (hit?.ticket) save({ code: hit.ticket, seat, screening, buyer: hit.client });
    try {
      setStock(await inventory());
    } catch {
      fail(true);
    }
    finish(list);
    setBusy(false);
  }
  return (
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
          <span>Screen 01</span>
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
          <span className="flex items-center gap-2">
            <AudioLines size={16} />
            Dolby Atmos
          </span>
        </div>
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
              <UsersRound size={16} /> 2 buyers
            </span>
          </div>
          <div aria-live="polite">
            <p>
              {error
                ? 'Could not refresh availability. Reconnect and try again.'
                : busy
                  ? 'Both buyers are requesting ' + seat + '…'
                  : winner
                    ? 'Buyer ' + winner.client + ' got the only ticket for ' + seat + '.'
                    : done
                      ? results.every((r) => r.status === 409)
                        ? 'This seat was already booked.'
                        : 'Check the responses before trying again.'
                      : open.length || !stock.seats.length
                        ? 'Two buyers request the same seat at once. Run the race to see who gets the ticket.'
                        : 'This screening is sold out.'}
            </p>
            {results.map((r) => (
              <Receipt r={r} key={r.client} />
            ))}
          </div>
          {error ? (
            <button className="pill purple" onClick={load}>
              Reconnect
            </button>
          ) : (
            <button
              id="run"
              className="pill purple"
              disabled={busy || !open.length}
              onClick={() => (done ? pick(open[0]) : race())}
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
                'Race for ' + seat
              )}
              {!busy && <ArrowRight size={19} />}
            </button>
          )}
          <button className="reset" disabled={busy} onClick={() => location.assign('/')}>
            <RotateCcw size={15} /> New screening
          </button>
        </div>
      </div>
    </section>
  );
}
