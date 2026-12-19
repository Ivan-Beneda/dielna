import {
  active, canPrepare, calc, catalogue, category, cleanCell, contributions,
  cost, folded, grouped, hundredths, preparationCSV, reference as ref,
} from './workshop.js';
const $ = (q) => document.querySelector(q);
const $$ = (q) => [...document.querySelectorAll(q)];
const demo = location.pathname.startsWith('/play/');
const en = new URLSearchParams(location.search).get('lang') === 'en';
const t = (a, b) => (en ? b : a);
const locale = t('sk-SK', 'en-IE');
document.documentElement.lang = t('sk', 'en');
const stages = t(
  ['Ponuka', 'Schválená', 'V práci', 'Hotovo', 'Uhradená'],
  ['Quote', 'Approved', 'On site', 'Done', 'Paid']
);
const advance = t(
  ['Schváliť ponuku', 'Začať práce', 'Dokončiť', 'Označiť ako uhradenú'],
  ['Approve quote', 'Start job', 'Complete job', 'Mark as paid']
);
const events = ['draft', 'approved', 'work', 'done', 'paid'];
const units = ['ks', 'h', 'm', 'm²', 'km', 'bal.'];
const money = (v) => (v / 100).toLocaleString(locale, { style: 'currency', currency: 'EUR' });
const fmt = (v) => (v / 100).toLocaleString(locale, { maximumFractionDigits: 2 });
const date = (v) =>
  new Date(v + 'T12:00:00').toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
const after = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  );
};
const field = (tag, value, cls) => {
  let el = document.createElement(tag);
  if (value !== undefined) el.textContent = value;
  if (cls) el.className = cls;
  return el;
};
const action = (title, fn, cls) => {
  const a = field('button', title, cls);
  a.type = 'button';
  a.onclick = fn;
  return a;
};
const option = (el, title, value) => el.add(new Option(title, value));
const unit = (x) => (en ? { ks: 'pcs', 'bal.': 'pack' }[x] || x : x);
let orders = [],
  chosen = 0,
  editId = 0,
  revision = 0,
  busy = false;
let noticeTimer;
function notify(msg) {
  const n = $('#notice');
  n.textContent = msg;
  n.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (n.hidden = true), 3400);
}
const samples = t(
  [
    [
      'Vstavaná knižnica',
      'Ateliér Sever',
      1,
      5,
      [
        ['Dubová škárovka', 350, 'm²', 8900],
        ['Rezanie a olejovanie', 600, 'h', 2600],
        ['Montáž na mieste', 450, 'h', 3200],
      ],
    ],
    [
      'Renovácia dverí',
      'Dvor 17',
      2,
      0,
      [
        ['Brúsenie a lazúra', 800, 'h', 2450],
        ['Kovanie', 200, 'ks', 3900],
      ],
    ],
    [
      'Lavice na terasu',
      'Záhrada pri mlyne',
      0,
      10,
      [
        ['Smrekovcové dosky', 1450, 'm', 1360],
        ['Príprava a montáž', 1250, 'h', 2850],
      ],
    ],
    [
      'Servis okien',
      'Štúdio Pôda',
      3,
      0,
      [
        ['Tesnenie', 2100, 'm', 310],
        ['Nastavenie kovania', 300, 'h', 2200],
      ],
    ],
    [
      'Pracovný stôl',
      'Papier & pero',
      4,
      0,
      [
        ['Doska a podnož', 100, 'ks', 21700],
        ['Montáž', 200, 'h', 3200],
      ],
    ],
  ],
  [
    [
      'Built-in bookcase',
      'North Atelier',
      1,
      5,
      [
        ['Oak panels', 350, 'm²', 8900],
        ['Cutting and oiling', 600, 'h', 2600],
        ['On-site installation', 450, 'h', 3200],
      ],
    ],
    [
      'Door restoration',
      'Courtyard 17',
      2,
      0,
      [
        ['Sanding and stain', 800, 'h', 2450],
        ['Hardware', 200, 'ks', 3900],
      ],
    ],
    [
      'Patio benches',
      'Mill Garden',
      0,
      10,
      [
        ['Larch boards', 1450, 'm', 1360],
        ['Assembly', 1250, 'h', 2850],
      ],
    ],
    [
      'Window servicing',
      'Attic Studio',
      3,
      0,
      [
        ['Sealing strip', 2100, 'm', 310],
        ['Adjustments', 300, 'h', 2200],
      ],
    ],
    [
      'Work desk',
      'Paper & Pen',
      4,
      0,
      [
        ['Top and legs', 100, 'ks', 21700],
        ['Assembly', 200, 'h', 3200],
      ],
    ],
  ]
);
function seed() {
  return samples.map(([title, client, stage, discount, lines], index) => {
    const j = {
      id: index + 1,
      revision: stage + 1,
      title,
      client,
      supplier: t('Stolárstvo Jaseň', 'Ash Workshop'),
      stage,
      discount,
      due: after(index * 3 + 2),
      note: t('Cena zahŕňa dovoz v rámci mesta.', 'Local delivery included.'),
      lines: lines.map(([name, qty, unit, price]) => ({ name, qty, unit, price })),
    };
    const sums = cost(j);
    return {
      ...j,
      ...sums,
      events: Array.from({ length: stage + 1 }, (_, i) => ({
        event: i ? events[i] : 'create',
        revision: i + 1,
        cents: sums.total,
      })).reverse(),
    };
  });
}
const key = 'ib.dielna.samples.' + locale;
const persist = () => {
  try {
    sessionStorage.setItem(key, JSON.stringify(orders));
  } catch {}
};
async function request(path, data) {
  const res = await fetch(
    path,
    data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      : {}
  );
  const json = await res.json();
  if (!res.ok) {
    const error = Error(res.status === 409
      ? t('Iné okno upravilo túto zákazku. Obnov údaje alebo ulož návrh ako novú zákazku.',
          'Another window changed this job. Refresh or keep your draft as a new job.')
      : json.error || t('Zápis zlyhal.', 'Could not save.'));
    error.status = res.status;
    throw error;
  }
  return json;
}
async function refresh() {
  if (demo) {
    let cached = null;
    try {
      cached = JSON.parse(sessionStorage.getItem(key));
    } catch {}
    orders =
      Array.isArray(cached) &&
      cached.every(
        (j) => j?.lines?.length && typeof j.title === 'string' && Array.isArray(j.events)
      )
        ? cached
        : seed();
  } else orders = await request('/api/jobs');
  render();
}
const groupLabels = {
  items: t('Ostatné položky', 'Other items'),
  hours: t('Práca', 'Labour'),
  travel: t('Doprava', 'Travel'),
};
let queue = 'all';
const filters = [
  ['all', t('Všetky', 'All jobs')],
  ['active', t('Rozpracované', 'Active')],
  ['week', t('Do 7 dní', 'Next 7 days')],
  ['late', t('Po termíne', 'Overdue')],
  ['due', t('Na úhradu', 'Awaiting payment')],
];
function clearFilters() {
  queue = 'all';
  $('#search').value = '';
  $('#stage').value = '-1';
}
function visible() {
  const q = folded($('#search').value), status = Number($('#stage').value);
  const a = after(0), b = after(6);
  return orders.filter(job =>
    (status < 0 || job.stage === status) &&
    canPrepare(job, queue, a, b) &&
    (!q || folded([job.title, job.client, ref(job.id), ...job.lines.map(l => l.name)].join(' ')).includes(q))
  );
}
function agenda() {
  const nav = $('#agenda'), a = after(0), b = after(6);
  if (!nav.childElementCount) {
    for (const [mode, title] of filters) {
      const button = action('', () => {
        queue = mode;
        $('#stage').value = '-1';
        $('#search').value = '';
        render();
      });
      button.id = 'show-' + mode;
      button.append(field('span', title), field('b'));
      nav.append(button);
    }
    nav.append(field('span', '', 'today'));
  }
  for (const [mode] of filters) {
    const button = $('#show-' + mode);
    button.setAttribute('aria-pressed', String(mode === queue));
    button.querySelector('b').textContent = orders.filter(j => canPrepare(j, mode, a, b)).length;
  }
  $('#show-week').title = date(a) + ' – ' + date(b);
  $('.today').textContent = date(a);
}
function summary(job) {
  const rows = field('table'), head = rows.createTHead().insertRow();
  rows.setAttribute('aria-label', t('Položky ponuky', 'Quote lines'));
  for (const name of t(['Položka', 'Množ.', 'Cena/MJ', 'Spolu'], ['Item', 'Qty', 'Rate', 'Total'])) {
    const th = field('th', name);
    th.scope = 'col';
    head.append(th);
  }
  const body = rows.createTBody(), costs = new Map();
  for (const l of job.lines) {
    const r = body.insertRow(), key = category(l.unit);
    const aggregate = costs.get(key) || { qty: 0, gross: 0 };
    aggregate.gross += calc(l);
    aggregate.qty += l.qty;
    costs.set(key, aggregate);
    for (const x of [l.name, fmt(l.qty) + ' ' + unit(l.unit), money(l.price), money(calc(l))]) {
      const cell = r.insertCell();
      cell.textContent = x;
      cell.dataset.name = head.cells[cell.cellIndex].textContent;
    }
  }
  const totals = field('div', undefined, 'invoice-foot');
  const analysis = field('div', undefined, 'breakdown');
  analysis.append(field('b', t('Pred zľavou', 'Before discount')));
  const chart = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  chart.setAttribute('viewBox','0 0 100 8');
  chart.setAttribute('preserveAspectRatio','none');
  chart.setAttribute('aria-hidden','true');
  if (job.gross > 0) analysis.append(chart);
  let percent = 0;
  for (const key of ['hours', 'travel', 'items']) {
    const entry = costs.get(key);
    if (!entry) continue;
    const label = groupLabels[key] + (key === 'items' ? '' : ' · ' + fmt(entry.qty) + (key === 'hours' ? ' h' : ' km'));
    const chunk = field('div', undefined, key);
    chunk.append(field('span', label), field('strong', money(entry.gross)));
    analysis.append(chunk);
    if (job.gross > 0 && entry.gross > 0) {
      const segment = document.createElementNS(chart.namespaceURI, 'rect');
      segment.setAttribute('x', percent);
      segment.setAttribute('height', 8);
      segment.setAttribute('width', 100 * entry.gross / job.gross);
      segment.setAttribute('class', key);
      chart.append(segment);
      percent += 100 * entry.gross / job.gross;
    }
  }
  const sum = field('div', undefined, 'sum');
  const amounts = (label, amount, cls) => {
    const row = field('div', undefined, cls);
    row.append(field('span', label), field('strong', amount));
    sum.append(row);
  };
  amounts(t('Medzisúčet', 'Subtotal'), money(job.gross));
  if (job.discount)
    amounts(t('Zľava ', 'Discount ') + job.discount + ' %', '−' + money(job.saving));
  amounts(t('Cena spolu', 'Total'), money(job.total), 'grand-total');
  totals.append(analysis, sum);
  return [rows, totals];
}
function jumpTo(j, origin) {
  chosen = j.id;
  render();
  if (origin === 'list') $('#list button[aria-current=true]')?.focus({ preventScroll: true });
  else if (document.activeElement?.disabled || document.activeElement === document.body)
    $('#quick').focus({ preventScroll: true });
}
function render() {
  const list = visible(), a = after(0);
  if (!list.some(j => j.id === chosen)) chosen = list[0]?.id || 0;
  const job = list.find(j => j.id === chosen);
  const inProgress = orders.filter(active);
  const waiting = orders.filter(j => j.stage === 3);
  const work = inProgress.reduce((n, j) => n + j.lines.filter(l => l.unit === 'h').reduce((s,l) => s+l.qty,0),0);
  $('#subtitle').textContent = t('Naplánovaná práca ', 'Planned labour ') + fmt(work) + ' h' +
    '   ·   ' + t('Na úhradu ', 'Awaiting payment ') + money(waiting.reduce((a,j) => a+j.total,0));
  agenda();
  const nav = $('#list');
  nav.replaceChildren();
  $('#quick').replaceChildren();
  $('#mobile-jobs').hidden = !list.length;
  const selectedAt = list.indexOf(job);
  $('#prior-job').disabled = selectedAt <= 0;
  $('#next-job').disabled = selectedAt >= list.length - 1;
  $('#prior-job').onclick = () => jumpTo(list[selectedAt - 1]);
  $('#next-job').onclick = () => jumpTo(list[selectedAt + 1]);
  for (const j of list) {
    const b = action('', () => jumpTo(j, 'list'));
    b.setAttribute('aria-current', String(j.id === chosen));
    b.dataset.stage = j.stage;
    const top = field('span', ref(j.id)), bottom = field('span', j.client);
    const when = field('span', date(j.due), active(j) && j.due < a ? 'late' : '');
    if (active(j) && j.due < a) when.prepend(t('Mešká · ', 'Late · '));
    top.append(when);
    bottom.append(field('strong', money(j.total)));
    b.append(top, field('b', j.title), bottom, field('small', stages[j.stage]));
    nav.append(b);
    option($('#quick'), ref(j.id) + ' · ' + j.title + ' · ' + stages[j.stage], j.id);
  }
  $('#quick').value = String(chosen);
  const currentButton = nav.querySelector('[aria-current=true]');
  if (currentButton && nav.clientHeight) {
    const target = currentButton.getBoundingClientRect(), box = nav.getBoundingClientRect();
    if (target.top < box.top) nav.scrollTop += target.top - box.top;
    else if (target.bottom > box.bottom) nav.scrollTop += target.bottom - box.bottom;
  }
  $('#count').textContent = t('Zobrazené ', 'Showing ') + list.length + ' / ' + orders.length;
  const detail = $('#detail');
  detail.replaceChildren();
  if (!job) {
    if (!orders.length) {
      const drawing = field('div', undefined, 'cabinet');
      drawing.setAttribute('aria-hidden', 'true');
      drawing.innerHTML = '<svg viewBox="0 0 310 170" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round">' +
        '<path opacity=".28" stroke-dasharray="4 4" d="M22 17h267 M22 142h267 M51 3v164 M217 3v164 M253 3v164"/>' +
        '<path d="M52 39h165v100H52z M59 46h151v86H59z M106 46v86 M112 46v86 M159 46v86 M165 46v86 M59 80h47v5H59 M112 105h47v5h-47 M165 69h45v5h-45 M165 98h45v5h-45"/>' +
        '<path fill="#dfeae2" d="M52 39l36-20h165l-36 20z M217 39l36-20v100l-36 20z"/>' +
        '<path d="M59 80l25-13h22 M84 67v-21 M59 132l25-13h22 M84 119V85 M112 105l25-13h22 M137 92V46 M165 98l25-13h20 M190 85V74 M165 132l25-13h20 M190 119v-16"/>' +
        '<path stroke="#b04621" d="M37 39v100 M32 44l10-10 M32 144l10-10 M52 154h165 M47 159l10-10 M212 159l10-10 M230 150l36-20 M227 145l6 10 M263 125l6 10"/>' +
        '</svg>';
      detail.append(drawing);
    }
    detail.append(
      field('h2', orders.length ? t('Bez výsledkov', 'No matches') : t('Prvá zákazka', 'First job')),
      field('p', orders.length ? t('Skús iný názov, odberateľa alebo materiál.', 'Try a different title, customer or material.')
        : t('Vyplň údaje o práci, položky a plánovaný termín. Uloženú ponuku môžeš stiahnuť ako PDF.', 'Add the job, line items and a due date. Save to download the quote as a PDF.')),
      action(orders.length ? t('Zrušiť filtre', 'Clear filters') : t('Vytvoriť zákazku', 'Create job'), () => {
        if (!orders.length) return editor();
        clearFilters();
        render();
        $('#search').focus();
      })
    );
    return;
  }
  const mast = field('div', undefined, 'job-head');
  const card = field('div');
  const late = active(job) && job.due < a;
  const when = field('div', undefined, late ? 'due-date late' : 'due-date');
  when.append(
    field('span', late ? t('Po termíne', 'Overdue') : t('Plánovaný termín', 'Due date')),
    field('strong', date(job.due))
  );
  card.append(
    field('div', ref(job.id) + '   /   ' + t('Verzia ', 'Revision ') + job.revision, 'ref'),
    field('h2', job.title), field('p', job.client + '   ·   ' + job.supplier)
  );
  mast.append(card, when);
  detail.append(mast);
  const trail = field('ol', undefined, 'steps');
  trail.setAttribute('aria-label', t('Priebeh zákazky', 'Job progress'));
  stages.forEach((s, i) => {
    const li = field('li', s, i < job.stage ? 'past' : i === job.stage ? 'present' : '');
    if (i === job.stage) li.setAttribute('aria-current', 'step');
    trail.append(li);
  });
  const actions = field('div', undefined, 'actions');
  if (job.stage > 0)
    actions.append(action(t('Krok späť', 'Go back'), () => confirmStage(job, 'back')));
  else actions.append(action(t('Upraviť', 'Edit'), () => editor(job)));
  const reuse = action(t('Použiť položky', 'Reuse items'), () => editor(job, true));
  reuse.id = 'duplicate';
  const save = action(demo ? t('Tlačiť', 'Print') : t('Ponuka PDF', 'Quote PDF'), () => paper(job));
  save.id = 'quote';
  actions.append(reuse, save);
  if (job.stage < 4) {
    const x = action(advance[job.stage], () => confirmStage(job, 'advance'), 'hot');
    x.id = 'next';
    actions.append(x);
  }
  const log = field('details');
  log.append(field('summary', t('Poznámka a priebeh', 'Note and history') + ' (' + job.events.length + ')'));
  if (job.note) log.append(field('p', job.note));
  for (const e of job.events) {
    const title = e.event === 'create' ? t('Vytvorená ponuka', 'Quote created')
      : e.event === 'edit' ? t('Úprava', 'Edit') : stages[events.indexOf(e.event)];
    log.append(field('p', '#' + e.revision + '  ·  ' + title + '  ·  ' + money(e.cents) +
        (e.time ? '   /   ' + new Date(e.time).toLocaleString(locale) : '')));
  }
  detail.append(trail, ...summary(job), actions, log);
}
function download(blob, name) {
  const link = field('a');
  link.download = name;
  const object = URL.createObjectURL(blob);
  link.href = object;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(object), 4000);
}
function downloadCSV(content, name) {
  download(new Blob(['\ufeff', content], { type: 'text/csv;charset=utf-8' }), name);
}
async function desktopFile(path, name, data) {
  const response = await fetch(path, data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  } : {});
  if (!response.ok) {
    if (response.status === 409)
      throw Error(t('Zákazka sa zmenila. Obnov údaje a skontroluj verziu.', 'A job changed. Refresh and check its revision.'));
    throw Error((await response.json()).error || t('Export zlyhal.', 'Export failed.'));
  }
  download(await response.blob(), name);
}
function printSheet(sheet) {
  $('#paper')?.remove();
  sheet.id = 'paper';
  document.body.append(sheet);
  window.print();
}
window.addEventListener('afterprint', () => $('#paper')?.remove());
function paper(job) {
  if (!demo) {
    const number = String(job.id).padStart(4, '0');
    desktopFile('/api/jobs/' + job.id + '/quote.pdf?revision=' + job.revision,
      'ponuka-' + number + '-v' + job.revision + '.pdf').catch(e => notify(e.message));
    return;
  }
  const sheet = field('article');
  sheet.append(
    field('b', t('UKÁŽKOVÁ PONUKA', 'SAMPLE QUOTE') + '   /   ' + ref(job.id) + ' v' + job.revision),
    field('h1', job.title), field('p', job.supplier + '   →   ' + job.client),
    field('p', t('Termín ', 'Due ') + date(job.due)),
    ...summary(job), field('p', job.note)
  );
  printSheet(sheet);
}

let run = [], stock = [];
function preparation() {
  const candidates = orders.filter(active);
  const a = after(0), b = after(6);
  const source = $('#prep-jobs');
  source.replaceChildren();
  $('#prep-error').textContent = '';
  for (const job of candidates) {
    const label = field('label');
    const chosen = field('input');
    chosen.type = 'checkbox';
    chosen.value = String(job.id);
    chosen.checked = true;
    const desc = field('span', job.title);
    desc.append(field('small', ref(job.id) + ' v' + job.revision + ' · ' + date(job.due)));
    if (job.due < a) desc.lastChild.className = 'late';
    label.append(chosen, desc);
    source.append(label);
  }
  if (!candidates.length) {
    source.append(field('p', t('Schváľ aspoň jednu ponuku. Do súpisu vstupujú iba schválené zákazky a práce pred dokončením.',
      'Approve a quote first. Only approved jobs and work in progress can be included.')));
  }
  $('#prep-tools').hidden = !candidates.length;
  const checked = $$('#prep-jobs input');
  function select(mode) {
    checked.forEach((box, i) => box.checked = mode === 'all' ||
      (mode === 'week' && canPrepare(candidates[i], 'week', a, b)));
    renderList();
  }
  function renderList() {
    run = candidates.filter((job, i) => checked[i].checked);
    stock = grouped(run);
    $('#prep-lines').replaceChildren();
    $('#prep-csv').disabled = $('#prep-print').disabled = !stock.length;
    const eligible = stock.filter(item => item.group === 'items').length;
    const count = $('#prep-summary');
    const progress = () => {
      const current = $$('#prep-lines input:checked').length;
      count.textContent = t('Zákazky ', 'Jobs ') + run.length + ' · ' +
        t('Pripravené položky ', 'Items ready ') + current + ' / ' + eligible;
    };
    progress();
    for (const key of ['items', 'hours', 'travel']) {
      const lines = stock.filter(row => row.group === key);
      if (!lines.length) continue;
      const title = field('h4', groupLabels[key]);
      if (key !== 'items')
        title.append(field('strong', fmt(lines.reduce((acc,x) => acc+x.qty,0)) + ' ' + lines[0].unit));
      $('#prep-lines').append(title);
      for (const row of lines) {
        const label = field(key === 'items' ? 'label' : 'div', undefined, 'stock-row');
        if (key === 'items') {
          const box = field('input');
          box.type = 'checkbox';
          box.onchange = progress;
          label.append(box);
        }
        const item = field('span', row.name);
        item.append(field('small', contributions(row)));
        label.append(item, field('strong', fmt(row.qty) + ' ' + unit(row.unit)));
        $('#prep-lines').append(label);
      }
    }
    if (!stock.length) $('#prep-lines').append(field('p', t('Vo výbere nie sú položky.', 'No items selected.')));
    alignModal($('#prep'));
  }
  source.onchange = renderList;
  $('#sel-all').onclick = () => select('all');
  $('#sel-week').onclick = () => select('week');
  $('#sel-none').onclick = () => select('none');
  renderList();
  modal($('#prep'));
}
function printPreparation() {
  const sheet = field('article');
  sheet.append(
    field('b', 'Dielňa   /   ' + date(after(0))),
    field('h1', t('Príprava práce', 'Work preparation')),
    field('p', t('Čísla zákaziek a verzie ponúk', 'Job numbers and revisions') + '   ·   ' +
      run.map(j => ref(j.id) + ' v' + j.revision).join('   /   '))
  );
  const table = field('table');
  const row = table.createTHead().insertRow();
  for (const name of t(['Položka', 'Množstvo', 'Zákazky', 'Pripravené'], ['Item', 'Quantity', 'Jobs', 'Ready']))
    row.append(field('th', name));
  const body = table.createTBody();
  let i = 0;
  const checks = $$('#prep-lines input');
  for (const key of ['items','hours','travel']) {
    for (const line of stock.filter(entry => entry.group === key)) {
      const tr = body.insertRow();
      for (const x of [line.name, fmt(line.qty) + ' ' + unit(line.unit), contributions(line)])
        tr.insertCell().textContent = x;
      const marker = tr.insertCell();
      if (key === 'items') marker.append(field('span', checks[i++].checked ? '✓' : '', 'tick-box'));
      else marker.textContent = groupLabels[key];
    }
  }
  table.className = 'paper-prep';
  sheet.append(table);
  printSheet(sheet);
}
async function exportPreparation() {
  $('#prep-error').textContent = '';
  if (demo) {
    downloadCSV(preparationCSV(stock), 'dielna-priprava-demo.csv');
    return;
  }
  const payload = { jobs: run.map(({ id, revision }) => ({ id, revision })) };
  try {
    await desktopFile('/api/preparation.csv', 'dielna-priprava.csv', payload);
  } catch (e) {
    $('#prep-error').textContent = e.message;
  }
}
function alignModal(dialog, center = false) {
  if (!dialog?.open || !window.frameElement) return;
  const rect = window.frameElement.getBoundingClientRect();
  const max = parent.innerHeight;
  const room = Math.max(140, Math.min(innerHeight, max) - 24);
  dialog.style.maxHeight = room + 'px';
  const h = dialog.offsetHeight;
  const top = Math.max(12, Math.min(innerHeight - h - 12, (max - h) / 2 - rect.top));
  dialog.style.inset = top + 'px 0 auto';
  dialog.style.margin = '0 auto';
  if (center && (rect.top + top < 0 || rect.top + top + h > max))
    parent.scrollBy({top: rect.top + top + (h - max) / 2, behavior:'instant'});
}
function modal(dialog) {
  dialog.showModal();
  dialog.scrollTop = 0;
  alignModal(dialog, true);
}
if (window.frameElement) {
  const syncDialogs = () => $$('dialog[open]').forEach(dialog => alignModal(dialog));
  for (const event of ['scroll', 'resize'])
    parent.addEventListener(event, syncDialogs, { passive: true });
  const watch = new ResizeObserver(syncDialogs);
  for (const dialog of $$('dialog')) watch.observe(dialog);
}
async function send(data) {
  if (busy) return;
  busy = true;
  $('#save').disabled = true;
  try {
    let saved;
    if (!demo) {
      saved = await request('/api/jobs', data);
      orders = [saved, ...orders.filter(j => j.id !== saved.id)].sort(
        (a,b) => a.due.localeCompare(b.due) || a.id-b.id
      );
    } else {
      const match = orders.find((j) => j.id === data.id);
      if (match && match.revision !== data.revision)
        throw Error(t('Obnov údaje.', 'Refresh the data.'));
      if (data.op === 'save') {
        if (match?.stage > 0)
          throw Error(t('Najprv vráť stav na ponuku.', 'Return to draft first.'));
        saved = {
          ...data.job,
          ...cost(data.job),
          id: data.id || Math.max(0, ...orders.map((j) => j.id)) + 1,
          stage: 0,
          events: match?.events || [],
        };
      } else saved = { ...match, stage: match.stage + (data.op === 'advance' ? 1 : -1) };
      if (saved.stage < 0 || saved.stage > 4) throw Error('Stage');
      saved.revision = data.revision + 1;
      saved.events = [
        {
          revision: saved.revision,
          event: data.op === 'save' ? (match ? 'edit' : 'create') : events[saved.stage],
          cents: saved.total,
          time: new Date().toISOString(),
        },
        ...saved.events,
      ];
      orders = [saved, ...orders.filter((j) => j.id !== saved.id)].sort(
        (a, b) => a.due.localeCompare(b.due) || a.id - b.id
      );
      persist();
    }
    chosen = saved.id;
    $('#edit').close();
    clearFilters();
    render();
    $('#detail').focus({ preventScroll: true });
    $('#detail').scrollIntoView({ block: 'nearest' });
    notify(
      demo
        ? t('Uložené v tejto ukážke.', 'Saved in this demo.')
        : t('Uložené v počítači.', 'Saved on this computer.')
    );
  } catch (ex) {
    if ($('#edit').open) {
      $('#error').textContent = ex.message;
      $('#keep-copy').hidden = !(ex.status === 409 && editId);
    } else notify(ex.message);
  } finally {
    busy = false;
    $('#save').disabled = false;
  }
}
function ask(title, body, ok, fn) {
  const d = $('#confirm');
  $('#confirm h2').textContent = title;
  $('#confirm p').textContent = body;
  $('#ok').textContent = ok;
  $('#ok').onclick = () => {
    d.close();
    fn();
  };
  $('#cancel').onclick = () => d.close();
  modal(d);
}
function confirmStage(j, op) {
  const target = j.stage + (op === 'advance' ? 1 : -1);
  ask(
    j.title,
    stages[j.stage] + ' → ' + stages[target] + '   ·   ' + money(j.total),
    t('Potvrdiť', 'Confirm'),
    () => send({ op, id: j.id, revision: j.revision, job: null })
  );
}

let initialValues = '', masterLines = [];
const localDecimal = n => String(n).replace('.', t(',', '.'));
function input(title, id, value, kind = 'text', limit = 90, options = null) {
  const label = field('label');
  label.append(field('span', title));
  const el = field(options ? 'select' : 'input');
  el.name = id;
  if (options) for (const [v, k] of options) option(el, k, v);
  else {
    el.type = kind === 'amount' ? 'text' : kind;
    if (kind === 'amount') {
      el.inputMode = 'decimal';
      el.maxLength = 12;
    } else if (kind === 'date') {
      el.min = '0001-01-01';
      el.max = '9999-12-31';
    } else el.maxLength = limit;
  }
  el.value = kind === 'amount' ? localDecimal(value) : String(value);
  el.required = true;
  label.append(el);
  return label;
}
function line(item = { name: '', price: 0, qty: 100, unit: 'ks' }, ready = true) {
  const r = field('div', undefined, 'item');
  const remove = action('×', () => {
    if ($$('.item').length <= 1) return;
    const target = r.nextElementSibling || r.previousElementSibling;
    r.remove();
    clearErrors();
    recalc();
    target?.querySelector('input').focus();
  });
  const result = field('strong', '', 'line-total');
  r.append(
    input(t('Popis', 'Description'), 'name', item.name, 'text', 110),
    input(t('Množstvo', 'Quantity'), 'qty', item.qty / 100, 'amount'),
    input(t('MJ', 'Unit'), 'unit', item.unit, 'text', 9, units.map(u => [u, unit(u)])),
    input(t('Cena v €', 'Rate €'), 'price', (item.price / 100).toFixed(2), 'amount'),
    result, remove
  );
  $('#rows').append(r);
  if (ready) recalc();
}
function fingerprint() {
  return JSON.stringify($$('#fields input,#fields select,#rows input,#rows select,#discount,#note textarea').map(el => el.value));
}
function closeEditor() {
  if (busy) return;
  if (fingerprint() === initialValues) {
    $('#edit').close();
    return;
  }
  ask(t('Zahodiť úpravy?', 'Discard changes?'),
    t('Zavretím prídeš o zmeny v tejto ponuke.', 'Closing will discard this draft.'),
    t('Zahodiť', 'Discard'), () => $('#edit').close());
}
function clearErrors() {
  $('#errors').hidden = true;
  $('#errors').replaceChildren();
  for (const el of $$('#job [aria-invalid]')) {
    el.removeAttribute('aria-invalid');
    el.removeAttribute('aria-describedby');
  }
}
function editor(job, duplicate = false) {
  const j = duplicate ? null : job;
  editId = j?.id || 0;
  revision = j?.revision || 0;
  $('#error').textContent = '';
  $('#keep-copy').hidden = true;
  clearErrors();
  $('#modal-title').textContent = j
    ? t('Upraviť ponuku', 'Edit quote')
    : t('Nová zákazka', 'New job');
  $('#explain').textContent = duplicate
    ? t('Položky a dodávateľ zo zákazky ', 'Items and supplier from ') + ref(job.id) +
      t('. Skontroluj ceny a vyber odberateľa. Zľava a poznámka sa neprenášajú.',
        '. Review rates and choose a customer. Discounts and notes stay with the original.')
    : demo ? t('Použi iba vymyslené údaje.', 'Use fictional details only.')
    : t('Poznámka sa zobrazí aj v cenovej ponuke.', 'The quote also includes the note.');
  const title = demo && !duplicate ? t('Polička do predsiene', 'Hall shelf') : '';
  const supplier = demo ? orders[0].supplier : orders[0]?.supplier || '';
  const clientOptions = demo ? samples.map(s => [s[1], s[1]]) : null;
  if (demo && duplicate) clientOptions.unshift(['', t('Vyber odberateľa', 'Select customer')]);
  $('#fields').replaceChildren(
    input(t('Názov zákazky', 'Project'), 'title', j?.title ?? title, 'text', 110),
    input(t('Odberateľ', 'Customer'), 'client', j?.client ?? clientOptions?.[0][0] ?? '', 'text', 90, clientOptions),
    input(t('Dodávateľ', 'Supplier'), 'supplier', job?.supplier ?? supplier),
    input(t('Plánovaný termín', 'Due date'), 'due', j?.due ?? after(7), 'date', 10)
  );
  if (demo) $('[name=supplier]').readOnly = true;
  $('#discount').value = j?.discount ?? 0;
  $('#note textarea').value = j?.note ?? '';
  $('#rows').replaceChildren();
  const initial = demo
    ? [
        { name: t('Materiál', 'Materials'), qty: 100, unit: 'ks', price: 5600 },
        { name: t('Práca', 'Labour'), qty: 250, unit: 'h', price: 2650 },
      ]
    : [undefined];
  for (const item of job?.lines ?? initial) line(item, false);
  masterLines = catalogue(orders);
  $('#reuse').hidden = !masterLines.length;
  $('#reuse').replaceChildren();
  option($('#reuse'), t('Z predošlých ponúk', 'From earlier quotes'), '');
  masterLines.forEach((l,i) => option($('#reuse'), l.name + ' · ' + money(l.price) + ' / ' + unit(l.unit), i));
  recalc();
  initialValues = fingerprint();
  modal($('#edit'));
  $('[name=title]').focus();
}
function appendLine(item) {
  clearErrors();
  const only = $$('.item').length === 1 && $('.item');
  if (item && only && !only.querySelector('[name=name]').value &&
      only.querySelector('[name=qty]').value === '1' &&
      hundredths(only.querySelector('[name=price]').value,0,10_000_000) === 0)
    only.remove();
  line(item);
  const el = item ? $('.item:last-child [name=qty]') : $('.item:last-child [name=name]');
  el.focus();
  el.select();
}
function collect() {
  const job = {};
  for (const el of $$('#fields input,#fields select')) job[el.name] = el.value.trim();
  job.lines = $$('.item').map(row => ({
    name: row.querySelector('[name=name]').value.trim(),
    unit: row.querySelector('[name=unit]').value,
    qty: hundredths(row.querySelector('[name=qty]').value, 1, 1_000_000),
    price: hundredths(row.querySelector('[name=price]').value, 0, 10_000_000),
  }));
  job.discount = $('#discount').valueAsNumber;
  job.note = $('#note textarea').value.trim();
  return job;
}
function recalc() {
  const job = collect();
  const sums = cost(job);
  const valid = Number.isFinite(sums.total) && $('#discount').validity.valid;
  $('#total').textContent = valid ? money(sums.total) : '–';
  $('#savings').textContent = valid && sums.saving ? t('Úspora ', 'Saving ') + money(sums.saving) : '';
  $('#reuse').disabled = $('#add').disabled = job.lines.length >= 60;
  $$('.item').forEach((row,i) => {
    const total = calc(job.lines[i]);
    row.querySelector('.line-total').textContent = Number.isFinite(total) ? money(total) : '–';
    const b = row.querySelector('button');
    b.disabled = job.lines.length === 1;
    b.setAttribute('aria-label', t('Odobrať položku ', 'Remove item ') + (i + 1));
  });
}
function validate(job) {
  clearErrors();
  const problems = [];
  function issue(el, message) {
    const id = 'issue-' + problems.length;
    const link = action(message, () => el.focus());
    link.id = id;
    el.setAttribute('aria-invalid','true');
    el.setAttribute('aria-describedby', id);
    problems.push(link);
  }
  for (const el of $$('#fields input,#fields select')) {
    if (!el.value.trim() || !el.validity.valid)
      issue(el, el.closest('label').querySelector('span').textContent + t(' - doplň platnú hodnotu.', ' - enter a valid value.'));
  }
  $$('.item').forEach((row,i) => {
    const l = job.lines[i], label = t('Položka ', 'Item ') + (i + 1) + ' - ';
    if (!l.name) issue(row.querySelector('[name=name]'), label + t('doplň popis.', 'add the description.'));
    if (!Number.isFinite(l.qty))
      issue(row.querySelector('[name=qty]'), label + t('množstvo od 0,01 do 10 000, najviac dve desatinné miesta.',
        'quantity from 0.01 to 10,000 with up to two decimals.'));
    if (!Number.isFinite(l.price))
      issue(row.querySelector('[name=price]'), label + t('cena od 0 do 100 000 €, najviac dve desatinné miesta.',
        'rate from €0 to €100,000 with up to two decimals.'));
  });
  if (!$('#discount').validity.valid || !Number.isInteger(job.discount))
    issue($('#discount'), t('Zľava musí byť celé číslo od 0 do 100.', 'Use a whole discount percentage from 0 to 100.'));
  if (!problems.length) return true;
  const panel = $('#errors');
  panel.append(field('h3', t('Skontroluj údaje', 'Check the following')), ...problems);
  panel.hidden = false;
  panel.focus();
  return false;
}
function csv() {
  if (!demo) {
    location.href = '/api/export.csv';
    return;
  }
  const lines = [
    'id;job;client;due;stage;euro_cents',
    ...orders.map(j => [j.id, cleanCell(j.title), cleanCell(j.client), j.due, events[j.stage], j.total].join(';')),
  ].join('\r\n');
  downloadCSV(lines, 'dielna-demo.csv');
}

$('#job').onsubmit = e => {
  e.preventDefault();
  const job = collect();
  if (validate(job)) send({ op: 'save', id: editId, revision, job });
};
$('#job').oninput = recalc;
$('#close').onclick = closeEditor;
$('#edit').oncancel = event => {
  event.preventDefault();
  closeEditor();
};
$('#keep-copy').onclick = () => {
  const job = collect();
  if (!validate(job)) return;
  ask(t('Uložiť ako novú zákazku?', 'Save as a new job?'),
    t('Pôvodná zákazka aj jej história ostanú zachované.', 'The original job and its history will be preserved.'),
    t('Vytvoriť zákazku', 'Create job'), () => send({ op: 'save', id: 0, revision: 0, job }));
};
$('#keep-copy').textContent = t('Uložiť ako novú', 'Save as new');
$('#add').onclick = () => appendLine();
$('#reuse').onchange = e => {
  if (e.target.value === '') return;
  const item = masterLines[Number(e.target.value)];
  e.target.value = '';
  if (item) appendLine(item);
};
$('#prepare').onclick = preparation;
$('#prep-csv').onclick = exportPreparation;
$('#prep-print').onclick = printPreparation;
$('#close-prep').onclick = () => $('#prep').close();
$('#quick').onchange = e => {
  chosen = Number(e.target.value);
  render();
};
$('#new').onclick = () => editor();
$('#search').oninput = render;
$('#stage').onchange = () => {
  queue = 'all';
  render();
};
$('#refresh').onclick = () => refresh().catch((e) => notify(e.message));
$('#export').onclick = csv;
$('#mode').textContent = demo
  ? t('Ukážková dielňa', 'Sample workspace')
  : t('Lokálna databáza', 'Local database');
$('#hint').textContent = demo
  ? t(
      'Použi iba vzorové údaje. Zmeny zostanú v tejto karte. Program pre Windows navyše exportuje ponuky do PDF.',
      'Use sample data. Changes stay in this tab. The Windows application also exports quotes to PDF.'
    )
  : t(
      'Záznamy sa ukladajú do lokálnej databázy SQLite. Sumy sú konečné podľa zadaných cien.',
      'Records are stored in the local SQLite database. Totals use the prices entered.'
    );
document.title = t('Dielňa · Zákazky a cenové ponuky', 'Dielňa · Jobs and quotes');
$('#export').textContent = '↓ CSV';
$('#export').setAttribute('aria-label', t('Export zákaziek do CSV', 'Export jobs as CSV'));
$('#agenda').setAttribute('aria-label', t('Rýchly výber zákaziek', 'Quick job filters'));
$('#quick').setAttribute('aria-label', t('Vybrať zákazku', 'Choose job'));
$('#prior-job').setAttribute('aria-label', t('Predošlá zákazka', 'Previous job'));
$('#next-job').setAttribute('aria-label', t('Ďalšia zákazka', 'Next job'));
$('#close').setAttribute('aria-label', t('Zavrieť', 'Close'));
$('#close-prep').setAttribute('aria-label', t('Zavrieť', 'Close'));
$('#reuse').setAttribute('aria-label', t('Pridať položku z predošlej ponuky', 'Add item from an earlier quote'));
$('#prepare span').textContent = $('#prep-title').textContent = t('Príprava práce', 'Work preparation');
$('#prep-select').textContent = t('Vyber zákazky', 'Choose jobs');
$('#prep-hint').textContent = t(
  'Spoločný súpis podľa názvu a jednotky. Práca v hodinách a doprava v km sú oddelené. Zaškrtnutia sa prenesú na papier. Pri zmene výberu sa vynulujú. Výstupy vynechajú ceny aj pole odberateľa.',
  'Items are grouped by name and unit, with separate totals for hours and kilometres. Ticks appear on paper and reset when the selection changes. Exports omit rates and the customer field.'
);
$('#sel-all').textContent = t('Všetky', 'All');
$('#sel-none').textContent = t('Žiadna', 'None');
$('#sel-week').textContent = t('Do 7 dní', 'Next 7 days');
$('#prep-csv').textContent = t('Súpis CSV', 'List CSV');
$('#prep-print').textContent = t('Tlačiť súpis', 'Print list');
$('#list').onkeydown = event => {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const buttons = $$('#list button');
  const i = buttons.indexOf(event.target);
  const target = event.key === 'Home' ? buttons[0] : event.key === 'End' ? buttons.at(-1)
    : buttons[i + (event.key === 'ArrowDown' ? 1 : -1)];
  if (target) target.focus();
};
$('#list').setAttribute('role','group');
$('#list').setAttribute('aria-label', t('Zákazky', 'Jobs'));
$('#refresh').textContent = t('Obnoviť', 'Refresh');
$('#quit').textContent = demo ? t('Obnoviť vzor', 'Reset sample') : t('Ukončiť', 'Quit');
$('#quit').onclick = () =>
  ask(
    $('#quit').textContent,
    demo
      ? t(
          'Zmeny v tejto ukážke sa nahradia vzorovými údajmi.',
          'Restore the original samples in this tab?'
        )
      : t(
          'Ukončiť lokálny program? Uložené zákazky zostanú v databáze.',
          'Stop the local service? Saved jobs will remain on disk.'
        ),
    t('Potvrdiť', 'Confirm'),
    async () => {
      if (demo) {
        orders = seed();
        chosen = 1;
        persist();
        clearFilters();
        render();
      } else {
        try {
          await request('/api/quit', { close: true });
          $('#app').replaceChildren(
            field(
              'article',
              t(
                'Dielňa je vypnutá. Môžeš zavrieť okno.',
                'Dielňa has stopped. You can close the window.'
              )
            )
          );
        } catch (ex) {
          notify(ex.message);
        }
      }
    }
  );
$('h1').textContent = t('Zákazky', 'Jobs');
$('#new').textContent = t('+ Nová zákazka', '+ Add job');
$('#search').placeholder = t('Hľadať', 'Search');
$('#search').setAttribute('aria-label', $('#search').placeholder);
$('#stage').setAttribute('aria-label', t('Stav', 'Status'));
option($('#stage'), t('Všetky', 'All'), -1);
stages.forEach((s, i) => option($('#stage'), s, i));
$('#add').textContent = t('+ Položka', '+ Item');
$('.line-head h3').textContent = t('Práca a materiál', 'Work and materials');
$('#rebate span').textContent = t('Zľava %', 'Discount %');
$('#note span').textContent = t('Poznámka k ponuke · rozsah prác a podmienky', 'Quote note · scope and terms');
$('#save').textContent = t('Uložiť', 'Save');
$('#cancel').textContent = t('Zrušiť', 'Cancel');
refresh()
  .then(() => {
    document.body.dataset.ready = 'true';
    if (parent !== window) {
      const sync = () =>
        parent.postMessage(
          { kind: 'lab-height', value: Math.ceil($('#app').getBoundingClientRect().height) },
          location.origin
        );
      new ResizeObserver(sync).observe($('#app'));
      sync();
    }
  })
  .catch((e) => notify(e.message));
