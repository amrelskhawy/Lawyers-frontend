import { HijriPipe } from './hijri-pipe';
import { SessionTimePicker } from './session-time-picker/session-time-picker';
import { HistoryBack } from './history-back/history-back';
import { DashboardLinkPipe } from './dashboard-link-pipe';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TableModule } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { SharedRoutingModule } from './shared-routing-module';
import { Header } from './header/header';
import { Loader } from './loader/loader';
import { TopHeader } from './top-header/top-header';
import { ChatBoot } from './chat-boot/chat-boot';
import { DrawerLeft } from './drawer-left/drawer-left';
import { DrawerModule } from 'primeng/drawer';
import { ChangeLangauage } from './change-langauage/change-langauage';
import { Success } from './success/success';
import { Table } from './table/table';
import { Footer } from './footer/footer';
import { Translation } from './translation/translation';
import { TranslateModule } from '@ngx-translate/core';
import { DatePipe } from '@angular/common';
import { ConfirmationDelete } from './confirmation-delete/confirmation-delete';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { SkeletonModule } from 'primeng/skeleton';
import { Error } from './error/error';
import { NoData } from './no-data/no-data';
import { HijriDatepicker } from './hijri-datepicker/hijri-datepicker';
import { Time12Pipe } from './time12-pipe';
import { ArticleHtmlPipe } from './article-html-pipe';
import { WhatsappUrlPipe } from './whatsapp-url-pipe';
import { FormsModule } from '@angular/forms';
import { PwaUpdate } from './pwa-update/pwa-update';
import { PwaInstall } from './pwa-install/pwa-install';
import { ContactFab } from './contact-fab/contact-fab';

@NgModule({
  declarations: [
    Header,
    Loader,
    TopHeader,
    ChatBoot,
    DrawerLeft,
    ChangeLangauage,
    Success,
    Table,
    Footer,
    Translation,
    ConfirmationDelete,
    Error,
    NoData,
    HijriDatepicker,
    SessionTimePicker,
    Time12Pipe,
    ArticleHtmlPipe,
    WhatsappUrlPipe,
    PwaUpdate,
    PwaInstall,
    ContactFab,
  ],
  imports: [
    HijriPipe,
    HistoryBack,
    DashboardLinkPipe,
    CommonModule,
    SharedRoutingModule,
    DrawerModule,
    TableModule,
    TooltipModule,
    TranslateModule,
    ToastModule,
    SkeletonModule,
    FormsModule,
  ],
  exports: [
    HijriPipe,
    HistoryBack,
    DashboardLinkPipe,
    Header,
    Loader,
    TopHeader,
    ChatBoot,
    DrawerLeft,
    Success,
    Table,
    Translation,
    ConfirmationDelete,
    Error,
    Footer,
    NoData,
    HijriDatepicker,
    SessionTimePicker,
    Time12Pipe,
    ArticleHtmlPipe,
    WhatsappUrlPipe,
    PwaUpdate,
    PwaInstall,
    ContactFab,
  ],

  providers: [
    DatePipe,
    MessageService
  ]

})
export class SharedModule { }
