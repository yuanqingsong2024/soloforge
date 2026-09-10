import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDateTime } from '../lib/i18n-formatters'
import { useNavigate } from 'react-router-dom'
import { apiFetch, ApiResponse } from '../lib/api'
import { PageHeader } from '../components/ui/PageHeader'
import { SectionCard } from '../components/ui/SectionCard'
import { ThemeInput, ThemeSelect } from '../components/ui/FormFields'
import { readWorkspaceId } from '../lib/storage'

interface DeploymentTarget {
  id: string
  name: string
  targetType: string
  envType: string
}

interface BootstrapResult {
  registrationId: string
  bootstrapToken: string
  expiresAt: string
  installCommand: string
}

export function HostAgentBootstrapWizardPage() {
  const { t } = useTranslation(['host-agent-bootstrap'])
  const navigate = useNavigate()
  const [workspaceId, setWorkspaceId] = useState(readWorkspaceId())
  const [targetId, setTargetId] = useState('')
  const [expiresInMinutes, setExpiresInMinutes] = useState('15')
  const [targets, setTargets] = useState<DeploymentTarget[]>([])
  const [result, setResult] = useState<BootstrapResult | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    void (async () => {
      const data = await apiFetch<DeploymentTarget[]>(`/api/deployment-targets?workspaceId=${encodeURIComponent(workspaceId)}`)
      setTargets(data)
    })()
  }, [workspaceId])

  const createToken = async () => {
    const json = await apiFetch<ApiResponse<BootstrapResult>>('/api/host-agents/bootstrap-tokens', {
      method: 'POST',
      body: JSON.stringify({
        workspaceId,
        targetId: targetId || null,
        expiresInMinutes: Number.parseInt(expiresInMinutes, 10)
      })
    })
    if (json.success && json.data) {
      setResult(json.data)
    }
  }

  const copyCommand = async () => {
    if (!result) return
    await navigator.clipboard.writeText(result.installCommand)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="space-y-6" data-testid="host-agent-bootstrap-page">
      <PageHeader
        title="Agent Bootstrap Wizard"
        description={t('host-agent-bootstrap:description')}
        actions={<button onClick={() => navigate('/host-agents')} className="px-4 py-2 rounded-md bg-[hsl(var(--muted))]">{t('host-agent-bootstrap:backToList')}</button>}
      />

      <SectionCard title={t('host-agent-bootstrap:step1.title')} description={t('host-agent-bootstrap:step1.description')}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <ThemeInput value={workspaceId} onChange={event => setWorkspaceId(event.target.value)} placeholder="Workspace ID" />
          <ThemeSelect value={targetId} onChange={event => setTargetId(event.target.value)}>
            <option value="">{t('host-agent-bootstrap:step1.unboundTarget')}</option>
            {targets.map(target => (
              <option key={target.id} value={target.id}>{target.name} · {target.targetType} · {target.envType}</option>
            ))}
          </ThemeSelect>
          <ThemeInput value={expiresInMinutes} onChange={event => setExpiresInMinutes(event.target.value)} placeholder={t('host-agent-bootstrap:step1.expiresPlaceholder')} />
        </div>
      </SectionCard>

      <SectionCard title={t('host-agent-bootstrap:step2.title')} description={t('host-agent-bootstrap:step2.description')}>
        <button onClick={() => void createToken()} className="px-4 py-2 rounded-md bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] hover:opacity-90">
          Create Bootstrap Token
        </button>
      </SectionCard>

      {result && (
        <>
          <SectionCard title={t('host-agent-bootstrap:step3.title')} description={t('host-agent-bootstrap:step3.description')}>
            <div className="space-y-3">
              <div className="text-sm text-[hsl(var(--muted-foreground))]">{t('host-agent-bootstrap:step3.registrationId')}<span className="font-mono">{result.registrationId}</span></div>
              <div className="text-sm text-[hsl(var(--muted-foreground))]">{t('host-agent-bootstrap:step3.expiresAt')}{formatDateTime(result.expiresAt)}</div>
              <pre className="text-xs font-mono whitespace-pre-wrap p-4 rounded-md bg-[hsl(var(--muted))] overflow-auto">{result.installCommand}</pre>
              <button onClick={() => void copyCommand()} className="px-4 py-2 rounded-md bg-[hsl(var(--muted))] hover:opacity-90">{copied ? t('host-agent-bootstrap:step3.copied') : t('host-agent-bootstrap:step3.copyCommand')}</button>
            </div>
          </SectionCard>

          <SectionCard title={t('host-agent-bootstrap:step4.title')} description={t('host-agent-bootstrap:step4.description')}>
            <button onClick={() => navigate('/host-agents')} className="px-4 py-2 rounded-md bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] hover:opacity-90">
              {t('host-agent-bootstrap:step4.backToHostAgents')}
            </button>
          </SectionCard>
        </>
      )}
    </div>
  )
}
