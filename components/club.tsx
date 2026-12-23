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
  new Date(value).toLocaleDateString('en-GB', { month: 'short', day: 'numeric', year: 'numeric' });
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
      aria-label={account ? 'Profile · ' + account.name : 'Sign in'}
      onClick={() => go(account ? 'profile' : 'login')}
    >
      {account ? (
        <>
          <Avatar id={account.avatar} />
          <span className="member-name">{account.name}</span>
        </>
      ) : (
        <>
          Sign in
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
            <Sparkles size={14} /> LASTSEAT &nbsp; / &nbsp; MEMBER
          </span>
          <strong>Cinema Club</strong>
          <div className="art-strip">
            <i />
            <span>MEMBER ACCESS</span>
          </div>
        </div>
      </div>
      <div className="credentials">
        <div className={'club-switch ' + (register ? 'is-new' : '')}>
          <button aria-pressed={!register} disabled={pending} onClick={() => go('login')}>
            Sign in
          </button>
          <button aria-pressed={register} disabled={pending} onClick={() => go('register')}>
            Register
          </button>
        </div>
        <h2 id="club-title">{register ? 'Join the club.' : 'Welcome back.'}</h2>
        <p>
          {register
            ? 'Save your tickets, pick a favourite seat and unlock achievements.'
            : 'Sign in to see your tickets and achievements.'}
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
          <label htmlFor="handle">Username</label>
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
              title="3–24 letters, digits or underscores"
              placeholder={register ? 'Choose a username' : 'Your username'}
            />
          </div>
          <label htmlFor="password">Password</label>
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
              placeholder={register ? 'At least 12 characters' : 'Your password'}
            />
            <button
              type="button"
              aria-label={visible ? 'Hide password' : 'Show password'}
              onClick={() => reveal(!visible)}
            >
              {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
          <button className="club-primary" disabled={pending}>
            {pending ? 'Please wait…' : register ? 'Create account' : 'Sign in'}
            <ArrowRight size={18} />
          </button>
        </form>
        <button disabled={pending} className="guest-link" onClick={() => go(null)}>
          Continue as guest <ArrowUpRight size={15} />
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
        Profile
      </button>
      <h2 id="club-title">Edit profile</h2>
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
          <legend>Avatar</legend>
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
        <label htmlFor="display">Display name</label>
        <div className="club-field">
          <UserRound size={17} />
          <input id="display" name="name" maxLength={32} required defaultValue={member.name} />
        </div>
        <label htmlFor="fav">Favourite seat</label>
        <div className="club-field">
          <Armchair size={17} />
          <select name="seat" id="fav" defaultValue={member.favorite || ''}>
            <option value="">No preference</option>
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
        <p>Selected when available on your next visit.</p>
        {club.error && <p role="alert">{club.error}</p>}
        <button disabled={club.pending} className="club-primary">
          Save changes <Check size={18} />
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
              {t.mode} · {date(t.issued)}
            </span>
            <a
              href={'/?screening=' + t.screening + '#seats'}
              onClick={() => club.go(null)}
              title={'Revisit screening ' + t.screening}
            >
              Seat map
              <ArrowUpRight size={14} />
            </a>
          </div>
        </div>
      ))}
      {member.tickets.length > limit && (
        <button className="club-link" onClick={() => more(limit + 6)}>
          Show more tickets
        </button>
      )}
    </div>
  ) : (
    <div className="empty-archive">
      <Film />
      <h3>Your collection starts here.</h3>
      <a href="#seats" onClick={() => club.go(null)}>
        Choose a seat <ArrowRight size={16} />
      </a>
    </div>
  );
}
function Profile({ club, member: m }: { club: ClubState; member: Member }) {
  const { go, submit, guests, page, pending, error } = club;
  const awards = achievements(m.tickets);
  const total = awards.filter((a) => a.win).length;
  const archive = page === 'tickets';
  return (
    <div className="profile-box">
      <div className="profile-tools">
        <h2 id="club-title">My profile</h2>
        <button className="club-link" disabled={pending} onClick={() => submit('logout')}>
          <LogOut size={15} />
          Sign out
        </button>
      </div>
      <div className={'membership tone-' + m.avatar}>
        <Galaxy />
        <div className="badge-head">
          <span className="micro">
            <SeatMark /> CINEMA CLUB
          </span>
          <button className="edit-pill" onClick={() => go('edit')}>
            <Pencil size={13} />
            Edit profile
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
            Member since<b>{date(m.joined)}</b>
          </div>
          <div>
            Favourite seat<b>{m.favorite || '—'}</b>
          </div>
          <div>
            Tickets<b>{m.tickets.length}</b>
          </div>
          <div className="stripe" aria-hidden />
        </div>
      </div>
      {guests.length > 0 && (
        <div className="transfer">
          <span>
            {guests.length} guest ticket{guests.length === 1 ? '' : 's'} in this tab
          </span>
          <button
            disabled={pending}
            onClick={() => submit('import', { codes: guests.map((t) => t.code) })}
          >
            Save to account <ArrowRight size={15} />
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="collection-tabs">
        <button aria-pressed={!archive} onClick={() => go('profile')}>
          <Trophy size={17} />
          Achievements <span>{total}/5</span>
        </button>
        <button aria-pressed={archive} onClick={() => go('tickets')}>
          <Ticket size={17} />
          My tickets <span>{m.tickets.length}</span>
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
              <div key={name} className={'award tone-' + (i + 1) + (win ? ' unlocked' : '')}>
                <div className="medal">
                  <Icon size={21} />
                </div>
                <div>
                  <h3>{name}</h3>
                  <div>
                    {win
                      ? filmFor(win.screening).title +
                        ' · ' +
                        win.mode +
                        ' · Seat ' +
                        win.seat +
                        ' · ' +
                        date(win.issued)
                      : hint}
                  </div>
                </div>
                {win ? (
                  <span className="earned">
                    <Check size={14} />
                    Unlocked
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
            <small>Achievement unlocked</small>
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
              aria-label="Close"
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
