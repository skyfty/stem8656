import type { RouteRecordRaw } from 'vue-router';

import { BasicLayout } from '#/layouts';

const routes: RouteRecordRaw[] = [
  {
    component: BasicLayout,
    meta: {
      icon: 'lucide:layout-dashboard',
      order: -1,
      title: '管理后台',
    },
    name: 'PlatformAdmin',
    path: '/',
    redirect: '/analytics',
    children: [
      {
        component: () => import('#/views/stem86/dashboard.vue'),
        meta: {
          affixTab: true,
          icon: 'lucide:chart-no-axes-combined',
          title: '数据概览',
        },
        name: 'PlatformDashboard',
        path: '/analytics',
      },
      {
        component: () => import('#/views/stem86/organizations.vue'),
        meta: { icon: 'lucide:building-2', title: '机构管理' },
        name: 'PlatformOrganizations',
        path: '/organizations',
      },
      {
        component: () => import('#/views/stem86/users.vue'),
        meta: { icon: 'lucide:users', title: '用户管理' },
        name: 'PlatformUsers',
        path: '/users',
      },
      {
        component: () => import('#/views/stem86/coursewares.vue'),
        meta: { icon: 'lucide:book-open', title: '课件审核' },
        name: 'PlatformCoursewares',
        path: '/coursewares',
      },
      {
        component: () => import('#/views/stem86/questions.vue'),
        meta: { icon: 'lucide:file-question', title: '全平台题库' },
        name: 'PlatformQuestions',
        path: '/questions',
      },
      {
        component: () => import('#/views/stem86/exams.vue'),
        meta: { icon: 'lucide:clipboard-check', title: '考试管理' },
        name: 'PlatformExams',
        path: '/exams',
      },
      {
        component: () => import('#/views/stem86/audit.vue'),
        meta: { icon: 'lucide:scroll-text', title: '审计中心' },
        name: 'PlatformAudit',
        path: '/audit',
      },
      {
        component: () => import('#/views/stem86/system.vue'),
        meta: { icon: 'lucide:server-cog', title: '系统运维' },
        name: 'PlatformSystem',
        path: '/system',
      },
    ],
  },
];

export default routes;
