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
  loadingData = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  selectedItems: T[] = [];

  @Input() bodyTable: any[] = [];
  @Input() selectable = false;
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

  formatCell(key: string, value: any): string {
    let ArraDate = ['createdAt', 'updatedAt'];
    let timeFields = ['startTime', 'endTime'];
    if (ArraDate.includes(key)) {
      // Date + time so every record shows exactly when it was added/changed.
      return this.datePipe.transform(value, 'yyyy/MM/dd h:mm a') || '';
    }
    if (timeFields.includes(key)) {
    }
    return value;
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
