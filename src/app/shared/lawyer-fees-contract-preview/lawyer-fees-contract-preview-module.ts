import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslateModule } from '@ngx-translate/core';
import { LawyerFeesContractPreview } from './lawyer-fees-contract-preview';

@NgModule({
  declarations: [LawyerFeesContractPreview],
  imports: [CommonModule, TranslateModule],
  exports: [LawyerFeesContractPreview],
})
export class LawyerFeesContractPreviewModule {}
