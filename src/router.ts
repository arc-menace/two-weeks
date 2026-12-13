import { h } from 'vue'
import { createMemoryHistory, createRouter, type RouteRecordRaw } from 'vue-router'

import AppLayout from './pages/AppLayout.vue'
import HomePage from './pages/HomePage.vue'
import PageLoadError from './components/layout/PageLoadError.vue'
import PageSkeleton from './components/layout/PageSkeleton.vue'
import { devFeaturesEnabled } from './composables/devFeatures'
import { lazyPage, prefetchWhenIdle } from './composables/lazyPage'
import type { MessageKey } from './i18n'

declare module 'vue-router' {
    interface RouteMeta {
        /** The page's name as a key (routes build before the locale is set), which AppLayout announces on arrival. */
        titleKey?: MessageKey
    }
}

type Variant = 'list' | 'grid' | 'column' | 'workspace'
const page = (name: string, load: Parameters<typeof lazyPage>[1], variant: Variant) =>
    lazyPage(name, load, () => h(PageSkeleton, { variant }), PageLoadError)

// Only the layout and the page it opens on load up front: the window stays hidden until first
// paint, and in dev every eager page's imports (Resumes pulls in Monaco) delayed it. The rest
// mount on click with a skeleton and are fetched in the background once the app is up.
const pages = {
    applications: page('applications', () => import('./pages/ApplicationsPage.vue'), 'list'),
    journal: page('journal', () => import('./pages/JournalPage.vue'), 'column'),
    companies: page('companies', () => import('./pages/CompaniesPage.vue'), 'grid'),
    company: page('company', () => import('./pages/CompanyDetailsPage.vue'), 'column'),
    resumes: page('resumes', () => import('./pages/ResumesPage.vue'), 'workspace'),
    settings: page('settings', () => import('./pages/SettingsPage.vue'), 'column'),
}
const OnboardingPage = () => import('./pages/OnboardingPage.vue')
const DevPage = () => import('./pages/DevPage.vue')
const DevAnimationTester = () => import('./pages/DevAnimationTester.vue')

const routes: RouteRecordRaw[] = [
    { path: '/onboarding', component: OnboardingPage },
    { path: '/dev/animations', component: DevAnimationTester },
    {
        path: '/',
        component: AppLayout,
        children: [
            { path: '', component: HomePage, meta: { titleKey: 'pages.router.titles.home' } },
            {
                path: 'applications',
                component: pages.applications.component,
                meta: { titleKey: 'pages.router.titles.applications' },
            },
            {
                path: 'companies',
                component: pages.companies.component,
                meta: { titleKey: 'pages.router.titles.companies' },
            },
            {
                path: 'companies/:id',
                component: pages.company.component,
                meta: { titleKey: 'pages.router.titles.company' },
            },
            {
                path: 'journal',
                component: pages.journal.component,
                meta: { titleKey: 'pages.router.titles.journal' },
            },
            {
                path: 'resumes',
                component: pages.resumes.component,
                meta: { titleKey: 'pages.router.titles.resumes' },
            },
            {
                path: 'settings',
                component: pages.settings.component,
                meta: { titleKey: 'pages.router.titles.settings' },
            },
            { path: 'dev', component: DevPage, meta: { titleKey: 'pages.router.titles.dev' } },
        ],
    },
]

export const router = createRouter({
    history: createMemoryHistory(),
    routes,
})

router.beforeEach((to) => {
    if (to.path.startsWith('/dev') && !devFeaturesEnabled.value) return '/settings'
})

/** Fetches every page's chunk in the background, most visited first. */
export function prefetchPages() {
    prefetchWhenIdle(Object.values(pages))
}
