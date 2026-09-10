import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { apiFetch } from '../lib/api'
import { readWorkspaceId } from '../lib/storage'
import { useToast } from '../components/ui/Toast'
import { PageHeader } from '../components/ui/PageHeader'
import { SectionCard } from '../components/ui/SectionCard'
import { PageTabs } from '../components/ui/PageContainer'
import { PendingApprovalNotice } from '../components/ui/PendingApprovalNotice'
import { FileUpload } from '../components/ui/Wizard'
import { Button } from '../components/ui'

interface ExportType {
  id: string
  label: string
  description: string
}

interface ExportResponse {
  success: boolean
  status?: string
  approvalId?: string
  data?: string
  error?: string
}

interface ImportResponse {
  success: boolean
  status?: string
  approvalId?: string
  data?: { success: boolean }
  error?: string
}

interface ValidationSummary {
  version?: string
  exportedAt?: string
  sourceWorkspace?: string
  sourceWorkspaceName?: string
  dataStats: Record<string, number>
}

interface PendingRequest {
  approvalId: string
  kind: 'export' | 'import'
}

function downloadJson(content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `soloforge-export-${new Date().toISOString().slice(0, 10)}.json`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function ImportExport() {
  const { t } = useTranslation(['import-export', 'common'])
  const navigate = useNavigate()
  const { success: showSuccess, error: showError, warning: showWarning } = useToast()
  const [activeTab, setActiveTab] = useState<'export' | 'import'>('export')
  const [exportTypes, setExportTypes] = useState<ExportType[]>([])
  const [selectedTypes, setSelectedTypes] = useState<Set<string>>(new Set(['all']))
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const [validating, setValidating] = useState(false)
  const [importJson, setImportJson] = useState<string | null>(null)
  const [validation, setValidation] = useState<ValidationSummary | null>(null)
  const [importComplete, setImportComplete] = useState(false)
  const [pending, setPending] = useState<PendingRequest | null>(null)

  useEffect(() => {
    void (async () => {
      try {
        const response = await apiFetch<{ success: boolean; data?: { types?: ExportType[] } }>('/api/export/types')
        if (response.success) {
          setExportTypes(response.data?.types ?? [])
        }
      } catch (error) {
        console.error('Failed to load export types:', error)
      }
    })()
  }, [])

  const toggleType = (id: string) => {
    setSelectedTypes(previous => {
      if (id === 'all') return new Set(['all'])
      const next = new Set(previous)
      next.delete('all')
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next.size > 0 ? next : new Set(['all'])
    })
  }

  const exportData = useCallback(async () => {
    setExporting(true)
    setPending(null)
    try {
      const params = new URLSearchParams({
        workspaceId: readWorkspaceId(),
        dataTypes: selectedTypes.has('all') ? 'all' : Array.from(selectedTypes).join(','),
        format: 'json'
      })
      const response = await apiFetch<ExportResponse>(`/api/export?${params.toString()}`)
      if (response.status === 'pending_approval' && response.approvalId) {
        setPending({ approvalId: response.approvalId, kind: 'export' })
        showWarning(t('import-export:approval.pendingTitle'), t('import-export:approval.pendingDescription'))
        return
      }
      if (response.success && response.data) {
        downloadJson(response.data)
        showSuccess(t('import-export:export.successTitle'), t('import-export:export.successDesc'))
      }
    } catch (error) {
      showError(t('import-export:toast.exportFailed'), error instanceof Error ? error.message : String(error))
    } finally {
      setExporting(false)
    }
  }, [selectedTypes, showError, showSuccess, showWarning, t])

  const handleFileSelect = useCallback((file: File) => {
    const reader = new FileReader()
    reader.onload = event => {
      const content = typeof event.target?.result === 'string' ? event.target.result : ''
      try {
        JSON.parse(content)
        setImportJson(content)
        setValidation(null)
        setImportComplete(false)
      } catch {
        setImportJson(null)
        setValidation(null)
        showError(t('import-export:import.invalidFile'))
      }
    }
    reader.onerror = () => showError(t('import-export:toast.fileReadFailed'))
    reader.readAsText(file)
  }, [showError, t])

  const validateImport = useCallback(async () => {
    if (!importJson) {
      showError(t('import-export:import.noFile'))
      return
    }
    setValidating(true)
    try {
      const response = await apiFetch<{ success: boolean; data?: ValidationSummary; error?: string }>('/api/import/validate', {
        method: 'POST',
        body: JSON.stringify({ jsonData: importJson })
      })
      if (!response.success || !response.data) throw new Error(response.error || t('import-export:toast.validateFailed'))
      setValidation(response.data)
    } catch (error) {
      showError(t('import-export:toast.validateFailed'), error instanceof Error ? error.message : String(error))
    } finally {
      setValidating(false)
    }
  }, [importJson, showError, t])

  const importData = useCallback(async () => {
    if (!importJson) return
    setImporting(true)
    setPending(null)
    try {
      const response = await apiFetch<ImportResponse>('/api/import', {
        method: 'POST',
        body: JSON.stringify({
          jsonData: importJson,
          options: { conflictStrategy: 'skip', dataTypes: ['all'], workspaceId: readWorkspaceId() }
        })
      })
      if (response.status === 'pending_approval' && response.approvalId) {
        setPending({ approvalId: response.approvalId, kind: 'import' })
        showWarning(t('import-export:approval.pendingTitle'), t('import-export:approval.pendingDescription'))
        return
      }
      if (response.success && response.data?.success) {
        setImportComplete(true)
        showSuccess(t('import-export:import.successTitle'), t('import-export:import.successDesc'))
      }
    } catch (error) {
      showError(t('import-export:toast.importFailed'), error instanceof Error ? error.message : String(error))
    } finally {
      setImporting(false)
    }
  }, [importJson, showError, showSuccess, showWarning, t])

  return (
    <div>
      <PageHeader title={t('import-export:pageTitle')} description={t('import-export:pageDescription')} />
      <PageTabs
        className="mb-6"
        items={[
          { key: 'export', label: t('import-export:tabs.export') },
          { key: 'import', label: t('import-export:tabs.import') }
        ]}
        activeKey={activeTab}
        onChange={key => {
          setActiveTab(key as 'export' | 'import')
          setPending(null)
        }}
      />

      {pending && (
        <PendingApprovalNotice
          className="mb-6"
          title={t('import-export:approval.pendingTitle')}
          description={`${t(`import-export:${pending.kind}.approvalDescription`)} (ID: ${pending.approvalId})`}
          primaryActionLabel={t(`import-export:${pending.kind}.goApproval`)}
          secondaryActionLabel={t(`import-export:${pending.kind}.retry`)}
          onPrimaryAction={() => navigate('/approvals')}
          onSecondaryAction={() => void (pending.kind === 'export' ? exportData() : importData())}
        />
      )}

      {activeTab === 'export' ? (
        <SectionCard>
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold text-[hsl(var(--foreground))]">{t('import-export:export.title')}</h2>
              <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">{t('import-export:export.description')}</p>
            </div>
            <div>
              <h3 className="mb-3 text-sm font-semibold text-[hsl(var(--foreground))]">{t('import-export:export.selectTypes')}</h3>
              {exportTypes.length === 0 ? (
                <p className="text-sm text-[hsl(var(--muted-foreground))]">{t('import-export:export.emptyTypes')}</p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {exportTypes.map(type => (
                    <label key={type.id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-[hsl(var(--border))] p-4 hover:bg-[hsl(var(--muted))]">
                      <input
                        type="checkbox"
                        checked={selectedTypes.has(type.id)}
                        onChange={() => toggleType(type.id)}
                        className="mt-1 h-4 w-4 accent-[hsl(var(--primary))]"
                      />
                      <span>
                        <span className="block text-sm font-medium text-[hsl(var(--foreground))]">{type.label}</span>
                        <span className="mt-1 block text-xs text-[hsl(var(--muted-foreground))]">{type.description}</span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
            <p className="text-sm text-[hsl(var(--muted-foreground))]">{t('import-export:export.approvalHint')}</p>
            <Button onClick={() => void exportData()} loading={exporting} disabled={exportTypes.length === 0}>
              {t('import-export:export.exportButton')}
            </Button>
          </div>
        </SectionCard>
      ) : (
        <div className="space-y-6">
          <SectionCard>
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-[hsl(var(--foreground))]">{t('import-export:import.title')}</h2>
                <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">{t('import-export:import.description')}</p>
              </div>
              <FileUpload accept=".json" onFileSelect={handleFileSelect} label={t('import-export:import.selectFile')} disabled={importing || validating} />
              <div className="flex flex-wrap gap-3">
                <Button variant="secondary" onClick={() => void validateImport()} loading={validating} disabled={!importJson || importing}>
                  {t('import-export:import.validateButton')}
                </Button>
                <Button onClick={() => void importData()} loading={importing} disabled={!validation || importComplete || validating}>
                  {t('import-export:import.importButton')}
                </Button>
              </div>
              <p className="text-sm text-[hsl(var(--muted-foreground))]">{t('import-export:import.approvalHint')}</p>
            </div>
          </SectionCard>

          {validation && (
            <SectionCard>
              <h2 className="mb-4 text-lg font-semibold text-[hsl(var(--foreground))]">{t('import-export:import.validateResult')}</h2>
              <dl className="grid gap-3 text-sm md:grid-cols-2">
                <div><dt className="text-[hsl(var(--muted-foreground))]">{t('import-export:import.version')}</dt><dd className="mt-1">{validation.version || '-'}</dd></div>
                <div><dt className="text-[hsl(var(--muted-foreground))]">{t('import-export:import.exportedAt')}</dt><dd className="mt-1">{validation.exportedAt || '-'}</dd></div>
                <div><dt className="text-[hsl(var(--muted-foreground))]">{t('import-export:import.sourceWorkspace')}</dt><dd className="mt-1 break-all font-mono text-xs">{validation.sourceWorkspace || '-'}</dd></div>
                <div><dt className="text-[hsl(var(--muted-foreground))]">{t('import-export:import.sourceWorkspaceName')}</dt><dd className="mt-1">{validation.sourceWorkspaceName || '-'}</dd></div>
              </dl>
              <div className="mt-5">
                <h3 className="mb-2 text-sm font-semibold text-[hsl(var(--foreground))]">{t('import-export:import.dataStats')}</h3>
                <div className="divide-y divide-[hsl(var(--border))] rounded-lg border border-[hsl(var(--border))]">
                  {Object.entries(validation.dataStats).map(([key, count]) => (
                    <div key={key} className="flex items-center justify-between px-4 py-2 text-sm">
                      <span>{key}</span><span className="font-mono">{count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </SectionCard>
          )}
        </div>
      )}
    </div>
  )
}
