import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiFetch, ApiResponse } from '../lib/api'
import { PageHeader } from '../components/ui/PageHeader'
import { SectionCard } from '../components/ui/SectionCard'
import { LoadingState } from '../components/ui/LoadingState'
import { ThemeInput, ThemeSelect, ThemeTextarea } from '../components/ui/FormFields'
import { readWorkspaceId } from '../lib/storage'
import { useToast } from '../components/ui/Toast'

interface VersionCatalogItem {
  id: string
  workspaceId: string
  component: string
  version: string
  releaseChannel: string
  source: string
  metadataJson: string
  releaseNotesSummary: string
  createdAt: string
}

interface InstalledVersionItem {
  id: string
  targetId: string
  component: string
  installedVersion: string
  detectedAt: string
  source: string
  detailsJson: string
  target: {
    id: string
    name: string
    targetType: string
    envType: string
  }
}

interface DeploymentTarget {
  id: string
  name: string
  targetType: string
  envType: string
}

const DEFAULT_WORKSPACE_ID = readWorkspaceId()

export function ReleasesPage() {
  const { t } = useTranslation(['releases', 'common'])
  const { success, error: toastError } = useToast()
  const [loading, setLoading] = useState(true)
  const [catalog, setCatalog] = useState<VersionCatalogItem[]>([])
  const [installed, setInstalled] = useState<InstalledVersionItem[]>([])
  const [targets, setTargets] = useState<DeploymentTarget[]>([])
  const [catalogForm, setCatalogForm] = useState({
    component: 'GATEWAY',
    version: '',
    releaseChannel: 'STABLE',
    source: 'MANUAL',
    metadataJson: '{}',
    releaseNotesSummary: ''
  })
  const [manifestText, setManifestText] = useState(`[
  {
    "component": "GATEWAY",
    "version": "0.9.2",
    "releaseChannel": "STABLE",
    "source": "LOCAL_MANIFEST",
    "metadataJson": "{}",
    "releaseNotesSummary": "${t('releases:manifestExample')}"
  }
]`)

  useEffect(() => {
    void (async () => {
      await refreshAll()
      setLoading(false)
    })()
  }, [])

  const refreshAll = async () => {
    const [catalogRes, installedRes, targetRes] = await Promise.all([
      apiFetch<ApiResponse<VersionCatalogItem[]>>(`/api/version-catalog?workspaceId=${DEFAULT_WORKSPACE_ID}`),
      apiFetch<ApiResponse<InstalledVersionItem[]>>(`/api/installed-versions?workspaceId=${DEFAULT_WORKSPACE_ID}`),
      apiFetch<DeploymentTarget[]>(`/api/deployment-targets?workspaceId=${DEFAULT_WORKSPACE_ID}`)
    ])

    setCatalog(Array.isArray(catalogRes.data) ? catalogRes.data : [])
    setInstalled(Array.isArray(installedRes.data) ? installedRes.data : [])
    setTargets(Array.isArray(targetRes) ? targetRes : [])
  }

  const latestByComponent = useMemo(() => {
    const map = new Map<string, VersionCatalogItem>()
    for (const item of catalog) {
      const existing = map.get(item.component)
      if (!existing) {
        map.set(item.component, item)
        continue
      }
      if (item.createdAt > existing.createdAt) {
        map.set(item.component, item)
      }
    }
    return map
  }, [catalog])

  const renderInstalledVersionRow = (item: InstalledVersionItem, latest?: VersionCatalogItem) => (
    <tr key={item.id} className="border-b border-[hsl(var(--border))]">
      <td className="py-2 pr-4">{item.component}</td>
      <td className="py-2 pr-4 font-mono">{item.installedVersion}</td>
      <td className="py-2 pr-4 font-mono">{latest?.version || '—'}</td>
      <td className="py-2 pr-4">
        {latest && latest.version !== item.installedVersion ? (
          <span className="text-[hsl(var(--google-yellow))]">{t('releases:upgradeable')}</span>
        ) : (
          <span className="text-[hsl(var(--success))]">{t('releases:upToDate')}</span>
        )}
      </td>
    </tr>
  )

  const renderCatalogRow = (item: VersionCatalogItem) => (
    <tr key={item.id} className="border-b border-[hsl(var(--border))] align-top">
      <td className="py-3 pr-4 font-medium">{item.component}</td>
      <td className="py-3 pr-4 font-mono">{item.version}</td>
      <td className="py-3 pr-4">{item.releaseChannel}</td>
      <td className="py-3 pr-4">{item.source}</td>
      <td className="py-3 pr-4 text-[hsl(var(--muted-foreground))]">{item.releaseNotesSummary || '—'}</td>
    </tr>
  )

  const renderInstalledTargetCard = (target: DeploymentTarget) => {
    const rows = installed.filter(item => item.targetId === target.id)
    const component = target.targetType.includes('DOCKER') ? 'DOCKER_IMAGE' : 'GATEWAY'
    const latest = latestByComponent.get(component)

    return (
      <div key={target.id} className="border border-[hsl(var(--border))] rounded-md p-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-base font-semibold text-[hsl(var(--foreground))]">{target.name}</div>
            <div className="text-sm text-[hsl(var(--muted-foreground))]">{target.targetType} · {target.envType}</div>
          </div>
          <button onClick={() => handleDetect(target.id)} className="px-3 py-2 text-sm rounded-md bg-[hsl(var(--muted))] hover:opacity-90">{t('releases:redetect')}</button>
        </div>

        {rows.length === 0 ? (
          <div className="mt-4 text-sm text-[hsl(var(--muted-foreground))]">{t('releases:noInstalledVersion')}</div>
        ) : (
          <div className="mt-4 overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[hsl(var(--border))] text-left text-[hsl(var(--muted-foreground))]">
                  <th className="py-2 pr-4">{t('releases:thComponent')}</th>
                  <th className="py-2 pr-4">{t('releases:thCurrentVersion')}</th>
                  <th className="py-2 pr-4">{t('releases:thSuggestedTarget')}</th>
                  <th className="py-2 pr-4">{t('releases:thStatus')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(item => renderInstalledVersionRow(item, latest))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    )
  }

  const handleCreateCatalog = async () => {
    const response = await apiFetch<ApiResponse<VersionCatalogItem>>('/api/version-catalog', {
      method: 'POST',
      body: JSON.stringify({
        workspaceId: DEFAULT_WORKSPACE_ID,
        ...catalogForm
      })
    })
    if (!response.success) {
      toastError(t('common:errors.saveFailed'), response.error)
      return
    }
    setCatalogForm(prev => ({ ...prev, version: '', releaseNotesSummary: '' }))
    await refreshAll()
  }

  const handleImportManifest = async () => {
    try {
      const parsed = JSON.parse(manifestText) as Array<Record<string, string>>
      const response = await apiFetch<ApiResponse<{ count: number }>>('/api/version-catalog/import', {
        method: 'POST',
        body: JSON.stringify({ workspaceId: DEFAULT_WORKSPACE_ID, items: parsed })
      })
      if (!response.success) {
        toastError(t('common:errors.saveFailed'), response.error)
        return
      }
      await refreshAll()
      success(t('releases:importedCount', { count: response.data?.count ?? 0 }))
    } catch (error) {
      toastError(t('releases:manifestParseFailed'), error instanceof Error ? error.message : undefined)
    }
  }

  const handleDetect = async (targetId: string) => {
    const response = await apiFetch<ApiResponse<InstalledVersionItem>>('/api/installed-versions/detect', {
      method: 'POST',
      body: JSON.stringify({ workspaceId: DEFAULT_WORKSPACE_ID, targetId })
    })
    if (!response.success) {
      toastError(t('common:errors.loadFailed'), response.error)
      return
    }
    await refreshAll()
  }

  if (loading) {
    return <LoadingState message={t('releases:loading')} />
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Releases"
        description={t('releases:pageDescription')}
        actions={
          <button
            onClick={() => refreshAll()}
            className="px-4 py-2 rounded-md bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] hover:opacity-90"
          >
            {t('releases:refresh')}
          </button>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <SectionCard title={t('releases:manualEntryTitle')} description={t('releases:manualEntryDescription')}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <ThemeSelect value={catalogForm.component} onChange={e => setCatalogForm(prev => ({ ...prev, component: e.target.value }))}>
              <option value="OPENCLAW">OPENCLAW</option>
              <option value="GATEWAY">GATEWAY</option>
              <option value="DOCKER_IMAGE">DOCKER_IMAGE</option>
              <option value="RUNNER">RUNNER</option>
              <option value="CUSTOM">CUSTOM</option>
            </ThemeSelect>
            <ThemeInput value={catalogForm.version} onChange={e => setCatalogForm(prev => ({ ...prev, version: e.target.value }))} placeholder={t('releases:placeholderVersionTag')} />
            <ThemeSelect value={catalogForm.releaseChannel} onChange={e => setCatalogForm(prev => ({ ...prev, releaseChannel: e.target.value }))}>
              <option value="STABLE">STABLE</option>
              <option value="BETA">BETA</option>
              <option value="PINNED">PINNED</option>
              <option value="CUSTOM">CUSTOM</option>
            </ThemeSelect>
            <ThemeInput value={catalogForm.source} onChange={e => setCatalogForm(prev => ({ ...prev, source: e.target.value }))} placeholder={t('releases:placeholderSource')} />
            <ThemeTextarea value={catalogForm.metadataJson} onChange={e => setCatalogForm(prev => ({ ...prev, metadataJson: e.target.value }))} rows={4} variant="code" className="md:col-span-2" />
            <ThemeTextarea value={catalogForm.releaseNotesSummary} onChange={e => setCatalogForm(prev => ({ ...prev, releaseNotesSummary: e.target.value }))} placeholder={t('releases:placeholderReleaseNotes')} rows={3} fieldShape="soft" className="md:col-span-2" />
          </div>
          <div className="mt-4">
            <button onClick={handleCreateCatalog} className="px-4 py-2 rounded-md bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] hover:opacity-90">{t('releases:submitCatalogEntry')}</button>
          </div>
        </SectionCard>

        <SectionCard title={t('releases:importTitle')} description={t('releases:importDescription')}>
          <ThemeTextarea value={manifestText} onChange={e => setManifestText(e.target.value)} rows={14} variant="code" className="w-full" />
          <div className="mt-4">
            <button onClick={handleImportManifest} className="px-4 py-2 rounded-md bg-[hsl(var(--muted))] hover:opacity-90">{t('releases:importButton')}</button>
          </div>
        </SectionCard>
      </div>

      <SectionCard title={t('releases:catalogTitle', { count: catalog.length })} description={t('releases:catalogDescription')}>
        <div className="overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[hsl(var(--border))] text-left text-[hsl(var(--muted-foreground))]">
                <th className="py-3 pr-4">{t('releases:thComponent')}</th>
                <th className="py-3 pr-4">{t('releases:thVersion')}</th>
                <th className="py-3 pr-4">{t('releases:thChannel')}</th>
                <th className="py-3 pr-4">{t('releases:thSource')}</th>
                <th className="py-3 pr-4">{t('releases:thSummary')}</th>
              </tr>
            </thead>
            <tbody>
              {catalog.map(item => renderCatalogRow(item))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard title={t('releases:installedTitle', { count: installed.length })} description={t('releases:installedDescription')}>
        <div className="space-y-4">
          {targets.map(target => renderInstalledTargetCard(target))}
        </div>
      </SectionCard>
    </div>
  )
}
