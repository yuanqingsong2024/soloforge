import { test, expect } from '@playwright/test'
import { closeElectronApp, launchElectronApp, waitForDashboardReady, openPage } from './helpers/electron'

test.describe('Operations / Jobs 执行引擎', () => {
  test.beforeEach(async ({}, testInfo) => {
    await launchElectronApp(testInfo)
  })

  test.afterEach(async ({}) => {
    await closeElectronApp({ page: test.info() } as any)
  })

  test('Operations 页面可打开并显示基础布局', async ({ page }) => {
    await waitForDashboardReady(page)
    await openPage(page, '/operations')
    
    await expect(page.getByRole('heading', { name: /operation/i })).toBeVisible({ timeout: 10000 })
    await expect(page.getByTestId('operations-list')).toBeVisible({ timeout: 5000 })
  })

  test('Operations 列表显示状态列', async ({ page }) => {
    await waitForDashboardReady(page)
    await openPage(page, '/operations')
    
    await expect(page.getByText(/pending|running|succeeded|failed/i)).toBeVisible({ timeout: 5000 })
  })

  test('Deployment Jobs 详情页可打开', async ({ page }) => {
    await waitForDashboardReady(page)
    await openPage(page, '/deployments')
    
    await expect(page.getByRole('heading', { name: /deployment/i })).toBeVisible({ timeout: 10000 })
  })
})

test.describe('Doctor 健康检查', () => {
  test.beforeEach(async ({}, testInfo) => {
    await launchElectronApp(testInfo)
  })

  test.afterEach(async ({}) => {
    await closeElectronApp({ page: test.info() } as any)
  })

  test('Doctor 页面可打开并显示检查项', async ({ page }) => {
    await waitForDashboardReady(page)
    await openPage(page, '/doctor')
    
    await expect(page.getByRole('heading', { name: /doctor/i })).toBeVisible({ timeout: 10000 })
    await expect(page.getByText(/check|health/i)).toBeVisible({ timeout: 5000 })
  })

  test('运行 Doctor Check 按钮可见', async ({ page }) => {
    await waitForDashboardReady(page)
    await openPage(page, '/doctor')
    
    await expect(page.getByRole('button', { name: /run.*check|check.*now/i })).toBeVisible({ timeout: 5000 })
  })
})
