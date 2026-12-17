import { Content } from '../../content/content';
import { finalize } from 'rxjs';
import { Data } from './../../../core/Servies/data';
import { Component, EventEmitter, Input, inject, model, Output, signal } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { IServiceCategory } from '../../../core/Models/service-category.model';

@Component({
  selector: 'app-formservies',
  standalone: false,
  templateUrl: './formservies.html',
  styleUrl: './formservies.scss',
})
export class Formservies {
  private readonly shell = inject(Content,{optional:true});
  readonly submitting = signal(false);
  openMobileMenu() { this.closeDialog(); this.shell?.onToggelMenue(true); }
  constructor(
    private FB: FormBuilder,
    private Data: Data,
  ) {}

  categories = signal<IServiceCategory[]>([]);

  ngOnInit(): void {
    this.createForm();
    this.Data.get<any>('public/service-categories').subscribe((res) => {
      this.categories.set(res?.data ?? []);
    });
  }

  //************************************Varibels***************************************//
  @Input() visible: boolean = false;
  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() ResSuccess = new EventEmitter<boolean>();
  Form = signal<FormGroup>(new FormGroup({}));
  objData = signal<any>(null);

  @Input()
  set objdata(value: any) {
    if (!value) {
      this.Form().reset();
      return;
    }
    this.objData.set(value);
    this.Form().patchValue({
      name_ar: value.name_ar,
      name_en: value.name_en,
      description_ar: value.description_ar,
      description_en: value.description_en,
      price: +value.price,
      isFree: value.isFree ?? false,
      isInstallmentPlans: value.isInstallmentPlans ?? false,
      categoryId: value.categoryId ?? null,
    });
  }
  //************************************Varibels***************************************//

  //************************************Implemantion Methods***************************************//
  onClose() {
    this.visible = false;
    this.Form().reset();
    this.objData.set(null);
    this.visibleChange.emit(false);
  }

  closeDialog() {
    this.visible = false;
    this.objData.set(null);
    this.Form().reset();
  }

  createForm() {
    this.Form.set(
      this.FB.group({
        name_ar: ['', Validators.required],
        name_en: ['', Validators.required],
        description_ar: ['', Validators.required],
        description_en: ['', Validators.required],
        price: [0, Validators.required],
        isFree: [false],
        isInstallmentPlans: [false],
        categoryId: [null],
      }),
    );
  }

  onSubmitData() {
    if (this.submitting()) return;
    if (this.Form().invalid) {
      this.Form().markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    const request = this.objData()?.id
      ? this.Data.put(`services/${this.objData().id}`,this.Form().value)
      : this.Data.post('services',this.Form().value);
    request.pipe(finalize(()=>this.submitting.set(false))).subscribe({next:()=>this.HandelResponseSuccess(),error:()=>{}});
  }

  HandelResponseSuccess() {
    this.Form().reset();
    this.ResSuccess.emit(true);
  }
  getControlName(controlName: string) {
    return this.Form().get(controlName);
  }
  //************************************Implemantion Methods***************************************//
}
