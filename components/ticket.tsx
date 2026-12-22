import { Ticket as Stub } from 'lucide-react';
import type { Ticket } from '@/lib/cinema';
export function Pass({ seat, screening, code, buyer }: Ticket) {
  const key = code || screening + seat;
  return (
    <div className={'pass ' + (code ? 'issued' : '')} key={key}>
      <div className="pass-main">
        <div className="flex items-center gap-2">
          <Stub size={17} strokeWidth={2.4} />{' '}
          {code ? 'Admit one · Buyer ' + buyer : 'Ticket preview'}
        </div>
        <h3>Afterlight</h3>
        <div className="flex justify-between facts">
          <span>
            Screen<b>01</b>
          </span>
          <span>
            Time<b>20:30</b>
          </span>
          <span>
            Seat<b>{seat || '—'}</b>
          </span>
        </div>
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
