import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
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
  const { t } = useTranslation()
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
        throw new Error(t('backup-restore:errors.exportResultEmpty'))
      }

      setExportedPackText(JSON.stringify(result.data, null, 2))
      await fetchHistory()
      success(
        t('backup-restore:toast.exportSuccessTitle'),
        t('backup-restore:toast.exportSuccessMessage', { workspaceName: result.data.workspaceName })
      )
    } catch (err) {
      showError(t('backup-restore:toast.exportFailedTitle'), err instanceof Error ? err.message : String(err))
    } finally {
      setExporting(false)
    }
  }

  const handleCopyExport = async () => {
    if (!exportedPackText) return
    await navigator.clipboard.writeText(exportedPackText)
    showInfo(t('backup-restore:toast.copiedTitle'), t('backup-restore:toast.copiedMessage'))
  }

  const handleImportClick = () => {
    if (!importPackText.trim()) {
      showError(t('backup-restore:toast.inputErrorTitle'), t('backup-restore:toast.inputErrorMessage'))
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
        throw new Error(t('backup-restore:errors.importResultEmpty'))
      }

      const semicolon = t('backup-restore:separators.semicolon')
      const warnings = result.data.warnings.length > 0 ? result.data.warnings.join(semicolon) : null
      const credentials = result.data.credentialsNeeded.length > 0 ? result.data.credentialsNeeded.join(t('backup-restore:separators.ideographicComma')) : null

      if (warnings || credentials) {
        const parts: string[] = [t('backup-restore:toast.importSuccessTitle')]
        if (result.data.workspaceId) parts.push(t('backup-restore:toast.importWorkspaceId', { workspaceId: result.data.workspaceId }))
        if (warnings) parts.push(t('backup-restore:toast.importWarnings', { warnings }))
        if (credentials) parts.push(t('backup-restore:toast.importCredentials', { credentials }))
        showInfo(t('backup-restore:toast.importCompletedTitle'), parts.join(semicolon))
      } else {
        const message = result.data.workspaceId
          ? t('backup-restore:toast.importWorkspaceId', { workspaceId: result.data.workspaceId })
          : t('backup-restore:toast.importSuccessSimple')
        success(t('backup-restore:toast.importSuccessTitle'), message)
      }
    } catch (err) {
      showError(t('backup-restore:toast.importFailedTitle'), err instanceof Error ? err.message : String(err))
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="p-6">
      <PageHeader title={t('backup-restore:page.title')} description={t('backup-restore:page.description')} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard title={t('backup-restore:exportSection.title')}>
          <div className="space-y-4">
            <div className="p-3 bg-[hsl(var(--muted))] rounded-md text-sm text-[hsl(var(--muted-foreground))]">
              {t('backup-restore:exportSection.currentWorkspace')}<span className="font-mono">{workspaceId}</span>
            </div>

            <label className="flex items-center gap-2 text-sm text-[hsl(var(--foreground))]">
              <ThemeCheckbox checked={includeChangeRequests} onChange={e => setIncludeChangeRequests(e.target.checked)} />
              {t('backup-restore:exportSection.includeChangeRequests')}
            </label>

            <label className="flex items-center gap-2 text-sm text-[hsl(var(--foreground))]">
              <ThemeCheckbox checked={includeSnapshots} onChange={e => setIncludeSnapshots(e.target.checked)} />
              {t('backup-restore:exportSection.includeSnapshots')}
            </label>

            <div className="flex gap-3">
              <Button onClick={handleExportClick} loading={exporting}>
                {t('backup-restore:exportSection.generateButton')}
              </Button>

              <Button variant="secondary" onClick={handleCopyExport} disabled={!exportedPackText}>
                {t('backup-restore:exportSection.copyJsonButton')}
              </Button>
            </div>

            <ThemeTextarea
              value={exportedPackText}
              onChange={e => setExportedPackText(e.target.value)}
              placeholder={t('backup-restore:exportSection.placeholder')}
              rows={18}
              className="text-xs font-mono"
            />

            <div className="p-3 bg-[hsl(var(--muted))] rounded-md">
              <ul className="text-xs text-[hsl(var(--muted-foreground))] space-y-1 list-disc list-inside">
                <li>{t('backup-restore:exportSection.tips.tip1')}</li>
                <li>{t('backup-restore:exportSection.tips.tip2')}</li>
                <li>{t('backup-restore:exportSection.tips.tip3')}</li>
              </ul>
            </div>
          </div>
        </SectionCard>

        <SectionCard title={t('backup-restore:importSection.title')}>
          <div className="space-y-4">
            <label className="flex items-center gap-2 text-sm text-[hsl(var(--foreground))]">
              <ThemeCheckbox checked={createNewWorkspace} onChange={e => setCreateNewWorkspace(e.target.checked)} />
              {t('backup-restore:importSection.importAsNewWorkspace')}
            </label>

            {!createNewWorkspace && (
              <ThemeInput
                type="text"
                value={targetWorkspaceId}
                onChange={e => setTargetWorkspaceId(e.target.value)}
                placeholder={t('backup-restore:importSection.targetWorkspacePlaceholder')}
                className="text-sm"
              />
            )}

            <ThemeTextarea
              value={importPackText}
              onChange={e => setImportPackText(e.target.value)}
              placeholder={t('backup-restore:importSection.placeholder')}
              rows={18}
              className="text-xs font-mono"
            />

            <Button className="w-full" onClick={handleImportClick} loading={importing} disabled={!importPackText.trim()}>
              {t('backup-restore:importSection.importButton')}
            </Button>

            <div className="p-3 bg-[hsl(var(--muted))] rounded-md">
              <ul className="text-xs text-[hsl(var(--muted-foreground))] space-y-1 list-disc list-inside">
                <li>{t('backup-restore:importSection.tips.tip1')}</li>
                <li>{t('backup-restore:importSection.tips.tip2')}</li>
                <li>{t('backup-restore:importSection.tips.tip3')}</li>
              </ul>
            </div>
          </div>
        </SectionCard>
      </div>

      <SectionCard title={t('backup-restore:history.title')} description={t('backup-restore:history.description')} className="mt-6" testId="backup-history">
        <div className="space-y-3">
          {history.length === 0 ? (
            <EmptyState message={t('backup-restore:history.empty')} />
          ) : (
            history.map(item => (
              <div key={item.id} data-testid={`backup-history-item-${item.id}`} className="border border-[hsl(var(--border))] rounded-md p-4">
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                  <div>
                    <div className="text-sm font-medium text-[hsl(var(--foreground))]">{item.workspaceName}</div>
                    <div className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
                      {t('backup-restore:history.itemMeta', { exportedBy: item.exportedBy, itemCount: item.itemCount, exportedAt: formatDateTime(item.exportedAt) })}
                    </div>
                  </div>
                  <div className="text-xs font-mono text-[hsl(var(--muted-foreground))] break-all">
                    {item.hash || t('backup-restore:history.noHash')}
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
        title={t('backup-restore:confirmExport.title')}
        description={t('backup-restore:confirmExport.description')}
        confirmText={t('backup-restore:confirmExport.confirmText')}
        variant="default"
        loading={exporting}
      />

      <ConfirmDialog
        open={showImportConfirm}
        onClose={() => setShowImportConfirm(false)}
        onConfirm={handleImport}
        title={t('backup-restore:confirmImport.title')}
        description={t('backup-restore:confirmImport.description')}
        confirmText={t('backup-restore:confirmImport.confirmText')}
        variant="warning"
        loading={importing}
      />
    </div>
  )
}
