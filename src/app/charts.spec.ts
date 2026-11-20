import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Bucket } from './stats-utils';
import { BarList, Columns } from './charts';

@Component({
  imports: [BarList, Columns],
  template: `
    <app-bar-list [items]="bars" [total]="10" title="Por tipo" />
    <app-columns [items]="cols" title="Por año" />
  `,
})
class Host {
  bars: Bucket[] = [
    { key: 1, label: 'Camiseta', count: 6 },
    { key: 2, label: 'Azul', count: 3, swatch: '#2f6fdd' },
    { key: 3, label: 'Malo', count: 1, note: 'no utilizable' },
  ];
  cols: Bucket[] = [
    { key: 2024, label: '2024', count: 4 },
    { key: 2025, label: '2025', count: 0 },
    { key: 2026, label: '2026', count: 2 },
  ];
}

describe('charts', () => {
  async function render() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('barras: una fila accesible por categoría, con valor y proporción', async () => {
    const { el } = await render();
    const rows = [...el.querySelectorAll('app-bar-list li')];
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual([
      'Camiseta: 6 prendas (60 %)', 'Azul: 3 prendas (30 %)', 'Malo (no utilizable): 1 prendas (10 %)',
    ]);
    const widths = rows.map((r) => (r.querySelector('.bar') as HTMLElement).style.width);
    expect(widths[0]).toBe('80%'); // la mayor ocupa el 80 % de la pista (el resto es para el valor)
    expect(parseFloat(widths[1])).toBeCloseTo(40);
    expect(el.querySelector('app-bar-list .sw')).toBeTruthy(); // muestra el color real como identificador
    expect(rows.every((r) => r.getAttribute('tabindex') === '0')).toBe(true);
  });

  it('barras: el tooltip aparece al pasar el puntero y al enfocar, y se oculta', async () => {
    const { fixture, el } = await render();
    const li = el.querySelector('app-bar-list li') as HTMLElement;
    li.dispatchEvent(new MouseEvent('pointermove', { clientX: 100, clientY: 200, bubbles: true }));
    fixture.detectChanges();
    const tip = el.querySelector('app-bar-list .tip') as HTMLElement;
    expect(tip.textContent).toContain('6');
    expect(tip.textContent).toContain('Camiseta · 60 %');
    expect(tip.style.left).toBe('114px');
    li.dispatchEvent(new MouseEvent('pointerleave'));
    fixture.detectChanges();
    expect(el.querySelector('app-bar-list .tip')).toBeNull();
    li.dispatchEvent(new FocusEvent('focus'));
    fixture.detectChanges();
    expect(el.querySelector('app-bar-list .tip')).toBeTruthy();
    li.dispatchEvent(new FocusEvent('blur'));
    fixture.detectChanges();
    expect(el.querySelector('app-bar-list .tip')).toBeNull();
  });

  it('columnas: valor sobre la columna salvo en las vacías; altura proporcional y tope de grosor', async () => {
    const { el } = await render();
    const slots = [...el.querySelectorAll('app-columns .slot')];
    expect(slots).toHaveLength(3);
    expect(slots.map((s) => s.querySelector('.v')?.textContent)).toEqual(['4', undefined, '2']);
    const h = slots.map((s) => parseFloat((s.querySelector('.col') as HTMLElement).style.height));
    expect(h[0]).toBe(140);
    expect(h[1]).toBe(0);
    expect(h[2]).toBe(70);
    expect([...el.querySelectorAll('app-columns .xs span')].map((s) => s.textContent)).toEqual(['2024', '2025', '2026']);
  });

  it('columnas: el tooltip da año, valor y porcentaje', async () => {
    const { fixture, el } = await render();
    (el.querySelector('app-columns .slot') as HTMLElement).dispatchEvent(new MouseEvent('pointermove', { clientX: 10, clientY: 100, bubbles: true }));
    fixture.detectChanges();
    expect(el.querySelector('app-columns .tip')?.textContent).toContain('2024 · 67 %');
  });
});
