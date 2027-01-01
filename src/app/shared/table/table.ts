import { formatHijri } from '../../core/utils/hijri-format';
import { DatePipe } from '@angular/common';
import { Component, ContentChild, EventEmitter, Input, Output, signal, TemplateRef } from '@angular/core';

@Component({
  selector: 'app-table',
  standalone: false,
  templateUrl: './table.html',
  styleUrl: './table.scss',
})
export class Table<T extends object> {
  constructor(private datePipe: DatePipe) {}
  tableData: T[] = [];
  exsistData = signal<string>('');
  @Input() skeletonRows = 10;
  get loadingData() { return Array.from({ length: this.skeletonRows }, (_, i) => i); }
  selectedItems: T[] = [];

  @Input() bodyTable: any[] = [];
  @Input() selectable = false;
  @Input() mobileTemplate: TemplateRef<any> | null = null;
  @Input() externalSort = false;
  @Output() sortChange = new EventEmitter<{ field: string; order: number }>();
  sort(event: { field?: string; order?: number }) {
    if (event.field && event.order) this.sortChange.emit({ field: event.field, order: event.order });
  }
  // Optional per-column custom cell renderers, keyed by column `value`.
  // Columns without an entry fall back to plain-text `formatCell`.
  @Input() columnTemplates: { [columnValue: string]: TemplateRef<any> } = {};
  @Output() selectionChange = new EventEmitter<T[]>();

  @Input()
  set data(value: T[]) {
    this.tableData = value ?? [];
    this.selectedItems = [];
    this.selectionChange.emit([]);
  }

  @Input()
  set no_data(value: string) {
    this.exsistData.set(value);
  }

  onSelectionChange() {
    this.selectionChange.emit(this.selectedItems);
  }

  mobileSelected(row: T) { return this.selectedItems.includes(row); }
  selectMobile(row: T, selected: boolean) {
    this.selectedItems = selected ? [...new Set([...this.selectedItems, row])] : this.selectedItems.filter(item => item !== row);
    this.onSelectionChange();
  }
  selectAllMobile(selected: boolean) {
    this.selectedItems = selected ? [...this.tableData] : [];
    this.onSelectionChange();
  }

  formatCell(columnKey: string, cellValue: any): string | number | null | undefined {
    if (columnKey === 'createdAt' || columnKey === 'updatedAt') {
      return cellValue ? `${formatHijri(cellValue)} ${this.datePipe.transform(cellValue, 'h:mm a')}` : '';
    }
    return cellValue;
  }

  @ContentChild(TemplateRef) actionsTpl!: TemplateRef<any>;

  getCellClass(col: any, row: any): string {
  const value = row[col.value];
  if (col.value === 'role') {
    switch (value) {
      case 'ADMIN': return 'admin-badge';
      case 'MODERATOR': return 'moderator-badge ';
      default: return '';
    }
  }
  return '';
}
}
