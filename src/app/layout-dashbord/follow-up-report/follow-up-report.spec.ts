import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { Auth } from '../../core/Servies/auth';
import { Data } from '../../core/Servies/data';
import { FollowUpReport } from './follow-up-report';

describe('follow-up image placement', () => {
  let component: FollowUpReport;
  let api: { get: jasmine.Spy; getFile: jasmine.Spy; post: jasmine.Spy };
  beforeEach(() => {
    api = {
      get: jasmine.createSpy().and.returnValue(of({ data: { id: 'case' } })),
      getFile: jasmine.createSpy().and.returnValue(of(new Blob(['image'], { type: 'image/png' }))),
      post: jasmine.createSpy().and.returnValue(of({ data: { id: 'report' } })),
    };
    TestBed.configureTestingModule({ providers: [
      provideZonelessChangeDetection(), FormBuilder, { provide: Data, useValue: api },
      { provide: Auth, useValue: { currentUser: () => ({ id: 'worker', role: 'LAWYER' }) } },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ caseId: 'case' }) } } },
      { provide: Router, useValue: { url: '/dashboard/v2', navigate: jasmine.createSpy().and.resolveTo(true) } },
    ] });
    component = TestBed.runInInjectionContext(() => new FollowUpReport());
    component.ngOnInit();
  });
  afterEach(() => TestBed.resetTestingModule());

  it('loads actual attachment bytes through the authenticated API', () => {
    component.attachment.set({ id: 'image', url: 'https://drive.google.com/file/view', mimeType: 'image/png', fileName: 'image.png' });
    component.loadImage();
    expect(api.getFile).toHaveBeenCalledWith('attachments/image/image');
    expect(component.imageUrl()).toMatch(/^blob:/);
  });

  it('moves the image using page fractions and keeps it inside the page', () => {
    const page = document.createElement('div');
    spyOn(page, 'getBoundingClientRect').and.returnValue({ width: 500, height: 700 } as DOMRect);
    component.startImagePointer(new PointerEvent('pointerdown', { clientX: 100, clientY: 100, pointerId: 1 }), page);
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 150, clientY: 170, pointerId: 1 }));
    expect(component.placement().attachmentX).toBeCloseTo(.7);
    expect(component.placement().attachmentY).toBeCloseTo(.55);
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 2000, clientY: 2000, pointerId: 1 }));
    expect(component.placement().attachmentX).toBeCloseTo(.72);
    expect(component.placement().attachmentY).toBeCloseTo(.9);
    window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1 }));
    expect(component.form.dirty).toBeTrue();
  });

  it('resizes proportionally and persists the placement with report content', () => {
    const page = document.createElement('div');
    spyOn(page, 'getBoundingClientRect').and.returnValue({ width: 500, height: 700 } as DOMRect);
    component.startImagePointer(new PointerEvent('pointerdown', { clientX: 100, pointerId: 1 }), page, true);
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 150, pointerId: 1 }));
    window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1 }));
    const placement = component.placement();
    expect(placement.attachmentWidth).toBeCloseTo(.38);
    expect(placement.attachmentHeight / placement.attachmentWidth).toBeCloseTo(.1 / .28);
    expect(placement.attachmentX + placement.attachmentWidth).toBeLessThanOrEqual(1);
    component.form.controls.content.setValue('Report details');
    component.save();
    expect(api.post).toHaveBeenCalledWith('follow-up-reports', jasmine.objectContaining(placement));
  });

  it('does not move or resize an image when the report is read only', () => {
    component.editable.set(false);
    const before = component.placement();
    component.imageKey(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    component.startImagePointer(new PointerEvent('pointerdown', { pointerId: 1 }), document.createElement('div'), true);
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 150, pointerId: 1 }));
    expect(component.placement()).toEqual(before);
    expect(component.form.dirty).toBeFalse();
  });
});
