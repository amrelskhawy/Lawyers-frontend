import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import {
  Activity02Icon, Appointment01Icon, ArrowDown01Icon, BubbleChatIcon, Calendar01Icon, CalendarAdd01Icon,
  CalendarRemove01Icon, CheckListIcon, Download03Icon, File01Icon, FileAddIcon, Folder01Icon, GridIcon,
  Logout01Icon, Megaphone01Icon, NewsIcon, Notification01Icon, Notification02Icon, Search01Icon, Settings03Icon,
  SignatureIcon, Sun01Icon, TaskAdd01Icon, Tick01Icon, UserAdd01Icon, UserGroupIcon, UserSettings01Icon, Wallet01Icon,
  Add01Icon, ArrowLeft01Icon, ArrowRight01Icon, Cancel01Icon, Delete02Icon, Edit02Icon, MessageMultiple01Icon,
  MoreVerticalIcon, WhatsappIcon, CourtLawIcon, LocationCheck01Icon, Agreement03Icon, Money01Icon, Money02Icon,
  FolderDetailsIcon, User02Icon, Briefcase01Icon, Clock01Icon, PencilEdit02Icon, PrinterIcon, Pdf01Icon, UserRemove01Icon, Upload01Icon,
  Mail01Icon, ViewIcon, Share08Icon, FilterHorizontalIcon,
} from '@hugeicons/core-free-icons';

type IconSvgObject = typeof Search01Icon;

/** Hugeicons (stroke-rounded) used by the dashboard design, keyed by their Figma names. */
const ICONS: Record<string, IconSvgObject> = {
  'activity-02': Activity02Icon, 'appointment-01': Appointment01Icon, 'arrow-down-01': ArrowDown01Icon,
  'bubble-chat': BubbleChatIcon, 'calendar-01': Calendar01Icon, 'calendar-add-01': CalendarAdd01Icon,
  'calendar-remove-01': CalendarRemove01Icon, 'check-list': CheckListIcon, 'download-03': Download03Icon,
  'file-01': File01Icon, 'file-add': FileAddIcon, 'folder-01': Folder01Icon, grid: GridIcon, 'logout-01': Logout01Icon,
  'megaphone-01': Megaphone01Icon, news: NewsIcon, 'notification-01': Notification01Icon,
  'notification-02': Notification02Icon, 'search-01': Search01Icon, 'settings-03': Settings03Icon,
  signature: SignatureIcon, 'sun-01': Sun01Icon, 'task-add-01': TaskAdd01Icon, 'tick-01': Tick01Icon,
  'filter-horizontal': FilterHorizontalIcon,
  'user-add-01': UserAdd01Icon, 'user-group': UserGroupIcon, 'user-settings-01': UserSettings01Icon,
  'wallet-01': Wallet01Icon, 'add-01': Add01Icon, 'arrow-left-01': ArrowLeft01Icon, 'arrow-right-01': ArrowRight01Icon,
  'cancel-01': Cancel01Icon, 'delete-02': Delete02Icon, edit: Edit02Icon, eye: ViewIcon, 'share-08': Share08Icon,
  'message-multiple-01': MessageMultiple01Icon, 'more-vertical': MoreVerticalIcon, whatsapp: WhatsappIcon, 'mail-01': Mail01Icon,
  'court-law': CourtLawIcon, 'location-check-01': LocationCheck01Icon, 'agreement-03': Agreement03Icon,
  'money-01': Money01Icon, 'money-02': Money02Icon, 'folder-details': FolderDetailsIcon, 'user-02': User02Icon,
  'briefcase-01': Briefcase01Icon, 'clock-01': Clock01Icon, 'pencil-edit-02': PencilEdit02Icon,
  printer: PrinterIcon, 'pdf-01': Pdf01Icon, 'user-remove-01': UserRemove01Icon, 'upload-01': Upload01Icon,
};

const attr = (key: string) => key.replace(/[A-Z]/g, c => '-' + c.toLowerCase());

@Component({
  selector: 'app-dash-icon',
  standalone: true,
  template: '',
  host: { 'aria-hidden': 'true', '[innerHTML]': 'svg()', '[style.width.px]': 'size()', '[style.height.px]': 'size()' },
  styles: ':host { display: inline-flex; flex-shrink: 0; } :host ::ng-deep svg { width: 100%; height: 100%; display: block; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashIcon {
  readonly name = input.required<string>();
  readonly size = input(16);
  private readonly sanitizer = inject(DomSanitizer);

  readonly svg = computed(() => {
    const node = ICONS[this.name()] as unknown as [string, Record<string, string>][] | undefined;
    if (!node) return '';
    const body = node.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== 'key')
      .map(([k, v]) => `${attr(k)}="${v}"`).join(' ')}/>`).join('');
    // Static markup built only from the bundled icon set above — never from user input.
    return this.sanitizer.bypassSecurityTrustHtml(`<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">${body}</svg>`);
  });
}
