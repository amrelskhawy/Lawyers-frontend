import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { Register } from './register/register';
import { Login } from './login/login';
import { guestGuard } from '../core/guards/auth-guard';

const routes: Routes = [
  {path:"Register", component:Register},
  {path:"login", component:Login, canActivate: [guestGuard]},
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class AuthcationRoutingModule { }
