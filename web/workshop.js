// Decimal input and job arithmetic are in cents or hundredths of a unit.
export function hundredths(raw, low, high) {
  const match = /^(\d+)(?:[,.](\d{1,2}))?$/.exec(String(raw).trim());
  if (!match) return NaN;
  const n = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
  return Number.isSafeInteger(n) && n >= low && n <= high ? n : NaN;
}

export const calc = line => Math.floor((line.qty * line.price + 50) / 100);
export function cost(job) {
  const gross = job.lines.reduce((a, line) => a + calc(line), 0);
  const saving = Math.floor((gross * job.discount + 50) / 100);
  return { gross, saving, total: gross - saving };
}

export const active = job => job.stage === 1 || job.stage === 2;
export const category = u => u === 'h' ? 'hours' : u === 'km' ? 'travel' : 'items';
export const groupName = value => String(value).trim().replace(/\s+/gu, ' ').normalize('NFC');
export const folded = value => groupName(value).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const canPrepare = (job, mode, today, end) => {
  if (mode === 'all') return true;
  if (mode === 'due') return job.stage === 3;
  if (!active(job)) return false;
  if (mode === 'week') return job.due >= today && job.due <= end;
  if (mode === 'late') return job.due < today;
  return true;
};

export function grouped(selected) {
  const lines = new Map();
  for (const job of selected) {
    if (!active(job)) continue;
    for (const line of job.lines) {
      const name = groupName(line.name);
      const key = JSON.stringify([name, line.unit]);
      const row = lines.get(key) ?? {
        name, unit: line.unit, qty: 0, group: category(line.unit), jobs: new Map(),
      };
      row.qty += line.qty;
      row.jobs.set(job.id, job.revision);
      lines.set(key, row);
    }
  }
  return [...lines.values()];
}

export const reference = id => 'Z-' + String(id).padStart(4, '0');
export const contributions = row =>
  [...row.jobs].map(([id, revision]) => reference(id) + ' v' + revision).join(' | ');
export const cleanCell = value =>
  '"' + String(value).replace(/[\r\n]/g, ' ').replace(/^(?=\s*[=+@-])/, "'").replaceAll('"', '""') + '"';

export function preparationCSV(rows) {
  return [
    'group;item;unit;quantity;job_revisions',
    ...rows.map(row => [
      row.group, cleanCell(row.name), row.unit,
      Math.floor(row.qty / 100) + ',' + String(row.qty % 100).padStart(2, '0'),
      cleanCell(contributions(row)),
    ].join(';')),
  ].join('\r\n') + '\r\n';
}

// Reusing a line must be an explicit choice. Keep distinct prices, names
// and units even when the accent-insensitive search would return both.
export function catalogue(orders) {
  const used = new Map();
  for (const job of [...orders].sort((a, b) => b.id - a.id)) {
    for (const line of job.lines) {
      const name = groupName(line.name);
      const key = JSON.stringify([name, line.unit, line.price]);
      if (!used.has(key)) used.set(key, { name, unit: line.unit, price: line.price, qty: 100 });
    }
  }
  return [...used.values()];
}

// Lines have no stable identity across quotes. Reserve exact duplicates before
// pairing edited occurrences, never matching across units, case or accents.
export function compareQuotes(source, alternative) {
  const pools = new Map(), paired = new Map();
  const keyOf = line => JSON.stringify([groupName(line.name), line.unit]);
  alternative.lines.forEach((line, i) => {
    const key = keyOf(line);
    if (!pools.has(key)) pools.set(key, []);
    pools.get(key).push(i);
  });
  const criteria = [
    (a, b) => a.price === b.price && a.qty === b.qty,
    (a, b) => a.price === b.price,
    (a, b) => a.qty === b.qty,
    () => true,
  ];
  for (const match of criteria) {
    source.lines.forEach((line, i) => {
      if (paired.has(i)) return;
      const candidates = pools.get(keyOf(line));
      if (!candidates?.length) return;
      const idx = candidates.findIndex(k => match(line, alternative.lines[k]));
      if (idx !== -1) paired.set(i, candidates.splice(idx, 1)[0]);
    });
  }
  const combined = (a, b) => ({
    a, b,
    kind: !a ? 'added' : !b ? 'removed' : criteria[0](a, b) ? 'same' : 'edited',
    delta: (b ? calc(b) : 0) - (a ? calc(a) : 0),
  });
  const rows = source.lines.map((line, i) => combined(line, alternative.lines[paired.get(i)] ?? null));
  const used = new Set(paired.values());
  alternative.lines.forEach((line, i) => {
    if (!used.has(i)) rows.push(combined(null, line));
  });
  const a = cost(source), b = cost(alternative);
  return {
    rows, a, b,
    gross: b.gross - a.gross,
    saving: b.saving - a.saving,
    total: b.total - a.total,
    changed: rows.filter(row => row.kind !== 'same').length,
  };
}
