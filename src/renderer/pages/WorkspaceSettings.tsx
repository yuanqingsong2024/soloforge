import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDateTime } from '../lib/i18n-formatters'
import { apiFetch } from '../lib/api'
import { LoadingState, Button } from '../components/ui'
import { EmptyState } from '../components/ui/EmptyState'
import { StatusBadge } from '../components/ui/StatusBadge'
import { ThemeCheckbox, ThemeSelect } from '../components/ui/FormFields'
import { readWorkspaceId } from '../lib/storage'

interface Workspace {
  id: string
  name: string
  description: string
  envType: string
  isReadOnlyDefault: boolean
  unlockUntil: string | null
  createdAt: string
  updatedAt: string
}

interface ActionResult {
  success?: boolean
  status?: string
  approvalId?: string
  message?: string
  error?: string
}

function getActionErrorMessage(result: ActionResult, fallback: string) {
  return result.error || result.message || fallback
}

export function WorkspaceSettings() {
  const { t } = useTranslation('workspace-settings')
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [unlocking, setUnlocking] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // 表单状态
  const [envType, setEnvType] = useState<'DEV' | 'STAGING' | 'PROD'>('DEV')
  const [isReadOnly, setIsReadOnly] = useState(false)
  const [unlockDuration, setUnlockDuration] = useState<15 | 30 | 60>(15)
  const actionButtonClass = 'inline-flex w-full shrink-0 items-center justify-center rounded-full px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-opacity disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:min-w-[5.5rem]'
  const actionRowClass = 'flex flex-col gap-3 sm:flex-row sm:items-center'
  const selectControlClass = 'w-full rounded-full px-4 py-2.5 text-sm sm:w-80'

  useEffect(() => {
    void (async () => {
      await fetchWorkspace()
    })()
  }, [])

  const fetchWorkspace = async () => {
    try {
      setLoading(true)
      const workspaceId = readWorkspaceId()
      const data = await apiFetch<Workspace>(`/api/workspaces/${workspaceId}`)
      setWorkspace(data)
      setEnvType((data.envType || 'DEV') as 'DEV' | 'STAGING' | 'PROD')
      setIsReadOnly(data.isReadOnlyDefault || false)
    } catch (error) {
      console.error('Failed to fetch workspace:', error)
      setMessage({ type: 'error', text: t('workspace-settings:errors.fetchWorkspace') })
    } finally {
      setLoading(false)
    }
  }

  const handleUpdateEnvType = async () => {
    if (!workspace) return
    try {
      setSaving(true)
      setMessage(null)
      const result = await apiFetch<ActionResult>(`/api/workspaces/${workspace.id}/env-type`, {
        method: 'PUT',
        body: JSON.stringify({ envType })
      })
      if (result.status === 'pending_approval') {
        setMessage({ type: 'success', text: t('workspace-settings:messages.envChangeSubmittedApproval', { approvalId: result.approvalId }) })
      } else if (result.success) {
        setMessage({ type: 'success', text: t('workspace-settings:messages.envTypeUpdated') })
        await fetchWorkspace()
      } else {
        setMessage({ type: 'error', text: getActionErrorMessage(result, t('workspace-settings:messages.updateFailed')) })
      }
    } catch (error) {
      console.error('Failed to update environment type:', error)
      setMessage({ type: 'error', text: t('workspace-settings:errors.updateEnvTypeFailed') })
    } finally {
      setSaving(false)
    }
  }

  const handleUpdateReadOnly = async () => {
    if (!workspace) return
    try {
      setSaving(true)
      setMessage(null)
      const result = await apiFetch<ActionResult>(`/api/workspaces/${workspace.id}/read-only`, {
        method: 'PUT',
        body: JSON.stringify({ isReadOnlyDefault: isReadOnly })
      })
      if (result.success) {
        setMessage({ type: 'success', text: t('workspace-settings:messages.readOnlyUpdated') })
        await fetchWorkspace()
      } else {
        setMessage({ type: 'error', text: getActionErrorMessage(result, t('workspace-settings:messages.updateFailed')) })
      }
    } catch (error) {
      console.error('Failed to update read-only mode:', error)
      setMessage({ type: 'error', text: t('workspace-settings:errors.updateReadOnlyFailed') })
    } finally {
      setSaving(false)
    }
  }

  const handleUnlock = async () => {
    if (!workspace) return
    try {
      setUnlocking(true)
      setMessage(null)
      const result = await apiFetch<ActionResult>(`/api/workspaces/${workspace.id}/unlock`, {
        method: 'POST',
        body: JSON.stringify({ durationMinutes: unlockDuration })
      })
      if (result.status === 'pending_approval') {
        setMessage({ type: 'success', text: t('workspace-settings:messages.unlockSubmittedApproval', { approvalId: result.approvalId }) })
      } else if (result.success) {
        setMessage({ type: 'success', text: t('workspace-settings:messages.unlockedDuration', { minutes: unlockDuration }) })
        await fetchWorkspace()
      } else {
        setMessage({ type: 'error', text: getActionErrorMessage(result, t('workspace-settings:errors.unlockFailed')) })
      }
    } catch (error) {
      console.error('Failed to unlock temporarily:', error)
      setMessage({ type: 'error', text: t('workspace-settings:errors.unlockFailed') })
    } finally {
      setUnlocking(false)
    }
  }

  const isUnlocked = workspace?.unlockUntil && new Date(workspace.unlockUntil) > new Date()

  if (loading) {
    return <LoadingState message={t('workspace-settings:loading')} />
  }

  if (!workspace) {
    return (
      <div className="p-6">
        <EmptyState message={t('workspace-settings:empty.notFound')} />
      </div>
    )
  }

  return (
    <div className="space-y-6 p-6">
      <div className="rounded-lg border border-[hsl(var(--border)_/_0.82)] bg-[hsl(var(--card)_/_0.76)] px-6 py-5 shadow-sm backdrop-blur">
        <h1 className="text-2xl font-semibold tracking-tight text-[hsl(var(--foreground))]">{t('workspace-settings:pageTitle')}</h1>
        <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
          {t('workspace-settings:pageDescription')}
        </p>
      </div>

      {message && (
        <div className={`rounded-lg border px-4 py-3 shadow-sm ${message.type === 'success' ? 'border-[hsl(var(--google-green)_/_0.18)] bg-[hsl(var(--google-green)_/_0.12)] text-[hsl(var(--success))]' : 'border-[hsl(var(--google-red)_/_0.18)] bg-[hsl(var(--google-red)_/_0.12)] text-[hsl(var(--destructive))]'}`}>
          {message.text}
        </div>
      )}

      {/* Workspace 信息 */}
      <div className="rounded-lg border border-[hsl(var(--border)_/_0.82)] bg-[hsl(var(--card))] p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-[hsl(var(--foreground))]">{t('workspace-settings:sections.basicInfo')}</h2>
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-lg border border-[hsl(var(--border)_/_0.8)] bg-[hsl(var(--muted)_/_0.52)] px-4 py-3">
            <span className="text-sm text-[hsl(var(--muted-foreground))]">{t('workspace-settings:fields.name')}</span>
            <span className="text-sm font-medium text-[hsl(var(--foreground))]">{workspace.name}</span>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-[hsl(var(--border)_/_0.8)] bg-[hsl(var(--muted)_/_0.52)] px-4 py-3">
            <span className="text-sm text-[hsl(var(--muted-foreground))]">{t('workspace-settings:fields.envType')}</span>
            <StatusBadge
              label={t(`workspace-settings:envTypes.${workspace.envType}`)}
              tone={workspace.envType === 'DEV' ? 'info' : workspace.envType === 'STAGING' ? 'warning' : workspace.envType === 'PROD' ? 'danger' : 'muted'}
            />
          </div>
          <div className="flex items-center justify-between rounded-lg border border-[hsl(var(--border)_/_0.8)] bg-[hsl(var(--muted)_/_0.52)] px-4 py-3">
            <span className="text-sm text-[hsl(var(--muted-foreground))]">{t('workspace-settings:fields.readOnlyMode')}</span>
            <span className="text-sm font-medium text-[hsl(var(--foreground))]">
              {workspace.isReadOnlyDefault ? t('workspace-settings:status.enabled') : t('workspace-settings:status.disabled')}
            </span>
          </div>
          {isUnlocked && (
            <div className="flex items-center justify-between rounded-lg border border-[hsl(var(--google-green)_/_0.18)] bg-[hsl(var(--google-green)_/_0.12)] px-4 py-3">
              <span className="text-sm text-[hsl(var(--muted-foreground))]">{t('workspace-settings:fields.unlockStatus')}</span>
              <span className="text-sm font-medium text-[hsl(var(--success))]">
                {t('workspace-settings:status.unlockedUntil', { time: formatDateTime(workspace.unlockUntil!) })}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 环境类型设置 */}
      <div className="rounded-lg border border-[hsl(var(--border)_/_0.82)] bg-[hsl(var(--card))] p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-[hsl(var(--foreground))]">{t('workspace-settings:sections.envType')}</h2>
        <p className="mb-4 text-sm text-[hsl(var(--muted-foreground))]">
          {t('workspace-settings:envTypeSectionDescription')}
        </p>
        <div className={actionRowClass}>
          <ThemeSelect
            value={envType}
            onChange={(e) => setEnvType(e.target.value as 'DEV' | 'STAGING' | 'PROD')}
            className={selectControlClass}
          >
            <option value="DEV">{t('workspace-settings:envTypeOptions.DEV')}</option>
            <option value="STAGING">{t('workspace-settings:envTypeOptions.STAGING')}</option>
            <option value="PROD">{t('workspace-settings:envTypeOptions.PROD')}</option>
          </ThemeSelect>
          <Button onClick={handleUpdateEnvType} loading={saving} disabled={envType === workspace.envType}>
            {t('workspace-settings:buttons.save')}
          </Button>
        </div>
      </div>

      {/* 只读模式设置 */}
      <div className="rounded-lg border border-[hsl(var(--border)_/_0.82)] bg-[hsl(var(--card))] p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-[hsl(var(--foreground))]">{t('workspace-settings:sections.readOnlyMode')}</h2>
        <p className="mb-4 text-sm text-[hsl(var(--muted-foreground))]">
          {t('workspace-settings:readOnlyDescription')}
        </p>
        <div className={actionRowClass}>
          <label className="flex w-full cursor-pointer items-center gap-2 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.52)] px-3 py-2 sm:w-auto">
            <ThemeCheckbox checked={isReadOnly} onChange={(e) => setIsReadOnly(e.target.checked)} />
            <span className="text-sm text-[hsl(var(--foreground))]">{t('workspace-settings:enableReadOnly')}</span>
          </label>
          <Button onClick={handleUpdateReadOnly} loading={saving} disabled={isReadOnly === workspace.isReadOnlyDefault}>
            {t('workspace-settings:buttons.save')}
          </Button>
        </div>
      </div>

      {/* 临时解锁 */}
      {workspace.isReadOnlyDefault && (
        <div className="rounded-lg border border-[hsl(var(--border)_/_0.82)] bg-[hsl(var(--card))] p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-[hsl(var(--foreground))]">{t('workspace-settings:sections.temporaryUnlock')}</h2>
          <p className="mb-4 text-sm text-[hsl(var(--muted-foreground))]">
            {t('workspace-settings:unlockDescription')}
          </p>
          <div className={actionRowClass}>
            <ThemeSelect
              value={unlockDuration}
              onChange={(e) => setUnlockDuration(Number(e.target.value) as 15 | 30 | 60)}
              className={selectControlClass}
            >
              <option value={15}>{t('workspace-settings:durations.minutes', { minutes: 15 })}</option>
              <option value={30}>{t('workspace-settings:durations.minutes', { minutes: 30 })}</option>
              <option value={60}>{t('workspace-settings:durations.minutes', { minutes: 60 })}</option>
            </ThemeSelect>
            <button
              onClick={handleUnlock}
              disabled={unlocking || !!isUnlocked}
              className={`${actionButtonClass} bg-[hsl(var(--warning))] text-[hsl(var(--warning-foreground))] hover:opacity-90`}
            >
              {unlocking ? t('workspace-settings:buttons.unlockRequesting') : isUnlocked ? t('workspace-settings:status.unlocked') : t('workspace-settings:buttons.unlockRequest')}
            </button>
          </div>
          {isUnlocked && (
            <p className="mt-2 text-sm text-[hsl(var(--success))]">
              {t('workspace-settings:status.unlockedUntilAuto', { time: formatDateTime(workspace.unlockUntil!) })}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
