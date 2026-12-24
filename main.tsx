import { tr, changeLocale, turkish } from '@/lib/locale';
import { Premiere, Manager } from '@/components/plus';
import { Brand } from '@/components/ui/brand';
import { createRoot } from 'react-dom/client';
import { useState, useRef, useEffect } from 'react';
import { CircleHelp, Ticket as Stub, X, ArrowUpRight, Activity, Box } from 'lucide-react';
import { SplineSceneBasic } from '@/components/demo';
import { Booking } from '@/components/booking';
import { WalletPass, Verify } from '@/components/ticket';
import './styles/wallet.css';
import { initialScreening } from '@/lib/cinema';
import { films, filmFor, programme } from '@/lib/films';
import { FilmStrip } from '@/components/films';
import { useClub } from '@/lib/account';
import { Club, MemberButton } from '@/components/club';
import '@fontsource-variable/manrope';
import '@fontsource-variable/space-grotesk';
import '@fontsource/anton/latin-400.css';
import './styles/globals.css';
import './styles/experience.css';
import './styles/club.css';

import './styles/films.css';
import './styles/boxoffice.css';
import './styles/glass.css';
import './styles/brand.css';
import './styles/plus.css';
import { Schedule } from '@/components/order';
import { upcoming } from '@/lib/schedule';
import { available, showInfo } from './src/boxoffice';
function App() {
  const [screening, selectShow] = useState(initialScreening);
  const index = films.indexOf(filmFor(screening));
  const [busy, setBusy] = useState(false);
  const film = films[index];
  const shows = programme(screening).map((s, i) => (available(s) ? s : upcoming(films[i].screen)));
  function setShow(key: string, hash = '#seats') {
    if (busy) return;
    history.replaceState(null, '', '/?screening=' + key + hash);
    selectShow(key);
  }
  useEffect(() => {
    document.title = 'LastSeat — ' + film.title;
    document.body.dataset.film = film.id;
  }, [film]);
  function switchFilm(next: number) {
    if (busy) return;
    setShow(shows[next], '');
    window.scrollTo({
      top: 0,
      behavior: document.body.classList.contains('paused') ? 'instant' : 'smooth',
    });
  }
  const club = useClub();
  const [manager, manage] = useState(location.hash === '#manager');
  useEffect(() => {
    function onHash() {
      manage(location.hash === '#manager');
    }
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    function shine(e: PointerEvent) {
      if (
        e.pointerType !== 'mouse' ||
        matchMedia('(prefers-reduced-motion: reduce)').matches ||
        document.body.classList.contains('paused')
      )
        return;
      const node = (e.target as Element).closest<HTMLElement>('.membership,.pass');
      if (!node) return;
      const rect = node.getBoundingClientRect();
      node.style.setProperty('--gleam', ((e.clientX - rect.left) / rect.width) * 100 + '%');
      node.style.setProperty('--tilt', ((e.clientX - rect.left) / rect.width) * 6 - 3 + 'deg');
    }
    document.addEventListener('pointermove', shine);
    return () => document.removeEventListener('pointermove', shine);
  }, []);
  const { account, guests: tickets } = club;
  const count = account?.tickets.length ?? tickets.length;
  const [panel, select] = useState<'help' | 'tickets'>('help');
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(sessionStorage.getItem('presenter') || '');
  function open(page: 'help' | 'tickets') {
    club.setReleased('');
    select(page);
    dialog.current?.showModal();
  }
  if (manager)
    return (
      <Manager
        exit={() => {
          location.hash = 'top';
          manage(false);
        }}
      />
    );
  return (
    <>
      <Premiere />
      <header>
        <nav className="wrap flex items-center justify-between">
          <a className="logo" href="#top">
            <Brand />
          </a>
          {account?.manager && (
            <a className="manager-link" href="#manager">
              {tr('Manager')}
            </a>
          )}
          {name && <span className="user">{name}</span>}
          <div className="flex items-center nav-tools">
            <a className="room-link" href="#view">
              <Box size={18} />
              {tr('3D auditorium')}
            </a>
            <button
              onClick={() => open('help')}
              aria-label={tr('How it works')}
              className="flex items-center gap-2"
            >
              <CircleHelp size={18} />
              <span>{tr('How it works')}</span>
            </button>
            <button
              aria-label={tr('My tickets') + (count ? ' · ' + count : '')}
              className="ticket-link"
              onClick={() => (account ? club.go('tickets') : open('tickets'))}
            >
              <Stub size={18} />
              <span>{tr('My tickets')}</span>
              {count > 0 && <b>{count}</b>}
            </button>
            <button
              className="lang"
              disabled={busy}
              onClick={changeLocale}
              aria-label={turkish ? 'English' : 'Türkçe'}
            >
              {turkish ? 'EN' : 'TR'}
            </button>
            <MemberButton club={club} />
          </div>
        </nav>
      </header>
      <main id="top">
        <SplineSceneBasic key={film.id} film={film} change={switchFilm} disabled={busy} />
        <FilmStrip
          times={shows.map((s, i) => showInfo(s)?.time ?? films[i].time)}
          index={index}
          change={switchFilm}
          disabled={busy}
        />
        <Schedule screening={screening} select={setShow} disabled={busy} />
        <Booking
          key={screening + ':' + (account?.id || 'guest')}
          screening={screening}
          busy={busy}
          setBusy={setBusy}
          save={club.store}
          member={account?.id ?? null}
          favorite={account?.favorite}
          ready={club.ready}
          onChanged={club.changed}
        />
      </main>
      <footer className="wrap flex justify-between gap-2">
        <button
          className="rerun"
          onClick={() => {
            localStorage.removeItem('ls:intro');
            location.assign('/');
          }}
        >
          {tr('Replay intro')}
        </button>
        <span>
          {tr('Screening ·')} {screening.slice(0, 8).toUpperCase()}
        </span>
        <a
          className="flex items-center gap-2"
          target="_blank"
          rel="noopener"
          href={
            'http://127.0.0.1:' +
            (location.port === '8181' ? '3011' : '3000') +
            '/d/lastseat/lastseat'
          }
        >
          <Activity size={15} />
          {tr('Live dashboard')}
          <ArrowUpRight size={15} />
        </a>
      </footer>
      <dialog
        ref={dialog}
        onClose={(e) => {
          if (e.target === e.currentTarget) select('help');
        }}
        aria-labelledby="dialog-heading"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <section>
          <div className="flex items-center justify-between mb-5">
            <h2 id="dialog-heading">{panel === 'help' ? tr('How it works') : tr('My tickets')}</h2>
            <button
              className="round"
              aria-label={tr('Close')}
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          {panel === 'tickets' ? (
            <>
              <button
                className="save-guest"
                onClick={() => {
                  dialog.current?.close();
                  club.go('register');
                }}
              >
                {tr('Create an account to keep your tickets')} <ArrowUpRight size={16} />
              </button>
              {!account && club.released && (
                <p className="release" role="status">
                  {club.released}
                </p>
              )}
              {tickets.length === 0 ? (
                <>
                  <p>
                    {tr('No tickets yet. Choose a seat and run a race to issue your first ticket.')}
                  </p>
                  <a className="pill purple" href="#seats" onClick={() => dialog.current?.close()}>
                    {tr('Choose seat')} <ArrowUpRight size={17} />
                  </a>
                </>
              ) : (
                <>
                  <p>
                    {tr('The latest 50 tickets issued in this tab. All screenings are fictional.')}
                  </p>
                  {tickets.map((t) => (
                    <WalletPass key={t.code} ticket={t} club={club} />
                  ))}
                </>
              )}
            </>
          ) : (
            <>
              <p>
                {tr(
                  'Choose a date and time, then select up to eight seats. Sit together finds adjacent seats on one side of the aisle. Choose fares and snacks, then review and confirm. No money changes hands. For the concurrency demo, open Race lab. Pick Duel for two buyers or Rush for twenty. Rollback simulates a failed payment before the second buyer tries.',
                )}
              </p>
              <p>
                <b>201 Created</b> {tr('means a ticket was issued.')} <b>409 Conflict</b>{' '}
                {tr(
                  'means that seat was taken. A simulated payment failure returns 503. Replay the database steps and inspect a specific request in Grafana.',
                )}
              </p>
              <p>
                {tr(
                  'Share the link between tabs in this browser to see changes to the seat map. Choose New screening for fresh inventory.',
                )}
              </p>
              <div className="flex gap-5">
                <a href="/metrics" target="_blank" rel="noopener">
                  {tr('Raw metrics ↗')}
                </a>
                <a
                  href={
                    'http://127.0.0.1:' +
                    (location.port === '8181' ? '3011' : '3000') +
                    '/d/lastseat/lastseat'
                  }
                  target="_blank"
                  rel="noopener"
                >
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
                <label htmlFor="name">{tr('Presenter name (optional, this tab only)')}</label>
                <div className="flex gap-3 mt-3">
                  <input name="name" id="name" maxLength={40} defaultValue={name} />
                  <button>{tr('Apply')}</button>
                </div>
              </form>
            </>
          )}
        </section>
      </dialog>
      <Club club={club} />
    </>
  );
}
const token = new URLSearchParams(location.search).get('verify');
createRoot(document.getElementById('root')!).render(
  token !== null ? <Verify token={token} /> : <App />,
);
