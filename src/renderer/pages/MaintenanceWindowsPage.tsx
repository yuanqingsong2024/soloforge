import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiFetch, ApiResponse } from '../lib/api'
import { PageHeader } from '../components/ui/PageHeader'
import { SectionCard } from '../components/ui/SectionCard'
import { ThemeCheckbox, ThemeInput, ThemeTextarea } from '../components/ui/FormFields'
import { readWorkspaceId } from '../lib/storage'
import { useToast } from '../components/ui/Toast'

interface MaintenanceWindow {
  id: string
  name: string
  enabled: boolean
  timezone: string
  cronOrRule: string
  notes: string
}

const DEFAULT_WORKSPACE_ID = readWorkspaceId()

export function MaintenanceWindowsPage() {
  const { t } = useTranslation(['maintenance-windows', 'common'])
  const { error: toastError } = useToast()
  const [windows, setWindows] = useState<MaintenanceWindow[]>([])
  const [form, setForm] = useState({
    name: '',
    enabled: true,
    timezone: 'Asia/Shanghai',
    cronOrRule: 'weekly:sun:02:00-04:00',
    notes: ''
  })

  useEffect(() => {
    void refresh()
  }, [])

  const refresh = async () => {
    const json = await apiFetch<ApiResponse<MaintenanceWindow[]>>(`/api/maintenance-windows?workspaceId=${DEFAULT_WORKSPACE_ID}`)
    if (json.success && json.data) setWindows(json.data)
  }

  const saveWindow = async () => {
    const json = await apiFetch<ApiResponse<MaintenanceWindow>>('/api/maintenance-windows', {
      method: 'POST',
      body: JSON.stringify({ workspaceId: DEFAULT_WORKSPACE_ID, ...form })
    })
    if (!json.success) {
      toastError(t('common:errors.saveFailed'), json.error)
      return
    }
    await refresh()
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Maintenance Windows" description={t('maintenance-windows:pageDescription')} />
      <SectionCard title={t('maintenance-windows:createTitle')}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <ThemeInput value={form.name} onChange={e => setForm(prev => ({ ...prev, name: e.target.value }))} placeholder={t('maintenance-windows:placeholderName')} />
          <ThemeInput value={form.timezone} onChange={e => setForm(prev => ({ ...prev, timezone: e.target.value }))} placeholder={t('maintenance-windows:placeholderTimezone')} />
          <ThemeInput value={form.cronOrRule} onChange={e => setForm(prev => ({ ...prev, cronOrRule: e.target.value }))} placeholder="weekly:sun:02:00-04:00" />
          <label className="flex items-center gap-2 text-sm"><ThemeCheckbox checked={form.enabled} onChange={e => setForm(prev => ({ ...prev, enabled: e.target.checked }))} /> {t('maintenance-windows:enabled')}</label>
          <ThemeTextarea value={form.notes} onChange={e => setForm(prev => ({ ...prev, notes: e.target.value }))} rows={4} className="md:col-span-2" />
        </div>
        <div className="mt-4"><button onClick={saveWindow} className="px-4 py-2 rounded-md bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]">{t('maintenance-windows:saveWindow')}</button></div>
      </SectionCard>

      <SectionCard title={t('maintenance-windows:listTitle', { count: windows.length })}>
        <div className="space-y-3">
          {windows.map(item => (
            <div key={item.id} className="border border-[hsl(var(--border))] rounded-md p-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="font-semibold">{item.name}</div>
                  <div className="text-sm text-[hsl(var(--muted-foreground))]">{item.timezone} · {item.cronOrRule}</div>
                  <div className="text-sm text-[hsl(var(--muted-foreground))] mt-1">{item.notes || '—'}</div>
                </div>
                <span className="px-2 py-0.5 rounded-full text-xs bg-[hsl(var(--muted))]">{item.enabled ? t('maintenance-windows:statusEnabled') : t('maintenance-windows:statusDisabled')}</span>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  )
}
