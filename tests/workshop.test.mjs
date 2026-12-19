import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hundredths, cost, calc, grouped, preparationCSV, catalogue, folded, canPrepare,
} from '../web/workshop.js';

const item = { name: 'Lišta', unit: 'm', qty: 125, price: 600 };
const order = (id, lines, stage = 1) => ({ id, lines, revision: 3, stage, due: '2026-12-20' });

test('Decimal comma and period are exact, with no silent price rounding', () => {
  for (const [value, expected] of [[' 0,01 ', 1], ['12,5', 1250], ['2.49', 249], ['1',100], ['10000',1_000_000]])
    assert.equal(hundredths(value,1,1_000_000),expected);
  for (const value of ['0','',',','1.2.3','2e5','21,985','10 000','-1','∞','10000,01'])
    assert.ok(Number.isNaN(hundredths(value,1,1_000_000)));
  assert.equal(hundredths('0',0,10_000_000),0);
  assert.equal(hundredths('100000,00',0,10_000_000),10_000_000);
  assert.equal(calc({ qty: 1, price: 50 }), 1);
  assert.deepEqual(cost({ lines: [{ qty: 150, price: 199 }], discount: 7 }), { gross: 299, saving: 21, total: 278 });
});

test('Preparation combines exact NFC names and units for approved work, keeping each revision once', () => {
  const a = order(1, [item, { ...item, name: 'Lis\u030cta', qty:25 }, { ...item, unit:'ks' }]);
  const b = order(2, [{ ...item, name:' Lišta ',price:500 }, { ...item, unit:'h' }, { ...item, unit:'km' }], 2);
  const rows = grouped([a,b,order(3,[item],3),order(4,[item],0)]);
  assert.equal(rows.length, 4);
  assert.equal(rows[0].qty, 275);
  assert.equal(rows[0].jobs.size, 2);
  assert.deepEqual(rows.map(row => row.group), ['items','items','hours','travel']);
  const csv = preparationCSV(rows);
  assert.match(csv,/2,75;"Z-0001 v3 \| Z-0002 v3"/);
  assert.equal(item.qty,125);
});

test('CSV prefixes stay text. The reusable item picker keeps multiple rates separate', () => {
  const stock = order(2, [item,{ ...item, name:' =1+3', price:500 }]);
  const csv = preparationCSV(grouped([stock]));
  assert.ok(csv.includes('"\'=1+3"'));
  const options = catalogue([stock,order(7,[item,{...item, price:490}])]);
  assert.equal(options.length,3);
  assert.ok(options.every(x=>x.qty===100));
  assert.equal(folded(' LIŠTA  23 '), 'lista 23');
});

test('Due filters count pending work through the seventh day, without classifying payment as a late delivery', () => {
  const view = (due,stage,mode) => canPrepare({due,stage},mode,'2026-12-18','2026-12-24');
  assert.equal(view('2026-12-17',1,'late'),true);
  assert.equal(view('2026-12-17',3,'late'),false);
  assert.equal(view('2026-12-18',1,'week'),true);
  assert.equal(view('2026-12-24',2,'week'),true);
  assert.equal(view('2026-12-25',2,'week'),false);
  assert.equal(view('2026-12-18',3,'due'),true);
});
