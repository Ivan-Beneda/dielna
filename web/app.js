'use strict';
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
const ref = (i) => 'Z-' + String(i).padStart(4, '0');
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
const calc = (l) => Math.floor((l.qty * l.price + 50) / 100);
const cost = (j) => {
  let gross = j.lines.reduce((a, l) => a + calc(l), 0),
    saving = Math.floor((gross * j.discount + 50) / 100);
  return { gross, saving, total: gross - saving };
};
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
  if (!res.ok) throw Error(json.error || t('Zápis zlyhal.', 'Could not save.'));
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
function visible() {
  const q = $('#search').value.toLocaleLowerCase().trim(),
    s = Number($('#stage').value);
  return orders.filter(
    (j) =>
      (s < 0 || j.stage === s) &&
      [j.title, j.client, ref(j.id)].join(' ').toLocaleLowerCase().includes(q)
  );
}
function summary(job) {
  const rows = field('table'),
    head = rows.createTHead().insertRow();
  for (let name of t(['Položka', 'Množ.', 'Cena/MJ', 'Spolu'], ['Item', 'Qty', 'Rate', 'Total']))
    head.append(field('th', name));
  const body = rows.createTBody();
  for (let l of job.lines) {
    const r = body.insertRow();
    for (let x of [l.name, fmt(l.qty) + ' ' + unit(l.unit), money(l.price), money(calc(l))])
      r.insertCell().textContent = x;
  }
  const sum = field('div', undefined, 'sum');
  if (job.discount)
    sum.append(field('p', t('Zľava ', 'Discount ') + job.discount + ' %    −' + money(job.saving)));
  sum.append(t('Cena spolu', 'Total'), field('strong', money(job.total)));
  return [rows, sum];
}
function render() {
  let list = visible();
  if (!list.some((j) => j.id === chosen)) chosen = list[0]?.id || 0;
  const job = list.find((j) => j.id === chosen);
  const inProgress = orders.filter((j) => j.stage === 1 || j.stage === 2),
    waiting = orders.filter((j) => j.stage === 3);
  $('#subtitle').textContent =
    t('Otvorené zákazky ', 'Active jobs ') +
    inProgress.length +
    '   ·   ' +
    t('Na úhradu ', 'Due ') +
    money(waiting.reduce((a, j) => a + j.total, 0));
  const nav = $('#list');
  nav.replaceChildren();
  for (const j of list) {
    const b = action('', () => {
      chosen = j.id;
      render();
      $('#list button[aria-current=true]')?.focus({ preventScroll: true });
    });
    b.setAttribute('aria-current', String(j.id === chosen));
    const top = field('span', ref(j.id)),
      bottom = field('span', j.client);
    top.append(field('span', stages[j.stage]));
    bottom.append(field('strong', money(j.total)));
    b.append(top, field('b', j.title), bottom);
    nav.append(b);
  }
  const detail = $('#detail');
  detail.replaceChildren();
  if (!job) {
    detail.append(
      field(
        'h2',
        orders.length ? t('Bez výsledkov', 'No matches') : t('Prvá zákazka', 'First job')
      ),
      field(
        'p',
        orders.length
          ? t('Skús iný názov alebo stav.', 'Try another search or status.')
          : t('Pridaj zákazku a vytvor cenovú ponuku.', 'Add a job to prepare a quote.')
      )
    );
    return;
  }
  const bar = field('div', undefined, 'bar');
  bar.append(
    field('div', ref(job.id) + '   /   ' + t('Verzia ', 'Revision ') + job.revision, 'ref'),
    field('span', t('Termín ', 'Due ') + date(job.due), 'small')
  );
  detail.append(bar, field('h2', job.title), field('p', job.client + '   ·   ' + job.supplier));
  const trail = field('ol', undefined, 'steps');
  stages.forEach((s, i) => {
    let li = field('li', s, i < job.stage ? 'past' : i === job.stage ? 'present' : '');
    if (i === job.stage) li.setAttribute('aria-current', 'step');
    trail.append(li);
  });
  const actions = field('div', undefined, 'actions');
  if (job.stage > 0)
    actions.append(action(t('Krok späť', 'Go back'), () => confirmStage(job, 'back')));
  else actions.append(action(t('Upraviť', 'Edit'), () => editor(job)));
  actions.append(
    action(demo ? t('Tlačiť', 'Print') : t('Ponuka PDF', 'Quote PDF'), () => paper(job))
  );
  if (job.stage < 4) {
    const x = action(advance[job.stage], () => confirmStage(job, 'advance'), 'hot');
    x.id = 'next';
    actions.append(x);
  }
  const log = field('details');
  log.append(
    field('summary', t('Poznámka a priebeh', 'Note and history') + ' (' + job.events.length + ')')
  );
  if (job.note) log.append(field('p', job.note));
  for (const e of job.events) {
    const title =
      e.event === 'create'
        ? t('Vytvorená ponuka', 'Quote created')
        : e.event === 'edit'
          ? t('Úprava', 'Edit')
          : stages[events.indexOf(e.event)];
    log.append(
      field(
        'p',
        '#' +
          e.revision +
          '  ·  ' +
          title +
          '  ·  ' +
          money(e.cents) +
          (e.time ? '   /   ' + new Date(e.time).toLocaleString(locale) : '')
      )
    );
  }
  detail.append(trail, ...summary(job), actions, log);
}
function paper(job) {
  if (!demo) {
    location.href = '/api/jobs/' + job.id + '/quote.pdf';
    return;
  }
  $('#paper')?.remove();
  const sheet = field('article');
  sheet.id = 'paper';
  sheet.append(
    field('b', t('UKÁŽKOVÁ PONUKA', 'SAMPLE QUOTE') + '   /   ' + ref(job.id)),
    field('h1', job.title),
    field('p', job.supplier + '   →   ' + job.client),
    field('p', t('Termín ', 'Due ') + date(job.due)),
    ...summary(job),
    field('p', job.note)
  );
  document.body.append(sheet);
  window.print();
}
async function send(data) {
  if (busy) return;
  busy = true;
  try {
    let saved;
    if (!demo) {
      saved = await request('/api/jobs', data);
      orders = await request('/api/jobs');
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
    $('#search').value = '';
    $('#stage').value = '-1';
    render();
    notify(
      demo
        ? t('Uložené v tejto ukážke.', 'Saved in this demo.')
        : t('Uložené v počítači.', 'Saved on this computer.')
    );
  } catch (ex) {
    if ($('#edit').open) $('#error').textContent = ex.message;
    else notify(ex.message);
  } finally {
    busy = false;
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
  d.showModal();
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

function input(title, id, value, kind = 'text', limit = 90, options = null) {
  let label = field('label');
  label.append(field('span', title));
  let el = field(options ? 'select' : 'input');
  el.name = id;
  if (options) for (const [v, k] of options) option(el, k, v);
  else {
    el.type = kind;
    if (kind === 'number') {
      el.max = limit;
      el.step = '0.01';
      el.min = id === 'qty' ? '0.01' : '0';
    } else el.maxLength = limit;
  }
  el.value = String(value);
  el.required = true;
  label.append(el);
  return label;
}
function line(item = { name: '', price: 0, qty: 100, unit: 'ks' }) {
  const r = field('div', undefined, 'item');
  const remove = action('×', () => {
    if ($$('.item').length > 1) {
      r.remove();
      recalc();
    }
  });
  remove.setAttribute('aria-label', t('Odobrať položku', 'Remove item'));
  r.append(
    input(t('Popis', 'Description'), 'name', item.name, 'text', 110),
    input(t('Množ.', 'Qty'), 'qty', item.qty / 100, 'number', 10000),
    input(
      t('MJ', 'Unit'),
      'unit',
      item.unit,
      'text',
      9,
      units.map((u) => [u, unit(u)])
    ),
    input(t('Cena v €', 'Rate €'), 'price', (item.price / 100).toFixed(2), 'number', 100000),
    remove
  );
  $('#rows').append(r);
  recalc();
}
function editor(j) {
  editId = j?.id || 0;
  revision = j?.revision || 0;
  $('#error').textContent = '';
  $('#modal-title').textContent = j
    ? t('Upraviť ponuku', 'Edit quote')
    : t('Nová zákazka', 'New job');
  const title = demo ? t('Polička do predsiene', 'Hall shelf') : '';
  const supplier = demo ? orders[0].supplier : orders[0]?.supplier || '';
  const clientOptions = demo ? samples.map((s) => [s[1], s[1]]) : null;
  $('#fields').replaceChildren(
    input(t('Názov zákazky', 'Project'), 'title', j?.title ?? title, 'text', 110),
    input(
      t('Odberateľ', 'Customer'),
      'client',
      j?.client ?? clientOptions?.[0][0] ?? '',
      'text',
      90,
      clientOptions
    ),
    input(t('Dodávateľ', 'Supplier'), 'supplier', j?.supplier ?? supplier),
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
  for (let l of j?.lines ?? initial) line(l);
  $('#edit').showModal();
}
function collect() {
  const job = {};
  for (let el of $$('#fields input,#fields select')) job[el.name] = el.value.trim();
  job.lines = $$('.item').map((r) => {
    const result = {};
    for (const el of r.querySelectorAll('input,select')) {
      result[el.name] = el.type === 'number' ? Math.round(el.valueAsNumber * 100) : el.value.trim();
    }
    return result;
  });
  job.discount = $('#discount').valueAsNumber;
  job.note = $('#note textarea').value.trim();
  return job;
}
function recalc() {
  const sums = cost(collect());
  $('#total').textContent = Number.isFinite(sums.total) ? money(sums.total) : '–';
  $('#add').disabled = $$('.item').length >= 60;
  for (let b of $$('.item button')) b.disabled = $$('.item').length === 1;
}
function csv() {
  if (!demo) {
    location.href = '/api/export.csv';
    return;
  }
  const clean = (v) =>
    '"' +
    String(v)
      .replace(/^\s*([=+@-])/, "'$1")
      .replaceAll('"', '""')
      .replace(/[\r\n]/g, ' ') +
    '"';
  const content = [
    'id;job;client;due;stage;euro_cents',
    ...orders.map((j) =>
      [j.id, clean(j.title), clean(j.client), j.due, events[j.stage], j.total].join(';')
    ),
  ].join('\r\n');
  const link = field('a');
  link.download = 'dielna-demo.csv';
  link.href = URL.createObjectURL(
    new Blob(['\ufeff', content], { type: 'text/csv;charset=utf-8' })
  );
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
}
$('#job').onsubmit = (e) => {
  e.preventDefault();
  const job = collect();
  if (!job.title || !job.client || !job.supplier || job.lines.some((l) => !l.name)) {
    $('#error').textContent = t('Doplň chýbajúce texty.', 'Check all text fields.');
    return;
  }
  send({ op: 'save', id: editId, revision, job });
};
$('#job').oninput = recalc;
$('#add').onclick = () => {
  line();
  $('.item:last-child input')?.focus();
};
$('#new').onclick = () => editor();
$('#close').onclick = () => $('#edit').close();
$('#search').oninput = render;
$('#stage').onchange = render;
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
$('#export').textContent = '↓ CSV';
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
        $('#search').value = '';
        $('#stage').value = -1;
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
$('#note span').textContent = t('Poznámka k ponuke', 'Quote note');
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
