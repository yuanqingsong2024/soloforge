import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiFetch, ApiResponse } from '../lib/api'
import { PageHeader } from '../components/ui/PageHeader'
import { SectionCard } from '../components/ui/SectionCard'
import { ThemeCheckbox, ThemeInput, ThemeTextarea } from '../components/ui/FormFields'
import { readWorkspaceId } from '../lib/storage'
import { useToast } from '../components/ui/Toast'

interface UpgradePolicy {
  id: string
  name: string
  enabled: boolean
  targetScopeJson: string
  releaseChannelScopeJson: string
  autoDetectUpdates: boolean
  requireBackup: boolean
  requireApproval: boolean
  requireMaintenanceWindow: boolean
  allowAutoRollback: boolean
}

const DEFAULT_WORKSPACE_ID = readWorkspaceId()

export function ReleasePoliciesPage() {
  const { t } = useTranslation('release-policies')
  const { error: toastError } = useToast()
  const [policies, setPolicies] = useState<UpgradePolicy[]>([])
  const [form, setForm] = useState({
    name: '',
    enabled: true,
    targetScopeJson: '{"envTypes":["DEV"]}',
    releaseChannelScopeJson: '{"allowedChannels":["STABLE"]}',
    autoDetectUpdates: true,
    requireBackup: true,
    requireApproval: true,
    requireMaintenanceWindow: false,
    allowAutoRollback: true
  })

  useEffect(() => {
    void (async () => {
      await refresh()
    })()
  }, [])

  const refresh = async () => {
    const json = await apiFetch<ApiResponse<UpgradePolicy[]>>(`/api/upgrade-policies?workspaceId=${DEFAULT_WORKSPACE_ID}`)
    if (json.success && json.data) setPolicies(json.data)
  }

  const savePolicy = async () => {
    const response = await apiFetch<ApiResponse<UpgradePolicy>>('/api/upgrade-policies', {
      method: 'POST',
      body: JSON.stringify({ workspaceId: DEFAULT_WORKSPACE_ID, ...form })
    })
    if (!response.success) {
      toastError(t('release-policies:saveFailed'), response.error)
      return
    }
    await refresh()
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Release Policies" description={t('release-policies:pageDescription')} />
      <SectionCard title={t('release-policies:createTitle')}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <ThemeInput value={form.name} onChange={e => setForm(prev => ({ ...prev, name: e.target.value }))} placeholder={t('release-policies:placeholderName')} />
          <label className="flex items-center gap-2 text-sm"><ThemeCheckbox checked={form.enabled} onChange={e => setForm(prev => ({ ...prev, enabled: e.target.checked }))} /> {t('release-policies:enabled')}</label>
          <ThemeTextarea value={form.targetScopeJson} onChange={e => setForm(prev => ({ ...prev, targetScopeJson: e.target.value }))} rows={4} variant="code" />
          <ThemeTextarea value={form.releaseChannelScopeJson} onChange={e => setForm(prev => ({ ...prev, releaseChannelScopeJson: e.target.value }))} rows={4} variant="code" />
          <label className="flex items-center gap-2 text-sm"><ThemeCheckbox checked={form.autoDetectUpdates} onChange={e => setForm(prev => ({ ...prev, autoDetectUpdates: e.target.checked }))} /> {t('release-policies:autoDetectUpdates')}</label>
          <label className="flex items-center gap-2 text-sm"><ThemeCheckbox checked={form.requireBackup} onChange={e => setForm(prev => ({ ...prev, requireBackup: e.target.checked }))} /> {t('release-policies:requireBackup')}</label>
          <label className="flex items-center gap-2 text-sm"><ThemeCheckbox checked={form.requireApproval} onChange={e => setForm(prev => ({ ...prev, requireApproval: e.target.checked }))} /> {t('release-policies:requireApproval')}</label>
          <label className="flex items-center gap-2 text-sm"><ThemeCheckbox checked={form.requireMaintenanceWindow} onChange={e => setForm(prev => ({ ...prev, requireMaintenanceWindow: e.target.checked }))} /> {t('release-policies:requireMaintenanceWindow')}</label>
          <label className="flex items-center gap-2 text-sm"><ThemeCheckbox checked={form.allowAutoRollback} onChange={e => setForm(prev => ({ ...prev, allowAutoRollback: e.target.checked }))} /> {t('release-policies:allowAutoRollback')}</label>
        </div>
        <div className="mt-4"><button onClick={savePolicy} className="px-4 py-2 rounded-md bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]">{t('release-policies:saveButton')}</button></div>
      </SectionCard>

      <SectionCard title={t('release-policies:policyListTitle', { count: policies.length })}>
        <div className="space-y-3">
          {policies.map(policy => (
            <div key={policy.id} className="border border-[hsl(var(--border))] rounded-md p-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="font-semibold">{policy.name}</div>
                  <div className="text-sm text-[hsl(var(--muted-foreground))]">{t('release-policies:policySummary', {
                    approval: policy.requireApproval ? t('release-policies:yes') : t('release-policies:no'),
                    backup: policy.requireBackup ? t('release-policies:yes') : t('release-policies:no'),
                    maintenance: policy.requireMaintenanceWindow ? t('release-policies:yes') : t('release-policies:no')
                  })}</div>
                </div>
                <span className="px-2 py-0.5 rounded-full text-xs bg-[hsl(var(--muted))]">{policy.enabled ? t('release-policies:enabled') : t('release-policies:disabled')}</span>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  )
}
