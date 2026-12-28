import {
  active, canPrepare, calc, catalogue, category, cleanCell, contributions,
  compareQuotes, cost, folded, grouped, hundredths, preparationCSV, reference as ref,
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
let noticeTimer, variantOf = null, pane = 'quote';
const partners = new Map(), checklists = new Map();
const stamp = j => ref(j.id) + '  /  v' + j.revision;
const identity = j => j.id + ':' + j.revision;
const signed = value => (value > 0 ? '+' : value < 0 ? '−' : '') + money(Math.abs(value));
const art = {
  // Original workshop sketches. Sample-specific drawings are decorative.
  cabinet: [
    'M49 32H151V96H49ZM53 36H147V92H53Z M83 36V92 M87 36V92 M114 36V92 M118 36V92 M53 58H83V61H53 M87 73H114V76H87 M118 54H147V57H118 M118 70H147V73H118',
    'M49 32L74 18H176L151 32Z M151 32L176 18V82L151 96Z M53 58L72 48H83 M72 48V36 M53 92L72 82H83 M72 82V61 M87 73L106 63H114 M106 63V36 M118 70L137 60H147 M137 60V57 M118 92L137 82H147 M137 82V73',
    'M38 32V96 M34 36L42 28 M34 100L42 92 M49 105H151 M45 109L53 101 M147 109L155 101 M162 101L186 87 M159 97L165 105 M183 83L189 91',
  ],
  door: [
    'M69 18H118V96H69Z M74 23H113V96H74Z M78 27H91V57H78Z M96 27H109V57H96Z M78 67H91V90H78Z M96 67H109V90H96Z M108 62H101 M109 61V64',
    'M69 18L79 12H128L118 18Z M118 18L128 12V90L118 96Z M145 10V89L155 94V15Z M60 32V42H66V32Z M60 74V84H66V74Z M82 31V53 M100 31V53 M82 71V86 M100 71V86',
    'M45 18V96 M41 22L49 14 M41 100L49 92 M69 105H118 M65 109L73 101 M114 109L122 101 M153 57H186 M157 53L149 61 M190 53L182 61',
  ],
  bench: [
    'M33 53H161L186 38H58Z M33 53V58H161V53 M161 58L186 43V38 M41 58V94H49V58 M146 58V94H154V58 M49 94L65 84V58 M154 94L170 84V53 M41 65H146V70H49',
    'M41 48H169 M50 43H178 M50 86L59 81V69 M155 86L164 80V58 M62 59H146 M67 58V84H74V71 M170 84H175V50',
    'M41 103H154 M37 107L45 99 M150 107L158 99 M33 43L58 28 M30 39L36 47 M55 24L61 32 M192 38V84 M188 42L196 34 M188 88L196 80',
  ],
  window: [
    'M58 25H146V96H58Z M63 30H141V91H63Z M99 30V91 M105 30V91 M63 58H99 M63 62H99 M105 58H141 M105 62H141 M94 66V77 M110 66V77',
    'M58 25L71 17H159L146 25Z M146 25L159 17V88L146 96Z M76 48L85 39 M79 51L88 42 M118 82L127 73 M121 85L130 76 M51 98H152V102H51Z M152 98L165 90V94L152 102',
    'M43 25V96 M39 29L47 21 M39 100L47 92 M58 110H146 M54 114L62 106 M142 114L150 106',
  ],
  desk: [
    'M34 43H151L182 25H65Z M34 43V48H151V43 M151 48L182 30V25 M42 48V96H48V48 M138 48V96H144V48 M48 96L72 82V48 M144 96L168 82V38 M48 59H138 M48 55H138',
    'M46 39H157 M54 34H165 M63 29H173 M73 60V81H79V60 M144 90L161 80V42 M144 55L167 42 M75 59V65H111V59 M91 62H95',
    'M42 105H144 M38 109L46 101 M140 109L148 101 M23 43V96 M19 47L27 39 M19 100L27 92 M152 33L182 15 M149 29L155 37 M179 11L185 19',
  ],
  joint: [
    'M24 50L74 21L111 42L61 71Z M24 50V72L61 93V71 M61 93L111 64V42 M65 62L76 56L87 62L76 68Z M76 68V79 M128 49L166 27L199 46L161 68Z M161 68V90L199 68V46 M128 49V71L161 90',
    'M36 53L74 31L98 44 M128 54L115 62L124 67L138 59 M115 62V72L124 77V67 M124 77L138 69V59 M174 69L185 63V70L174 76Z M48 57L75 41',
    'M41 91L61 103L111 74 M38 95L44 87 M58 107L64 99 M108 70L114 78 M145 38L124 26 M142 42L148 34 M121 30L127 22',
  ],
};
function sketch(job) {
  const box = field('div', undefined, 'sketch');
  const i = demo ? samples.findIndex(row => row[0] === job.title) : -1;
  const [ink, hatch, measure] = art[['cabinet','door','bench','window','desk','cabinet'][i] || 'joint'];
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = '<svg viewBox="0 0 220 120" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round">' +
    '<path opacity=".36" stroke-dasharray="3 4" stroke-width="1" d="M12 18H210 M12 96H210 M49 5V114 M151 5V114"/>' +
    '<path d="' + ink + '"/><path stroke-width="1.2" d="' + hatch + '"/>' +
    '<path stroke="var(--accent)" d="' + measure + '"/></svg>';
  return box;
}
function icon(name) {
  const paths = {
    quote: 'M5 2H15L20 7V22H5Z M15 2V7H20 M8 11H17 M8 15H17 M8 19H13',
    versions: 'M2 5H10V19H2Z M14 5H22V19H14Z M5 10H7 M5 14H7 M17 10H19',
    handover: 'M6 4H3V22H21V4H18 M8 2H16V6H8Z M7 14L10 17L17 10',
  };
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox','0 0 24 24');
  el.setAttribute('aria-hidden','true');
  el.innerHTML = '<path d="' + paths[name] + '"/>';
  return el;
}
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
    [
      'Vstavaná knižnica · dyha',
      'Ateliér Sever', 0, 3,
      [
        ['Dyhovaná preglejka', 350, 'm²', 6500],
        ['Rezanie a olejovanie', 450, 'h', 2600],
        ['Montáž na mieste', 450, 'h', 3200],
        ['Skryté konzoly', 600, 'ks', 840],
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
    [
      'Built-in bookcase · veneer',
      'North Atelier', 0, 3,
      [
        ['Veneered plywood', 350, 'm²', 6500],
        ['Cutting and oiling', 450, 'h', 2600],
        ['On-site installation', 450, 'h', 3200],
        ['Concealed brackets', 600, 'ks', 840],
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
    // Model an initial offer, a negotiated discount and approval.
    if (!index) return {
      ...j, ...sums, revision: 3,
      events: [
        {event: 'approved', revision: 3, cents: sums.total},
        {event: 'edit', revision: 2, cents: sums.total},
        {event: 'create', revision: 1, cents: sums.gross},
      ],
    };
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
      : res.status === 503
        ? t('Databáza je zaneprázdnená. Skús to znova.', 'Database busy. Try again.')
        : (!en && json.error) || t('Zápis zlyhal.', 'Check the details and try again.'));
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
  for (const key of checklists.keys())
    if (!orders.some(j => identity(j) === key)) checklists.delete(key);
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
  pane = 'quote';
  chosen = j.id;
  render();
  if (origin === 'list') $('#list button[aria-current=true]')?.focus({ preventScroll: true });
  else if (document.activeElement?.disabled || document.activeElement === document.body)
    $('#quick').focus({ preventScroll: true });
}
function render() {
  const list = visible(), a = after(0);
  if (!list.some(j => j.id === chosen)) {
    chosen = list[0]?.id || 0;
    pane = 'quote';
  }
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
    const top = field('span', ref(j.id), 'job-no'), bottom = field('span', j.client);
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
  mast.append(card, sketch(job), when);
  detail.append(mast);
  const trail = field('ol', undefined, 'steps');
  trail.setAttribute('aria-label', t('Priebeh zákazky', 'Job progress'));
  stages.forEach((s, i) => {
    const li = field('li', s, i < job.stage ? 'past' : i === job.stage ? 'present' : '');
    if (i === job.stage) li.setAttribute('aria-current', 'step');
    trail.append(li);
  });
  detail.append(trail);
  const tabs = field('div', undefined, 'job-tabs');
  const panel = field('div');
  panel.id = 'job-view';
  panel.setAttribute('role','tabpanel');
  panel.tabIndex = 0;
  tabs.setAttribute('role','tablist');
  tabs.setAttribute('aria-label', t('Časti zákazky', 'Job sections'));
  const sections = {
    quote: [t('Ponuka', 'Quote'), quoteView],
    versions: [t('Verzie', 'Versions'), versionsView],
    handover: [t('Odovzdanie', 'Handover'), handoverView],
  };
  function openSection(name, focus = true) {
    pane = name;
    for (const tab of tabs.children) {
      const current = tab.id === 'tab-' + name;
      tab.tabIndex = current ? 0 : -1;
      tab.setAttribute('aria-selected', String(current));
      if (current && focus) tab.focus();
    }
    panel.setAttribute('aria-labelledby', 'tab-' + name);
    panel.replaceChildren();
    sections[name][1](panel, job);
  }
  for (const [name, [label]] of Object.entries(sections)) {
    const tab = action(label, () => openSection(name));
    tab.id = 'tab-' + name;
    tab.prepend(icon(name));
    tab.setAttribute('role','tab');
    tab.setAttribute('aria-controls',panel.id);
    tabs.append(tab);
  }
  tabs.onkeydown = event => {
    const keys = Object.keys(sections), pos = keys.indexOf(pane);
    const move = {
      ArrowLeft: (pos + keys.length - 1) % keys.length,
      ArrowRight: (pos + 1) % keys.length,
      Home: 0, End: keys.length - 1,
    }[event.key];
    if (Number.isInteger(move)) {
      event.preventDefault();
      openSection(keys[move]);
    }
  };
  detail.append(tabs, panel);
  openSection(pane, false);
}

function quoteView(panel, job) {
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
    const x = job.stage === 2
      ? action(t('Kontrola a odovzdanie', 'Check and hand over'), () => $('#tab-handover').click(), 'hot')
      : action(advance[job.stage], () => confirmStage(job, 'advance'), 'hot');
    x.id = 'next';
    actions.append(x);
  }
  panel.append(...summary(job), actions);
  if (job.note) panel.append(field('p', job.note, 'quote-note'));
}

function eventName(e) {
  return e.event === 'create' ? t('Vytvorená ponuka', 'Quote created')
    : e.event === 'edit' ? t('Úprava', 'Edit') : stages[events.indexOf(e.event)];
}
function revisionHistory(job) {
  const wrap = field('section', undefined, 'logbook');
  wrap.append(field('h3', t('História ceny', 'Price history') + '  /  ' + ref(job.id)),
    field('p',t('História obsahuje celkové sumy. Staršie položky sa neukladajú.',
      'History records totals. Earlier line items are not stored.')));
  if (job.events.length > 1) {
    const pair = field('div', undefined, 'revision-compare');
    function picker(title, id, revision) {
      const label = field('label'), select = field('select');
      select.id = id;
      for (const e of job.events)
        option(select, 'v' + e.revision + ' · ' + eventName(e) + ' · ' + money(e.cents), e.revision);
      select.value = String(revision);
      label.append(field('span',title),select);
      pair.append(label);
      return select;
    }
    const a = picker(t('Od verzie','From revision'), 'rev-from', job.events.at(-1).revision);
    const b = picker(t('Po verziu','To revision'), 'rev-to', job.events[0].revision);
    const delta = field('div');
    delta.id = 'rev-delta';
    delta.setAttribute('role','status');
    a.onchange = b.onchange = () => {
      const costAt = selected => job.events.find(e => e.revision === Number(selected.value)).cents;
      delta.replaceChildren(field('small',t('Rozdiel','Difference')),field('strong',signed(costAt(b) - costAt(a))));
    };
    a.onchange();
    pair.append(delta);
    wrap.append(pair);
  }
  const log = field('ol');
  for (const e of job.events) {
    const li = field('li'), label = field('span',eventName(e));
    if (e.time) label.append(field('small',new Date(e.time).toLocaleString(locale)));
    li.append(field('b', 'v' + e.revision), label, field('strong',money(e.cents)));
    log.append(li);
  }
  wrap.append(log);
  return wrap;
}

function variantsTable(left, right, diff, changesOnly = false) {
  const names = {
    same: t('Bez zmeny','Unchanged'), edited: t('Úprava','Changed'),
    added: t('Pridané','Added'), removed: t('Vynechané','Removed'),
  };
  const table = field('table', undefined, 'diff');
  table.setAttribute('aria-label',t('Porovnanie položiek A a B','Line comparison for A and B'));
  const head = table.createTHead().insertRow();
  for (const title of [t('Položka','Item'), 'A · ' + ref(left.id), 'B · ' + ref(right.id), 'B − A']) {
    const cell = field('th',title);
    cell.scope = 'col';
    head.append(cell);
  }
  const body = table.createTBody();
  for (const {a,b,kind,delta} of diff.rows) {
    if (kind === 'same' && changesOnly) continue;
    const row = body.insertRow();
    row.className = kind;
    const label = field('th',(a || b).name);
    label.scope = 'row';
    label.append(field('small',names[kind]));
    row.append(label);
    for (const line of [a,b]) {
      const cell = row.insertCell();
      if (line) {
        cell.append(field('span',money(calc(line))),
          field('small',fmt(line.qty) + ' ' + unit(line.unit) + ' × ' + money(line.price)));
      } else cell.textContent = '—';
    }
    row.insertCell().textContent = signed(delta);
    for (const cell of row.cells)
      cell.dataset.name = head.cells[cell.cellIndex].textContent;
  }
  if (!body.rows.length) {
    const cell = body.insertRow().insertCell();
    cell.colSpan = 4;
    cell.textContent = t('Rovnaké položky. Skontroluj zľavy a termíny.',
      'Matching items. Check discounts and due dates.');
  }
  const foot = table.createTFoot();
  function moneyRow(label, a, b, delta) {
    const row = foot.insertRow(), title = field('th', label);
    title.scope = 'row';
    row.append(title);
    for (const value of [a,b,signed(delta)]) row.insertCell().textContent = value;
    for (const cell of row.cells) cell.dataset.name = head.cells[cell.cellIndex].textContent;
  }
  moneyRow(t('Medzisúčet','Subtotal'), money(diff.a.gross), money(diff.b.gross), diff.gross);
  const discount = (job, sums) => job.discount + ' %  ·  ' + (sums.saving ? '−' : '') + money(sums.saving);
  moneyRow(t('Zľava','Discount'),discount(left,diff.a),discount(right,diff.b),-diff.saving);
  moneyRow(t('Cena spolu','Total'),money(diff.a.total),money(diff.b.total),diff.total);
  return table;
}

const versions = selected => ({jobs:selected.map(({id,revision}) => ({id,revision}))});
async function comparePaper(a, b, diff, button, alert) {
  button.disabled = true;
  alert.textContent = '';
  try {
    if (!demo) await request('/api/check', versions([a,b]));
    if (!button.isConnected || $('#compare-with').value !== String(b.id)) return;
    const sheet = field('article');
    const caption = job => stamp(job) + ' · ' + job.title + ' · ' + date(job.due);
    sheet.append(
      field('b','Dielňa   /   ' + date(after(0))),
      field('h1',t('Porovnanie ponúk','Quote comparison')),
      field('p',a.supplier + '   →   ' + a.client),
      field('p','A   /   ' + caption(a)),field('p','B   /   ' + caption(b)),
      variantsTable(a,b,diff),
      field('p',t('Rozdiel = B − A. Porovnanie nezahŕňa poznámky k ponukám.',
        'Difference = B − A. Quote notes are omitted.'))
    );
    printSheet(sheet);
  } catch (e) {
    alert.textContent = e.message;
  } finally {
    button.disabled = false;
  }
}

function versionsView(panel, job) {
  const tools = field('div', undefined, 'bar');
  const add = action(t('+ Nový variant','+ New variant'), () => editor(job,false,true), 'hot');
  add.id = 'fork';
  tools.append(field('h3',t('Varianty ponuky','Quote alternatives')),add);
  panel.append(tools);
  const choices = orders.filter(j => j.id !== job.id && j.client === job.client && j.supplier === job.supplier);
  if (!choices.length) panel.append(field('p',
    t('Vytvor samostatný návrh s rovnakým odberateľom a dodávateľom. Potom porovnaj položky a ceny.',
      'Create a separate draft for the same customer and supplier to compare items and prices.')));
  else {
    const pair = field('div', undefined, 'compare-pair');
    const label = field('label'), selector = field('select');
    selector.id = 'compare-with';
    const current = field('div');
    current.append(field('small','A   /   ' + stamp(job)), field('b', job.title), field('span',date(job.due)));
    const refB = field('span'), dueB = field('span');
    for (const j of choices) option(selector, ref(j.id) + ' · ' + j.title,j.id);
    selector.value = String(choices.find(j => j.id === partners.get(identity(job)))?.id ?? choices[0].id);
    label.append(refB, selector, dueB);
    const amount = field('div');
    amount.id = 'net-delta';
    amount.setAttribute('role','status');
    pair.append(current,label,amount);
    const toolbar = field('div', undefined, 'compare-tools');
    const changed = field('label');
    const only = field('input');
    only.type = 'checkbox';
    only.id = 'changed-only';
    const count = field('span');
    changed.append(only,count);
    const open = action(t('Otvoriť B','Open B'), () => {
      const alternative = choices.find(j => String(j.id) === selector.value);
      clearFilters();
      partners.set(identity(alternative),job.id);
      chosen = alternative.id;
      render();
      $('#tab-versions').focus();
    });
    open.id = 'open-variant';
    const alert = field('p', undefined, 'warning');
    alert.setAttribute('role','alert');
    const print = action(t('Tlačiť A + B','Print A + B'));
    print.id = 'comparison-print';
    toolbar.append(changed,open,print);
    const table = field('div');
    function compare() {
      const b = choices.find(j => String(j.id) === selector.value);
      const diff = compareQuotes(job,b);
      partners.set(identity(job),b.id);
      refB.textContent = 'B   /   ' + stamp(b);
      dueB.textContent = date(b.due);
      count.textContent = t('Len zmenené položky','Changed items only') + ' (' + diff.changed + ')';
      amount.replaceChildren(field('small',t('Rozdiel','Difference') + '   B − A'),field('strong',signed(diff.total)));
      alert.textContent = '';
      print.onclick = () => comparePaper(job,b,diff,print,alert);
      table.replaceChildren(variantsTable(job,b,diff,only.checked));
    }
    selector.onchange = only.onchange = compare;
    compare();
    panel.append(pair,toolbar,alert,table,
      field('p',t('Porovnávajú sa všetky ponuky s rovnakým odberateľom a dodávateľom. Rozhoduje názov položky a jednotka. Súčet a tlač zahŕňajú aj skryté riadky.',
        'Compare quotes for the same customer and supplier. Items match by name and unit. Totals and print include hidden rows.'),'fine-print'));
  }
  panel.append(revisionHistory(job));
}

const sheetNames = {
  work: t('Pracovný list','Work sheet'),
  handover: t('Preberací list','Handover form'),
};
function printChecklist(job, kind, checked) {
  const handover = kind === 'handover';
  const sheet = field('article');
  sheet.append(field('b',sheetNames[kind] + '   /   ' + stamp(job)),field('h1',job.title));
  if (handover) sheet.append(field('p',job.supplier + '   →   ' + job.client));
  sheet.append(field('p',t('Termín ','Due ') + date(job.due) + '    /    ' +
    t('Skontrolované ','Checked ') + checked.length + ' / ' + job.lines.length));
  const table = field('table', undefined, 'paper-check');
  const head = table.createTHead().insertRow();
  for (const title of t(['Č.','Práca a materiál','Množstvo','Kontrola'],['No.','Work and materials','Quantity','Check'])) {
    const cell = field('th',title);
    cell.scope = 'col';
    head.append(cell);
  }
  const body = table.createTBody();
  job.lines.forEach((line,i) => {
    const row = body.insertRow();
    row.insertCell().textContent = String(i + 1).padStart(2,'0');
    row.insertCell().textContent = line.name;
    row.insertCell().textContent = fmt(line.qty) + ' ' + unit(line.unit);
    row.insertCell().append(field('span',checked.includes(i) ? '✓' : '', 'tick-box'));
  });
  const signatures = field('div', undefined, 'paper-sign');
  const names = handover
    ? t(['Dátum odovzdania','Odovzdal','Prevzal'],['Handover date','Handed over by','Received by'])
    : t(['Dátum prác','Kontrola','Ďalší krok'],['Work date','Checked by','Next step']);
  signatures.append(field('b',handover
    ? t('Výhrady a dohodnuté úpravy','Exceptions and agreed changes')
    : t('Poznámky k práci','Site notes')), field('div'),field('div'),field('div'));
  const line = field('div');
  for (const name of names) line.append(field('span',name));
  signatures.append(line,field('p',handover
    ? t('Značky platia pre tento výtlačok. Odovzdanie potvrďte ručne.',
        'Ticks apply to this copy. Confirm handover by hand.')
    : t('Pracovná kópia bez cien. Značky platia pre tento výtlačok.',
        'Work copy without prices. Ticks apply to this copy.')));
  sheet.append(table,signatures);
  printSheet(sheet);
}

function handoverView(panel, job) {
  if (job.stage === 0) {
    panel.append(field('h3',t('Najprv schváľ ponuku','Approve the quote first')),
      field('p',t('Po schválení bude k dispozícii pracovný list bez cien. Pri odovzdaní skontroluj každú položku.',
        'Approval unlocks a work sheet without prices. Check each item when handing over the job.')),
      action(advance[0],() => confirmStage(job,'advance'),'hot'));
    return;
  }
  const current = identity(job);
  const started = job.stage === 2, done = job.stage >= 3;
  const checks = checklists.get(current) ?? new Set();
  checklists.set(current,checks);
  const values = () => [...checks].sort((a,b) => a - b);
  const head = field('div', undefined, 'bar');
  const meter = field('div');
  meter.id = 'check-count';
  meter.setAttribute('role','status');
  const heading = done ? t('Odovzdaná zákazka','Completed job') : started
    ? t('Kontrola pri odovzdaní','Handover checks') : t('Príprava práce','Prepare for work');
  head.append(field('h3',heading));
  if (!done) head.append(meter);
  const list = field('div', undefined, 'checks');
  const footer = field('div',undefined,'actions');
  const selector = field('select');
  selector.id = 'sheet-kind';
  selector.setAttribute('aria-label',t('Druh listu','Sheet type'));
  option(selector,sheetNames.work,'work');
  if (job.stage >= 2) option(selector,sheetNames.handover,'handover');
  selector.value = job.stage >= 2 ? 'handover' : 'work';
  selector.disabled = job.stage === 1;
  const alert = field('p',undefined,'warning');
  alert.setAttribute('role','alert');
  const print = action(demo ? t('Tlačiť list','Print sheet') : t('Stiahnuť PDF','Get PDF'), async () => {
    const kind = selector.value, checked = values();
    alert.textContent = '';
    if (demo) return printChecklist(job,kind,checked);
    const prefix = kind === 'handover' ? t('preberaci-list','handover') : t('pracovny-list','work');
    print.disabled = true;
    try {
      await desktopFile('/api/sheet.pdf',
        prefix + '-' + String(job.id).padStart(4,'0') + '-v' + job.revision + '.pdf',
        {id:job.id,revision:job.revision,kind,lang:document.documentElement.lang,checked});
    } catch (e) {
      alert.textContent = e.message;
    } finally {
      print.disabled = false;
    }
  });
  print.id = 'sheet-print';
  footer.append(selector,print);
  const confirm = action(t('Potvrdiť odovzdanie','Confirm handover'), () => {
    if (!started || checks.size !== job.lines.length) return;
    ask(job.title,
      t('Zákazka bude dokončená. V histórii zostane zmena stavu a suma. Zaškrtnutia sa neuložia. Ak ich potrebuješ, najprv vytlač list.',
        'The job will be marked done. History keeps the status change and total. Print first if you need a copy of the ticks.'),
      t('Dokončiť','Mark as done'),
      () => send({op:'handover', id:job.id, revision:job.revision, job:{checked:values()}}));
  },'hot');
  confirm.id = 'handover-complete';
  if (started) footer.append(confirm);
  if (job.stage === 1) footer.append(action(advance[1], () => confirmStage(job,'advance'),'hot'));
  const progress = field('progress');
  progress.max = job.lines.length;
  progress.setAttribute('aria-label',t('Počet skontrolovaných položiek','Checked items'));
  function update() {
    confirm.disabled = checks.size !== job.lines.length;
    progress.value = checks.size;
    meter.textContent = t('Skontrolované ','Checked ') + checks.size + ' / ' + job.lines.length;
  }
  job.lines.forEach((line,i) => {
    const row = field(done ? 'div' : 'label',undefined,'check-row');
    if (!done) {
      const box = field('input');
      box.type = 'checkbox';
      box.checked = checks.has(i);
      box.onchange = () => {
        if (box.checked) checks.add(i);
        else checks.delete(i);
        update();
      };
      row.append(box);
    }
    const num = String(i+1).padStart(2,'0');
    row.append(field('small',num),field('span',line.name),field('strong',fmt(line.qty) + ' ' + unit(line.unit)));
    list.append(row);
  });
  const hint = field('p',done
    ? t('Tu je možné vytlačiť čistý formulár. Staršie kontrolné značky sa neukladajú.',
        'Print a blank copy here. Earlier ticks are not stored.')
    : started
    ? t('Over každú položku a pred potvrdením vytlač list. Zaškrtnutia platia iba v tejto karte do načítania stránky alebo zmeny verzie.',
        'Check each item and print before confirming. Ticks last only in this tab until reload or a revision change.')
    : t('Tlač bez cien, odberateľa a poznámky. Po začatí prác sa kontrola vynuluje.',
        'Print without prices, customer or note. Starting the job clears these checks.'), 'check-hint');
  const note = field('p',undefined,'fine-print');
  selector.onchange = () => {
    note.textContent = selector.value === 'handover'
      ? t('Preberací list obsahuje obe strany a miesto na podpisy. Ceny a poznámka sa netlačia.',
          'The handover form includes both parties and signature lines. Prices and the quote note are omitted.')
      : t('Pracovný list neobsahuje odberateľa, dodávateľa, ceny ani poznámku k ponuke.',
          'The work sheet omits customer, supplier, prices and the quote note.');
  };
  selector.onchange();
  update();
  panel.append(head,hint);
  if (!done) panel.append(progress);
  panel.append(list,footer,alert);
  if (job.stage >= 2) panel.append(note);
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
    throw Error((!en && (await response.json()).error) || t('Export zlyhal.', 'Export failed.'));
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
    desktopFile('/api/jobs/' + job.id + '/quote.pdf?revision=' + job.revision + '&lang=' + document.documentElement.lang,
      t('ponuka-', 'quote-') + number + '-v' + job.revision + '.pdf').catch(e => notify(e.message));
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
async function printPreparation() {
  const selected = run;
  $('#prep-error').textContent = '';
  try {
    if (!demo) await request('/api/check', versions(selected));
    if (run !== selected || !$('#prep').open) return;
  } catch (e) {
    $('#prep-error').textContent = e.message;
    return;
  }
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
  const payload = versions(run);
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
      const variant = data.op === 'variant';
      if (variant && (!match || match.client !== data.job.client || match.supplier !== data.job.supplier))
        throw Error(t('Skontroluj odberateľa a dodávateľa.', 'Check the customer and supplier.'));
      if (data.op === 'save' || variant) {
        if (!variant && match?.stage > 0)
          throw Error(t('Najprv vráť stav na ponuku.', 'Return to draft first.'));
        saved = {
          ...data.job,
          ...cost(data.job),
          id: (!variant && data.id) || Math.max(0, ...orders.map((j) => j.id)) + 1,
          stage: 0,
          events: variant ? [] : match?.events || [],
        };
      } else {
        if (data.op === 'handover') {
          const checked = data.job.checked;
          if (match.stage !== 2 || checked.length !== match.lines.length || !match.lines.every((_,i) => checked.includes(i)))
            throw Error(t('Skontroluj všetky položky.', 'Check every item.'));
        }
        saved = { ...match, stage: match.stage + (data.op === 'back' ? -1 : 1) };
      }
      if (saved.stage < 0 || saved.stage > 4) throw Error('Stage');
      saved.revision = variant ? 1 : data.revision + 1;
      saved.events = [
        {
          revision: saved.revision,
          event: variant ? 'create' : data.op === 'save' ? (match ? 'edit' : 'create') : events[saved.stage],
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
    if (data.op === 'variant') {
      chosen = data.id;
      pane = 'versions';
      partners.set(identity(data),saved.id);
      partners.set(identity(saved),data.id);
    } else {
      chosen = saved.id;
      checklists.delete(identity(data));
      pane = data.op === 'advance' && pane === 'handover' && saved.stage <= 2 ? 'handover' : 'quote';
    }
    $('#edit').close();
    clearFilters();
    render();
    $('#detail').focus({ preventScroll: true });
    $('#detail').scrollIntoView({ block: 'nearest' });
    notify(
      data.op === 'variant'
        ? t('Uložený variant B · ', 'Saved variant B · ') + ref(saved.id)
        : demo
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
function editor(job, duplicate = false, variant = false) {
  const j = duplicate ? null : job;
  variantOf = variant ? job : null;
  editId = j?.id || 0;
  revision = j?.revision || 0;
  $('#error').textContent = '';
  $('#keep-copy').hidden = true;
  clearErrors();
  $('#modal-title').textContent = variant
    ? t('Nový variant · ', 'New variant · ') + stamp(job)
    : j ? t('Upraviť ponuku', 'Edit quote')
    : t('Nová zákazka', 'New job');
  $('#save').textContent = variant ? t('Uložiť variant','Save variant') : t('Uložiť','Save');
  $('#explain').textContent = variant
    ? t('Vznikne samostatná ponuka s rovnakým odberateľom a dodávateľom. Pôvodná zákazka ostane bez zmien.',
        'Create a separate quote for the same customer and supplier. The original job stays intact.')
    : duplicate
    ? t('Položky a dodávateľ zo zákazky ', 'Items and supplier from ') + ref(job.id) +
      t('. Skontroluj ceny a vyber odberateľa. Zľava a poznámka sa neprenášajú.',
        '. Review rates and choose a customer. Discounts and notes stay with the original.')
    : demo ? t('Použi iba vymyslené údaje.', 'Use fictional details only.')
    : t('Poznámka sa zobrazí aj v cenovej ponuke.', 'The quote also includes the note.');
  const suffix = t(' · variant',' · alternative');
  const title = variant ? Array.from(job.title).slice(0,110 - suffix.length).join('').trimEnd() + suffix
    : j?.title ?? (demo && !duplicate ? t('Polička do predsiene', 'Hall shelf') : '');
  const supplier = demo ? orders[0].supplier : orders[0]?.supplier || '';
  const clientOptions = demo ? [...new Set(samples.map(s => s[1]))].map(s => [s,s]) : null;
  if (demo && duplicate) clientOptions.unshift(['', t('Vyber odberateľa', 'Select customer')]);
  $('#fields').replaceChildren(
    input(t('Názov zákazky', 'Project'), 'title', title, 'text', 110),
    input(t('Odberateľ', 'Customer'), 'client', j?.client ?? clientOptions?.[0][0] ?? '', 'text', 90, clientOptions),
    input(t('Dodávateľ', 'Supplier'), 'supplier', job?.supplier ?? supplier),
    input(t('Plánovaný termín', 'Due date'), 'due', j?.due ?? after(7), 'date', 10)
  );
  if (demo || variant) $('[name=supplier]').readOnly = true;
  if (variant) {
    if (demo) $('[name=client]').disabled = true;
    else $('[name=client]').readOnly = true;
  }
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
  $('#variant-price').hidden = !variantOf;
  $('#variant-price').textContent = variantOf && valid
    ? t('Pôvodne ', 'Original ') + money(variantOf.total) + t('   /   Rozdiel ', '   /   Difference ') + signed(sums.total - variantOf.total)
    : '';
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
  if (validate(job)) send({ op: variantOf ? 'variant' : 'save', id: editId, revision, job });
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
  pane = 'quote';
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
      'Použi iba vzorové údaje. Každý jazyk má vlastnú ukážku v tejto karte. Aplikácia pre Windows vytvára aj PDF.',
      'Use fictional data. Each language has a separate sample in this tab. The Windows app also generates PDFs.'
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
        pane = 'quote';
        partners.clear();
        checklists.clear();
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
$('h1').textContent = t('Kniha zákaziek', 'Job ledger');
const language = new URL(location.href);
language.searchParams.set('lang',t('en','sk'));
$('#language').href = language.href;
$('#language').textContent = t('EN','SK');
$('#language').lang = t('en','sk');
$('#language').setAttribute('aria-label', t('EN · English','SK · Slovenčina'));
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
