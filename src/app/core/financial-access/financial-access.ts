import { Injectable, signal } from '@angular/core';

const FINANCIALS_PASSCODE = '334455';

/** Keeps the existing extra finance check usable in browsers without native prompts. */
@Injectable({ providedIn: 'root' })
export class FinancialAccess {
  readonly visible = signal(false);
  readonly incorrect = signal(false);
  private resolve?: (allowed: boolean) => void;
  private pending?: Promise<boolean>;

  request(): Promise<boolean> {
    if (this.pending) return this.pending;
    this.incorrect.set(false);
    this.visible.set(true);
    this.pending = new Promise(resolve => this.resolve = resolve);
    return this.pending;
  }

  verify(code: string) {
    if (code !== FINANCIALS_PASSCODE) { this.incorrect.set(true); return; }
    this.finish(true);
  }

  cancel() { this.finish(false); }

  private finish(allowed: boolean) {
    const resolve = this.resolve;
    this.resolve = undefined;
    this.pending = undefined;
    this.visible.set(false);
    this.incorrect.set(false);
    resolve?.(allowed);
  }
}
