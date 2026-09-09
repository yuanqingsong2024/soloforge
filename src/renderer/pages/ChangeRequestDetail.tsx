import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDateTime } from '../lib/i18n-formatters'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { apiFetch, ApiResponse } from '../lib/api'
import { PageHeader } from '../components/ui/PageHeader'
import { SectionCard } from '../components/ui/SectionCard'
import { LoadingState, ErrorState, Button } from '../components/ui'
import { useApiQuery } from '../hooks/useApiQuery'

interface WorkspaceSummary {
  id: string
  name: string
  envType: string
}

interface ChangeRequestDetailData {
  id: string
  workspaceId: string
  type: string
  title: string
  description: string
  diffJson: string
  status: string
  approvalId?: string | null
  jobId?: string | null
  traceId: string
  createdBy: string
  createdAt: string
  updatedAt: string
  workspace: WorkspaceSummary
}

function prettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
}

export function ChangeRequestDetail() {
  const { t } = useTranslation(['change-request-detail'])
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [actionLoading, setActionLoading] = useState<'execute' | 'rollback' | null>(null)
  const [actionMessage, setActionMessage] = useState<string | null>(null)

  const { data, loading, error, refetch } = useApiQuery<ApiResponse<ChangeRequestDetailData>>(
    id ? `/api/change-requests/${encodeURIComponent(id)}` : '/api/invalid',
    { enabled: !!id }
  )

  const detail = data?.success ? data.data : null

  const handleAction = async (action: 'execute' | 'rollback') => {
    if (!id) return

    setActionLoading(action)
    setActionMessage(null)

    try {
      const result = await apiFetch<ApiResponse<unknown> | { status?: string; approvalId?: string; message?: string }>(
        `/api/change-requests/${encodeURIComponent(id)}/${action}`,
        { method: 'POST' }
      )

      if ('success' in result) {
        if (!result.success) {
          throw new Error(result.error)
        }
        setActionMessage(t('change-request-detail:actionSuccess', { action: t(`change-request-detail:actions.${action}`) }))
      } else if (result.status === 'pending_approval') {
        setActionMessage(t('change-request-detail:submittedForApproval', {
          approvalId: result.approvalId || t('change-request-detail:unknownApprovalId')
        }))
      } else {
        setActionMessage(result.message || t('change-request-detail:actionRequested', { action: t(`change-request-detail:actions.${action}`) }))
      }

      await refetch()
    } catch (actionError) {
      setActionMessage(actionError instanceof Error ? actionError.message : t('change-request-detail:actionFailed'))
    } finally {
      setActionLoading(null)
    }
  }

  if (loading) {
    return <LoadingState message={t('change-request-detail:loading')} />
  }

  if (!detail || error) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={t('change-request-detail:pageTitle')}
          description={t('change-request-detail:loadFailed')}
          actions={<Button variant="secondary" size="sm" onClick={() => navigate('/changes')}>{t('change-request-detail:backToList')}</Button>}
        />
        <ErrorState message={error || t('change-request-detail:notFound')} onRetry={refetch} />
      </div>
    )
  }

  const canExecute = ['DRAFT', 'APPROVED', 'FAILED', 'PENDING_APPROVAL'].includes(detail.status)
  const canRollback = ['APPLIED', 'FAILED'].includes(detail.status)

  return (
    <div className="space-y-6">
      <PageHeader
        title={detail.title}
        description={t('change-request-detail:pageDescription', { type: detail.type, status: detail.status })}
        actions={(
          <>
            <Link to="/changes">
              <Button variant="secondary" size="sm">{t('change-request-detail:backToList')}</Button>
            </Link>
            <button
              type="button"
              disabled={!canExecute || actionLoading !== null}
              onClick={() => handleAction('execute')}
              className="px-4 py-2 rounded-md bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] hover:opacity-90 disabled:opacity-50"
            >
              {actionLoading === 'execute' ? t('change-request-detail:actions.executing') : t('change-request-detail:actions.executeChange')}
            </button>
            <button
              type="button"
              disabled={!canRollback || actionLoading !== null}
              onClick={() => handleAction('rollback')}
              className="rounded-full border border-[hsl(var(--google-red)_/_0.18)] bg-[hsl(var(--google-red)_/_0.12)] px-4 py-2.5 text-sm font-medium text-[hsl(var(--destructive))] hover:bg-[hsl(var(--google-red)_/_0.18)] disabled:opacity-50"
            >
              {actionLoading === 'rollback' ? t('change-request-detail:actions.rollingBack') : t('change-request-detail:actions.rollbackChange')}
            </button>
          </>
        )}
      />

      {actionMessage && (
        <div className="px-4 py-3 rounded-md border border-[hsl(var(--border))] bg-[hsl(var(--card))] text-sm text-[hsl(var(--foreground))]">
          {actionMessage}
        </div>
      )}

      <SectionCard title={t('change-request-detail:basicInfo.title')} description={t('change-request-detail:basicInfo.description')}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div><div className="text-[hsl(var(--muted-foreground))]">{t('change-request-detail:basicInfo.changeRequestId')}</div><div className="font-mono break-all">{detail.id}</div></div>
          <div><div className="text-[hsl(var(--muted-foreground))]">{t('change-request-detail:basicInfo.workspace')}</div><div>{detail.workspace.name} · {detail.workspace.envType}</div></div>
          <div><div className="text-[hsl(var(--muted-foreground))]">{t('change-request-detail:basicInfo.status')}</div><div>{detail.status}</div></div>
          <div><div className="text-[hsl(var(--muted-foreground))]">{t('change-request-detail:basicInfo.type')}</div><div>{detail.type}</div></div>
          <div><div className="text-[hsl(var(--muted-foreground))]">{t('change-request-detail:basicInfo.approvalId')}</div><div className="font-mono break-all">{detail.approvalId || '—'}</div></div>
          <div><div className="text-[hsl(var(--muted-foreground))]">{t('change-request-detail:basicInfo.jobId')}</div><div className="font-mono break-all">{detail.jobId || '—'}</div></div>
          <div><div className="text-[hsl(var(--muted-foreground))]">{t('change-request-detail:basicInfo.traceId')}</div><div className="font-mono break-all">{detail.traceId}</div></div>
          <div><div className="text-[hsl(var(--muted-foreground))]">{t('change-request-detail:basicInfo.createdBy')}</div><div>{detail.createdBy}</div></div>
          <div><div className="text-[hsl(var(--muted-foreground))]">{t('change-request-detail:basicInfo.createdAt')}</div><div>{formatDateTime(detail.createdAt)}</div></div>
          <div><div className="text-[hsl(var(--muted-foreground))]">{t('change-request-detail:basicInfo.updatedAt')}</div><div>{formatDateTime(detail.updatedAt)}</div></div>
        </div>
      </SectionCard>

      <SectionCard title={t('change-request-detail:description.title')} description={t('change-request-detail:description.description')}>
        <div className="text-sm whitespace-pre-wrap text-[hsl(var(--foreground))]">{detail.description}</div>
      </SectionCard>

      <SectionCard title={t('change-request-detail:diff.title')} description={t('change-request-detail:diff.description')}>
        <pre className="text-xs font-mono whitespace-pre-wrap p-4 rounded-md bg-[hsl(var(--muted))] overflow-auto">
          {prettyJson(detail.diffJson)}
        </pre>
      </SectionCard>
    </div>
  )
}
