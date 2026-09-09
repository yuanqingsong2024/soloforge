import { test, expect } from '@playwright/test'
import { closeElectronApp, launchElectronApp, waitForDashboardReady, openPage } from './helpers/electron'

test.describe('Releases 与升级管理', () => {
  test.beforeEach(async ({}, testInfo) => {
    await launchElectronApp(testInfo)
  })

  test.afterEach(async ({}) => {
    await closeElectronApp({ page: test.info() } as any)
  })

  test('Releases 页面可打开并显示版本列表', async ({ page }) => {
    await waitForDashboardReady(page)
    await openPage(page, '/releases')
    
    await expect(page.getByRole('heading', { name: /release/i })).toBeVisible({ timeout: 10000 })
    await expect(page.getByTestId('releases-list')).toBeVisible({ timeout: 5000 })
  })

  test('Upgrade Plans 页面可打开', async ({ page }) => {
    await waitForDashboardReady(page)
    await openPage(page, '/upgrade-plans')
    
    await expect(page.getByRole('heading', { name: /upgrade.*plan/i })).toBeVisible({ timeout: 10000 })
  })

  test('Upgrade Runs 页面可打开', async ({ page }) => {
    await waitForDashboardReady(page)
    await openPage(page, '/upgrade-runs')
    
    await expect(page.getByRole('heading', { name: /upgrade.*run/i })).toBeVisible({ timeout: 10000 })
  })

  test('Release Policies 页面可打开', async ({ page }) => {
    await waitForDashboardReady(page)
    await openPage(page, '/release-policies')
    
    await expect(page.getByRole('heading', { name: /release.*policy/i })).toBeVisible({ timeout: 10000 })
  })

  test('Maintenance Windows 页面可打开', async ({ page }) => {
    await waitForDashboardReady(page)
    await openPage(page, '/maintenance-windows')
    
    await expect(page.getByRole('heading', { name: /maintenance/i })).toBeVisible({ timeout: 10000 })
  })
})

test.describe('Health Monitoring', () => {
  test.beforeEach(async ({}, testInfo) => {
    await launchElectronApp(testInfo)
  })

  test.afterEach(async ({}) => {
    await closeElectronApp({ page: test.info() } as any)
  })

  test('Health Monitoring 页面可打开', async ({ page }) => {
    await waitForDashboardReady(page)
    await openPage(page, '/health-monitoring')
    
    await expect(page.getByRole('heading', { name: /health|monitor/i })).toBeVisible({ timeout: 10000 })
  })
})
