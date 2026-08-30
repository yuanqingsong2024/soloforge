import { useEffect, useMemo, useState } from 'react'
import { formatDateTime } from '../lib/i18n-formatters'
import { PageHeader } from '../components/ui/PageHeader'
import { SectionCard } from '../components/ui/SectionCard'
import { apiFetch, ApiResponse } from '../lib/api'
import { EmptyState, Button } from '../components/ui'
import { ThemeCheckbox, ThemeInput, ThemeTextarea } from '../components/ui/FormFields'
import { readWorkspaceId } from '../lib/storage'
import { useToast } from '../components/ui/Toast'
import { ConfirmDialog } from '../components/ui/Dialog'

interface BackupPack {
  version: string
  workspaceId: string
  workspaceName: string
  exportedAt: string
  exportedBy: string
  config: {
    desired?: unknown
    actual?: unknown
  }
  changeRequests?: unknown[]
  metadata: {
    hash: string
    itemCount: number
  }
}

interface ImportResult {
  success: boolean
  workspaceId?: string
  errors: string[]
  warnings: string[]
  credentialsNeeded: string[]
}

interface BackupHistoryItem {
  id: string
  workspaceId: string
  workspaceName: string
  exportedAt: string
  exportedBy: string
  hash: string
  itemCount: number
  traceId: string | null
}

export function BackupRestore() {
  const { success, error: showError, info: showInfo } = useToast()
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const [exportedPackText, setExportedPackText] = useState('')
  const [importPackText, setImportPackText] = useState('')
  const [includeChangeRequests, setIncludeChangeRequests] = useState(true)
  const [includeSnapshots, setIncludeSnapshots] = useState(true)
  const [createNewWorkspace, setCreateNewWorkspace] = useState(true)
  const [targetWorkspaceId, setTargetWorkspaceId] = useState('')
  const [history, setHistory] = useState<BackupHistoryItem[]>([])
  const [showExportConfirm, setShowExportConfirm] = useState(false)
  const [showImportConfirm, setShowImportConfirm] = useState(false)

  const workspaceId = useMemo(() => readWorkspaceId(), [])

  const fetchHistory = async () => {
    try {
      const result = await apiFetch<ApiResponse<BackupHistoryItem[]>>(`/api/backup/history?workspaceId=${encodeURIComponent(workspaceId)}`)
      if (!result.success) {
        throw new Error(result.error)
      }
      setHistory(result.data ?? [])
    } catch (err) {
      console.error('Fetch backup history failed:', err)
    }
  }

  useEffect(() => {
    void fetchHistory()
  }, [workspaceId])

  const handleExportClick = () => {
    setShowExportConfirm(true)
  }

  const handleExport = async () => {
    setShowExportConfirm(false)
    setExporting(true)
    try {
      const result = await apiFetch<ApiResponse<BackupPack>>('/api/backup/export', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId,
          exportedBy: 'admin',
          includeChangeRequests,
          includeSnapshots
        })
      })
      if (!result.success) {
        throw new Error(result.error)
      }

      if (!result.data) {
        throw new Error('导出结果为空')
      }

      setExportedPackText(JSON.stringify(result.data, null, 2))
      await fetchHistory()
      success('导出成功', `Workspace「${result.data.workspaceName}」备份包已生成`)
    } catch (err) {
      showError('导出失败', err instanceof Error ? err.message : String(err))
    } finally {
      setExporting(false)
    }
  }

  const handleCopyExport = async () => {
    if (!exportedPackText) return
    await navigator.clipboard.writeText(exportedPackText)
    showInfo('已复制', '备份包 JSON 已复制到剪贴板')
  }

  const handleImportClick = () => {
    if (!importPackText.trim()) {
      showError('输入错误', '请粘贴备份包 JSON')
      return
    }
    setShowImportConfirm(true)
  }

  const handleImport = async () => {
    setShowImportConfirm(false)
    setImporting(true)
    try {
      const backupPack = JSON.parse(importPackText) as BackupPack
      const result = await apiFetch<ApiResponse<ImportResult>>('/api/backup/import', {
        method: 'POST',
        body: JSON.stringify({
          backupPack,
          importedBy: 'admin',
          createNewWorkspace,
          targetWorkspaceId: createNewWorkspace ? undefined : targetWorkspaceId || undefined
        })
      })
      if (!result.success) {
        throw new Error(result.error)
      }

      if (!result.data) {
        throw new Error('导入结果为空')
      }

      const warnings = result.data.warnings.length > 0 ? result.data.warnings.join('；') : null
      const credentials = result.data.credentialsNeeded.length > 0 ? result.data.credentialsNeeded.join('、') : null
      
      if (warnings || credentials) {
        const parts = ['导入成功']
        if (result.data.workspaceId) parts.push(`Workspace ID：${result.data.workspaceId}`)
        if (warnings) parts.push(`警告：${warnings}`)
        if (credentials) parts.push(`需重新填写凭证：${credentials}`)
        showInfo('导入完成', parts.join('；'))
      } else {
        success('导入成功', result.data.workspaceId ? `Workspace ID：${result.data.workspaceId}` : '备份包已导入')
      }
    } catch (err) {
      showError('导入失败', err instanceof Error ? err.message : String(err))
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="p-6">
      <PageHeader title="备份与恢复" description="按 Workspace 导出/导入脱敏备份包（JSON）" />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard title="导出备份包">
          <div className="space-y-4">
            <div className="p-3 bg-[hsl(var(--muted))] rounded-md text-sm text-[hsl(var(--muted-foreground))]">
              当前 Workspace：<span className="font-mono">{workspaceId}</span>
            </div>

            <label className="flex items-center gap-2 text-sm text-[hsl(var(--foreground))]">
              <ThemeCheckbox checked={includeChangeRequests} onChange={e => setIncludeChangeRequests(e.target.checked)} />
              包含变更单历史
            </label>

            <label className="flex items-center gap-2 text-sm text-[hsl(var(--foreground))]">
              <ThemeCheckbox checked={includeSnapshots} onChange={e => setIncludeSnapshots(e.target.checked)} />
              包含最新快照（DESIRED / ACTUAL）
            </label>

            <div className="flex gap-3">
              <Button onClick={handleExportClick} loading={exporting}>
                生成备份包
              </Button>

              <Button variant="secondary" onClick={handleCopyExport} disabled={!exportedPackText}>
                复制 JSON
              </Button>
            </div>

            <ThemeTextarea
              value={exportedPackText}
              onChange={e => setExportedPackText(e.target.value)}
              placeholder={'点击"生成备份包"后，这里会出现可复制的备份 JSON。'}
              rows={18}
              className="text-xs font-mono"
            />

            <div className="p-3 bg-[hsl(var(--muted))] rounded-md">
              <ul className="text-xs text-[hsl(var(--muted-foreground))] space-y-1 list-disc list-inside">
                <li>导出的是脱敏后的 JSON 备份包，不包含 Keychain 中的明文凭证</li>
                <li>适合跨设备迁移、问题排查和人工审阅</li>
                <li>如需恢复凭证，导入后需重新填写 token / password / edge token</li>
              </ul>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="导入备份包">
          <div className="space-y-4">
            <label className="flex items-center gap-2 text-sm text-[hsl(var(--foreground))]">
              <ThemeCheckbox checked={createNewWorkspace} onChange={e => setCreateNewWorkspace(e.target.checked)} />
              导入为新 Workspace（推荐）
            </label>

            {!createNewWorkspace && (
              <ThemeInput
                type="text"
                value={targetWorkspaceId}
                onChange={e => setTargetWorkspaceId(e.target.value)}
                placeholder="目标 Workspace ID"
                className="text-sm"
              />
            )}

            <ThemeTextarea
              value={importPackText}
              onChange={e => setImportPackText(e.target.value)}
              placeholder="请粘贴导出的备份包 JSON 内容"
              rows={18}
              className="text-xs font-mono"
            />

            <Button className="w-full" onClick={handleImportClick} loading={importing} disabled={!importPackText.trim()}>
              导入备份包
            </Button>

            <div className="p-3 bg-[hsl(var(--muted))] rounded-md">
              <ul className="text-xs text-[hsl(var(--muted-foreground))] space-y-1 list-disc list-inside">
                <li>建议优先导入为新 Workspace，避免覆盖现有数据</li>
                <li>导入后如提示缺少凭证，请到连接设置或相关页面重新填写</li>
                <li>仅支持本系统导出的合法备份包 JSON</li>
              </ul>
            </div>
          </div>
        </SectionCard>
      </div>

      <SectionCard title="备份历史" description="展示当前 Workspace 最近导出的备份记录。" className="mt-6" testId="backup-history">
        <div className="space-y-3">
          {history.length === 0 ? (
            <EmptyState message="暂无备份历史" />
          ) : (
            history.map(item => (
              <div key={item.id} data-testid={`backup-history-item-${item.id}`} className="border border-[hsl(var(--border))] rounded-md p-4">
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                  <div>
                    <div className="text-sm font-medium text-[hsl(var(--foreground))]">{item.workspaceName}</div>
                    <div className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
                      导出人：{item.exportedBy} · 条目数：{item.itemCount} · {formatDateTime(item.exportedAt)}
                    </div>
                  </div>
                  <div className="text-xs font-mono text-[hsl(var(--muted-foreground))] break-all">
                    {item.hash || '无哈希'}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </SectionCard>

      <ConfirmDialog
        open={showExportConfirm}
        onClose={() => setShowExportConfirm(false)}
        onConfirm={handleExport}
        title="确认导出备份"
        description="确定要导出当前 Workspace 的备份包吗？"
        confirmText="确认导出"
        variant="default"
        loading={exporting}
      />

      <ConfirmDialog
        open={showImportConfirm}
        onClose={() => setShowImportConfirm(false)}
        onConfirm={handleImport}
        title="确认导入备份"
        description="警告：导入会写入 Workspace 数据，确定继续吗？"
        confirmText="确认导入"
        variant="warning"
        loading={importing}
      />
    </div>
  )
}
