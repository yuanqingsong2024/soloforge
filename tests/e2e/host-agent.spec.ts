import { test, expect, type Page } from '@playwright/test'
import {
  closeElectronApp,
  launchElectronApp,
  waitForDashboardReady,
  openPage
} from './helpers/electron'
import { apiJson } from './helpers/api'

// ==================== 测试数据构造（通过本地 API） ====================

const TEST_WORKSPACE_ID = '00000000-0000-0000-0000-000000000001'

interface SeededHostAgent {
  hostAgentId: string
  workspaceId: string
  targetId: string | null
  name: string
}

// 创建部署目标 + bootstrap token + 注册 Host Agent（ONLINE）
async function seedHostAgent(page: Page, options: { bound?: boolean } = {}): Promise<SeededHostAgent> {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`
  const name = `e2e-host-${suffix}`

  let targetId: string | null = null
  if (options.bound) {
    const target = await apiJson<{ id: string }>(page, '/api/deployment-targets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        workspaceId: TEST_WORKSPACE_ID,
        name: `e2e-target-${suffix}`,
        targetType: 'LOCAL_HOST',
        connectionMode: 'LOCAL',
        envType: 'DEV'
      })
    })
    targetId = target.id
  }

  const boot = await apiJson<{ success: boolean; data: { bootstrapToken: string } }>(page, '/api/host-agents/bootstrap-tokens', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workspaceId: TEST_WORKSPACE_ID, targetId, expiresInMinutes: 30 })
  })

  const reg = await apiJson<{ success: boolean; data: { hostAgentId: string } }>(page, '/api/host-agents/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      bootstrapToken: boot.data.bootstrapToken,
      name,
      hostname: `e2e-hostname-${suffix}`,
      osType: 'Linux',
      arch: 'x64',
      agentVersion: '0.1.0',
      capabilities: {
        collect_state: true,
        collect_logs: true,
        docker_control: false,
        openclaw_backup: false,
        openclaw_restore: false,
        config_patch: false,
        restart_gateway: false,
        verify_health: true,
        detect_version: true,
        doctor_checks: true
      }
    })
  })

  return { hostAgentId: reg.data.hostAgentId, workspaceId: TEST_WORKSPACE_ID, targetId, name }
}

test.describe('Host Agent 管理', () => {
  test('Host Agents 页面导航与列表验证', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    try {
      await waitForDashboardReady(context.page)
      // 预置数据：通过 API 注册一个 Host Agent，保证列表存在真实数据
      const agent = await seedHostAgent(context.page)
      await openPage(context.page, '/host-agents')

      // 验证页面标题
      await expect(context.page.getByRole('heading', { name: /主机代理中心|host agents/i })).toBeVisible()

      // 验证列表容器
      await expect(context.page.getByTestId('host-agents-list')).toBeVisible({ timeout: 5000 })

      // 验证注册的 Agent 出现在列表中
      await expect(context.page.getByTestId('host-agents-list')).toContainText(agent.name)

      // 验证状态指示器（在线）—— 定位到具体 Agent 所在行，避免受历史数据影响
      const agentRow = context.page.locator('tr').filter({ hasText: agent.name })
      await expect(agentRow).toContainText('ONLINE')
    } finally {
      await closeElectronApp(context)
    }
  })

  test('Bootstrap Wizard 向导流程', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    try {
      await waitForDashboardReady(context.page)
      await openPage(context.page, '/host-agents/new')

      // 验证向导标题
      await expect(context.page.getByRole('heading', { name: /bootstrap/i }).first()).toBeVisible()

      // 验证表单元素（Workspace 输入框）
      await expect(context.page.getByLabel(/workspace/i).or(context.page.getByPlaceholder(/workspace/i))).toBeVisible()

      // 验证生成按钮
      await expect(context.page.getByRole('button', { name: /create|generate|bootstrap/i })).toBeVisible()
    } finally {
      await closeElectronApp(context)
    }
  })

  test('Agent Actions 页面与过滤功能', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    try {
      await waitForDashboardReady(context.page)
      await openPage(context.page, '/agent-actions')

      // 验证页面
      await expect(context.page.getByRole('heading', { name: /agent.*action/i })).toBeVisible()
      await expect(context.page.getByTestId('agent-actions-list')).toBeVisible({ timeout: 5000 })

      // 验证过滤器存在
      await expect(context.page.getByTestId('agent-actions-filters')).toBeVisible()

      const actionTypeInput = context.page.getByPlaceholder('Action Type')
      await actionTypeInput.fill('VERIFY_HEALTH')
      await context.page.getByTestId('agent-actions-filters').getByRole('button').click()
      await expect(context.page.getByTestId('agent-actions-list')).toBeVisible()
    } finally {
      await closeElectronApp(context)
    }
  })

  test('Bootstrap Token 创建流程', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    try {
      await waitForDashboardReady(context.page)
      await openPage(context.page, '/host-agents/new')

      // 点击创建令牌
      await expect(context.page.getByRole('button', { name: /create bootstrap token/i })).toBeVisible()
      await context.page.getByRole('button', { name: /create bootstrap token/i }).click()

      // 验证安装命令展示（包含 bootstrap token 与启动命令）
      await expect(context.page.getByText(/SOLOFORGE_BOOTSTRAP_TOKEN/i)).toBeVisible({ timeout: 10000 })
      await expect(context.page.getByText(/npx tsx src\/host-agent\/index\.ts/i)).toBeVisible()
    } finally {
      await closeElectronApp(context)
    }
  })

  test('Host Agent 详情页展示注册信息与能力声明', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    try {
      await waitForDashboardReady(context.page)
      // 预置数据：绑定 target 的在线 Agent
      const agent = await seedHostAgent(context.page, { bound: true })
      await openPage(context.page, '/host-agents')

      // 从列表点击 Agent 名称进入详情页
      await context.page.getByTestId('host-agents-list').getByRole('link', { name: agent.name }).click()

      // 验证详情页
      await expect(context.page.getByTestId('host-agent-detail-page')).toBeVisible({ timeout: 10000 })
      await expect(context.page.getByRole('heading', { name: agent.name })).toBeVisible()

      // 验证基础信息与能力声明区块
      await expect(context.page.getByTestId('host-agent-detail-page').getByText(/基础信息/)).toBeVisible()
      await expect(context.page.getByTestId('host-agent-detail-page').getByText(/能力列表/)).toBeVisible()

      // 验证能力 JSON 中声明的能力项
      await expect(context.page.getByTestId('host-agent-detail-page').getByText(/verify_health/).first()).toBeVisible()

      // 验证最近动作 / 心跳 / 日志区块标题
      await expect(context.page.getByTestId('host-agent-detail-page').getByRole('heading', { name: /最近动作/ })).toBeVisible()
      await expect(context.page.getByTestId('host-agent-detail-page').getByRole('heading', { name: /最近心跳/ })).toBeVisible()
    } finally {
      await closeElectronApp(context)
    }
  })

  test('Agent Action 创建与列表展示', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    try {
      await waitForDashboardReady(context.page)
      // 预置数据：绑定 target 的 Agent + 创建 VERIFY_HEALTH 动作
      const agent = await seedHostAgent(context.page, { bound: true })
      await apiJson(context.page, '/api/host-agents/actions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: agent.workspaceId,
          targetId: agent.targetId,
          hostAgentId: agent.hostAgentId,
          actionType: 'VERIFY_HEALTH',
          request: { note: 'e2e-test' }
        })
      })

      await openPage(context.page, '/agent-actions')

      // 验证动作类型与状态进入列表
      await expect(context.page.getByTestId('agent-actions-list')).toContainText('VERIFY_HEALTH', { timeout: 10000 })
      await expect(context.page.getByTestId('agent-actions-list')).toContainText('PENDING')
    } finally {
      await closeElectronApp(context)
    }
  })
})
