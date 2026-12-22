import { createRoot } from 'react-dom/client';
import { useState, useRef } from 'react';
import { CircleHelp, Ticket as Stub, X, ArrowUpRight, Activity, Box } from 'lucide-react';
import { SplineSceneBasic } from '@/components/demo';
import { Booking } from '@/components/booking';
import { Pass } from '@/components/ticket';
import { historyList, screening, type Ticket } from '@/lib/cinema';
import '@fontsource-variable/manrope';
import '@fontsource-variable/space-grotesk';
import '@fontsource/anton/latin-400.css';
import './styles/globals.css';
import './styles/experience.css';

function App() {
  const [tickets, save] = useState<Ticket[]>(historyList);
  const [panel, select] = useState<'help' | 'tickets'>('help');
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(sessionStorage.getItem('presenter') || '');
  function open(page: 'help' | 'tickets') {
    select(page);
    dialog.current?.showModal();
  }
  function store(t: Ticket) {
    const next = [t, ...tickets].slice(0, 50);
    save(next);
    try {
      sessionStorage.setItem('tickets', JSON.stringify(next));
    } catch {
      /* keep in memory */
    }
  }
  return (
    <>
      <header>
        <nav className="wrap flex items-center justify-between">
          <a className="logo" href="#top">
            <img width={34} height={34} alt="" src="/mark.svg" />
            LastSeat
          </a>
          {name && <span className="user">{name}</span>}
          <div className="flex items-center nav-tools">
            <a className="room-link" href="#view">
              <Box size={18} />
              3D auditorium
            </a>
            <button
              onClick={() => open('help')}
              aria-label="How it works"
              className="flex items-center gap-2"
            >
              <CircleHelp size={18} />
              <span>How it works</span>
            </button>
            <button className="ticket-link" onClick={() => open('tickets')}>
              <Stub size={18} />
              My tickets{tickets.length > 0 && <b>{tickets.length}</b>}
            </button>
          </div>
        </nav>
      </header>
      <main id="top">
        <SplineSceneBasic />
        <Booking save={store} />
      </main>
      <footer className="wrap flex justify-between gap-2">
        <span>Screening · {screening.slice(0, 8).toUpperCase()}</span>
        <a
          className="flex items-center gap-2"
          target="_blank"
          rel="noopener"
          href="http://127.0.0.1:3000/d/lastseat/lastseat"
        >
          <Activity size={15} />
          Live dashboard
          <ArrowUpRight size={15} />
        </a>
      </footer>
      <dialog
        ref={dialog}
        aria-labelledby="dialog-heading"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <section>
          <div className="flex items-center justify-between mb-5">
            <h2 id="dialog-heading">{panel === 'help' ? 'How it works' : 'My tickets'}</h2>
            <button className="round" aria-label="Close" onClick={() => dialog.current?.close()}>
              <X />
            </button>
          </div>
          {panel === 'tickets' ? (
            <>
              {tickets.length === 0 ? (
                <>
                  <p>No tickets yet. Choose a seat and run a race to issue your first ticket.</p>
                  <a className="pill purple" href="#seats" onClick={() => dialog.current?.close()}>
                    Choose seat <ArrowUpRight size={17} />
                  </a>
                </>
              ) : (
                <>
                  <p>The latest 50 tickets issued in this tab. All screenings are fictional.</p>
                  {tickets.map((t) => (
                    <Pass key={t.code} {...t} />
                  ))}
                </>
              )}
            </>
          ) : (
            <>
              <p>
                Preview a seat in 3D or use the viewing preferences to find a match. Pick Duel for
                two buyers or Rush for twenty. Rollback simulates a failed payment before the second
                buyer tries.
              </p>
              <p>
                <b>201 Created</b> means a ticket was issued. <b>409 Conflict</b> means that seat
                was taken. A simulated payment failure returns 503. Replay the database steps and
                inspect a specific request in Grafana.
              </p>
              <p>
                Share the link between tabs in this browser to see changes to the seat map. Choose
                New screening for fresh inventory.
              </p>
              <div className="flex gap-5">
                <a href="/metrics" target="_blank" rel="noopener">
                  Raw metrics ↗
                </a>
                <a href="http://127.0.0.1:3000/d/lastseat/lastseat" target="_blank" rel="noopener">
                  Grafana ↗
                </a>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const n = String(new FormData(e.currentTarget).get('name')).trim();
                  setName(n);
                  sessionStorage.setItem('presenter', n);
                  dialog.current?.close();
                }}
              >
                <label htmlFor="name">Presenter name (optional, this tab only)</label>
                <div className="flex gap-3 mt-3">
                  <input name="name" id="name" maxLength={40} defaultValue={name} />
                  <button>Apply</button>
                </div>
              </form>
            </>
          )}
        </section>
      </dialog>
    </>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
