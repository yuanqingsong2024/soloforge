import { test, expect } from '@playwright/test'
import {
  closeElectronApp,
  launchElectronApp,
  waitForDashboardReady,
  openPage
} from './helpers/electron'
import { apiJson } from './helpers/api'

// 通知策略表单字段：FormLabel 与输入框是兄弟节点（无 htmlFor 关联），
// 因此从 label 文本定位后取其后的 input/textarea。
function formFieldInput(page: import('@playwright/test').Page, labelText: string) {
  return page.locator('label', { hasText: labelText }).first().locator('xpath=following-sibling::input')
}

function formFieldTextarea(page: import('@playwright/test').Page, labelText: string) {
  return page.locator('label', { hasText: labelText }).first().locator('xpath=following-sibling::textarea')
}

const DEFAULT_WORKSPACE_ID = '00000000-0000-0000-0000-000000000001'

test.describe('Policy 管理', () => {
  test('Policy 页面导航与列表验证', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    try {
      await waitForDashboardReady(context.page)
      await openPage(context.page, '/notification-policies')

      // 验证页面标题与策略列表区块
      await expect(context.page.getByRole('heading', { name: '通知策略' })).toBeVisible({ timeout: 10000 })
      await expect(context.page.getByText('策略列表')).toBeVisible({ timeout: 5000 })

      // Release Policies 页面同样可导航
      await openPage(context.page, '/release-policies')
      await expect(context.page.getByRole('heading', { name: /release.*polic/i })).toBeVisible({ timeout: 10000 })
      await expect(context.page.getByText(/策略列表/)).toBeVisible({ timeout: 5000 })
    } finally {
      await closeElectronApp(context)
    }
  })

  test('通过 UI 创建通知策略', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    const policyName = `e2e-notification-policy-${Date.now()}`
    try {
      await waitForDashboardReady(context.page)
      await openPage(context.page, '/notification-policies')

      // 查找新建按钮并打开创建表单
      const createButton = context.page.getByRole('button', { name: '新建策略' })
      await createButton.click()

      // 验证创建表单出现（JSON 配置字段可见）
      await expect(context.page.getByText('事件过滤器 (JSON)')).toBeVisible({ timeout: 5000 })

      // 填写表单：名称 / 投递目标（API 要求非空数组）/ 消息模板（必填）
      await formFieldInput(context.page, '策略名称').fill(policyName)
      await formFieldTextarea(context.page, '投递目标 (JSON)').fill(
        '[{"channels": ["email"], "recipients": ["e2e@example.com"]}]'
      )
      await formFieldTextarea(context.page, '消息模板').fill(`【E2E】{{title}}: {{summary}}`)

      // 保存（新建模式下按钮文案为「创建」）
      await context.page.getByRole('button', { name: /创建|保存/ }).click()

      // 验证新策略出现在列表中
      await expect(context.page.getByText(policyName)).toBeVisible({ timeout: 5000 })
    } finally {
      await closeElectronApp(context)
    }
  })

  test('通知策略 JSON 配置详情', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    const policyName = `e2e-detail-policy-${Date.now()}`
    try {
      await waitForDashboardReady(context.page)

      // 通过 API 自建前置数据，不依赖种子库
      const created = await apiJson<{ data?: { id?: string } }>(context.page, '/api/notification-policies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: DEFAULT_WORKSPACE_ID,
          name: policyName,
          enabled: true,
          eventFilters: { sourceType: 'DEPLOYMENT' },
          targetFilters: { targetId: 'e2e-target' },
          deliveryTargets: [{ channels: ['email'], recipients: ['e2e@example.com'] }],
          cooldownSeconds: 300,
          dedupeWindowSeconds: 900
        })
      })
      expect(created.data?.id).toBeTruthy()

      await openPage(context.page, '/notification-policies')

      // 定位到该策略卡片并展开详情
      const card = context.page.locator('div.rounded-lg', { hasText: policyName }).first()
      await expect(card).toBeVisible({ timeout: 5000 })
      await card.getByText('查看配置详情').click()

      // 验证 JSON 详情区块展示
      await expect(card.getByText('事件过滤器:')).toBeVisible({ timeout: 5000 })
      await expect(card.getByText('消息模板:')).toBeVisible()
    } finally {
      await closeElectronApp(context)
    }
  })

  test('Release Policies 页面创建发布策略', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    const policyName = `e2e-release-policy-${Date.now()}`
    try {
      await waitForDashboardReady(context.page)
      await openPage(context.page, '/release-policies')

      // 验证页面标题与列表区块
      await expect(context.page.getByRole('heading', { name: /release.*polic/i })).toBeVisible({ timeout: 10000 })
      await expect(context.page.getByText(/策略列表/)).toBeVisible({ timeout: 5000 })

      // 填写策略名称并保存
      await context.page.getByPlaceholder('策略名称').fill(policyName)
      await context.page.getByRole('button', { name: '保存策略' }).click()

      // 验证新策略出现在列表中
      await expect(context.page.getByText(policyName)).toBeVisible({ timeout: 5000 })
    } finally {
      await closeElectronApp(context)
    }
  })
})
