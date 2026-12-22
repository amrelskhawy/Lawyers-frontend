import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';
import { Data } from '../../../core/Servies/data';
import { ISigningDocument } from '../../../core/Models/signing-document.model';
import { SigningDocumentEditor } from './signing-document-editor';

describe('SigningDocumentEditor output', () => {
  let editor: SigningDocumentEditor;
  let data: { getFile: jasmine.Spy; post: jasmine.Spy };
  const doc = { id: 'd1', customer: null, originalName: 'original.pdf', originalMime: 'application/pdf', signedName: 'signed.pdf', signedMime: 'application/pdf' } as ISigningDocument;

  beforeEach(() => {
    data = { getFile: jasmine.createSpy().and.returnValue(of(new Blob())), post: jasmine.createSpy().and.returnValue(of({ data: doc })) };
    TestBed.configureTestingModule({ providers: [
      { provide: Data, useValue: data },
      { provide: ActivatedRoute, useValue: {} },
      { provide: Router, useValue: {} },
    ] });
    editor = TestBed.runInInjectionContext(() => new SigningDocumentEditor());
    editor.doc.set(doc);
  });

  it('allows downloading without a client while delivery requires one', async () => {
    expect(editor.canSend()).toBeFalse();
    editor.channel.set('DOWNLOAD');
    expect(editor.canSend()).toBeTrue();
    const download = spyOn(editor, 'download').and.resolveTo();
    await editor.send();
    expect(download).toHaveBeenCalledWith('signed');
    expect(data.post).toHaveBeenCalledWith('signing-documents/d1/send', { channel: 'download', fileName: '' });
    editor.channel.set('EMAIL');
    expect(editor.canSend()).toBeFalse();
  });

  it('downloads the signed version from the preview toolbar', async () => {
    const download = spyOn(editor, 'download').and.resolveTo();
    await editor.downloadCurrent();
    expect(download).toHaveBeenCalledWith('signed');
  });

  it('loads the saved signed copy for preview when the record is reopened', () => {
    const internal = editor as any;
    const preview = spyOn(internal, 'preview');
    internal.previewStored(doc);
    expect(data.getFile).toHaveBeenCalledWith('signing-documents/d1/file?version=signed');
    expect(preview).toHaveBeenCalledWith(jasmine.any(Blob), 'application/pdf');
  });
});
