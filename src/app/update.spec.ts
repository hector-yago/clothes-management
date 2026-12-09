import { Subject } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { SwUpdate } from '@angular/service-worker';
import { AppUpdate } from './update';

describe('AppUpdate', () => {
  it('avisa cuando hay una versión lista', () => {
    const versionUpdates = new Subject<{ type: string }>();
    TestBed.configureTestingModule({ providers: [{ provide: SwUpdate, useValue: { isEnabled: true, versionUpdates, checkForUpdate: async () => true } }] });
    const u = TestBed.inject(AppUpdate);
    expect(u.ready()).toBe(false);
    versionUpdates.next({ type: 'VERSION_DETECTED' });
    expect(u.ready()).toBe(false);
    versionUpdates.next({ type: 'VERSION_READY' });
    expect(u.ready()).toBe(true);
  });

  it('sin service worker no hace nada', () => {
    TestBed.configureTestingModule({ providers: [{ provide: SwUpdate, useValue: { isEnabled: false } }] });
    expect(TestBed.inject(AppUpdate).ready()).toBe(false);
  });
});
