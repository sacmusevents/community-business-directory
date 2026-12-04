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
/* Only listings whose Category starts with this text are shown.
   Category is used for this filter only; it is not displayed or searched.
   Set to '' to show every listing. */
const CATEGORY_PREFIX = 'Auto';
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

const clean = s => String(s || '').replace(/[​-‏‪-‮ ]/g, ' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const digits = s => s.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
const isEmail = s => /^[^\s@"<>]+@[^\s@"<>]+\.[^\s@"<>]+$/.test(s);
const isPhone = s => /^\+?[\d\s().-]{7,}$/.test(s);
const ext = 'target="_blank" rel="noopener noreferrer"';

function phoneLink(s) {
  const d = digits(s);
  const label = d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : s;
  return `<a href="tel:${d.length === 10 ? '+1' + d : s.replace(/[^\d+]/g, '')}">${esc(label)}</a>`;
}
function websiteLink(s) {
  let u;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s); } catch { return esc(s); }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return esc(s);
  return `<a href="${esc(u.href)}" ${ext}>${esc(u.hostname.replace(/^www\./, ''))}</a>`;
}
function mapLink(s) {
  const one = s.replace(/\n/g, ', ');
  return `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(one)}" ${ext}>${esc(one)}</a>`;
}
function contact(s) {
  if (isEmail(s)) return `<a href="mailto:${esc(s)}">${esc(s)}</a>`;
  if (isPhone(s)) return phoneLink(s);
  return esc(s);
}

// Same business submitted twice (same name, or same phone number):
// keep one entry and, for each field, keep the more detailed value.
function mergeDuplicates(acc, it) {
  const twin = acc.find(o => norm(o.name) === norm(it.name) || (digits(it.phone).length >= 10 && digits(o.phone) === digits(it.phone)));
  if (!twin) { acc.push(it); return acc; }
  for (const k of ['desc', 'home', 'website', 'address', 'email', 'phone'])
    if ((it[k] || '').length > (twin[k] || '').length) twin[k] = it[k];
  return acc;
}

function buildItems(rows) {
  const head = rows[0].map(clean);
  const idx = {};
  for (const [key, re] of Object.entries(COLUMN_MATCH)) idx[key] = head.findIndex((h, i) => re.test(h) && !Object.values(idx).includes(i));
  const get = (r, k) => idx[k] >= 0 ? clean(r[idx[k]]) : '';

  return rows.slice(1).map(r => ({
    name: get(r, 'name'), desc: get(r, 'desc'), category: get(r, 'category'), home: get(r, 'home'),
    website: get(r, 'website'), address: get(r, 'address'), email: get(r, 'email'), phone: get(r, 'phone'),
  })).filter(it => it.name && it.category.toLowerCase().startsWith(CATEGORY_PREFIX.toLowerCase()))
    .reduce(mergeDuplicates, [])
    .map(it => ({ ...it,
      desc: /^no additional info/i.test(it.desc) ? '' : it.desc,
      text: [it.name, it.desc, it.address, it.website].join(' ').toLowerCase() }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

function entry(it) {
  const c = [];
  if (it.phone)   c.push(`<dt>Phone</dt><dd>${contact(it.phone)}</dd>`);
  if (it.email && it.email !== it.phone) c.push(`<dt>Email</dt><dd>${contact(it.email)}</dd>`);
  if (it.website) c.push(`<dt>Web</dt><dd>${websiteLink(it.website)}</dd>`);
  if (it.address) c.push(`<dt>Address</dt><dd>${mapLink(it.address)}</dd>`);
  const home = /^y/i.test(it.home) ? ' <span class="note">Home-based</span>' : '';
  return `<li class="entry">
    <div class="about">
      <h2>${esc(it.name)}${home}</h2>
      ${it.desc ? `<p>${esc(it.desc)}</p>` : ''}
    </div>
    ${c.length ? `<dl>${c.join('')}</dl>` : ''}
  </li>`;
}

function render() {
  const words = document.getElementById('q').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = items.filter(it => words.every(w => it.text.includes(w)));
  document.getElementById('count').textContent =
    words.length ? `${list.length} of ${items.length}` : `${items.length} listings`;
  document.getElementById('out').innerHTML = list.length
    ? `<ol class="list">${list.map(entry).join('')}</ol>`
    : `<p class="msg">Nothing matches that search. <a href="${esc(FORM_URL)}" ${ext}>Recommend a business</a></p>`;
}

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
    const q = new URLSearchParams(location.search).get('q');
    if (q) document.getElementById('q').value = q;
    render();
  } catch (err) {
    console.error(err);
    document.getElementById('out').innerHTML = '<p class="msg">The directory could not be loaded. Please refresh in a moment.</p>';
  }
}

document.getElementById('q').addEventListener('input', render);
load();
