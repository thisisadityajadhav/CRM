import { createRouter, createWebHashHistory } from 'vue-router'

const routes = [
  { path: '/', name: 'home', component: () => import('./views/HomeView.vue'), meta: { title: 'Home' } },
  { path: '/leads', name: 'leads', component: () => import('./views/LeadsView.vue'), meta: { title: 'Leads' } },
  { path: '/import', name: 'import', component: () => import('./views/ImportView.vue'), meta: { title: 'Import' } },
  { path: '/tasks', name: 'tasks', component: () => import('./views/TasksView.vue'), meta: { title: 'My Tasks' } },
  { path: '/follow-ups', name: 'followups', component: () => import('./views/FollowUpsView.vue'), meta: { title: 'Follow-ups' } },
  { path: '/team', name: 'team', component: () => import('./views/TeamView.vue'), meta: { title: 'Team' } },
  { path: '/team/:id', name: 'person', component: () => import('./views/PersonView.vue'), meta: { title: 'Team' } },
  { path: '/reports', name: 'reports', component: () => import('./views/ReportsView.vue'), meta: { title: 'Reports' } },
  { path: '/quality', name: 'quality', component: () => import('./views/QualityView.vue'), meta: { title: 'Data Quality' } },
  { path: '/changes', name: 'changes', component: () => import('./views/ChangesView.vue'), meta: { title: 'Change log' } },
  { path: '/settings', name: 'settings', component: () => import('./views/SettingsView.vue'), meta: { title: 'Settings' } },
  { path: '/:rest(.*)*', redirect: '/' }
]
export default createRouter({ history: createWebHashHistory(), routes, scrollBehavior: (to, from, saved) => saved ?? { top: 0 } })
