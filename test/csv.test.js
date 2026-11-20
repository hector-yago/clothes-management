'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { csvCell, toCsv, validateTable, safeFileName } = require('../electron/csv');

test('celdas: comillas, saltos de línea y fórmulas', () => {
  assert.strictEqual(csvCell('a "b"'), '"a ""b"""');
  assert.strictEqual(csvCell('x\r\ny'), '"x y"');
  assert.strictEqual(csvCell(null), '""');
  assert.strictEqual(csvCell(7), '"7"');
  for (const f of ['=1+1', '+1', '-1', '@x', '\tx']) assert.ok(csvCell(f).startsWith('"\''), f);
});

test('toCsv: BOM, separador ; y CRLF', () => {
  assert.strictEqual(toCsv(['A', 'B'], [[1, 'x']]), '﻿"A";"B"\r\n"1";"x"');
  assert.strictEqual(toCsv(['A'], []), '﻿"A"');
});

test('validateTable acepta tablas simples y rechaza el resto', () => {
  validateTable(['A', 'B'], [[1, 'x'], [null, true]]);
  validateTable(['A'], []);
  const bad = [
    [null, []], [[], []], [['A'], 'x'], [['A', 'B'], [[1]]], [['A'], [[{}]]], [['A'], [[[1]]]],
    [Array(21).fill('a'), []], [['A'], Array(20001).fill(['x'])],
  ];
  for (const [h, r] of bad) assert.throws(() => validateTable(h, r), /Tabla no válida/);
});

test('safeFileName: solo nombres .csv sin rutas', () => {
  assert.strictEqual(safeFileName('estadísticas 2026.csv'), 'estadísticas 2026.csv');
  assert.strictEqual(safeFileName('..\\..\\Windows\\x.csv'), 'x.csv');
  assert.strictEqual(safeFileName('a/b/c.CSV'), 'c.CSV');
  assert.strictEqual(safeFileName('malo.exe'), 'exportacion.csv');
  assert.strictEqual(safeFileName('<>:.csv'), 'exportacion.csv'); // queda solo ".csv": sin nombre
  assert.strictEqual(safeFileName(undefined), 'exportacion.csv');
  assert.strictEqual(safeFileName('x', 'otro.csv'), 'otro.csv');
});
