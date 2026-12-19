import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { PopoverModule } from 'primeng/popover';

@Component({
  standalone: true,
  imports: [PopoverModule],
  template: `<div class="table-clip"><table><tbody>
    <tr><td><button class="menu-trigger" (click)="menu.toggle($event)">More</button>
      <p-popover #menu appendTo="body" styleClass="row-action-popover" showTransitionOptions="0ms" hideTransitionOptions="0ms">
        <div class="test-row-menu" role="menu"><button role="menuitem" (click)="selected = true; menu.hide()">Open case</button></div>
      </p-popover>
    </td></tr><tr><td>Next table row</td></tr>
  </tbody></table></div>`,
  styles: [`:host { position: fixed; top: 40px; left: 40px; width: 200px; }
    .table-clip { height: 44px; overflow: hidden; }
    table { width: 200px; border-collapse: collapse; }
    td { height: 42px; position: relative; z-index: 1; overflow: hidden; }
    .test-row-menu { width: 160px; background: white; border: 1px solid #dde0e5; }
    .test-row-menu button { display: block; width: 100%; height: 44px; }`],
})
class RowMenuFixture {
  selected = false;
}

describe('table row action overlay', () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [RowMenuFixture],
    providers: [provideZonelessChangeDetection(), provideNoopAnimations()],
  }));

  it('escapes clipped table rows and keeps the menu action clickable', async () => {
    const fixture = TestBed.createComponent(RowMenuFixture);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.menu-trigger').click();
    await fixture.whenStable();
    await fixture.whenRenderingDone();

    const overlay = document.body.querySelector<HTMLElement>('.row-action-popover')!;
    const action = overlay.querySelector<HTMLButtonElement>('[role="menuitem"]')!;
    const actionBox = action.getBoundingClientRect();
    const clipBox = fixture.nativeElement.querySelector('.table-clip').getBoundingClientRect();
    expect(overlay.parentElement).toBe(document.body);
    expect(actionBox.bottom).toBeGreaterThan(clipBox.bottom);
    expect(document.elementFromPoint(actionBox.x + actionBox.width / 2, actionBox.y + actionBox.height / 2)).toBe(action);

    action.click();
    expect(fixture.componentInstance.selected).toBeTrue();
    fixture.destroy();
  });
});
