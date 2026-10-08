/**
 * Hands a link to the OS share sheet (WhatsApp, mail, …) where the browser
 * supports it, otherwise copies it to the clipboard.
 * Resolves to what happened so the caller can confirm a copy to the user.
 */
export async function shareLink(url: string, title?: string): Promise<'shared' | 'copied' | 'cancelled'> {
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return 'shared';
    } catch (err) {
      // The user closing the sheet is not a failure; anything else falls back to copy.
      if ((err as DOMException)?.name === 'AbortError') return 'cancelled';
    }
  }
  await navigator.clipboard.writeText(url);
  return 'copied';
}
