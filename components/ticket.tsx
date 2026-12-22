import { Ticket as Stub } from 'lucide-react';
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
    </div>
  );
}
