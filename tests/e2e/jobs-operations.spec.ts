import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { closeElectronApp, launchElectronApp, waitForDashboardReady, openPage } from './helpers/electron'
import { apiJson } from './helpers/api'

interface TestTicket {
  id: string
}

interface TestJob {
  id: string
  ticketId: string | null
  workspaceId: string
  type: string
  status: string
  traceId: string
  request: string
  logs: string | null
  createdAt: string
  updatedAt: string
}

/** 通过 API 创建测试工单（Job 必须挂载到有效工单上） */
async function createTestTicket(page: Page): Promise<TestTicket> {
  return await apiJson<TestTicket>(page, '/api/tickets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: `E2E-Job工单-${Date.now()}`,
      source: 'e2e',
      status: 'INBOX',
      priority: 'MEDIUM',
      customerMeta: '{}'
    })
  })
}

/** 通过 API 创建挂载到指定工单的 Job */
async function createTestJob(page: Page, ticketId: string, type = 'APPLY_CONFIG', request: unknown = { test: 'e2e-job-test' }): Promise<TestJob> {
  const response = await apiJson<{ success: boolean; data: TestJob }>(page, '/api/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ticketId,
      type,
      request
    })
  })
  return response.data
}

/** 读取单个 Job 详情 */
async function getJobDetail(page: Page, jobId: string): Promise<TestJob> {
  const response = await apiJson<{ success: boolean; data: TestJob }>(page, `/api/jobs/${jobId}`)
  return response.data
}

/** 轮询 Job 状态直到符合预期（真实状态机驱动，不用 sleep） */
async function expectJobStatus(page: Page, jobId: string, expectedStatus: string): Promise<void> {
  await expect.poll(async () => {
    const detail = await getJobDetail(page, jobId)
    return detail.status
  }, { timeout: 10000 }).toBe(expectedStatus)
}

/** 点击 Operations 页刷新按钮，让新建的 Job 进入统一任务视图 */
async function refreshOperationsList(page: Page): Promise<void> {
  await page.getByRole('button', { name: '刷新任务中心' }).click()
}

test.describe('Operations / Jobs 执行引擎', () => {
  test('完整用户路径: Jobs 列表 → 创建 → 列表展示', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    try {
      await waitForDashboardReady(context.page)

      // 导航到 Operations 页面
      await openPage(context.page, '/operations')
      await expect(context.page).toHaveURL(/#\/operations/)

      // 验证统一任务列表可见
      await expect(context.page.getByTestId('operations-list')).toBeVisible({ timeout: 10000 })

      // 通过 API 创建测试工单与 Job
      const ticket = await createTestTicket(context.page)
      const job = await createTestJob(context.page, ticket.id)

      // 手动触发刷新，等待 Job 出现在统一任务列表中
      await refreshOperationsList(context.page)
      await expect(context.page.getByText(job.id)).toBeVisible({ timeout: 10000 })

      // 验证 Job 类型名称出现在列表中
      await expect(context.page.getByText('APPLY_CONFIG').first()).toBeVisible({ timeout: 5000 })

      // 验证状态分组文案可见（PENDING 归入“需关注”分组）
      await expect(context.page.getByText(/需关注/).first()).toBeVisible({ timeout: 5000 })

      // API 侧确认 Job 已持久化为 PENDING
      await expectJobStatus(context.page, job.id, 'PENDING')
    } finally {
      await closeElectronApp(context)
    }
  })

  test('Job 执行失败状态机: 缺 config 的 APPLY_CONFIG 执行后进入 FAILED', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    try {
      await waitForDashboardReady(context.page)
      await openPage(context.page, '/operations')
      await expect(context.page.getByTestId('operations-list')).toBeVisible({ timeout: 10000 })

      // 创建缺 config 的 APPLY_CONFIG Job，执行必然失败（确定性无外部依赖）
      const ticket = await createTestTicket(context.page)
      const job = await createTestJob(context.page, ticket.id, 'APPLY_CONFIG', {})

      let executeError = ''
      try {
        await apiJson(context.page, `/api/jobs/${job.id}/execute`, { method: 'POST' })
      } catch (error) {
        executeError = error instanceof Error ? error.message : String(error)
      }

      // 服务端应返回失败明细
      expect(executeError).toContain('APPLY_CONFIG Job 缺少 config')

      // 状态机：PENDING -> (执行) -> FAILED
      await expectJobStatus(context.page, job.id, 'FAILED')

      // UI 上 FAILED Job 展示为“被阻塞”分组
      await refreshOperationsList(context.page)
      await expect(context.page.getByText(job.id)).toBeVisible({ timeout: 10000 })
      await expect(context.page.getByText(/被阻塞/).first()).toBeVisible({ timeout: 5000 })
    } finally {
      await closeElectronApp(context)
    }
  })

  test('Job 重试链路: FAILED Job 重试生成新 PENDING Job 并保留审计', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    try {
      await waitForDashboardReady(context.page)
      await openPage(context.page, '/operations')
      await expect(context.page.getByTestId('operations-list')).toBeVisible({ timeout: 10000 })

      // 构造 FAILED Job
      const ticket = await createTestTicket(context.page)
      const failedJob = await createTestJob(context.page, ticket.id, 'APPLY_CONFIG', {})
      try {
        await apiJson(context.page, `/api/jobs/${failedJob.id}/execute`, { method: 'POST' })
      } catch {
        // 预期失败：缺少 config
      }
      await expectJobStatus(context.page, failedJob.id, 'FAILED')

      // 重试：产出新的 PENDING Job，原 Job 保持 FAILED（历史保留）
      const retried = await apiJson<{ success: boolean; data: TestJob }>(context.page, `/api/jobs/${failedJob.id}/retry`, {
        method: 'POST'
      })
      const newJob = retried.data
      expect(newJob.id).not.toBe(failedJob.id)
      await expectJobStatus(context.page, newJob.id, 'PENDING')
      await expectJobStatus(context.page, failedJob.id, 'FAILED')

      // 新 Job 出现在统一任务列表中
      await refreshOperationsList(context.page)
      await expect(context.page.getByText(newJob.id)).toBeVisible({ timeout: 10000 })

      const retryTask = context.page.getByTestId(`operations-task-job-${newJob.id}`)
      await expect(retryTask).toBeVisible()
      await expect(retryTask).toContainText('PENDING')
    } finally {
      await closeElectronApp(context)
    }
  })

  test('Job 详情内容验证: API 详情字段完整且列表展示链路 ID', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    try {
      await waitForDashboardReady(context.page)

      const ticket = await createTestTicket(context.page)
      const job = await createTestJob(context.page, ticket.id, 'APPLY_CONFIG', { detailTest: 'e2e-job-detail' })

      // 详情字段：id / type / status / traceId / request 均完整返回
      const detail = await getJobDetail(context.page, job.id)
      expect(detail.id).toBe(job.id)
      expect(detail.type).toBe('APPLY_CONFIG')
      expect(detail.status).toBe('PENDING')
      expect(detail.traceId).toBeTruthy()
      expect(detail.request).toContain('e2e-job-detail')

      // 操作页列表应展示该 Job 的链路 ID
      await openPage(context.page, '/operations')
      await expect(context.page.getByTestId('operations-list')).toBeVisible({ timeout: 10000 })
      await refreshOperationsList(context.page)
      await expect(context.page.getByText(detail.traceId)).toBeVisible({ timeout: 10000 })

      const jobTask = context.page.getByTestId(`operations-task-job-${job.id}`)
      await expect(jobTask).toBeVisible()
      await expect(jobTask).toContainText('APPLY_CONFIG')

      // traceId 贯穿：审计链路按同 trace 存在 Job 创建记录
      await expect.poll(async () => {
        const logs = await apiJson<Array<{ action: string; traceId: string }>>(context.page, `/api/audit-logs?traceId=${detail.traceId}`)
        return logs.some(log => log.traceId === detail.traceId && log.action === 'JOB_CREATED')
      }, { timeout: 10000 }).toBe(true)
    } finally {
      await closeElectronApp(context)
    }
  })
})
