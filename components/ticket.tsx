import { Ticket as Stub, X, Maximize2, TicketX, TicketCheck, RefreshCw } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useRef, useState, useEffect } from 'react';
import type { ClubState } from '@/lib/account';
import { filmFor } from '@/lib/films';
import type { Ticket } from '@/lib/cinema';
import { showInfo } from '../src/boxoffice';
import { shortDate } from '@/lib/schedule';
export function Pass({ seat, screening, code, buyer, fare, price, extras, orderId }: Ticket) {
  const show = showInfo(screening);
  const addOns = extras
    ? Object.entries(JSON.parse(extras))
        .filter(([, value]) => value)
        .map(([k, v]) => v + ' × ' + k)
        .join(', ')
    : '';
  const film = filmFor(screening);
  const key = code || screening + seat;
  return (
    <div data-movie={film.id} className={'pass ' + (code ? 'issued' : '')} key={key}>
      <div className="pass-main">
        <div className="flex items-center gap-2">
          <Stub size={17} strokeWidth={2.4} />{' '}
          {fare ? fare + ' · ₺' + price : code ? 'Admit one · Buyer ' + buyer : 'Ticket preview'}
        </div>
        <h3>{film.title}</h3>
        <div className="flex justify-between facts">
          <span>
            Screen<b>{film.screen}</b>
          </span>
          <span>
            {show ? shortDate(show.date) : 'Time'}
            <b>{show?.time ?? film.time}</b>
          </span>
          <span>
            Seat<b>{seat || '—'}</b>
          </span>
        </div>
        {orderId && (
          <div className="order-foot">
            Order {orderId.slice(0, 8)}
            {addOns && ' · Shared ' + addOns}
          </div>
        )}
      </div>
      <div className="perf" />
      {code ? (
        <TicketQR code={code} seat={seat} screening={screening} />
      ) : (
        <div className="stub">
          <svg viewBox="0 0 40 130" aria-hidden>
            {Array.from({ length: 39 }, (_, i) => (
              <rect
                key={i}
                width="40"
                y={i * 3.32}
                height={0.6 + ((key.charCodeAt(i % key.length) + i) % 6) * 0.4}
              />
            ))}
          </svg>
          <span>LS · {key.slice(0, 8)}</span>
        </div>
      )}
    </div>
  );
}

function TicketQR({ code, seat, screening }: Pick<Ticket, 'code' | 'seat' | 'screening'>) {
  const [url, setUrl] = useState('');
  const modal = useRef<HTMLDialogElement>(null);
  const film = filmFor(screening),
    show = showInfo(screening);
  useEffect(() => {
    let live = true;
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(code)).then((hash) => {
      const token = Array.from(new Uint8Array(hash, 0, 16), (b) =>
        b.toString(16).padStart(2, '0'),
      ).join('');
      if (live) setUrl(location.origin + '/?verify=' + token);
    });
    return () => {
      live = false;
    };
  }, [code]);
  return (
    <div className="qr-stub">
      <button
        disabled={!url}
        onClick={() => modal.current?.showModal()}
        aria-label={'Enlarge QR for ' + seat}
      >
        {url && <QRCodeSVG value={url} marginSize={4} level="M" size={140} />}
        <span>
          <Maximize2 size={11} /> QR
        </span>
      </button>
      <dialog
        ref={modal}
        className="qr-view"
        aria-label="Ticket QR"
        onClick={(e) => {
          e.stopPropagation();
          if (e.target === e.currentTarget) modal.current?.close();
        }}
      >
        <div>
          <button className="round" aria-label="Close QR" onClick={() => modal.current?.close()}>
            <X />
          </button>
          <small>LASTSEAT · ADMIT ONE</small>
          <h2>{film.title}</h2>
          <p>
            {show ? shortDate(show.date) + ' · ' : ''}
            {show?.time ?? film.time} · Screen {film.screen} · Seat {seat}
          </p>
          {url && <QRCodeSVG value={url} marginSize={4} level="M" size={290} />}
          <p>LS · {code.slice(0, 8).toUpperCase()}</p>
          <a href={url} target="_blank" rel="noopener">
            Check ticket status ↗
          </a>
        </div>
      </dialog>
    </div>
  );
}

export function WalletPass({ ticket, club }: { ticket: Ticket; club: ClubState }) {
  const [ask, setAsk] = useState(false);
  const show = showInfo(ticket.screening);
  const past = show && show.start <= Date.now();
  return (
    <div className="wallet-pass">
      <Pass {...ticket} />
      {past ? (
        <div className="past-show">Screening started</div>
      ) : ask ? (
        <div className="cancel-check">
          <b>
            Cancel {filmFor(ticket.screening).title} · {ticket.seat}?
          </b>
          <p>Only this seat will be released. This QR code will stop working.</p>
          <div>
            <button disabled={club.pending} onClick={() => setAsk(false)}>
              Keep ticket
            </button>
            <button
              className="cancel-yes"
              disabled={club.pending}
              onClick={async () => {
                await club.cancel(ticket);
                setAsk(false);
              }}
            >
              Confirm cancellation
            </button>
          </div>
        </div>
      ) : (
        <button
          className="cancel-link"
          disabled={club.pending}
          aria-label={'Cancel ticket ' + ticket.seat}
          onClick={() => {
            club.setReleased('');
            setAsk(true);
          }}
        >
          <TicketX size={15} />
          Cancel ticket
        </button>
      )}
    </div>
  );
}

type Check = {
  status: 'valid' | 'cancelled' | 'unknown' | 'expired' | 'checking' | 'offline';
  seat?: string;
  screening?: string;
};
export function Verify({ token }: { token: string }) {
  const [check, set] = useState<Check>({ status: 'checking' });
  const [version, retry] = useState(0);
  useEffect(() => {
    let live = true;
    const refresh = () => retry((i) => i + 1);
    window.addEventListener('focus', refresh);
    const timer = setInterval(refresh, 15000);
    fetch('/api/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
      signal: AbortSignal.timeout(6000),
    })
      .then(async (r) => {
        if (!r.ok && r.status !== 400) throw Error();
        return r.ok ? r.json() : { status: 'unknown' };
      })
      .then((result) => {
        if (live) set(result);
      })
      .catch(() => {
        if (live) set({ status: 'offline' });
      });
    return () => {
      live = false;
      window.removeEventListener('focus', refresh);
      clearInterval(timer);
    };
  }, [version, token]);
  const messages = {
    valid: 'Valid ticket',
    cancelled: 'Ticket cancelled',
    unknown: 'Ticket not found',
    expired: 'Screening started',
    checking: 'Checking ticket…',
    offline: 'Unable to verify',
  };
  const film = check.screening && filmFor(check.screening),
    show = check.screening && showInfo(check.screening);
  return (
    <main className="verify">
      <div>
        <small>LASTSEAT · TICKET CHECK</small>
        {check.status === 'valid' ? (
          <TicketCheck size={54} color="#92edce" />
        ) : check.status === 'checking' ? (
          <RefreshCw size={48} />
        ) : (
          <TicketX size={52} color="#ff969e" />
        )}
        <h1 role="status">{messages[check.status]}</h1>
        {film && (
          <p>
            {film.title} · {show ? shortDate(show.date) + ' · ' + show.time : film.time}
            <br />
            Screen {film.screen} · Seat {check.seat}
          </p>
        )}
        <button className="pill glass" onClick={() => retry((i) => i + 1)}>
          <RefreshCw size={15} />
          Check again
        </button>
        <a href="/">Back to LastSeat</a>
      </div>
    </main>
  );
}
