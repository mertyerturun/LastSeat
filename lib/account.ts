import { useEffect, useRef, useState } from 'react';
import { achievements, type StoredTicket } from './achievements';
import { historyList, type Ticket } from './cinema';

export interface Member {
  manager?: boolean;
  blocked: string[];
  id: string;
  name: string;
  username: string;
  avatar: number;
  favorite: string | null;
  joined: number;
  tickets: StoredTicket[];
}
export type Screen = 'login' | 'register' | 'profile' | 'tickets' | 'edit';
const current = () =>
  ['login', 'register', 'profile', 'tickets', 'edit'].includes(location.hash.slice(1))
    ? (location.hash.slice(1) as Screen)
    : null;
const errors: Record<string, string> = {
  ticket_used: 'Ticket already used. Cancellation is unavailable.',
  invalid_username: 'Use 3–24 letters (a–z), numbers or underscores.',
  invalid_password: 'Choose a password of 12–128 characters.',
  invalid_name: 'Enter a display name up to 32 characters.',
  username_taken: 'That username is taken. Try another one.',
  invalid_login: 'Incorrect username or password.',
  try_later: 'Too many attempts. Please wait a minute.',
  session_changed: 'Your session changed. Please try again.',
  sign_in: 'Session expired. Sign in again.',
};
type ResponseData = { account: Member | null; claimed?: string[] };
async function request(body?: object): Promise<ResponseData> {
  const res = await fetch('/api/account', {
    ...(body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {}),
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  return data;
}
function newAwards(before: Member, after: Member) {
  const old = achievements(before.tickets);
  return achievements(after.tickets)
    .filter((a, i) => a.win && !old[i].win)
    .map((a) => a.name);
}
export function useClub() {
  const [account, setAccount] = useState<Member | null>(null);
  const [ready, setReady] = useState(false);
  const [pending, busy] = useState(false);
  const [error, fail] = useState('');
  const [page, setPage] = useState(current);
  const [notice, notify] = useState('');
  const [guests, setGuests] = useState(historyList);
  const [released, setReleased] = useState('');
  const returnTo = useRef(current() ? '' : location.hash);
  const channel = useRef<BroadcastChannel | null>(null);
  const version = useRef(0);
  const writing = useRef(false);
  function go(next: Screen | null) {
    setReleased('');
    if (!current()) returnTo.current = location.hash;
    history.replaceState(
      null,
      '',
      location.pathname + location.search + (next ? '#' + next : returnTo.current),
    );
    fail('');
    notify('');
    setPage(next);
  }
  function remember(tickets: Ticket[]) {
    setGuests(tickets);
    try {
      sessionStorage.setItem('tickets', JSON.stringify(tickets));
    } catch {
      /* remain usable without storage */
    }
  }
  async function refresh(previous?: Member) {
    if (writing.current) return;
    const seq = ++version.current;
    try {
      const { account: now } = await request();
      if (version.current !== seq) return;
      setAccount(now);
      if (previous && now?.id === previous.id) {
        const awards = newAwards(previous, now);
        if (awards.length) notify(awards.join(' · '));
      }
    } catch {
      if (seq === version.current)
        fail('Cannot reach your account. Check your connection and retry.');
    } finally {
      if (version.current === seq) setReady(true);
    }
  }
  useEffect(() => {
    void refresh();
    const focus = () => void refresh();
    const navigate = () => {
      setPage(current());
      fail('');
    };
    if ('BroadcastChannel' in window) {
      channel.current = new BroadcastChannel('lastseat-accounts');
      channel.current.onmessage = (event) => {
        if (event.data?.removed) {
          const remaining = historyList().filter((t) => t.code !== event.data.removed);
          remember(remaining);
        }
        focus();
      };
    }
    window.addEventListener('focus', focus);
    window.addEventListener('hashchange', navigate);
    return () => {
      channel.current?.close();
      window.removeEventListener('focus', focus);
      window.removeEventListener('hashchange', navigate);
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => notify(''), 5500);
    return () => clearTimeout(id);
  }, [notice]);
  async function submit(action: string, values: object = {}) {
    if (writing.current) return;
    version.current++;
    busy(true);
    writing.current = true;
    fail('');
    try {
      const result = await request({ action, member: account?.id, ...values });
      setAccount(result.account);
      go(action === 'logout' ? null : 'profile');
      if (result.claimed) {
        const claimed = result.claimed;
        remember(guests.filter((t) => !claimed.includes(t.code)));
        if (!claimed.length)
          fail(
            'No transferable tickets found. Only unclaimed tickets from this server can be saved.',
          );
      }
      channel.current?.postMessage('updated');
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      fail(errors[code] || 'Could not save changes. Please try again.');
      if (code === 'session_changed' || code === 'sign_in') {
        writing.current = false;
        void refresh();
      }
    } finally {
      busy(false);
      writing.current = false;
      setReady(true);
    }
  }
  function store(ticket: Ticket | Ticket[]) {
    if (!account)
      remember([...(Array.isArray(ticket) ? ticket : [ticket]), ...guests].slice(0, 50));
    else {
      void refresh(account);
      channel.current?.postMessage('ticket');
    }
  }
  function changed() {
    go('login');
    fail(errors.session_changed);
    void refresh();
  }
  async function cancel(ticket: Ticket) {
    if (writing.current) return;
    writing.current = true;
    busy(true);
    version.current++;
    setReleased('');
    try {
      const result = await request({
        action: 'cancel',
        code: ticket.code,
        member: account?.id ?? null,
      });
      setAccount(result.account);
      if (!account) remember(guests.filter((t) => t.code !== ticket.code));
      setReleased(ticket.seat + ' cancelled. The seat is available again.');
      notify('');
      channel.current?.postMessage({ removed: ticket.code });
      const detail = { screening: ticket.screening, seat: ticket.seat, code: ticket.code };
      window.dispatchEvent(new CustomEvent('lastseat-release', { detail }));
      if ('BroadcastChannel' in window) {
        const bus = new BroadcastChannel('lastseat:' + ticket.screening);
        bus.postMessage({ released: ticket.code });
        bus.close();
      }
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      if (code === 'ticket_unavailable' && !account)
        remember(guests.filter((t) => t.code !== ticket.code));
      if (code === 'session_changed' || code === 'ticket_unavailable') {
        writing.current = false;
        void refresh();
      }
      setReleased(
        code === 'show_started'
          ? 'This screening has already started.'
          : code === 'ticket_unavailable'
            ? 'This ticket is no longer available.'
            : errors[code] || 'Cancellation could not be confirmed. Check your tickets and retry.',
      );
    } finally {
      busy(false);
      writing.current = false;
    }
  }
  return {
    account,
    ready,
    pending,
    guests,
    error,
    page,
    notice,
    go,
    submit,
    store,
    changed,
    cancel,
    released,
    setReleased,
  };
}
export type ClubState = ReturnType<typeof useClub>;
