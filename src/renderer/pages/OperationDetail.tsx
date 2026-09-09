import { formatDateTime, getCurrentLocale } from '../lib/i18n-formatters'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { ApiResponse } from '../lib/api'
import { PageHeader } from '../components/ui/PageHeader'
import { SectionCard } from '../components/ui/SectionCard'
import { LoadingState, ErrorState, EmptyState, Button } from '../components/ui'
import { StatusBadge } from '../components/ui/StatusBadge'
import { translateEnum } from '../lib/i18n-helpers'
import { useApiQuery } from '../hooks/useApiQuery'

interface OperationStep {
  id: string
  name: string
  stepType: string
  status: string
  requestJson: string
  resultJson?: string | null
  logs?: string | null
  deploymentJobId?: string | null
  changeRequestId?: string | null
  alertId?: string | null
  startedAt?: string | null
  endedAt?: string | null
}

interface OperationPhase {
  id: string
  name: string
  orderNo: number
  status: string
  startedAt?: string | null
  endedAt?: string | null
  steps: OperationStep[]
}

interface Operation {
  id: string
  workspaceId: string
  targetId?: string | null
  type: string
  status: string
  traceId: string
  title: string
  summary: string
  createdAt: string
  updatedAt: string
  phases: OperationPhase[]
}

function getStatusTone(status: string): 'success' | 'danger' | 'info' | 'warning' | 'muted' {
  switch (status) {
    case 'SUCCEEDED':
      return 'success'
    case 'FAILED':
      return 'danger'
    case 'RUNNING':
      return 'info'
    case 'WAITING_APPROVAL':
      return 'warning'
    default:
      return 'muted'
  }
}

function statusBgClass(status: string): string {
  switch (status) {
    case 'SUCCEEDED':
      return 'bg-[hsl(var(--success))]'
    case 'FAILED':
      return 'bg-[hsl(var(--destructive))]'
    case 'RUNNING':
      return 'bg-[hsl(var(--google-blue))]'
    case 'WAITING_APPROVAL':
      return 'bg-[hsl(var(--google-yellow))]'
    default:
      return 'bg-[hsl(var(--muted-foreground))]'
  }
}

function formatTimeCompact(time?: string | null): string {
  if (!time) return '—'
  return new Date(time).toLocaleString(getCurrentLocale(), { 
    month: '2-digit', day: '2-digit', 
    hour: '2-digit', minute: '2-digit', second: '2-digit' 
  })
}

function parseJsonText(text?: string | null): string {
  if (!text) return '—'
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return text
  }
}

export function OperationDetail() {
  const { t } = useTranslation(['common', 'operation-detail'])
  const { id } = useParams<{ id: string }>()

  const { data, loading, error, refetch } = useApiQuery<ApiResponse<Operation>>(
    id ? `/api/operations/${id}` : '/api/invalid',
    { enabled: !!id }
  )

  const operation = data?.success ? data.data : null

  if (loading) {
    return <div className="p-6"><LoadingState message={t('operation-detail:loading')} /></div>
  }

  if (error || !operation) {
    return <div className="p-6"><ErrorState message={error || t('operation-detail:notFound')} onRetry={refetch} /></div>
  }

  const relatedDeploymentJobs = Array.from(new Set(operation.phases.flatMap(phase => phase.steps.map(step => step.deploymentJobId).filter(Boolean) as string[])))
  const relatedChangeRequests = Array.from(new Set(operation.phases.flatMap(phase => phase.steps.map(step => step.changeRequestId).filter(Boolean) as string[])))
  const relatedAlerts = Array.from(new Set(operation.phases.flatMap(phase => phase.steps.map(step => step.alertId).filter(Boolean) as string[])))

  const renderRelatedBox = (
    title: string,
    count: number,
    emptyText: string,
    items: string[],
    routePrefix: string
  ) => (
    <div className="rounded-md border border-[hsl(var(--border))] bg-[hsl(var(--background))] p-4">
      <div className="text-xs uppercase tracking-[0.14em] text-[hsl(var(--muted-foreground))]">{title}</div>
      <div className="mt-2 text-2xl font-semibold text-[hsl(var(--foreground))]">{count}</div>
      <div className="mt-3 space-y-2">
        {items.length > 0 ? items.map(item => (
          <Link key={item} to={`${routePrefix}/${item}`} className="block text-sm text-[hsl(var(--google-blue))] hover:underline">
            {item}
          </Link>
        )) : <div className="text-sm text-[hsl(var(--muted-foreground))]">{emptyText}</div>}
      </div>
    </div>
  )

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title={operation.title || operation.type}
        description={`${operation.type} · ${translateEnum(t, 'operationStatusMap', operation.status)}`}
        actions={
          <Link to="/operations">
            <Button variant="secondary" size="sm">{t('operation-detail:actions.backToOperations')}</Button>
          </Link>
        }
      />

      <SectionCard title={t('operation-detail:overview.title')} description={t('operation-detail:overview.description')}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div><div className="text-[hsl(var(--muted-foreground))]">{t('operation-detail:overview.workspace')}</div><div className="font-mono text-[hsl(var(--foreground))]">{operation.workspaceId}</div></div>
          <div><div className="text-[hsl(var(--muted-foreground))]">{t('operation-detail:overview.target')}</div><div className="font-mono text-[hsl(var(--foreground))]">{operation.targetId || '—'}</div></div>
          <div><div className="text-[hsl(var(--muted-foreground))]">{t('operation-detail:overview.traceId')}</div><div className="font-mono text-[hsl(var(--foreground))]">{operation.traceId}</div></div>
          <div><div className="text-[hsl(var(--muted-foreground))]">{t('operation-detail:overview.status')}</div><StatusBadge label={translateEnum(t, 'operationStatusMap', operation.status)} tone={getStatusTone(operation.status)} /></div>
          <div className="md:col-span-2"><div className="text-[hsl(var(--muted-foreground))]">{t('operation-detail:overview.summary')}</div><div className="text-[hsl(var(--foreground))]">{operation.summary || t('operation-detail:overview.noSummary')}</div></div>
        </div>
      </SectionCard>

      <SectionCard title={t('operation-detail:related.title')} description={t('operation-detail:related.description')}>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {renderRelatedBox(t('operation-detail:related.deploymentJobs'), relatedDeploymentJobs.length, t('operation-detail:related.noDeploymentJobs'), relatedDeploymentJobs, '/deployment-jobs')}
          {renderRelatedBox(t('operation-detail:related.changeRequests'), relatedChangeRequests.length, t('operation-detail:related.noChangeRequests'), relatedChangeRequests, '/changes')}
          {renderRelatedBox(t('operation-detail:related.alerts'), relatedAlerts.length, t('operation-detail:related.noAlerts'), relatedAlerts, '/alerts')}
        </div>
      </SectionCard>

      <SectionCard title={t('operation-detail:timeline.title')} description={t('operation-detail:timeline.description')}>
        <div className="relative pl-4 space-y-6 before:absolute before:inset-y-2 before:left-[11px] before:w-px before:bg-[hsl(var(--border))]">
          {operation.phases.flatMap(phase => 
            phase.steps.map(step => ({ ...step, phaseName: phase.name, phaseOrder: phase.orderNo }))
          ).sort((a, b) => {
            const timeA = new Date(a.startedAt || a.endedAt || 0).getTime()
            const timeB = new Date(b.startedAt || b.endedAt || 0).getTime()
            return timeA - timeB
          }).map((step, idx) => (
            <div key={`${step.id}-${idx}`} className="relative pl-6">
              <span className={`absolute left-[-5px] top-1.5 w-2 h-2 rounded-full ring-4 ring-[hsl(var(--background))] ${statusBgClass(step.status)}`} />
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <div className="text-sm font-medium text-[hsl(var(--foreground))]">
                    <span className="text-[hsl(var(--muted-foreground))] text-xs mr-2">P{step.phaseOrder}</span>
                    {step.name}
                  </div>
                  <div className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5 flex items-center gap-2">
                    <span className="font-mono">{step.stepType}</span>
                    {step.deploymentJobId && (
                    <>· <Link to={`/deployment-jobs/${step.deploymentJobId}`} className="text-[hsl(var(--google-blue))] hover:underline">{t('operation-detail:timeline.taskLink', { id: step.deploymentJobId.slice(0, 8) })}</Link></>
                    )}
                    {step.changeRequestId && (
                    <>· <Link to={`/changes/${step.changeRequestId}`} className="text-[hsl(var(--google-blue))] hover:underline">{t('operation-detail:timeline.changeLink', { id: step.changeRequestId.slice(0, 8) })}</Link></>
                    )}
                    {step.alertId && (
                    <>· <Link to={`/alerts/${step.alertId}`} className="text-[hsl(var(--google-blue))] hover:underline">{t('operation-detail:timeline.alertLink', { id: step.alertId.slice(0, 8) })}</Link></>
                    )}
                  </div>
                </div>
                <div className="text-xs text-[hsl(var(--muted-foreground))] text-right">
                  <div>{formatTimeCompact(step.startedAt)}</div>
                  {step.endedAt && step.endedAt !== step.startedAt && (
                    <div className="text-[hsl(var(--muted-foreground))/60]">{formatTimeCompact(step.endedAt)}</div>
                  )}
                </div>
              </div>
            </div>
          ))}
          {operation.phases.length === 0 && (
            <EmptyState message={t('operation-detail:timeline.empty')} />
          )}
        </div>
      </SectionCard>

      <SectionCard title={t('operation-detail:phases.title')} description={t('operation-detail:phases.description')}>
        <div className="space-y-4">
          {operation.phases.map(phase => (
            <div key={phase.id} className="border border-[hsl(var(--border))] rounded-md overflow-hidden">
              <div className="px-4 py-3 bg-[hsl(var(--muted))] flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-[hsl(var(--foreground))]">{t('operation-detail:phases.phaseTitle', { order: phase.orderNo, name: phase.name })}</div>
                  <div className="text-xs text-[hsl(var(--muted-foreground))]">{phase.startedAt ? t('operation-detail:phases.startedAt', { time: formatDateTime(phase.startedAt) }) : t('operation-detail:phases.notStarted')}{phase.endedAt ? ` · ${t('operation-detail:phases.endedAt', { time: formatDateTime(phase.endedAt) })}` : ''}</div>
                </div>
                <StatusBadge label={translateEnum(t, 'operationStatusMap', phase.status)} tone={getStatusTone(phase.status)} />
              </div>
              <div className="divide-y divide-[hsl(var(--border))]">
                {phase.steps.map(step => (
                  <details key={step.id} className="group">
                    <summary className="list-none cursor-pointer px-4 py-3 flex items-start justify-between gap-3 hover:bg-[hsl(var(--accent))]">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-[hsl(var(--foreground))]">{step.name}</div>
                        <div className="text-xs text-[hsl(var(--muted-foreground))] mt-1 flex gap-3 flex-wrap">
                          <span>{step.stepType}</span>
                          {step.deploymentJobId && (
                            <Link to={`/deployment-jobs/${step.deploymentJobId}`} className="text-[hsl(var(--google-blue))] hover:underline" onClick={(event) => event.stopPropagation()}>
                              {t('operation-detail:phases.deploymentJob', { id: step.deploymentJobId })}
                            </Link>
                          )}
                          {step.changeRequestId && (
                            <Link to={`/changes/${step.changeRequestId}`} className="text-[hsl(var(--google-blue))] hover:underline" onClick={(event) => event.stopPropagation()}>
                              {t('operation-detail:phases.changeRequest', { id: step.changeRequestId })}
                            </Link>
                          )}
                          {step.alertId && (
                            <Link to={`/alerts/${step.alertId}`} className="text-[hsl(var(--google-blue))] hover:underline" onClick={(event) => event.stopPropagation()}>
                              {t('operation-detail:phases.alert', { id: step.alertId })}
                            </Link>
                          )}
                        </div>
                      </div>
                       <StatusBadge label={translateEnum(t, 'operationStatusMap', step.status)} tone={getStatusTone(step.status)} />
                    </summary>
                    <div className="px-4 pb-4 space-y-3 bg-[hsl(var(--background))]">
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div>
                          <div className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1">{t('operation-detail:phases.request')}</div>
                          <pre className="text-xs font-mono p-3 rounded-md bg-[hsl(var(--muted))] overflow-auto max-h-56">{parseJsonText(step.requestJson)}</pre>
                        </div>
                        <div>
                          <div className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1">{t('operation-detail:phases.result')}</div>
                          <pre className="text-xs font-mono p-3 rounded-md bg-[hsl(var(--muted))] overflow-auto max-h-56">{parseJsonText(step.resultJson)}</pre>
                        </div>
                      </div>
                      {step.logs && (
                        <div>
                          <div className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1">{t('operation-detail:phases.logs')}</div>
                          <pre className="text-xs font-mono p-3 rounded-md bg-[hsl(var(--muted))] overflow-auto max-h-56 whitespace-pre-wrap">{step.logs}</pre>
                        </div>
                      )}
                    </div>
                  </details>
                ))}
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  )
}
