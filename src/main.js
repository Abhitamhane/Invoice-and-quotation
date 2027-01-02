import './style.css';
import { totals, words } from './calc.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const money = n => '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const load = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { say('Could not save: browser storage is full or blocked.'); return false; } };
const say = t => { $('#msg').textContent = t; };
const day = (add = 0) => { const d = new Date(Date.now() + add * 864e5); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const item = () => ({ desc: '', qty: 1, rate: 0, disc: '', gst: 18 });
const QUOTATION_TERMS = `No Hidden Charges: There are no additional or hidden charges beyond the total stated above.
Payment Terms: A 70% advance is required upfront, with the remaining 30% balance due immediately upon completion of the work.
Rate Concerns: Any questions or concerns about the quoted rates must be raised before work begins. Invoice amount disputes or changes will not be entertained afterward.
Delivery Timeline: Delivery will take around 1 working day.
Additional Work: Any extra work or items not listed above will attract additional charges.
Quality Assurance: Quality workmanship and satisfaction are guaranteed
Quotation Validity: This quotation remains valid until the next rate update from our suppliers.`;

let docs = load('docs', []);

// Numbers follow the Indian financial year (April to March), e.g. INV/26-27/001
function nextNo(type) {
  const t = new Date(), y = t.getFullYear() - (t.getMonth() < 3 ? 1 : 0);
  const pre = `${type === 'invoice' ? 'INV' : 'QTN'}/${String(y).slice(2)}-${String(y + 1).slice(2)}/`;
  const last = Math.max(0, ...docs.filter(x => x.no.startsWith(pre)).map(x => parseInt(x.no.slice(pre.length)) || 0));
  return pre + String(last + 1).padStart(3, '0');
}
const blank = type => ({
  id: crypto.randomUUID(), type, no: nextNo(type), date: day(), due: day(15), status: 'Draft', ref: '',
  from: { ...load('from', { name: '', address: '', gstin: '', phone: '', email: '', bank: '', logo: '' }) },
  to: { name: '', address: '', gstin: '', phone: '', email: '' },
  supply: 'intra', gstEnabled: true, items: [item()], shipping: 0, paid: 0, notes: '',
  terms: type === 'invoice' ? 'Payment due by the date shown above.' : QUOTATION_TERMS
});
let d = load('draft', null) || blank('invoice');

const get = p => p.split('.').reduce((o, k) => o[k], d);
const set = (p, v) => { const k = p.split('.'), last = k.pop(); k.reduce((o, x) => o[x], d)[last] = v; };
const field = (label, path, type = 'text') => `<label>${label}${type === 'area'
  ? `<textarea data-k="${path}" rows="2">${esc(get(path))}</textarea>`
  : type === 'checkbox'
    ? `<input type="checkbox" data-k="${path}" ${get(path) !== false ? 'checked' : ''}>`
  : `<input type="${type}" data-k="${path}" value="${esc(get(path))}" ${type === 'number' ? 'min="0" step="any"' : ''}>`}</label>`;
const select = (label, path, opts) => `<label>${label}<select data-k="${path}">${opts.map(([v, t]) => `<option value="${v}" ${get(path) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
const party = p => field('Name', p + '.name') + field('Address', p + '.address', 'area') + field('GSTIN', p + '.gstin') + field('Phone', p + '.phone', 'tel') + field('Email', p + '.email', 'email');

function editor() {
  const inv = d.type === 'invoice';
  $('#editor').innerHTML = `
  <fieldset><legend>${inv ? 'Invoice' : 'Quotation'}</legend>
    ${field('Number', 'no')}${field('Date', 'date', 'date')}${field(inv ? 'Due date' : 'Valid until', 'due', 'date')}
    ${select('Status', 'status', (inv ? ['Draft', 'Sent', 'Part paid', 'Paid', 'Cancelled'] : ['Draft', 'Sent', 'Accepted', 'Rejected']).map(s => [s, s]))}
    ${field('Apply GST', 'gstEnabled', 'checkbox')}
    ${d.gstEnabled !== false ? select('GST type', 'supply', [['intra', 'Same state (CGST + SGST)'], ['inter', 'Other state (IGST)']]) : ''}
  </fieldset>
  <fieldset><legend>Your business</legend>${party('from')}${field('Bank / UPI details', 'from.bank', 'area')}
    <label>Logo (under 500 KB)<input type="file" id="logo" accept="image/*"></label></fieldset>
  <fieldset><legend>Client</legend>${party('to')}</fieldset>
  <fieldset><legend>Items</legend>${d.items.map((it, i) => `<div class="item">
    ${field('Description', `items.${i}.desc`)}${field('Qty', `items.${i}.qty`, 'number')}
    ${field('Rate', `items.${i}.rate`, 'number')}${field('Discount % (optional)', `items.${i}.disc`, 'number')}${d.gstEnabled !== false ? field('GST %', `items.${i}.gst`, 'number') : ''}
    <button type="button" data-a="remove" data-i="${i}">Remove item</button></div>`).join('')}
    <button type="button" data-a="add">Add item</button></fieldset>
  <fieldset><legend>Charges and notes</legend>${field('Shipping', 'shipping', 'number')}${inv ? field('Amount received', 'paid', 'number') : ''}
    ${field('Notes', 'notes', 'area')}${field('Terms', 'terms', 'area')}</fieldset>`;
  $('[data-a=convert]').hidden = inv;
}

function sheet() {
  const t = totals(d), inv = d.type === 'invoice';
  const hasDiscount = d.items.some(i => Number(i.disc) > 0);
  const who = p => `<div class="party-details"><strong>${esc(p.name)}</strong>
    ${p.address ? `<div class="party-address">${esc(p.address).replace(/\n/g, '<br>')}</div>` : ''}
    ${p.gstin ? `<div class="party-meta">GSTIN: ${esc(p.gstin)}</div>` : ''}
    ${[p.phone, p.email].filter(Boolean).map(x => `<span class="party-meta">${esc(x)}</span>`).join('')}</div>`;
  const row = (a, b, c = '') => `<tr class="${c}"><th>${a}</th><td>${b}</td></tr>`;
  const taxes = d.gstEnabled === false ? '' : d.supply === 'intra'
    ? row('CGST', money(Math.round(t.tax * 50) / 100)) + row('SGST', money(t.tax - Math.round(t.tax * 50) / 100))
    : row('IGST', money(t.tax));
  $('#sheet').className = d.type;
  $('#sheet').innerHTML = `
  <div class="head"><div class="seller">${d.from.logo.startsWith('data:image/') ? `<img class="brand-logo" src="${esc(d.from.logo)}" alt="Logo">` : ''}${who(d.from)}</div>
    <div class="doc-info"><h2>${inv ? (d.gstEnabled === false ? 'Invoice' : 'Tax invoice') : 'Quotation'}</h2>
      <div class="doc-number">${esc(d.no)}</div>
      <div class="doc-dates"><div><span>Date</span><strong>${esc(d.date)}</strong></div><div><span>${inv ? 'Due date' : 'Valid until'}</span><strong>${esc(d.due)}</strong></div></div>
      ${d.ref ? `<div class="doc-ref">Quotation ref: ${esc(d.ref)}</div>` : ''}</div></div>
  <div class="party-card"><div class="eyebrow">${inv ? 'Billed to' : 'Prepared for'}</div>${who(d.to)}</div>
  <div class="scroll"><table class="lines"><thead><tr><th>#</th><th>Description</th><th>Qty</th><th>Rate</th>${hasDiscount ? '<th>Disc</th>' : ''}${d.gstEnabled === false ? '' : '<th>GST</th>'}<th>Taxable</th></tr></thead>
  <tbody>${t.lines.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.desc)}</td><td>${esc(l.qty)}</td><td>${money(l.rate)}</td>${hasDiscount ? `<td>${esc(l.disc)}%</td>` : ''}${d.gstEnabled === false ? '' : `<td>${esc(l.gst)}%</td>`}<td>${money(l.taxable)}</td></tr>`).join('')}</tbody></table></div>
  <table class="sum">${row('Taxable value', money(t.taxable))}${taxes}${t.shipping ? row('Shipping', money(t.shipping)) : ''}
    ${row('Round off', money(t.round))}${row('Total', money(t.total), 'total')}
    ${inv ? row('Received', money(d.paid || 0)) + row('Balance due', money(t.balance)) : ''}</table>
  <div class="amount-words">${words(t.total)}</div>
  <div class="extras">${[['Bank / UPI', d.from.bank], ['Notes', d.notes], ['Terms', d.terms]].filter(x => x[1]).map(([a, b]) => `<div class="note-block"><strong>${a}</strong><div>${esc(b).replace(/\n/g, '<br>')}</div></div>`).join('')}</div>
  <div class="sign"><strong>For ${esc(d.from.name)}</strong><span>Authorised signatory</span></div>`;
}

function list() {
  const q = $('#search').value.toLowerCase();
  $('#list').innerHTML = docs.filter(x => (x.no + x.to.name).toLowerCase().includes(q)).map(x => `<li>
    <button data-a="open" data-id="${esc(x.id)}">${esc(x.no)}<small>${esc(x.to.name || 'No client')}, ${money(totals(x).total)}, ${esc(x.status)}</small></button>
    <button data-a="delete" data-id="${esc(x.id)}" aria-label="Delete ${esc(x.no)}">×</button></li>`).join('') || '<li>Saved documents appear here.</li>';
}

function changed() { sheet(); store('draft', d); }
function show(next) { d = next; editor(); changed(); say(''); }
const copyOf = (type, ref = '') => ({ ...structuredClone(d), id: crypto.randomUUID(), type, no: nextNo(type), date: day(), due: day(15), status: 'Draft', paid: 0, ref });

const actions = {
  quote: () => show(blank('quote')),
  invoice: () => show(blank('invoice')),
  add: () => { d.items.push(item()); editor(); changed(); },
  remove: b => { d.items.splice(b.dataset.i, 1); if (!d.items.length) d.items.push(item()); editor(); changed(); },
  save: () => {
    if (!d.no.trim() || !d.to.name.trim()) return say('Add a document number and client name, then save.');
    if (docs.some(x => x.no === d.no && x.id !== d.id)) return say(`${d.no} is already used. Change the number.`);
    const next = [structuredClone(d), ...docs.filter(x => x.id !== d.id)];
    if (store('docs', next)) { docs = next; store('from', d.from); list(); say(`${d.no} saved.`); }
  },
  print: () => window.print(),
  copy: () => show(copyOf(d.type)),
  convert: () => { show({ ...copyOf('invoice', d.no), terms: blank('invoice').terms }); say('Invoice created. Check it, then save.'); },
  open: b => show(structuredClone(docs.find(x => x.id === b.dataset.id))),
  delete: b => {
    if (b.textContent !== 'Confirm') { b.textContent = 'Confirm'; return; }
    docs = docs.filter(x => x.id !== b.dataset.id); store('docs', docs); list();
  },
  backup: () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(docs, null, 2)], { type: 'application/json' }));
    a.download = `billbook-backup-${day()}.json`; a.click(); URL.revokeObjectURL(a.href);
  }
};

document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) actions[b.dataset.a](b); });
$('#editor').addEventListener('submit', e => e.preventDefault());
$('#editor').addEventListener('input', e => {
  const k = e.target.dataset.k;
  if (k) {
    set(k, e.target.type === 'checkbox' ? e.target.checked : e.target.value);
    if (k === 'gstEnabled') editor();
    changed();
  }
});
$('#editor').addEventListener('change', e => {
  const f = e.target.id === 'logo' && e.target.files[0];
  if (!f) return;
  if (f.size > 500000) return say('Logo is too large. Choose one under 500 KB.');
  const r = new FileReader();
  r.onload = () => { d.from.logo = r.result; changed(); };
  r.readAsDataURL(f);
});
$('#search').addEventListener('input', list);
$('#import').addEventListener('change', async e => {
  try {
    const data = JSON.parse(await e.target.files[0].text());
    if (!Array.isArray(data) || !data.every(x => x.id && x.no && x.from && x.to && Array.isArray(x.items))) throw 0;
    const ids = new Set(data.map(x => x.id));
    const next = [...data, ...docs.filter(x => !ids.has(x.id))];
    if (store('docs', next)) { docs = next; list(); say(`Imported ${data.length} documents.`); }
  } catch { say('That file is not a valid backup.'); }
  e.target.value = '';
});

editor(); sheet(); list();
