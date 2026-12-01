/* ===================== SETTINGS ===================== */
const CSV_URL  = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRmVZQ0f537xpsWh2lXgKJmIojdU59DQbJuKkeWDYd1DW7brCipcMQJ1kOYOR0wjUD1yeLJBmk8cuKx/pub?gid=936441703&single=true&output=csv';
const FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLScfOWxyGJFPgggzYmpKAQhx07oTJWhnPPdN04j9QIT9g9dB9g/viewform';
/* Columns are matched by header text, so renaming or reordering
   sheet columns is fine as long as these words still appear. */
const COLUMN_MATCH = {
  name:     /name/i,
  desc:     /description/i,
  category: /category/i,
  home:     /home.?based/i,
  website:  /website|url/i,
  address:  /address|location/i,
  email:    /e-?mail/i,
  phone:    /phone/i,
};
/* Listings hidden from the page (match by business name, case-insensitive).
   Prefer removing rows from the sheet's Public tab; this is a quick override. */
const HIDE = [
  '3D Heating And Air,LLC',
];
/* ==================================================== */

document.querySelectorAll('.form-link').forEach(a => a.href = FORM_URL);

let items = [];

// RFC 4180 CSV parser (quoted fields, embedded commas, quotes and line breaks)
function parseCSV(text) {
  const out = []; let row = [], f = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f); out.push(row); row = []; f = '';
    } else f += c;
  }
  if (f !== '' || row.length) { row.push(f); out.push(row); }
  return out;
}

const clean = s => String(s || '').replace(/[​-‏‪-‮ ]/g, ' ').replace(/[ \t]+/g, ' ').trim();
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isEmail = s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const isPhone = s => /^\+?[\d\s().-]{7,}$/.test(s);

function phoneLink(s) {
  return `<a href="tel:${s.replace(/[^\d+]/g, '')}">${esc(s)}</a>`;
}
function websiteLink(s) {
  const url = /^https?:\/\//i.test(s) ? s : 'https://' + s;
  let u;
  try { u = new URL(url); } catch { return esc(s); }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return esc(s);
  const label = u.hostname.replace(/^www\./, '') + (u.pathname.length > 1 && !u.search ? u.pathname.replace(/\/$/, '') : '');
  return `<a href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
}
function mapLink(s) {
  return `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.replace(/\n/g, ' '))}" target="_blank" rel="noopener noreferrer">${esc(s).replace(/\n/g, '<br>')}</a>`;
}
function contactValue(s) {
  if (isEmail(s)) return `<a href="mailto:${esc(s)}">${esc(s)}</a>`;
  if (isPhone(s)) return phoneLink(s);
  return esc(s);
}

const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const digits = s => s.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
const hidden = new Set(HIDE.map(norm));

// Same business submitted twice (same name, or same phone number):
// keep one entry and, for each field, keep the more detailed value.
function mergeDuplicates(acc, it) {
  const twin = acc.find(o => norm(o.name) === norm(it.name) || (digits(it.phone).length >= 10 && digits(o.phone) === digits(it.phone)));
  if (!twin) { acc.push(it); return acc; }
  for (const k of ['desc', 'category', 'home', 'website', 'address', 'email', 'phone'])
    if ((it[k] || '').length > (twin[k] || '').length) twin[k] = it[k];
  for (const e of it.extras) if (!twin.extras.some(x => x.label === e.label)) twin.extras.push(e);
  return acc;
}

function buildItems(rows) {
  const head = rows[0].map(clean);
  const idx = {};
  for (const [key, re] of Object.entries(COLUMN_MATCH)) idx[key] = head.findIndex((h, i) => re.test(h) && !Object.values(idx).includes(i));
  const known = new Set(Object.values(idx).filter(i => i >= 0));
  const extras = head.map((h, i) => ({ h, i })).filter(c => c.h && !known.has(c.i));
  const get = (r, k) => idx[k] >= 0 ? clean(r[idx[k]]) : '';

  return rows.slice(1).map(r => ({
    name: get(r, 'name'), desc: get(r, 'desc'), category: get(r, 'category') || 'Other',
    home: get(r, 'home'), website: get(r, 'website'), address: get(r, 'address'),
    email: get(r, 'email'), phone: get(r, 'phone'),
    extras: extras.map(c => ({ label: c.h, value: clean(r[c.i]) })).filter(e => e.value),
  })).filter(it => it.name && !hidden.has(norm(it.name)))
    .reduce(mergeDuplicates, [])
    .map(it => ({ ...it, text: [it.name, it.desc, it.category, it.address, it.website, it.phone, it.email, ...it.extras.map(e => e.value)].join(' ').toLowerCase() }));
}

function card(it) {
  const c = [];
  if (it.phone)   c.push(`<li><span class="ic" aria-hidden="true">☎</span><span>${contactValue(it.phone)}</span></li>`);
  if (it.email && it.email !== it.phone) c.push(`<li><span class="ic" aria-hidden="true">✉</span><span>${contactValue(it.email)}</span></li>`);
  if (it.website) c.push(`<li><span class="ic" aria-hidden="true">🔗</span><span>${websiteLink(it.website)}</span></li>`);
  if (it.address) c.push(`<li><span class="ic" aria-hidden="true">📍</span><span>${mapLink(it.address)}</span></li>`);
  const tags = /^y/i.test(it.home) ? '<div class="tags"><span class="tag">Home-based</span></div>' : '';
  const long = it.desc.length > 220;
  const desc = it.desc && !/^no additional info/i.test(it.desc)
    ? `<p class="desc${long ? ' more' : ''}">${esc(it.desc)}</p>${long ? '<button class="toggle" type="button">Show more</button>' : ''}` : '';
  const extras = it.extras.map(e => `<p class="extra"><b>${esc(e.label)}:</b> ${esc(e.value)}</p>`).join('');
  return `<article class="card"><h3>${esc(it.name)}</h3>${tags}${desc}${extras}${c.length ? `<ul class="contact">${c.join('')}</ul>` : ''}</article>`;
}

function render() {
  const q = document.getElementById('q').value.trim().toLowerCase();
  const cat = document.getElementById('cat').value;
  const words = q.split(/\s+/).filter(Boolean);
  const list = items.filter(it => (!cat || it.category === cat) && words.every(w => it.text.includes(w)));

  document.getElementById('count').textContent =
    list.length === items.length ? `${items.length} businesses` : `Showing ${list.length} of ${items.length} businesses`;

  if (!list.length) {
    document.getElementById('out').innerHTML = `<div class="msg">No matches. Know one? <a href="${esc(FORM_URL)}" target="_blank" rel="noopener noreferrer">Add it here</a>.</div>`;
    return;
  }
  const groups = new Map();
  for (const it of list) { if (!groups.has(it.category)) groups.set(it.category, []); groups.get(it.category).push(it); }
  const html = [...groups.keys()].sort((a, b) => a.localeCompare(b)).map(g => {
    const cards = groups.get(g).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })).map(card).join('');
    return `<section><h2>${esc(g)} <span class="n">(${groups.get(g).length})</span></h2><div class="grid">${cards}</div></section>`;
  }).join('');
  document.getElementById('out').innerHTML = html;
}

document.getElementById('out').addEventListener('click', e => {
  if (!e.target.classList.contains('toggle')) return;
  const d = e.target.previousElementSibling;
  d.classList.toggle('more');
  e.target.textContent = d.classList.contains('more') ? 'Show more' : 'Show less';
});

async function load() {
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 15000);
    const res = await fetch(CSV_URL + '&t=' + Date.now(), { cache: 'no-store', signal: ctl.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const rows = parseCSV(await res.text());
    if (!rows.length) throw new Error('empty');
    items = buildItems(rows);

    const sel = document.getElementById('cat');
    [...new Set(items.map(i => i.category))].sort((a, b) => a.localeCompare(b))
      .forEach(c => sel.add(new Option(`${c} (${items.filter(i => i.category === c).length})`, c)));

    const params = new URLSearchParams(location.search);
    if (params.get('q')) document.getElementById('q').value = params.get('q');
    if (params.get('category')) sel.value = params.get('category');
    render();
  } catch (err) {
    console.error(err);
    document.getElementById('out').innerHTML = '<div class="msg">Could not load the directory right now. Please refresh in a moment.</div>';
  }
}

document.getElementById('q').addEventListener('input', render);
document.getElementById('cat').addEventListener('change', render);
load();
