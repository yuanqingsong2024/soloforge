import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDateTime } from '../lib/i18n-formatters'
import { Link } from 'react-router-dom'
import { apiFetch, ApiResponse } from '../lib/api'
import { PageHeader } from '../components/ui/PageHeader'
import { SectionCard } from '../components/ui/SectionCard'
import { EmptyState, Button } from '../components/ui'
import { ThemeInput } from '../components/ui/FormFields'
import { readWorkspaceId } from '../lib/storage'

interface AgentActionRow {
  id: string
  workspaceId: string
  targetId: string
  hostAgentId: string
  actionType: string
  status: string
  traceId: string
  requestJson: string
  resultJson?: string | null
  errorSummary?: string | null
  createdAt: string
  hostAgent: { id: string; name: string }
  target: { id: string; name: string }
  logs: Array<{ id: string; level: string; message: string; dataJson: string; createdAt: string }>
}

function prettyJson(raw: string | null | undefined): string {
  if (!raw) return '—'
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
}

export function AgentActionsPage() {
  const { t } = useTranslation(['agent-actions'])
  const [rows, setRows] = useState<AgentActionRow[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [filters, setFilters] = useState({
    workspaceId: readWorkspaceId(),
    targetId: '',
    hostAgentId: '',
    actionType: '',
    status: ''
  })

  useEffect(() => {
    void load()
  }, [])

  const load = async () => {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(filters)) {
      if (value) params.set(key, value)
    }
    const json = await apiFetch<ApiResponse<AgentActionRow[]>>(`/api/agent-actions?${params.toString()}`)
    if (json.success && json.data) {
      setRows(json.data)
      if (!selectedId && json.data.length > 0) setSelectedId(json.data[0].id)
    }
  }

  const selected = useMemo(() => rows.find(item => item.id === selectedId) || null, [rows, selectedId])

  return (
    <div className="space-y-6" data-testid="agent-actions-page">
      <PageHeader title="Agent Actions" description={t('agent-actions:pageHeader.description')} />

      <SectionCard testId="agent-actions-filters" title={t('agent-actions:filters.title')} description={t('agent-actions:filters.description')}>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <ThemeInput value={filters.workspaceId} onChange={event => setFilters(prev => ({ ...prev, workspaceId: event.target.value }))} placeholder="Workspace ID" />
          <ThemeInput value={filters.targetId} onChange={event => setFilters(prev => ({ ...prev, targetId: event.target.value }))} placeholder="Target ID" />
          <ThemeInput value={filters.hostAgentId} onChange={event => setFilters(prev => ({ ...prev, hostAgentId: event.target.value }))} placeholder="Agent ID" />
          <ThemeInput value={filters.actionType} onChange={event => setFilters(prev => ({ ...prev, actionType: event.target.value }))} placeholder="Action Type" />
          <div className="flex gap-2">
            <ThemeInput value={filters.status} onChange={event => setFilters(prev => ({ ...prev, status: event.target.value }))} placeholder="Status" className="flex-1" />
            <Button variant="secondary" size="sm" onClick={() => void load()}>{t('agent-actions:refresh')}</Button>
          </div>
        </div>
      </SectionCard>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(320px,1fr)_minmax(0,2fr)] gap-6">
        <SectionCard testId="agent-actions-list" title={t('agent-actions:actions.title', { count: rows.length })} description={t('agent-actions:actions.description')}>
          <div className="space-y-3">
            {rows.map(row => (
              <button key={row.id} onClick={() => setSelectedId(row.id)} className={`w-full text-left p-4 rounded-md border ${selectedId === row.id ? 'border-[hsl(var(--primary))] bg-[hsl(var(--accent))]' : 'border-[hsl(var(--border))]'}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold">{row.actionType}</div>
                    <div className="text-xs text-[hsl(var(--muted-foreground))] mt-1">{row.hostAgent.name} · {row.target.name}</div>
                    <div className="text-xs text-[hsl(var(--muted-foreground))] mt-1">{formatDateTime(row.createdAt)}</div>
                  </div>
                  <span className="text-sm">{row.status}</span>
                </div>
                <div className="mt-3 flex justify-end">
                  <Link
                    to={`/agent-actions/${row.id}`}
                    className="rounded-full px-3 py-1 text-[11px] font-medium text-[hsl(var(--google-blue))] transition-colors hover:bg-[hsl(var(--accent))]"
                    onClick={(event) => event.stopPropagation()}
                  >
                    {t('agent-actions:viewDetail')}
                  </Link>
                </div>
              </button>
            ))}
          </div>
        </SectionCard>

        <SectionCard title={selected ? selected.actionType : t('agent-actions:detailTitle')} description={selected ? `${selected.hostAgent.name} · ${selected.traceId}` : t('agent-actions:selectHint')}>
          {!selected ? (
            <EmptyState message={t('agent-actions:emptySelection')} />
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div><div className="text-[hsl(var(--muted-foreground))]">Workspace</div><div className="font-mono">{selected.workspaceId}</div></div>
                <div><div className="text-[hsl(var(--muted-foreground))]">{t('agent-actions:status')}</div><div>{selected.status}</div></div>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <pre className="text-xs font-mono p-4 rounded-md bg-[hsl(var(--muted))] overflow-auto whitespace-pre-wrap">{prettyJson(selected.requestJson)}</pre>
                <pre className="text-xs font-mono p-4 rounded-md bg-[hsl(var(--muted))] overflow-auto whitespace-pre-wrap">{prettyJson(selected.resultJson || selected.errorSummary || null)}</pre>
              </div>
              <div className="space-y-2">
                {selected.logs.map(log => (
                  <details key={log.id} className="border border-[hsl(var(--border))] rounded-md p-3">
                    <summary className="cursor-pointer text-sm">[{log.level}] {log.message}</summary>
                    <pre className="mt-3 text-xs font-mono p-3 rounded-md bg-[hsl(var(--muted))] overflow-auto whitespace-pre-wrap">{prettyJson(log.dataJson)}</pre>
                  </details>
                ))}
              </div>
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  )
}
