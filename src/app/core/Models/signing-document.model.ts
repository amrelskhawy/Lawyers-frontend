/** How a document went out to the client (backend SigningDocumentChannel). */
export type SigningChannel = 'WHATSAPP' | 'EMAIL' | 'DOWNLOAD';

/** A document sent to a client for signature (GET /signing-documents). */
export interface ISigningDocument {
  id: string;
  originalName: string;
  originalMime: string;
  originalSize: number;
  signedName: string | null;
  signedMime: string | null;
  signedSize: number | null;
  signedAt: string | null;
  sentVia: SigningChannel | null;
  sentAt: string | null;
  createdAt: string;
  /** Null until a client is chosen; only sending needs one. */
  customer: { id: string; fullName: string; phone: string | null; email: string | null } | null;
  sentBy: { id: string; name: string };
}

/** List meta counts for the all / pending / signed tabs. */
export interface SigningCounts {
  all: number;
  pending: number;
  signed: number;
}

export const SIGNING_CHANNELS: { value: SigningChannel; label: string; icon: 'whatsapp' | 'mail-01' | 'download-03' }[] = [
  { value: 'WHATSAPP', label: 'واتساب', icon: 'whatsapp' },
  { value: 'EMAIL', label: 'البريد الإلكتروني', icon: 'mail-01' },
  { value: 'DOWNLOAD', label: 'تنزيل PDF', icon: 'download-03' },
];

export const SIGNING_FILE_KINDS = [
  { value: 'pdf', label: 'PDF' },
  { value: 'image', label: 'صورة' },
  { value: 'word', label: 'Word' },
];

/** File types the client can sign; matches the backend's allow-list. */
export const SIGNING_ACCEPT = '.pdf,.png,.jpg,.jpeg,.doc,.docx';

export function signingStatus(doc: Pick<ISigningDocument, 'signedAt'>): { label: string; tone: 'signed' | 'pending' } {
  return doc.signedAt ? { label: 'موقّع', tone: 'signed' } : { label: 'بانتظار التوقيع', tone: 'pending' };
}

/** "PDF", "PNG", "DOCX" — the file's extension, for captions. */
export function fileTypeLabel(name: string): string {
  return name.split('.').pop()?.toUpperCase() ?? '';
}

/** "240 KB" / "1.2 MB". */
export function fileSizeLabel(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
