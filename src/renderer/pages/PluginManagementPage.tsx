// ============================================
// SoloForge Plugin Management Page
// 插件管理页面
// ============================================

import { useState, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '../components/ui/PageHeader'
import { SectionCard } from '../components/ui/SectionCard'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { StatusBadge } from '../components/ui/StatusBadge'
import {
  fetchPlugins,
  scanPlugins,
  deletePlugin,
  enablePlugin,
  disablePlugin,
  type PluginApiItem
} from '../lib/plugin-api'

export function PluginManagementPage() {
  const { t } = useTranslation(['plugin-management'])
  const [plugins, setPlugins] = useState<PluginApiItem[]>([])
  const [loading, setLoading] = useState(false)
  const [selectedPlugin, setSelectedPlugin] = useState<PluginApiItem | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadPlugins = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchPlugins()
      setPlugins(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load plugins')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadPlugins()
  }, [loadPlugins])

  const handleScan = async () => {
    setLoading(true)
    try {
      await scanPlugins()
      await loadPlugins()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Scan failed')
    } finally {
      setLoading(false)
    }
  }

  const handleToggle = async (plugin: PluginApiItem) => {
    try {
      if (plugin.enabled) {
        await disablePlugin(plugin.id)
      } else {
        await enablePlugin(plugin.id)
      }
      await loadPlugins()
      if (selectedPlugin?.id === plugin.id) {
        const updated = plugins.find(p => p.id === plugin.id)
        if (updated) setSelectedPlugin({ ...updated, enabled: !plugin.enabled })
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Toggle failed')
    }
  }

  const handleUninstall = async (plugin: PluginApiItem) => {
    if (!confirm(t('plugin-management:uninstallConfirm'))) return
    try {
      await deletePlugin(plugin.id)
      setSelectedPlugin(null)
      await loadPlugins()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Uninstall failed')
    }
  }

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title={t('plugin-management:title')}
        description={t('plugin-management:description')}
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={handleScan} disabled={loading}>
              {t('plugin-management:scan')}
            </Button>
            <Button variant="secondary" onClick={loadPlugins} disabled={loading}>
              {t('plugin-management:refresh')}
            </Button>
          </div>
        }
      />

      {error && (
        <div className="p-3 rounded-lg border border-red-500/50 bg-red-500/10 text-red-500 text-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 插件列表 */}
        <div className="lg:col-span-1">
          <SectionCard title={t('plugin-management:installedPlugins')} className="h-fit">
            {loading && plugins.length === 0 ? (
              <div className="py-8 text-center text-[hsl(var(--muted-foreground))]">
                {t('plugin-management:loading')}
              </div>
            ) : plugins.length === 0 ? (
              <EmptyState message={t('plugin-management:noInstalledPlugins')} />
            ) : (
              <div className="space-y-2">
                {plugins.map(plugin => (
                  <div
                    key={plugin.id}
                    onClick={() => setSelectedPlugin(plugin)}
                    className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                      selectedPlugin?.id === plugin.id
                        ? 'border-[hsl(var(--primary))] bg-[hsl(var(--accent))]'
                        : 'border-[hsl(var(--border))] hover:bg-[hsl(var(--muted))]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-[hsl(var(--foreground))]">{plugin.displayName || plugin.name}</p>
                        <p className="text-xs text-[hsl(var(--muted-foreground))]">v{plugin.version}</p>
                      </div>
                      <StatusBadge
                        label={plugin.enabled ? t('plugin-management:enabled') : t('plugin-management:disabled')}
                        tone={plugin.enabled ? 'success' : 'muted'}
                        size="sm"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>

        {/* 插件详情 */}
        <div className="lg:col-span-2">
          <SectionCard title={t('plugin-management:pluginDetails')} className="h-fit">
            {selectedPlugin ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-lg font-semibold">{selectedPlugin.displayName || selectedPlugin.name}</h3>
                    <p className="text-sm text-[hsl(var(--muted-foreground))]">
                      {selectedPlugin.description || t('plugin-management:noDescription')}
                    </p>
                  </div>
                  <StatusBadge
                    label={selectedPlugin.enabled ? t('plugin-management:enabled') : t('plugin-management:disabled')}
                    tone={selectedPlugin.enabled ? 'success' : 'muted'}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-[hsl(var(--muted-foreground))]">{t('plugin-management:pluginId')}</span>
                    <code className="ml-1 text-[hsl(var(--foreground))]">{selectedPlugin.id}</code>
                  </div>
                  <div>
                    <span className="text-[hsl(var(--muted-foreground))]">{t('plugin-management:pluginName')}</span>
                    <code className="ml-1 text-[hsl(var(--foreground))]">{selectedPlugin.name}</code>
                  </div>
                  <div>
                    <span className="text-[hsl(var(--muted-foreground))]">{t('plugin-management:version')}</span>
                    <span className="ml-1">{selectedPlugin.version}</span>
                  </div>
                  {selectedPlugin.author && (
                    <div>
                      <span className="text-[hsl(var(--muted-foreground))]">{t('plugin-management:author')}</span>
                      <span className="ml-1">{selectedPlugin.author}</span>
                    </div>
                  )}
                  {selectedPlugin.entryPoint && (
                    <div className="col-span-2">
                      <span className="text-[hsl(var(--muted-foreground))]">{t('plugin-management:entryFile')}</span>
                      <code className="ml-1 text-xs">{selectedPlugin.entryPoint}</code>
                    </div>
                  )}
                  {selectedPlugin.homepage && (
                    <div className="col-span-2">
                      <span className="text-[hsl(var(--muted-foreground))]">{t('plugin-management:homepage')}</span>
                      <a
                        href={selectedPlugin.homepage}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ml-1 text-xs text-blue-500 hover:underline"
                      >
                        {selectedPlugin.homepage}
                      </a>
                    </div>
                  )}
                </div>

                {selectedPlugin.builtIn && (
                  <div className="p-3 rounded-lg border border-yellow-500/30 bg-yellow-500/10 text-sm text-yellow-600 dark:text-yellow-400">
                    {t('plugin-management:builtInWarning')}
                  </div>
                )}

                <div className="flex gap-2 pt-4 border-t">
                  <Button onClick={() => handleToggle(selectedPlugin)}>
                    {selectedPlugin.enabled ? t('plugin-management:disablePlugin') : t('plugin-management:enablePlugin')}
                  </Button>
                  {!selectedPlugin.builtIn && (
                    <Button
                      variant="destructive"
                      onClick={() => handleUninstall(selectedPlugin)}
                    >
                      {t('plugin-management:uninstallPlugin')}
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-[hsl(var(--muted-foreground))]">
                {t('plugin-management:selectPluginHint')}
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  )
}
