import { landscape } from './sky.js';
const $ = (s) => document.querySelector(s);
landscape($('canvas'));
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let paused = reduce.matches;
function syncMotion() {
  const label = paused ? 'Play animations' : 'Pause animations';
  $('#motion').textContent = paused ? '▶' : 'Ⅱ';
  $('#motion').setAttribute('aria-label', label);
  $('#motion').title = label;
  document.body.classList.toggle('still', paused);
  window.dispatchEvent(new Event('motionchange'));
}
syncMotion();
$('#motion').onclick = () => {
  paused = !paused;
  syncMotion();
};
reduce.addEventListener('change', () => {
  paused = reduce.matches;
  syncMotion();
});
import('./orbit.js')
  .then(({ orbit }) => orbit($('#piko'), () => !paused))
  .catch(() => {
    /* SVG fallback */
  });
$('#piko').addEventListener('click', () => {
  if (!paused && !$('#piko').classList.contains('ready'))
    $('#piko').animate([{ rotate: '0deg' }, { rotate: '360deg' }], {
      duration: 850,
      easing: 'ease-in-out',
    });
});
function celebrate() {
  if (paused) return;
  window.dispatchEvent(new Event('celebrate'));
  $('#ticket').animate(
    [
      { transform: 'translateY(-18px) rotate(-3deg)', clipPath: 'inset(0 0 95% 0)' },
      { transform: 'translateY(5px) rotate(1deg)', clipPath: 'inset(0)', offset: 0.75 },
      { transform: 'none', clipPath: 'inset(0)' },
    ],
    { duration: 610, easing: 'ease-out' },
  );
  const box = $('#run').getBoundingClientRect();
  for (let i = 0; i < 28; i++) {
    const fleck = document.createElement('i');
    fleck.className = 'fleck';
    document.body.append(fleck);
    const x = box.x + box.width / 2,
      y = box.y;
    const spread = (Math.random() - 0.5) * 340,
      peak = 85 + Math.random() * 195;
    fleck
      .animate(
        [
          { transform: 'translate(' + x + 'px,' + y + 'px)' },
          {
            transform:
              'translate(' + (x + spread * 0.8) + 'px,' + (y - peak) + 'px) rotate(260deg)',
            offset: 0.48,
          },
          {
            transform: 'translate(' + (x + spread) + 'px,' + (y + 24) + 'px) rotate(620deg)',
            opacity: 0,
          },
        ],
        { duration: 850 + Math.random() * 520, easing: 'ease-out' },
      )
      .finished.finally(() => fleck.remove());
  }
}
const url = new URL(location.href);
let screening = url.searchParams.get('screening');
if (!/^[a-z0-9-]{1,48}$/.test(screening || '')) {
  screening = crypto.randomUUID().slice(0, 8);
  url.searchParams.set('screening', screening);
  history.replaceState(null, '', url);
}
$('#show').textContent = 'SHOW / ' + screening.slice(0, 8).toUpperCase();
$('#help').onclick = () => $('dialog').showModal();
$('#close').onclick = () => $('dialog').close();
$('#presenter').textContent = $('#name').value = sessionStorage.getItem('presenter') || '';
$('form').onsubmit = (e) => {
  e.preventDefault();
  const label = $('#name').value.trim();
  sessionStorage.setItem('presenter', label);
  $('#presenter').textContent = label;
  $('dialog').close();
};
$('#reset').onclick = () => location.assign('/');
let stock,
  selected,
  busy = false,
  finished = false;
function signal(online) {
  $('#status').textContent = online ? 'API online' : 'Offline';
  $('#status').classList.toggle('online', online);
}
async function fetchStock() {
  const r = await fetch('/api/seats?screening=' + screening, { signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw Error('Inventory unavailable');
  stock = await r.json();
  signal(true);
}
function ticket(winner) {
  $('#seat').textContent = selected || '—';
  $('#type').textContent = winner ? 'ADMIT ONE / ' + winner.client : 'ADMISSION / 01';
  $('#serial').textContent = winner ? 'ISSUED' : 'PREVIEW';
  const label = (winner?.ticket || screening + '-' + (selected || '')).toUpperCase();
  $('#stubId').textContent = winner ? 'LS-' + label.slice(0, 13) : 'SHOW ' + label.slice(0, 14);
  const svg = $('#bars');
  svg.replaceChildren();
  for (let i = 0, j = 0; i < 299; j++) {
    const n = label.charCodeAt(j % label.length) + j * 7,
      width = 1 + (n % 4);
    const rect = document.createElementNS(svg.namespaceURI, 'rect');
    for (const [key, val] of Object.entries({ x: i, width, height: 30, fill: '#171a23' }))
      rect.setAttribute(key, val);
    svg.append(rect);
    i += width + 1 + (n % 3);
  }
}
function draw() {
  const left = stock.seats.length - stock.taken.length;
  $('#available').textContent = left + ' / ' + stock.seats.length + ' open';
  const rows = $('#rows');
  rows.replaceChildren();
  for (const row of 'ABCDEF') {
    const line = document.createElement('div');
    line.className = 'row';
    const label = document.createElement('span');
    label.textContent = row;
    line.append(label);
    for (const s of stock.seats.filter((v) => v.startsWith(row))) {
      const taken = stock.taken.includes(s),
        active = selected === s;
      const btn = document.createElement('button');
      btn.disabled = taken || busy;
      btn.className = active ? 'chosen' : taken ? 'taken' : '';
      btn.textContent = active ? s : '';
      btn.title = s + (taken ? ' booked' : active ? ' selected' : ' available');
      btn.setAttribute('aria-label', btn.title);
      btn.setAttribute('aria-pressed', active);
      btn.onclick = () => {
        selected = s;
        finished = false;
        $('#results').replaceChildren();
        $('#explain').textContent =
          'Two buyers, one seat. Send both requests at once and see who gets the ticket.';
        draw();
        ticket();
        $('#rows .chosen').focus({ preventScroll: true });
        if (!paused) {
          $('#rows .chosen').animate(
            [
              { transform: 'scale(.82)' },
              { transform: 'scale(1.19) translateY(-3px)' },
              { transform: 'none' },
            ],
            { duration: 360 },
          );
          $('#seat').animate(
            [
              { transform: 'translateY(5px)', opacity: 0 },
              { transform: 'none', opacity: 1 },
            ],
            { duration: 250 },
          );
        }
      };
      line.append(btn);
    }
    line.append(label.cloneNode(true));
    rows.append(line);
  }
  $('#run').disabled = busy || !left;
  $('#reset').disabled = busy;
  $('#run').textContent = busy
    ? 'Racing…'
    : !left
      ? 'Sold out'
      : finished
        ? 'Next available seat'
        : 'Race for ' + selected;
}
async function book(client) {
  const start = performance.now();
  const r = await fetch('/api/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ seat: selected, screening, client }),
    signal: AbortSignal.timeout(7000),
  });
  return {
    ...(await r.json()),
    client,
    status: r.status,
    ms: (performance.now() - start).toFixed(1),
  };
}
async function init() {
  try {
    await fetchStock();
    selected = ['D6', ...stock.seats].find((s) => !stock.taken.includes(s));
    draw();
    ticket();
  } catch {
    signal(false);
    $('#explain').textContent = 'Unable to load seats. Refresh to reconnect.';
  }
}
$('#run').onclick = async () => {
  if (finished) {
    const next = $('#rows button:enabled');
    if (next) next.click();
    return;
  }
  busy = true;
  draw();
  $('#explain').textContent = 'Sending both requests for ' + selected + '…';
  $('#results').classList.add('pending');
  // Give the transition time to play without adding its duration to either HTTP measurement.
  const [results] = await Promise.all([
    Promise.allSettled(['A', 'B'].map(book)),
    new Promise((resolve) => setTimeout(resolve, paused ? 0 : 820)),
  ]);
  $('#results').classList.remove('pending');
  const responses = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  const winner = responses.find((r) => r.status === 201);
  const conflicts = responses.filter((r) => r.status === 409).length;
  for (const r of responses) {
    const d = document.createElement('details'),
      s = document.createElement('summary');
    const ok = r.status === 201;
    if (ok) d.className = 'win';
    s.textContent =
      'Buyer ' +
      r.client +
      ' · ' +
      r.status +
      ' ' +
      (ok ? 'Created' : r.status === 409 ? 'Conflict' : 'Error');
    d.append(s, 'Request ' + r.id + ' · ' + r.ms + ' ms');
    $('#results').append(d);
  }
  ticket(winner);
  $('#explain').textContent =
    winner && conflicts === 1
      ? 'Buyer ' + winner.client + ' won ' + selected + '. The database rejected the duplicate.'
      : conflicts === 2
        ? 'Another buyer already booked this seat.'
        : 'Incomplete race. Check the results before retrying.';
  try {
    await fetchStock();
  } catch {
    signal(false);
    $('#explain').append(' Reload to reconnect.');
    if ((winner || conflicts) && !stock.taken.includes(selected)) stock.taken.push(selected);
  }
  busy = false;
  finished = true;
  draw();
  if (winner) celebrate();
};
init();
