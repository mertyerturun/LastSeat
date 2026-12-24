import { tr } from '@/lib/locale';
import { Poster } from './poster';
import { Brand, SeatMark } from '@/components/ui/brand';
import { X, Maximize2, TicketX, TicketCheck, RefreshCw } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useRef, useState, useEffect } from 'react';
import type { ClubState } from '@/lib/account';
import { filmFor } from '@/lib/films';
import type { Ticket } from '@/lib/cinema';
import { showInfo } from '../src/boxoffice';
import { shortDate } from '@/lib/schedule';
export function Pass({
  seat,
  screening,
  code,
  buyer,
  fare,
  price,
  extras,
  orderId,
  usedAt,
}: Ticket) {
  const show = showInfo(screening);
  const addOns = extras
    ? Object.entries(JSON.parse(extras))
        .filter(([, value]) => value)
        .map(([k, v]) => v + ' × ' + tr(k))
        .join(', ')
    : '';
  const film = filmFor(screening);
  const key = code || screening + seat;
  return (
    <div data-movie={film.id} className={'pass ' + (code ? 'issued' : '')} key={key}>
      <div className="pass-main">
        <div className="flex items-center gap-2">
          <SeatMark />
          {fare
            ? tr(fare) + ' · ₺' + price
            : code
              ? tr('Admit one · Buyer ') + buyer
              : tr('Ticket preview')}
        </div>
        <h3 lang="en">{film.title}</h3>
        <div className="flex justify-between facts">
          <span>
            {tr('Screen')}
            <b>{film.screen}</b>
          </span>
          <span>
            {show ? shortDate(show.date) : tr('Time')}
            <b>{show?.time ?? film.time}</b>
          </span>
          <span>
            {tr('Seat')}
            <b>{seat || '—'}</b>
          </span>
        </div>
        {orderId && (
          <div className="order-foot">
            {tr('Order')} {orderId.slice(0, 8)}
            {addOns && tr(' · Shared ') + addOns}
          </div>
        )}
      </div>
      <div className="perf" />
      {usedAt ? (
        <div className="used-stamp">
          <TicketCheck size={26} />
          {tr('USED')}
        </div>
      ) : code ? (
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

async function scanOrigin() {
  if (
    [
      'http://127.0.0.1:8080',
      'http://localhost:8080',
      'http://localhost:8181',
      'http://127.0.0.1:8181',
    ].includes(location.origin)
  ) {
    try {
      const response = await fetch('http://127.0.0.1:8089/wifi', {
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(1200),
      });
      const host = await response.text();
      if (
        response.ok &&
        /^http:\/\/(?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}:8089$/.test(
          host,
        )
      )
        return host;
    } catch {
      // The optional Wi-Fi verifier is stopped.
    }
  }
  return location.origin;
}

async function scanToken(code: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  return Array.from(new Uint8Array(hash, 0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

function TicketQR({ code, seat, screening }: Pick<Ticket, 'code' | 'seat' | 'screening'>) {
  const [url, setUrl] = useState('');
  const modal = useRef<HTMLDialogElement>(null);
  const film = filmFor(screening),
    show = showInfo(screening);
  useEffect(() => {
    let live = true;
    Promise.all([scanToken(code), scanOrigin()]).then(([token, origin]) => {
      if (live) setUrl(origin + '/?verify=' + token);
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
        aria-label={tr('Enlarge QR for ') + seat}
      >
        {url && <QRCodeSVG value={url} marginSize={4} level="M" size={140} />}
        <span>
          <Maximize2 size={11} /> QR
        </span>
      </button>
      <dialog
        ref={modal}
        className="qr-view"
        aria-label={tr('Ticket QR')}
        onClick={(e) => {
          e.stopPropagation();
          if (e.target === e.currentTarget) modal.current?.close();
        }}
      >
        <div>
          <button
            className="round"
            aria-label={tr('Close QR')}
            onClick={() => modal.current?.close()}
          >
            <X />
          </button>
          <small>
            <Brand /> {tr('ADMIT ONE')}
          </small>
          <h2>{film.title}</h2>
          <p>
            {show ? shortDate(show.date) + ' · ' : ''}
            {show?.time ?? film.time} {tr('· Screen')} {film.screen} {tr('· Seat')} {seat}
          </p>
          {url && <QRCodeSVG value={url} marginSize={4} level="M" size={290} />}
          <p>
            {url.startsWith(location.origin + '/')
              ? tr('This computer only')
              : tr('Scan on the same Wi-Fi')}
          </p>
          <a href={url} target="_blank" rel="noopener">
            {tr('Check ticket status ↗')}
          </a>
        </div>
      </dialog>
    </div>
  );
}

export function WalletPass({ ticket, club }: { ticket: Ticket; club: ClubState }) {
  const [ask, setAsk] = useState(false);
  const [stamp, setStamp] = useState<number>();
  const usedAt = ticket.usedAt || stamp;
  useEffect(() => {
    if (usedAt) return;
    let live = true;
    const token = scanToken(ticket.code);
    async function sync() {
      if (document.hidden) return;
      try {
        const status = await ticketStatus(await token);
        if (live && status.usedAt) setStamp(status.usedAt);
      } catch {
        /* Retry on focus or the next tick. */
      }
    }
    void sync();
    const timer = setInterval(sync, 5000);
    window.addEventListener('focus', sync);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener('focus', sync);
    };
  }, [ticket.code, usedAt]);
  const show = showInfo(ticket.screening);
  const past = show && show.start <= Date.now();
  return (
    <div className="wallet-pass">
      <Pass {...ticket} usedAt={usedAt} />
      <div className="pass-actions" data-movie={filmFor(ticket.screening).id}>
        {(!ask || !!usedAt || past) && <Poster screening={ticket.screening} seat={ticket.seat} />}
        {usedAt ? (
          <div className="past-show" role="status">
            <TicketCheck size={16} /> {tr('Ticket used ·')}{' '}
            {new Date(usedAt).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })}
          </div>
        ) : past ? (
          <div className="past-show">{tr('Screening started')}</div>
        ) : ask ? (
          <div className="cancel-check">
            <b>
              {tr('Cancel')} {filmFor(ticket.screening).title} · {ticket.seat}?
            </b>
            <p>{tr('Only this seat will be released. This QR code will stop working.')}</p>
            <div>
              <button disabled={club.pending} onClick={() => setAsk(false)}>
                {tr('Keep ticket')}
              </button>
              <button
                className="cancel-yes"
                disabled={club.pending}
                onClick={async () => {
                  await club.cancel(ticket);
                  setAsk(false);
                }}
              >
                {tr('Confirm cancellation')}
              </button>
            </div>
          </div>
        ) : (
          <button
            className="cancel-link"
            disabled={club.pending}
            aria-label={tr('Cancel ticket ') + ticket.seat}
            onClick={() => {
              club.setReleased('');
              setAsk(true);
            }}
          >
            <TicketX size={15} />
            {tr('Cancel ticket')}
          </button>
        )}
      </div>
    </div>
  );
}

type Check = {
  staff?: boolean;
  status:
    | 'valid'
    | 'cancelled'
    | 'unknown'
    | 'expired'
    | 'checking'
    | 'offline'
    | 'admitted'
    | 'used';
  usedAt?: number;
  seat?: string;
  screening?: string;
};
async function ticketStatus(token: string, confirm = false): Promise<Check> {
  const response = await fetch(confirm ? '/api/check-in' : '/api/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
    signal: AbortSignal.timeout(6000),
  });
  if (response.status === 400) return { status: 'unknown' };
  if (response.status === 403 && confirm) return ticketStatus(token);
  if (!response.ok && response.status !== 409) throw Error();
  return response.json();
}

function GateLogin({ active, changed }: { active: boolean; changed: (active: boolean) => void }) {
  const [error, message] = useState('');
  const [busy, wait] = useState(false);
  async function submit(code?: FormDataEntryValue | null) {
    wait(true);
    message('');
    try {
      const res = await fetch('/api/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(active ? { action: 'logout' } : { action: 'login', code }),
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return message('Kod hatalı veya süresi dolmuş. Yeni bir kod deneyin.');
      changed((await res.json()).staff);
    } catch {
      message('Sunucuya ulaşılamadı. Tekrar deneyin.');
    } finally {
      wait(false);
    }
  }
  return (
    <section className="gate-login">
      {active ? (
        <>
          <small>GÖREVLİ</small>
          <button disabled={busy} onClick={() => submit()}>
            Çıkış yap
          </button>
        </>
      ) : (
        <details>
          <summary>Görevli girişi</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit(new FormData(e.currentTarget).get('code'));
              e.currentTarget.reset();
            }}
          >
            <label>
              Tek kullanımlık görevli kodu
              <input
                name="code"
                type="password"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                pattern="[0-9]{8}"
                maxLength={8}
              />
            </label>
            <button className="pill purple" disabled={busy}>
              Oturum aç
            </button>
          </form>
        </details>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

export function Verify({ token }: { token: string }) {
  const [check, set] = useState<Check>({ status: 'checking' });
  const [pending, busy] = useState(false);
  const submitting = useRef(false);
  async function confirmEntry() {
    if (submitting.current) return;
    submitting.current = true;
    busy(true);
    try {
      set(await ticketStatus(token, true));
    } catch {
      set({ status: 'offline' });
    } finally {
      busy(false);
      submitting.current = false;
    }
  }
  const [version, retry] = useState(0);
  useEffect(() => {
    if (pending || check.status === 'admitted' || check.status === 'used') return;
    let live = true;
    const refresh = () => retry((i) => i + 1);
    window.addEventListener('focus', refresh);
    const timer = setInterval(refresh, 15000);
    ticketStatus(token)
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
  }, [version, token, pending, check.status === 'admitted', check.status === 'used']);
  const messages = {
    valid: tr('Valid ticket'),
    admitted: 'Giriş onaylandı',
    used: 'Bilet kullanılmış',
    cancelled: tr('Ticket cancelled'),
    unknown: tr('Ticket not found'),
    expired: tr('Screening started'),
    checking: tr('Checking ticket…'),
    offline: tr('Unable to verify'),
  };
  const film = check.screening && filmFor(check.screening),
    show = check.screening && showInfo(check.screening);
  return (
    <main className="verify">
      <div>
        <small>
          <Brand /> {tr('TICKET CHECK')}
        </small>
        {check.status === 'valid' || check.status === 'admitted' ? (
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
            {tr('Screen')} {film.screen} {tr('· Seat')} {check.seat}
          </p>
        )}
        {check.usedAt && (
          <p>
            {new Date(check.usedAt).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })} ·
            İstanbul
          </p>
        )}
        {check.status === 'valid' && check.staff && (
          <>
            <button className="pill purple" disabled={pending} onClick={confirmEntry}>
              <TicketCheck size={18} /> Girişi onayla
            </button>
            <p>Onaydan sonra bilet iptal edilemez ve tekrar kullanılamaz.</p>
          </>
        )}
        {!check.usedAt && (
          <button disabled={pending} className="pill glass" onClick={() => retry((i) => i + 1)}>
            <RefreshCw size={15} />
            {tr('Check again')}
          </button>
        )}
        <GateLogin
          active={!!check.staff}
          changed={(staff) => {
            set((prev) => ({ ...prev, staff }));
            retry((i) => i + 1);
          }}
        />
        <a href="/">{tr('Back to LastSeat')}</a>
      </div>
    </main>
  );
}
