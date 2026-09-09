import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ApiResponse } from '../lib/api'
import { PageHeader } from '../components/ui/PageHeader'
import { SectionCard } from '../components/ui/SectionCard'
import { LoadingState, ErrorState, Button } from '../components/ui'
import { EventGroupCard } from '../components/investigation/EventGroupCard'
import { EventRecord } from '../components/investigation/types'
import { translateEnum } from '../lib/i18n-helpers'
import { useApiQuery } from '../hooks/useApiQuery'

function formatJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

function eventObjectLabel(event: EventRecord): string {
  const payload = event.payload && typeof event.payload === 'object' ? event.payload as Record<string, unknown> : {}

  if (event.sourceType === 'CHANGE_REQUEST') {
    const status = typeof payload.status === 'string' ? ` · ${payload.status}` : ''
    return `${event.summary || event.title || event.sourceId}${status}`
  }

  if (event.sourceType === 'DEPLOYMENT_JOB') {
    const targetName = typeof payload.targetName === 'string' ? payload.targetName : null
    const status = typeof payload.status === 'string' ? payload.status : null
    return [targetName || event.title || event.sourceId, status].filter(Boolean).join(' · ')
  }

  if (event.sourceType === 'HOST_AGENT') {
    const name = typeof payload.name === 'string' ? payload.name : null
    const status = typeof payload.status === 'string' ? payload.status : null
    return [name || event.summary || event.title || event.sourceId, status].filter(Boolean).join(' · ')
  }

  if (event.sourceType === 'ALERT') {
    return [event.title || event.sourceId, event.severity].filter(Boolean).join(' · ')
  }

  if (event.sourceType === 'SYSTEM') {
    const type = typeof payload.type === 'string' ? payload.type : null
    return [event.title || event.sourceId, type].filter(Boolean).join(' · ')
  }

  return event.title || event.sourceId
}

export function TraceDetailPage() {
  const { t } = useTranslation(['common', 'trace-detail'])
  const { traceId = '' } = useParams<{ traceId: string }>()
  const navigate = useNavigate()
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})

  const { data, loading, error, refetch } = useApiQuery<ApiResponse<EventRecord[]>>(
    traceId ? `/api/event-records/trace/${encodeURIComponent(traceId)}` : '/api/invalid',
    { enabled: !!traceId }
  )

  const events = data?.success ? (data.data ?? []) : []

  const handleJump = (event: EventRecord) => {
    switch (event.sourceType) {
      case 'CHANGE_REQUEST':
        navigate(`/changes/${event.sourceId}`)
        return
      case 'DEPLOYMENT_JOB':
        navigate(`/deployment-jobs/${event.sourceId}`)
        return
      case 'HOST_AGENT':
        navigate(`/host-agents/${event.sourceId}`)
        return
      case 'ALERT':
        navigate(`/alerts/${event.sourceId}`)
        return
      case 'SYSTEM':
        navigate('/operations')
        return
      default:
        navigate('/activity-feed')
    }
  }

  if (loading) {
    return <LoadingState message={t('trace-detail:loading')} />
  }

  if (error) {
    return <ErrorState message={error} onRetry={refetch} />
  }

  const operationCount = new Set(events.filter(event => event.sourceType === 'SYSTEM').map(event => event.sourceId)).size
  const deploymentJobCount = new Set(events.filter(event => event.sourceType === 'DEPLOYMENT_JOB').map(event => event.sourceId)).size
  const alertCount = new Set(events.filter(event => event.sourceType === 'ALERT').map(event => event.sourceId)).size
  const hostAgentCount = new Set(events.filter(event => event.sourceType === 'HOST_AGENT').map(event => event.sourceId)).size

  const operationIds = Array.from(new Set(events.filter(event => event.sourceType === 'SYSTEM').map(event => event.sourceId)))
  const deploymentJobIds = Array.from(new Set(events.filter(event => event.sourceType === 'DEPLOYMENT_JOB').map(event => event.sourceId)))
  const alertIds = Array.from(new Set(events.filter(event => event.sourceType === 'ALERT').map(event => event.sourceId)))
  const hostAgentIds = Array.from(new Set(events.filter(event => event.sourceType === 'HOST_AGENT').map(event => event.sourceId)))

  const jumpToSummaryTarget = (type: 'operations' | 'jobs' | 'alerts' | 'agents') => {
    if (type === 'operations') {
      if (operationIds.length === 1) {
        navigate(`/operations/${operationIds[0]}`)
        return
      }
      navigate('/operations')
      return
    }

    if (type === 'jobs') {
      if (deploymentJobIds.length === 1) {
        navigate(`/deployment-jobs/${deploymentJobIds[0]}`)
        return
      }
      navigate('/deployments')
      return
    }

    if (type === 'alerts') {
      if (alertIds.length === 1) {
        navigate(`/alerts/${alertIds[0]}`)
        return
      }
      navigate('/alerts?status=OPEN')
      return
    }

    if (hostAgentIds.length === 1) {
      navigate(`/host-agents/${hostAgentIds[0]}`)
      return
    }
    navigate('/host-agents')
  }

  const summaryPreview = (items: string[]) => {
    if (items.length === 0) return t('trace-detail:summary.noObjects')
    if (items.length <= 2) return items.join(' · ')
    return t('trace-detail:summary.moreObjects', { preview: items.slice(0, 2).join(' · '), count: items.length })
  }

  const latestObjectLabels = (sourceType: string) => {
    const latestByObject = new Map<string, EventRecord>()
    const sorted = [...events]
      .filter(event => event.sourceType === sourceType)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

    for (const event of sorted) {
      if (!latestByObject.has(event.sourceId)) {
        latestByObject.set(event.sourceId, event)
      }
    }

    return Array.from(latestByObject.values()).slice(0, 2).map(eventObjectLabel)
  }

  const groupedBySourceType = Array.from(events.reduce((map, event) => {
    const bucket = map.get(event.sourceType) || []
    bucket.push(event)
    map.set(event.sourceType, bucket)
    return map
  }, new Map<string, EventRecord[]>()).entries())

  const toggleGroup = (sourceType: string) => {
    setCollapsedGroups(prev => ({
      ...prev,
      [sourceType]: !prev[sourceType]
    }))
  }

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title={t('trace-detail:title')}
        description={traceId}
        actions={
          <div className="flex items-center gap-2">
            <Link to="/investigation-timeline">
              <Button variant="secondary" size="sm">{t('trace-detail:actions.backToTimeline')}</Button>
            </Link>
            <Link to="/activity-feed">
              <Button size="sm">{t('trace-detail:actions.backToEvents')}</Button>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <SectionCard className="!p-0">
          <button type="button" onClick={() => jumpToSummaryTarget('operations')} className="w-full px-6 py-5 text-left transition-colors hover:bg-[hsl(var(--accent))]">
            <div className="text-sm text-[hsl(var(--muted-foreground))]">{t('trace-detail:summary.operations')}</div>
            <div className="mt-2 text-3xl font-bold text-[hsl(var(--foreground))]">{operationCount}</div>
            <div className="mt-2 text-xs text-[hsl(var(--muted-foreground))] line-clamp-2">{summaryPreview(latestObjectLabels('SYSTEM'))}</div>
          </button>
        </SectionCard>
        <SectionCard className="!p-0">
          <button type="button" onClick={() => jumpToSummaryTarget('jobs')} className="w-full px-6 py-5 text-left transition-colors hover:bg-[hsl(var(--accent))]">
            <div className="text-sm text-[hsl(var(--muted-foreground))]">{t('trace-detail:summary.deploymentJobs')}</div>
            <div className="mt-2 text-3xl font-bold text-[hsl(var(--foreground))]">{deploymentJobCount}</div>
            <div className="mt-2 text-xs text-[hsl(var(--muted-foreground))] line-clamp-2">{summaryPreview(latestObjectLabels('DEPLOYMENT_JOB'))}</div>
          </button>
        </SectionCard>
        <SectionCard className="!p-0">
          <button type="button" onClick={() => jumpToSummaryTarget('alerts')} className="w-full px-6 py-5 text-left transition-colors hover:bg-[hsl(var(--accent))]">
            <div className="text-sm text-[hsl(var(--muted-foreground))]">{t('trace-detail:summary.alerts')}</div>
            <div className="mt-2 text-3xl font-bold text-[hsl(var(--foreground))]">{alertCount}</div>
            <div className="mt-2 text-xs text-[hsl(var(--muted-foreground))] line-clamp-2">{summaryPreview(latestObjectLabels('ALERT'))}</div>
          </button>
        </SectionCard>
        <SectionCard className="!p-0">
          <button type="button" onClick={() => jumpToSummaryTarget('agents')} className="w-full px-6 py-5 text-left transition-colors hover:bg-[hsl(var(--accent))]">
            <div className="text-sm text-[hsl(var(--muted-foreground))]">{t('trace-detail:summary.hostAgents')}</div>
            <div className="mt-2 text-3xl font-bold text-[hsl(var(--foreground))]">{hostAgentCount}</div>
            <div className="mt-2 text-xs text-[hsl(var(--muted-foreground))] line-clamp-2">{summaryPreview(latestObjectLabels('HOST_AGENT'))}</div>
          </button>
        </SectionCard>
      </div>

      <SectionCard title={t('trace-detail:events.title', { count: events.length })} description={t('trace-detail:events.description')}>
        <div className="space-y-4">
          {groupedBySourceType.map(([sourceType, sourceEvents]) => {
            const uniqueObjectCount = new Set(sourceEvents.map(event => event.sourceId)).size
            const groupKey = sourceType
            const isCollapsed = collapsedGroups[groupKey] ?? false
            return (
              <EventGroupCard
                key={groupKey}
                title={sourceType}
                subtitle={t('trace-detail:events.groupSummary', { count: uniqueObjectCount, events: sourceEvents.length })}
                groupKey={groupKey}
                collapsed={isCollapsed}
                onToggle={toggleGroup}
                events={sourceEvents}
                getSummaryEntries={(event) => {
                  const preview = eventObjectLabel(event)
                  return preview && preview !== event.title ? [{ label: t('trace-detail:events.objectLabel'), value: preview }] : []
                }}
                onJump={handleJump}
                renderPayload={(event) => formatJson(event.payload)}
                formatSeverity={(severity) => translateEnum(t, 'severityMap', severity)}
              />
            )
          })}
          {events.length === 0 && <div className="text-sm text-[hsl(var(--muted-foreground))]">{t('trace-detail:events.empty')}</div>}
        </div>
      </SectionCard>
    </div>
  )
}
