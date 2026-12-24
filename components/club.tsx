import { tr } from '@/lib/locale';
import { ClubExtras } from './plus';
import { Brand, SeatMark } from '@/components/ui/brand';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  Crown,
  Eye,
  EyeOff,
  Film,
  Flame,
  Ghost,
  KeyRound,
  LockKeyhole,
  LogOut,
  MoonStar,
  Orbit,
  Pencil,
  Rocket,
  Sparkles,
  Ticket,
  Trophy,
  UserRound,
  X,
  Zap,
  Armchair,
  RotateCcw,
  Cat,
  Bot,
} from 'lucide-react';
import { type ClubState, type Member } from '@/lib/account';
import { achievements } from '@/lib/achievements';
import { filmFor } from '@/lib/films';
import { WalletPass } from './ticket';

const avatars = [Orbit, Bot, Cat, Rocket, Ghost, MoonStar];
const labels = ['Saturn', 'Android', 'Cat', 'Rocket', 'Ghost', 'Moon'];
const icons = [Flame, Zap, Armchair, RotateCcw, Crown];
const date = (value: number) =>
  new Date(value).toLocaleDateString(document.documentElement.lang === 'tr' ? 'tr-TR' : 'en-GB', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
function Avatar({ id }: { id: number }) {
  const Icon = avatars[id];
  return (
    <span className={'portrait tone-' + id}>
      <Icon aria-hidden />
    </span>
  );
}
export function MemberButton({ club }: { club: ClubState }) {
  const { account, go } = club;
  return (
    <button
      className={'member-button ' + (account ? 'signed' : '')}
      aria-label={account ? 'Profile · ' + account.name : tr('Sign in')}
      onClick={() => go(account ? 'profile' : 'login')}
    >
      {account ? (
        <>
          <Avatar id={account.avatar} />
          <span className="member-name">{account.name}</span>
        </>
      ) : (
        <>
          {tr('Sign in')}
          <ArrowUpRight size={16} />
        </>
      )}
    </button>
  );
}
function Galaxy() {
  return (
    <div className="galaxy" aria-hidden>
      <div className="stars">
        {Array.from({ length: 78 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 37.73) % 100) + '%',
              top: (((i + 4) ** 2 * 2.729) % 100) + '%',
              animationDelay: -i * 0.39 + 's',
            }}
          />
        ))}
      </div>
      <div className="orb">
        <i className="orbit" />
        <i className="sphere" />
        <i className="orbit near" />
        <b />
      </div>
    </div>
  );
}
function Access({ club }: { club: ClubState }) {
  const register = club.page === 'register';
  const [visible, reveal] = useState(false);
  const { go, submit, pending, error } = club;
  return (
    <div className="access">
      <div className="club-art">
        <Galaxy />
        <div className="club-brand">
          <Brand />
        </div>
        <div className="art-type">
          <span className="micro">
            <Sparkles size={14} /> {tr('LASTSEAT &nbsp; / &nbsp; MEMBER')}
          </span>
          <strong>{tr('Cinema Club')}</strong>
          <div className="art-strip">
            <i />
            <span>{tr('MEMBER ACCESS')}</span>
          </div>
        </div>
      </div>
      <div className="credentials">
        <div className={'club-switch ' + (register ? 'is-new' : '')}>
          <button aria-pressed={!register} disabled={pending} onClick={() => go('login')}>
            {tr('Sign in')}
          </button>
          <button aria-pressed={register} disabled={pending} onClick={() => go('register')}>
            {tr('Register')}
          </button>
        </div>
        <h2 id="club-title">{register ? tr('Join the club.') : tr('Welcome back.')}</h2>
        <p>
          {register
            ? tr('Save your tickets, pick a favourite seat and unlock achievements.')
            : tr('Sign in to see your tickets and achievements.')}
        </p>
        <form
          key={String(register)}
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            void submit(register ? 'register' : 'login', {
              username: data.get('username'),
              password: data.get('password'),
            });
          }}
        >
          <label htmlFor="handle">{tr('Username')}</label>
          <div className="club-field">
            <UserRound size={17} />
            <input
              id="handle"
              name="username"
              autoCapitalize="none"
              autoComplete="username"
              required
              maxLength={24}
              pattern="[a-zA-Z0-9_]{3,24}"
              title={tr('3–24 letters, digits or underscores')}
              placeholder={register ? tr('Choose a username') : tr('Your username')}
            />
          </div>
          <label htmlFor="password">{tr('Password')}</label>
          <div className="club-field">
            <KeyRound size={17} />
            <input
              id="password"
              name="password"
              required
              minLength={12}
              maxLength={128}
              type={visible ? 'text' : 'password'}
              autoComplete={register ? 'new-password' : 'current-password'}
              placeholder={register ? tr('At least 12 characters') : tr('Your password')}
            />
            <button
              type="button"
              aria-label={visible ? tr('Hide password') : tr('Show password')}
              onClick={() => reveal(!visible)}
            >
              {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {error && <p role="alert">{tr(error)}</p>}
          <button className="club-primary" disabled={pending}>
            {pending ? tr('Please wait…') : register ? tr('Create account') : tr('Sign in')}
            <ArrowRight size={18} />
          </button>
        </form>
        <button disabled={pending} className="guest-link" onClick={() => go(null)}>
          {tr('Continue as guest')} <ArrowUpRight size={15} />
        </button>
      </div>
    </div>
  );
}
function Edit({ member, club }: { member: Member; club: ClubState }) {
  const [avatar, set] = useState(member.avatar);
  return (
    <div className="edit-box">
      <button className="club-link" onClick={() => club.go('profile')}>
        <ChevronLeft size={16} />
        {tr('Profile')}
      </button>
      <h2 id="club-title">{tr('Edit profile')}</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          void club.submit('edit', {
            name: form.get('name'),
            favorite: form.get('seat') || null,
            avatar,
          });
        }}
      >
        <fieldset>
          <legend>{tr('Avatar')}</legend>
          <div className="portraits">
            {avatars.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={labels[i]}
                aria-pressed={avatar === i}
                onClick={() => set(i)}
              >
                <Avatar id={i} />
              </button>
            ))}
          </div>
        </fieldset>
        <label htmlFor="display">{tr('Display name')}</label>
        <div className="club-field">
          <UserRound size={17} />
          <input id="display" name="name" maxLength={32} required defaultValue={member.name} />
        </div>
        <label htmlFor="fav">{tr('Favourite seat')}</label>
        <div className="club-field">
          <Armchair size={17} />
          <select name="seat" id="fav" defaultValue={member.favorite || ''}>
            <option value="">{tr('No preference')}</option>
            {Array.from('ABCDEF', (row) => (
              <optgroup key={row} label={'Row ' + row}>
                {Array.from({ length: 10 }, (_, i) => row + (i + 1))
                  .filter((seat) => !member.blocked.includes(seat))
                  .map((seat) => (
                    <option key={seat}>{seat}</option>
                  ))}
              </optgroup>
            ))}
          </select>
        </div>
        <p>{tr('Selected when available on your next visit.')}</p>
        {club.error && <p role="alert">{club.error}</p>}
        <button disabled={club.pending} className="club-primary">
          {tr('Save changes')} <Check size={18} />
        </button>
      </form>
    </div>
  );
}
function Archive({ member, club }: { member: Member; club: ClubState }) {
  const [limit, more] = useState(6);
  return member.tickets.length ? (
    <div className="archive">
      {member.tickets.slice(0, limit).map((t) => (
        <div key={t.code}>
          <WalletPass ticket={t} club={club} />
          <div className="ticket-caption">
            <span>
              {tr(t.mode)} · {date(t.issued)}
            </span>
            <a
              href={'/?screening=' + t.screening + '#seats'}
              onClick={() => club.go(null)}
              title={'Revisit screening ' + t.screening}
            >
              {tr('Seat map')}
              <ArrowUpRight size={14} />
            </a>
          </div>
        </div>
      ))}
      {member.tickets.length > limit && (
        <button className="club-link" onClick={() => more(limit + 6)}>
          {tr('Show more tickets')}
        </button>
      )}
    </div>
  ) : (
    <div className="empty-archive">
      <Film />
      <h3>{tr('Your collection starts here.')}</h3>
      <a href="#seats" onClick={() => club.go(null)}>
        {tr('Choose a seat')} <ArrowRight size={16} />
      </a>
    </div>
  );
}
function Profile({ club, member: m }: { club: ClubState; member: Member }) {
  const { go, submit, guests, page, pending, error } = club;
  const awards = achievements(m.tickets);
  const total = awards.filter((a) => a.win).length;
  const key = 'ls:finish:' + m.id;
  const [finish, setFinish] = useState(() => localStorage.getItem(key) ?? 'afterlight');
  const archive = page === 'tickets';
  return (
    <div className="profile-box">
      <div className="profile-tools">
        <h2 id="club-title">{tr('My profile')}</h2>
        <button className="club-link" disabled={pending} onClick={() => submit('logout')}>
          <LogOut size={15} />
          {tr('Sign out')}
        </button>
      </div>
      <div data-finish={finish} className={'membership tone-' + m.avatar}>
        <Galaxy />
        <div className="badge-head">
          <span className="micro">
            <SeatMark /> {tr('CINEMA CLUB')}
          </span>
          <button className="edit-pill" onClick={() => go('edit')}>
            <Pencil size={13} />
            {tr('Edit profile')}
          </button>
        </div>
        <div className="identity">
          <Avatar id={m.avatar} />
          <div>
            <h3>{m.name}</h3>
            <span>@{m.username}</span>
          </div>
        </div>
        <div className="member-stats">
          <div>
            {tr('Member since')}
            <b>{date(m.joined)}</b>
          </div>
          <div>
            {tr('Favourite seat')}
            <b>{m.favorite || '—'}</b>
          </div>
          <div>
            {tr('Tickets')}
            <b>{m.tickets.length}</b>
          </div>
          <div className="stripe" aria-hidden />
        </div>
      </div>
      <div className="finish">
        {tr('Card finish')}
        {['afterlight', 'nightshift', 'sunward'].map((id) => (
          <button
            key={id}
            data-finish={id}
            aria-label={id}
            aria-pressed={id === finish}
            onClick={() => {
              localStorage.setItem(key, id);
              setFinish(id);
            }}
          />
        ))}
      </div>
      <ClubExtras member={m} />
      {guests.length > 0 && (
        <div className="transfer">
          <span>
            {guests.length} {tr('guest ticket')}
            {guests.length === 1 ? '' : 's'} {tr('in this tab')}
          </span>
          <button
            disabled={pending}
            onClick={() => submit('import', { codes: guests.map((t) => t.code) })}
          >
            {tr('Save to account')} <ArrowRight size={15} />
          </button>
        </div>
      )}
      {error && <p role="alert">{tr(error)}</p>}
      <div className="collection-tabs">
        <button aria-pressed={!archive} onClick={() => go('profile')}>
          <Trophy size={17} />
          {tr('Achievements')} <span>{total}/5</span>
        </button>
        <button aria-pressed={archive} onClick={() => go('tickets')}>
          <Ticket size={17} />
          {tr('My tickets')} <span>{m.tickets.length}</span>
        </button>
      </div>
      {archive && club.released && (
        <p className="release" role="status">
          {club.released}
        </p>
      )}
      {archive ? (
        <Archive member={m} club={club} />
      ) : (
        <div className="medals">
          {awards.map(({ name, hint, win, progress }, i) => {
            const Icon = icons[i];
            return (
              <div key={tr(name)} className={'award tone-' + (i + 1) + (win ? ' unlocked' : '')}>
                <div className="medal">
                  <Icon size={21} />
                </div>
                <div>
                  <h3>{tr(name)}</h3>
                  <div>
                    {win
                      ? filmFor(win.screening).title +
                        ' · ' +
                        tr(win.mode) +
                        ' · ' +
                        tr('Seat') +
                        ' ' +
                        win.seat +
                        ' · ' +
                        date(win.issued)
                      : tr(hint)}
                  </div>
                </div>
                {win ? (
                  <span className="earned">
                    <Check size={14} />
                    {tr('Unlocked')}
                  </span>
                ) : progress !== undefined ? (
                  <div className="xp">
                    {progress}/10
                    <progress value={progress} max={10} />
                  </div>
                ) : (
                  <LockKeyhole size={16} />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
export function Club({ club }: { club: ClubState }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { account, page, ready, pending, go, notice } = club;
  const show = !!page && ready;
  useEffect(() => {
    const dialog = ref.current!;
    if (show) {
      dialog.showModal();
      if (window.matchMedia('(min-width:731px)').matches)
        dialog.querySelector('input')?.focus({ preventScroll: true });
    } else dialog.close();
    return () => dialog.close();
  }, [show]);
  useEffect(() => {
    ref.current?.scrollTo(0, 0);
  }, [page]);
  return (
    <>
      {notice && !page && account && (
        <button className="award-pop" onClick={() => go('profile')}>
          <Trophy />
          <span aria-live="polite">
            <small>{tr('Achievement unlocked')}</small>
            {notice}
          </span>
          <ArrowUpRight size={16} />
        </button>
      )}
      <dialog
        className={'club ' + (account ? (page === 'edit' ? 'editing' : 'profile') : 'login')}
        aria-labelledby="club-title"
        ref={ref}
        onCancel={(e) => {
          if (e.target !== e.currentTarget) return;
          e.preventDefault();
          if (!pending) go(null);
        }}
        onClick={(e) => {
          if (!pending && e.target === e.currentTarget) go(null);
        }}
      >
        {show && (
          <div className="club-inner">
            <button
              disabled={pending}
              aria-label={tr('Close')}
              className="club-close round"
              onClick={() => go(null)}
            >
              <X size={18} />
            </button>
            {!account ? (
              <Access club={club} />
            ) : page === 'edit' ? (
              <Edit key={account.id} member={account} club={club} />
            ) : (
              <Profile member={account} club={club} />
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
