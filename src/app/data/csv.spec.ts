import { csvCell, safeFileName, shoppingCsv, toCsv, validateTable } from './csv';

describe('csv', () => {
  it('celdas: comillas, saltos de línea y fórmulas', () => {
    expect(csvCell('a')).toBe('"a"');
    expect(csvCell('dice "hola"')).toBe('"dice ""hola"""');
    expect(csvCell('a\nb\r\nc')).toBe('"a b c"');
    for (const f of ['=1+1', '+1', '-1', '@x', '\tx']) expect(csvCell(f)).toBe(`"'${f}"`);
    expect(csvCell(null)).toBe('""');
    expect(csvCell(5)).toBe('"5"');
  });

  it('toCsv: BOM, separador ; y CRLF', () => {
    expect(toCsv(['A', 'B'], [[1, 'x']])).toBe('\uFEFF"A";"B"\r\n"1";"x"');
  });

  it('validateTable acepta tablas simples y rechaza el resto', () => {
    expect(() => validateTable(['a'], [['x'], [1], [null], [true]])).not.toThrow();
    for (const [h, r] of [[[], []], [['a'], [['x', 'y']]], [['a'], [[{}]]], ['a', []], [['a'], 'x'], [Array(21).fill('a'), []], [['a'], Array(20001).fill(['x'])]] as [unknown, unknown][]) {
      expect(() => validateTable(h, r)).toThrow('Tabla no válida');
    }
  });

  it('safeFileName: solo nombres .csv sin rutas', () => {
    expect(safeFileName('estadísticas 2026.csv')).toBe('estadísticas 2026.csv');
    expect(safeFileName('..\\..\\x.csv')).toBe('x.csv');
    expect(safeFileName('a/b/c.CSV')).toBe('c.CSV');
    expect(safeFileName('x.txt')).toBe('exportacion.csv');
    expect(safeFileName(null)).toBe('exportacion.csv');
    expect(safeFileName('a<b>.csv')).toBe('ab.csv');
  });

  it('lista de compra: solo lo que falta, escapado y a prueba de fórmulas', () => {
    const csv = shoppingCsv([
      { typeName: 'Camiseta', subtypeName: null, desiredQty: 5, have: 3, missing: 2 },
      { typeName: 'Vaquero', subtypeName: 'Recto', desiredQty: 1, have: 1, missing: 0 },
      { typeName: '=SUMA(1;1)', subtypeName: 'dice "hola"\nlinea', desiredQty: 2, have: 0, missing: 2 },
    ]);
    expect(csv.startsWith('\uFEFF"Tipo";"Subtipo";"Objetivo";"Tengo";"Faltan"\r\n')).toBe(true);
    const lines = csv.split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe('"Camiseta";"";"5";"3";"2"');
    expect(lines[2]).toBe(`"'=SUMA(1;1)";"dice ""hola"" linea";"2";"0";"2"`);
  });
});
