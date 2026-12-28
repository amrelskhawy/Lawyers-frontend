import { Data } from './../../../core/Servies/data';
import { Component, EventEmitter, Input, OnChanges, Output, signal, SimpleChanges } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { joinPhone, splitPhone } from '../../../core/utils/phone';
import { Country, COUNTRIES } from '../../../core/Models/countries.model';

@Component({
  selector: 'app-form-customer',
  standalone: false,
  templateUrl: './form-customer.html',
  styleUrl: './form-customer.scss',
})
export class FormCustomer implements OnChanges {
  constructor(
    private FB: FormBuilder,
    private Data: Data,
  ) {
    this.createForm();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['visible'] && this.visible) this.objdata = this.objData();
  }

  @Input() visible: boolean = false;
  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() ResSuccess = new EventEmitter<boolean>();
  Form = signal<FormGroup>(new FormGroup({}));
  objData = signal<any>(null);

  countries = COUNTRIES;
  selectedCountry: Country = COUNTRIES[0];

  @Input()
  set objdata(value: any) {
    this.objData.set(value);
    if (!value) {
      this.Form().reset();
      this.selectedCountry = COUNTRIES[0];
      return;
    }
    const detected = splitPhone(value.phone);
    this.selectedCountry = detected.country;
    this.Form().patchValue({
      fullName: value.fullName,
      email: value.email,
      phone: detected.localNumber,
      location: value.location,
      agencyNumber: value.agencyNumber ?? '',
      nationalId: value.nationalId ?? '',
      nationality: value.nationality ?? '',
    });
  }

  onClose() {
    this.visible = false;
    this.Form().reset();
    this.selectedCountry = COUNTRIES[0];
    this.visibleChange.emit(false);
  }

  closeDialog() {
    this.visible = false;
    this.Form().reset();
    this.selectedCountry = COUNTRIES[0];
  }

  createForm() {
    this.Form.set(
      this.FB.group({
        fullName: ['', Validators.required],
        email: ['', [Validators.email]],
        phone: ['', Validators.required],
        location: [''],
        agencyNumber: [''],
        nationalId: [''],
        nationality: this.FB.nonNullable.control(''),
      }),
    );
  }

  onSubmitData() {
    if (this.Form().invalid) {
      this.Form().markAllAsTouched();
      return;
    }
    const formValue = { ...this.Form().value };
    formValue.phone = joinPhone(formValue.phone, this.selectedCountry);
    // Optional fields left blank: omit on create, clear (null) on edit.
    const editing = !!this.objData()?.id;
    for (const key of ['email', 'location', 'nationalId', 'nationality', 'agencyNumber']) {
      if (!formValue[key]) editing ? (formValue[key] = null) : delete formValue[key];
    }
    if (!this.objData()?.id) {
      this.Data.post('customers', formValue).subscribe((res) => {
        this.HandelResponseSuccess();
      });
    } else {
      this.Data.put(`customers/${this.objData().id}`, formValue).subscribe((res) => {
        this.HandelResponseSuccess();
      });
    }
  }

  HandelResponseSuccess() {
    this.Form().reset();
    this.selectedCountry = COUNTRIES[0];
    this.ResSuccess.emit(true);
  }

  getControlName(controlName: string) {
    return this.Form().get(controlName);
  }
}
