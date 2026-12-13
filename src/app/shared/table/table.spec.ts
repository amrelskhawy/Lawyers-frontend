import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Table } from './table';

describe('Table', () => {
  let component: Table<object>;
  let fixture: ComponentFixture<Table<object>>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [Table]
    })
    .compileComponents();

    fixture = TestBed.createComponent(Table);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
