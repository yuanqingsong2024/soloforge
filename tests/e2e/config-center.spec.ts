import { test, expect, type Page } from '@playwright/test'
import {
  closeElectronApp,
  launchElectronApp,
  waitForDashboardReady,
  openPage
} from './helpers/electron'
import { apiJson } from './helpers/api'

interface TestProfile {
  id: string
  name: string
  baseUrl: string
  wsUrl: string
  authMode: string
}

/**
 * 创建一条 E2E 专用的连接配置
 * - baseUrl 指向不可达的 127.0.0.1:9，保证离线基线稳定（连接立即拒绝）
 * - 名称唯一，避免重复运行污染数据库
 */
async function createTestProfile(page: Page): Promise<TestProfile> {
  const profileName = `E2E 配置中心 ${Date.now()}`
  return await apiJson<TestProfile>(page, '/api/profiles', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: profileName,
      baseUrl: 'http://127.0.0.1:9',
      wsUrl: 'ws://127.0.0.1:9',
      authMode: 'token'
    })
  })
}

/**
 * 切换到专家模式（启用 Raw JSON 编辑器入口）
 */
async function setExpertMode(page: Page): Promise<void> {
  await page.evaluate(() => {
    localStorage.setItem('soloforge-display-mode', 'expert')
  })
}

/**
 * 在配置中心选择指定连接配置，并等待编辑器区块渲染完成。
 * 注意：Tabs 布局在配置加载流程结束（无论成功或失败）后才渲染。
 */
async function selectProfile(page: Page, profile: TestProfile): Promise<void> {
  // 通过包含该 profile 的 option 定位连接配置选择器（避免命中页面上其他 select）
  const profileSelect = page.locator('select', { has: page.locator(`option[value="${profile.id}"]`) })
  await expect(profileSelect).toBeVisible({ timeout: 10000 })
  await profileSelect.selectOption({ value: profile.id })
  await expect(page.getByRole('button', { name: '表单编辑' })).toBeVisible({ timeout: 15000 })
}

test.describe('Config Center 配置中心', () => {
  test('配置中心页面完整加载', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    try {
      await waitForDashboardReady(context.page)
      await openPage(context.page, '/openclaw-config')

      // 验证页面标题
      await expect(context.page).toHaveURL(/#\/openclaw-config/)

      // 验证主内容区
      await expect(context.page.locator('main').first()).toBeVisible({ timeout: 10000 })

      // 验证页面主标题与连接配置选择器
      await expect(context.page.getByText('配置中心', { exact: true })).toBeVisible({ timeout: 10000 })
      await expect(context.page.getByText('连接配置:')).toBeVisible()
    } finally {
      await closeElectronApp(context)
    }
  })

  test('配置中心各区块可见性验证', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    try {
      await waitForDashboardReady(context.page)
      await setExpertMode(context.page)
      const profile = await createTestProfile(context.page)
      await openPage(context.page, '/openclaw-config')
      await selectProfile(context.page, profile)

      // 验证模型配置区块（模型与路由 / 默认模型 / Fallbacks）
      await expect(context.page.getByText(/模型与路由|默认模型|fallback/i).first()).toBeVisible()

      // 验证工具策略区块（Tools 策略 / 默认策略）
      await expect(context.page.getByText(/工具策略|默认策略|tool/i).first()).toBeVisible()

      // 验证网关安全区块（Gateway 安全 / Auth Mode）
      await expect(context.page.getByText(/gateway|auth mode|trusted proxy/i).first()).toBeVisible()

      // 验证 Hooks 区块
      await expect(context.page.getByText(/hooks/i).first()).toBeVisible()

      // 验证应用配置按钮存在
      await expect(context.page.getByRole('button', { name: '应用配置' })).toBeVisible({ timeout: 10000 })
    } finally {
      await closeElectronApp(context)
    }
  })

  test('配置编辑器 Tab 切换', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    try {
      await waitForDashboardReady(context.page)
      await setExpertMode(context.page)
      const profile = await createTestProfile(context.page)
      await openPage(context.page, '/openclaw-config')
      await selectProfile(context.page, profile)

      // 表单视图为默认视图，模型配置区块可见
      await expect(context.page.getByText(/模型与路由/i).first()).toBeVisible({ timeout: 10000 })

      // 四个编辑器 Tab 均存在
      await expect(context.page.getByRole('button', { name: '表单编辑' })).toBeVisible()
      await expect(context.page.getByRole('button', { name: 'JSON 编辑' })).toBeVisible()
      await expect(context.page.getByRole('button', { name: '差异对比' })).toBeVisible()
      await expect(context.page.getByRole('button', { name: '历史快照' })).toBeVisible()

      // 切换到 JSON 视图：出现原始 JSON 编辑器
      await context.page.getByRole('button', { name: 'JSON 编辑' }).click()
      await expect(context.page.locator('textarea').first()).toBeVisible({ timeout: 5000 })
      await expect(context.page.getByText('原始 JSON')).toBeVisible()

      // 切换到差异对比视图：显示当前配置 / 修改后配置
      await context.page.getByRole('button', { name: '差异对比' }).click()
      await expect(context.page.getByText(/当前配置|修改后配置/i).first()).toBeVisible({ timeout: 5000 })

      // 切换到历史快照视图：显示快照内容或空状态
      await context.page.getByRole('button', { name: '历史快照' }).click()
      await expect(context.page.getByText(/暂无配置快照|配置哈希|创建时间/i).first()).toBeVisible({ timeout: 5000 })
    } finally {
      await closeElectronApp(context)
    }
  })
})