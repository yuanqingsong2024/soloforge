import { test, expect } from '@playwright/test'
import { closeElectronApp, launchElectronApp, waitForDashboardReady } from './helpers/electron'
import { apiJson } from './helpers/api'

interface WorkspaceItem {
  id: string
  name: string
}

interface BackupPack {
  version: string
  workspaceId: string
  workspaceName: string
  exportedAt: string
  exportedBy: string
  metadata: { hash: string; itemCount: number; exportedAt: string }
  config: { desired?: unknown; actual?: unknown }
}

interface ImportResult {
  success: boolean
  workspaceId?: string
  errors?: string[]
  warnings?: string[]
}

test.describe('备份恢复与回滚演练', () => {
  test('导出 → 导入新 workspace → 数据完整 → 损坏包回滚', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    const sourceName = `E2E-Backup-Source-${Date.now()}`

    try {
      await waitForDashboardReady(context.page)

      // 1. 自建源 workspace（auditedRoute 包装为 { success, data }）
      const created = await apiJson<{ success: boolean; data: WorkspaceItem }>(context.page, '/api/workspaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: sourceName, description: '备份演练源工作区' })
      })
      const source = created.data

      // 2. 写入 DESIRED 快照，让备份包含实际内容
      const snapshotRes = await apiJson<{ success: boolean }>(context.page, `/api/workspaces/${source.id}/snapshots/desired`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config: { models: { defaultModel: 'gpt-4', allowlist: ['gpt-4'] }, tools: { allow: ['read_file'] } }
        })
      })
      expect(snapshotRes.success).toBe(true)

      // 3. 导出备份包
      const exportRes = await apiJson<{ success: boolean; data: BackupPack }>(context.page, '/api/backup/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId: source.id, exportedBy: 'e2e-drill' })
      })
      const pack = exportRes.data
      expect(pack.metadata.hash).toBeTruthy()
      expect(pack.config.desired).toBeTruthy()

      // 4. 导入到全新 workspace
      const importRes = await apiJson<{ success: boolean; data: ImportResult }>(context.page, '/api/backup/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ backupPack: pack, importedBy: 'e2e-drill', createNewWorkspace: true })
      })
      expect(importRes.data.success).toBe(true)
      expect(importRes.data.workspaceId).toBeTruthy()

      // 5. 验证配置快照已还原（DESIRED）——证明新 workspace 数据完整
      const newWorkspaceId = importRes.data.workspaceId!
      const snapshotRes2 = await apiJson<{ success: boolean; data: Array<{ id: string; kind: string }> }>(
        context.page,
        `/api/workspaces/${newWorkspaceId}/snapshots`
      )
      const snapshots = snapshotRes2.data
      expect(snapshots.length).toBeGreaterThanOrEqual(1)
      expect(snapshots.some(s => s.kind === 'DESIRED')).toBe(true)

      // 6. 回滚演练：篡改备份包破坏哈希，导入必须失败
      // importBackup 在哈希校验阶段 early return，不会创建任何 workspace（无半成品残留）
      const tamperedPack = JSON.parse(JSON.stringify(pack)) as BackupPack
      tamperedPack.config.desired = { models: { defaultModel: 'tampered-model' } }

      const failedRes = await apiJson<{ success: boolean; data: ImportResult }>(context.page, '/api/backup/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ backupPack: tamperedPack, importedBy: 'e2e-drill', createNewWorkspace: true })
      })
      expect(failedRes.data.success).toBe(false)
      expect(failedRes.data.errors?.join(' ')).toMatch(/哈希|hash/i)

      // 7. 失败后源数据不受影响：源 workspace 快照仍在
      const sourceRes = await apiJson<{ success: boolean; data: Array<{ id: string; kind: string }> }>(
        context.page,
        `/api/workspaces/${source.id}/snapshots`
      )
      expect(sourceRes.data.some(s => s.kind === 'DESIRED')).toBe(true)
    } finally {
      await closeElectronApp(context)
    }
  })
})
