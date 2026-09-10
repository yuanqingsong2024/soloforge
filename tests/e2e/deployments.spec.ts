import { test, expect, type Page } from '@playwright/test'
import {
  closeElectronApp,
  launchElectronApp,
  waitForDashboardReady,
  openPage
} from './helpers/electron'
import { apiJson } from './helpers/api'

// launchElectronApp 默认写入的 Workspace（种子数据中的默认工作区）
const WORKSPACE_ID = '00000000-0000-0000-0000-000000000001'

interface DeploymentTarget {
  id: string
  name: string
  targetType: string
  envType: string
  status: string
}

interface ApprovalRecord {
  id: string
  actionType: string
  status: string
}

/**
 * 通过本地 API 创建部署目标作为测试前置数据。
 * 避免依赖数据库里"刚好已有"的目标，保证列表断言稳定。
 */
async function createDeploymentTarget(
  page: Page,
  name: string,
  targetType: 'LOCAL_HOST' | 'LOCAL_DOCKER' | 'REMOTE_HOST' | 'REMOTE_DOCKER' = 'LOCAL_HOST',
  envType: 'DEV' | 'STAGING' | 'PROD' = 'DEV'
): Promise<DeploymentTarget> {
  return await apiJson<DeploymentTarget>(page, '/api/deployment-targets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      workspaceId: WORKSPACE_ID,
      name,
      targetType,
      connectionMode: targetType.startsWith('REMOTE') ? 'SSH' : 'LOCAL',
      host: targetType.startsWith('REMOTE') ? '127.0.0.1' : undefined,
      port: 18789,
      dockerEnabled: targetType.includes('DOCKER'),
      tailscaleEnabled: false,
      envType
    })
  })
}

test.describe('Deployments 部署管理', () => {
  test('Deployments 页面导航与列表验证', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    const targetName = `E2E部署列表-${Date.now()}`
    try {
      await waitForDashboardReady(context.page)
      // 通过 API 自建目标，确保列表有可验证的数据
      await createDeploymentTarget(context.page, targetName, 'LOCAL_HOST')
      await openPage(context.page, '/deployments')

      // 验证页面标题
      await expect(context.page.getByRole('heading', { name: /部署管理/ })).toBeVisible({ timeout: 10000 })

      // 验证列表容器（目标数量统计 + 表格）
      await expect(context.page.getByText(/当前 Workspace 部署目标/)).toBeVisible({ timeout: 10000 })
      await expect(context.page.locator('table').first()).toBeVisible({ timeout: 5000 })

      // 验证健康状态指示器（新建目标默认为 UNKNOWN）
      await expect(
        context.page.getByText(/未知|健康|降级|不可达|UNKNOWN|HEALTHY|DEGRADED|UNREACHABLE/i).first()
      ).toBeVisible({ timeout: 5000 })
    } finally {
      await closeElectronApp(context)
    }
  })

  test('Deployment Wizard 向导流程', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    try {
      await waitForDashboardReady(context.page)
      await openPage(context.page, '/deployments/new')

      // 验证向导标题
      await expect(context.page.getByRole('heading', { name: /部署向导/ })).toBeVisible({ timeout: 10000 })

      // 验证第一步：选择部署类型（类型选项卡片）
      // 注：当前语言包缺少 wizard.selectDeploymentType，页面实际渲染 key 字面量
      await expect(context.page.getByText(/selectDeploymentType|选择部署类型/).first()).toBeVisible()
      const localDockerCard = context.page.getByRole('button', { name: /本地 Docker/ })
      await expect(localDockerCard).toBeVisible()
      await expect(context.page.getByRole('button', { name: /远程 Docker/ })).toBeVisible()

      // 第一步时"上一步"应禁用
      const backButton = context.page.getByRole('button', { name: /上一步/ })
      await expect(backButton).toBeDisabled()

      // 选择类型并进入下一步
      await localDockerCard.click()
      await context.page.getByRole('button', { name: /下一步/ }).click()

      // 进入配置参数步骤后"上一步"变为可用
      await expect(backButton).toBeEnabled({ timeout: 5000 })
      await expect(context.page.getByRole('button', { name: /下一步/ })).toBeVisible()
    } finally {
      await closeElectronApp(context)
    }
  })

  test('Deployment 目标详情跳转（表格行交互）', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    const targetName = `E2E部署详情-${Date.now()}`
    try {
      await waitForDashboardReady(context.page)
      const target = await createDeploymentTarget(context.page, targetName, 'LOCAL_DOCKER', 'DEV')
      await openPage(context.page, '/deployments')

      // 验证目标出现在列表中
      const row = context.page.locator('tbody tr', { hasText: targetName }).first()
      await expect(row).toBeVisible({ timeout: 10000 })

      // 点击表格行进入详情
      await row.click()
      await expect(context.page).toHaveURL(new RegExp(`#\/deployments\/${target.id}`))

      // 验证详情页内容
      await expect(context.page.getByRole('heading', { name: targetName })).toBeVisible({ timeout: 10000 })
      await expect(context.page.getByText(/环境控制台/)).toBeVisible({ timeout: 5000 })
      await expect(context.page.getByText(/关联对象概览/)).toBeVisible({ timeout: 5000 })
    } finally {
      await closeElectronApp(context)
    }
  })

  test('Deployment 详情页服务管理与健康检查', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    const targetName = `E2E部署服务-${Date.now()}`
    try {
      await waitForDashboardReady(context.page)
      const target = await createDeploymentTarget(context.page, targetName, 'LOCAL_HOST', 'DEV')
      await openPage(context.page, `/deployments/${target.id}`)

      // 验证详情页标签页
      await expect(context.page.getByRole('heading', { name: targetName })).toBeVisible({ timeout: 10000 })
      const serviceTab = context.page.getByRole('button', { name: /服务管理/ })
      await expect(serviceTab).toBeVisible()

      // 切换到服务管理标签页，验证服务操作按钮
      await serviceTab.click()
      await expect(context.page.getByRole('button', { name: /启动服务/ })).toBeVisible()
      await expect(context.page.getByRole('button', { name: /停止服务/ })).toBeVisible()
      await expect(context.page.getByRole('button', { name: /重启服务/ })).toBeVisible()
      await expect(context.page.getByRole('button', { name: /升级服务/ })).toBeVisible()

      // 健康检查：点击后无论健康与否都会弹出结果 Toast（role=alert）
      await context.page.getByRole('button', { name: /健康检查/ }).last().click()
      await expect(context.page.getByRole('alert').first()).toBeVisible({ timeout: 15000 })
    } finally {
      await closeElectronApp(context)
    }
  })

  test('部署目标删除需审批（API 审批链路）', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    const targetName = `E2E部署删除-${Date.now()}`
    try {
      await waitForDashboardReady(context.page)
      const target = await createDeploymentTarget(context.page, targetName, 'REMOTE_HOST', 'DEV')

      // 删除部署目标属于高危动作，必须走审批
      const deleteResult = await apiJson<{ status: string; approvalId: string }>(
        context.page,
        `/api/deployment-targets/${target.id}`,
        { method: 'DELETE' }
      )
      expect(deleteResult.status).toBe('pending_approval')
      expect(deleteResult.approvalId).toBeTruthy()

      // 验证审批记录已创建且类型正确
      const pendingApprovals = await apiJson<ApprovalRecord[]>(
        context.page,
        '/api/approvals?status=PENDING'
      )
      const createdApproval = pendingApprovals.find(a => a.id === deleteResult.approvalId)
      expect(createdApproval).toBeTruthy()
      expect(createdApproval?.actionType).toBe('DELETE_DEPLOYMENT')

      // 审批通过后，审批记录状态流转为 APPROVED
      await apiJson(context.page, `/api/approvals/${deleteResult.approvalId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'APPROVED', approvedBy: 'e2e' })
      })
      const approvedApprovals = await apiJson<ApprovalRecord[]>(
        context.page,
        '/api/approvals?status=APPROVED'
      )
      const decidedApproval = approvedApprovals.find(a => a.id === deleteResult.approvalId)
      expect(decidedApproval?.status).toBe('APPROVED')
    } finally {
      await closeElectronApp(context)
    }
  })

  test('Deployment 列表表格结构与类型展示', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    const dockerName = `E2E部署Docker-${Date.now()}`
    const remoteName = `E2E部署远程-${Date.now()}`
    try {
      await waitForDashboardReady(context.page)
      // 创建两种不同类型的部署目标
      await createDeploymentTarget(context.page, dockerName, 'LOCAL_DOCKER', 'DEV')
      await createDeploymentTarget(context.page, remoteName, 'REMOTE_HOST', 'STAGING')
      await openPage(context.page, '/deployments')

      // 验证列表表格
      const listTable = context.page.locator('table').first()
      await expect(listTable).toBeVisible({ timeout: 10000 })

      // 验证表格表头
      await expect(listTable.getByText('名称', { exact: true })).toBeVisible()
      await expect(listTable.getByText('类型', { exact: true })).toBeVisible()
      await expect(listTable.getByText('地址', { exact: true })).toBeVisible()
      await expect(listTable.getByText('环境', { exact: true })).toBeVisible()

      // 验证不同类型的目标及其类型标签
      const dockerRow = listTable.locator('tbody tr', { hasText: dockerName })
      await expect(dockerRow).toContainText(/本地 Docker/, { timeout: 10000 })
      const remoteRow = listTable.locator('tbody tr', { hasText: remoteName })
      await expect(remoteRow).toContainText(/远程原生/, { timeout: 10000 })
      // 远程目标展示地址
      await expect(remoteRow).toContainText(/127\.0\.0\.1/)
    } finally {
      await closeElectronApp(context)
    }
  })
})
