import { MainPage } from './Components/main-page/main-page';
import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { Reservations } from './Components/reservations/reservations';
import { ArticlesList } from './Components/articles-list/articles-list';
import { ArticleDetails } from './Components/article-details/article-details';
import { ServicesIndex } from './Components/services-index/services-index';
import { ServiceCategoryPage } from './Components/service-category-page/service-category-page';
import { FeedbackPage } from './Components/feedback-page/feedback-page';

const routes: Routes = [
  {path:"",component:MainPage},
  {path:"booking",component:Reservations},
  {path:"articles",component:ArticlesList},
  {path:"articles/:slug",component:ArticleDetails},
  {path:"news",component:ArticlesList,data:{category:"NEWS"}},
  {path:"news/:slug",component:ArticleDetails,data:{category:"NEWS"}},
  {path:"services",component:ServicesIndex},
  {path:"services/:slug",component:ServiceCategoryPage},
  {path:"feedback",component:FeedbackPage},
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class LayoutRoutingModule { }
