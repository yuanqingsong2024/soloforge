import { test, expect } from '@playwright/test'
import { closeElectronApp, launchElectronApp, waitForDashboardReady, openPage } from './helpers/electron'

test.describe('Host Agent 管理', () => {
  test.beforeEach(async ({}, testInfo) => {
    await launchElectronApp(testInfo)
  })

  test.afterEach(async ({}) => {
    await closeElectronApp({ page: test.info() } as any)
  })

  test('Host Agents 页面可打开并显示基础布局', async ({ page }) => {
    await waitForDashboardReady(page)
    await openPage(page, '/host-agents')
    
    await expect(page.getByRole('heading', { name: /host agent/i })).toBeVisible({ timeout: 10000 })
    await expect(page.getByTestId('host-agents-list')).toBeVisible({ timeout: 5000 })
  })

  test('Host Agents 列表显示页面', async ({ page }) => {
    await waitForDashboardReady(page)
    await openPage(page, '/host-agents')
    
    await expect(page.getByText(/online|offline/i)).toBeVisible({ timeout: 5000 })
  })

  test('点击创建 Bootstrap Token 按钮可见向导', async ({ page }) => {
    await waitForDashboardReady(page)
    await openPage(page, '/host-agents/new')
    
    await expect(page.getByRole('heading', { name: /bootstrap/i })).toBeVisible({ timeout: 10000 })
  })

  test('Agent Actions 页面可打开', async ({ page }) => {
    await waitForDashboardReady(page)
    await openPage(page, '/agent-actions')
    
    await expect(page.getByRole('heading', { name: /agent.*action/i })).toBeVisible({ timeout: 10000 })
    await expect(page.getByTestId('agent-actions-list')).toBeVisible({ timeout: 5000 })
  })
})

test.describe('Host Agent 详情页', () => {
  test.skip('需要先有 Host Agent 数据', () => {
    // TODO: 实现需要先创建测试数据
  })
})
