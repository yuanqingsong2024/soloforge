import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '../components/ui/PageHeader'
import { SectionCard } from '../components/ui/SectionCard'
import { apiFetch } from '../lib/api'
import { readWorkspaceId } from '../lib/storage'

type WizardPhase = 'detect' | 'mode' | 'bootstrap' | 'complete'
type SetupMode = 'auto' | 'manual' | 'skip'
type StepStatus = 'pending' | 'running' | 'completed' | 'failed' | 'skipped'
type StepKey =
  | 'detect'
  | 'check_image'
  | 'deploy'
  | 'health_check'
  | 'create_profile'
  | 'bind_workspace'
  | 'test_connection'

interface DetectionResult {
  detected: boolean
  method: 'port' | 'docker' | 'none'
  details: {
    port?: {
      available: boolean
      latency?: number
      error?: string
    }
    docker?: {
      available: boolean
      running: boolean
      containerName?: string
      image?: string
      status?: string
      error?: string
    }
    installation?: {
      available: boolean
      executablePath?: string
      error?: string
    }
  }
}

interface DetectionResponse {
  success: boolean
  detection: DetectionResult
  detectionId: string
}

interface BootstrapStepResult {
  step: StepKey
  status: Exclude<StepStatus, 'pending'>
  message?: string
  error?: string
  result?: unknown
}

interface BootstrapResponse {
  success: boolean
  steps: BootstrapStepResult[]
  message?: string
  profileId?: string
}

const DEFAULT_WORKSPACE_ID = '00000000-0000-0000-0000-000000000001'
const DEFAULT_IMAGE_NAME = 'openclaw/gateway:latest'

const WIZARD_STEPS: StepKey[] = [
  'detect',
  'check_image',
  'deploy',
  'health_check',
  'create_profile',
  'bind_workspace',
  'test_connection'
]

function getStatusText(status: StepStatus, t: (key: string) => string) {
  switch (status) {
    case 'running':
      return t('auto-setup:status.running')
    case 'completed':
      return t('auto-setup:status.completed')
    case 'failed':
      return t('auto-setup:status.failed')
    case 'skipped':
      return t('auto-setup:status.skipped')
    default:
      return t('auto-setup:status.pending')
  }
}

function getStatusClassName(status: StepStatus) {
  switch (status) {
    case 'running':
      return 'border-[hsl(var(--google-blue)_/_0.18)] bg-[hsl(var(--google-blue)_/_0.08)] text-[hsl(var(--google-blue))]'
    case 'completed':
      return 'border-[hsl(var(--google-green)_/_0.18)] bg-[hsl(var(--google-green)_/_0.12)] text-[hsl(var(--success))]'
    case 'failed':
      return 'border-[hsl(var(--google-red)_/_0.18)] bg-[hsl(var(--google-red)_/_0.12)] text-[hsl(var(--destructive))]'
    case 'skipped':
      return 'border-[hsl(var(--google-yellow)_/_0.18)] bg-[hsl(var(--google-yellow)_/_0.12)] text-[hsl(var(--warning))]'
    default:
      return 'border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.45)] text-[hsl(var(--muted-foreground))]'
  }
}

function buildInitialStepStatuses(): Record<StepKey, StepStatus> {
  return {
    detect: 'pending',
    check_image: 'pending',
    deploy: 'pending',
    health_check: 'pending',
    create_profile: 'pending',
    bind_workspace: 'pending',
    test_connection: 'pending'
  }
}

function buildBootstrapSeedStatuses(skipDeploy: boolean): Record<StepKey, StepStatus> {
  return {
    detect: 'running',
    check_image: skipDeploy ? 'skipped' : 'pending',
    deploy: skipDeploy ? 'skipped' : 'pending',
    health_check: skipDeploy ? 'skipped' : 'pending',
    create_profile: 'pending',
    bind_workspace: 'pending',
    test_connection: 'pending'
  }
}

function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`transition-transform duration-200 ${expanded ? 'rotate-180' : 'rotate-0'}`}
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  )
}

function DockerIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="7" width="4" height="4" rx="1" />
      <rect x="8" y="7" width="4" height="4" rx="1" />
      <rect x="13" y="7" width="4" height="4" rx="1" />
      <path d="M3 12c0 3.9 2.2 6 6.1 6H14c3.6 0 6-2.3 6-5.7 0-.7-.1-1.4-.3-2.1H3Z" />
      <path d="M17 7.5c.5-.8 1.3-1.3 2.2-1.5" />
    </svg>
  )
}

function PlayIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="8 5 19 12 8 19 8 5" />
    </svg>
  )
}

export function AutoSetupWizard() {
  const navigate = useNavigate()
  const { t } = useTranslation(['auto-setup'])
  const [phase, setPhase] = useState<WizardPhase>('detect')
  const [workspaceId, setWorkspaceId] = useState(DEFAULT_WORKSPACE_ID)
  const [imageName, setImageName] = useState(DEFAULT_IMAGE_NAME)
  const [selectedMode, setSelectedMode] = useState<SetupMode>('auto')
  const [isDetecting, setIsDetecting] = useState(false)
  const [isBootstrapping, setIsBootstrapping] = useState(false)
  const [isStarting, setIsStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [startMessage, setStartMessage] = useState<string | null>(null)
  const [showRunningHint, setShowRunningHint] = useState(false)
  const [detection, setDetection] = useState<DetectionResult | null>(null)
  const [detectionId, setDetectionId] = useState<string | null>(null)
  const [bootstrapResult, setBootstrapResult] = useState<BootstrapResponse | null>(null)
  const [stepStatuses, setStepStatuses] = useState<Record<StepKey, StepStatus>>(buildInitialStepStatuses)

  useEffect(() => {
    const storedWorkspaceId = readWorkspaceId()
    if (storedWorkspaceId) {
      setWorkspaceId(storedWorkspaceId)
    }
  }, [])

  const activeStepCount = useMemo(() => {
    return WIZARD_STEPS.filter((item) => stepStatuses[item] !== 'skipped').length
  }, [stepStatuses])

  const completedStepCount = useMemo(() => {
    return WIZARD_STEPS.filter((item) => {
      const status = stepStatuses[item]
      return status === 'completed' || status === 'skipped'
    }).length
  }, [stepStatuses])

  const isComplete = phase === 'complete' && bootstrapResult?.success
  const isOpenClawRunning = Boolean(detection?.details.port?.available || detection?.details.docker?.running)
  const canStartDocker = Boolean(detection?.details.docker?.available && !detection.details.docker.running)
  const canStartNative = Boolean(detection && !detection.details.port?.available && !detection.details.docker?.running && detection.details.installation?.available)

  const applyBootstrapSteps = (steps: BootstrapStepResult[], currentSkipDeploy: boolean) => {
    const nextStatuses = buildBootstrapSeedStatuses(currentSkipDeploy)

    for (const step of steps) {
      nextStatuses[step.step] = step.status
    }

    setStepStatuses(nextStatuses)
  }

  const handleDetect = async () => {
    setIsDetecting(true)
    setError(null)
    setDetection(null)
    setDetectionId(null)
    setBootstrapResult(null)
    setStartMessage(null)
    setShowRunningHint(false)
    setPhase('detect')
    setStepStatuses(buildInitialStepStatuses())

    try {
      setStepStatuses((previous) => ({
        ...previous,
        detect: 'running'
      }))

      const data = await apiFetch<DetectionResponse>('/api/openclaw/detect', {
        method: 'POST',
        body: JSON.stringify({ workspaceId })
      })

      if (!data.success) {
        throw new Error(t('auto-setup:errors.detectFailed'))
      }

      setDetection(data.detection)
      setDetectionId(data.detectionId)
      setSelectedMode(data.detection.details.port?.available || data.detection.details.docker?.running ? 'skip' : 'auto')
      setPhase('mode')
      setStepStatuses((previous) => ({
        ...previous,
        detect: 'completed'
      }))
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : t('auto-setup:errors.detectFailedShort')
      setError(message)
      setStepStatuses((previous) => ({
        ...previous,
        detect: 'failed'
      }))
    } finally {
      setIsDetecting(false)
    }
  }

  const handleModeChange = (mode: SetupMode) => {
    setSelectedMode(mode)
    setError(null)
  }

  const handleBootstrap = async () => {
    if (selectedMode === 'manual') {
      navigate('/setup/wizard')
      return
    }

    if (selectedMode === 'skip') {
    }

    const nextSkipDeploy = selectedMode !== 'auto'

    setIsBootstrapping(true)
    setError(null)
    setBootstrapResult(null)
    setPhase('bootstrap')
    setStepStatuses(buildBootstrapSeedStatuses(nextSkipDeploy))

    try {
      const data = await apiFetch<BootstrapResponse>('/api/openclaw/auto-bootstrap', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId,
          imageName,
          skipDeploy: nextSkipDeploy
        })
      })

      applyBootstrapSteps(data.steps || [], nextSkipDeploy)
      setBootstrapResult(data)

      if (!data.success) {
        throw new Error(data.message || t('auto-setup:errors.bootstrapFailed'))
      }

      setPhase('complete')
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : t('auto-setup:errors.bootstrapFailedShort')
      setError(message)
    } finally {
      setIsBootstrapping(false)
    }
  }

  const handleStartOpenClaw = async (mode: 'docker' | 'native') => {
    if (!detectionId) {
      setError(t('auto-setup:errors.missingDetection'))
      return
    }

    setIsStarting(true)
    setError(null)
    setStartMessage(null)

    try {
      const data = await apiFetch<{ success: boolean; message?: string }>('/api/openclaw/start', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId,
          detectionId,
          port: 18789,
          mode
        })
      })

      if (!data.success) {
        throw new Error(data.message || t('auto-setup:errors.startFailed'))
      }

      setStartMessage(t('auto-setup:errors.startSubmitted'))
      await handleDetect()
      setStartMessage(t('auto-setup:errors.startSuccess'))
      setShowRunningHint(true)
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : t('auto-setup:errors.startOpenClawFailed')
      setError(message)
    } finally {
      setIsStarting(false)
    }
  }

  const handleRestart = () => {
    setPhase('detect')
    setDetection(null)
    setDetectionId(null)
    setBootstrapResult(null)
    setStartMessage(null)
    setShowRunningHint(false)
    setSelectedMode('auto')
    setError(null)
    setStepStatuses(buildInitialStepStatuses())
  }

  const failedStep = bootstrapResult?.steps.find((item) => item.status === 'failed')

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('auto-setup:page.title')}
        description={t('auto-setup:page.description')}
        actions={
          <div className="flex gap-3">
            <button
              onClick={() => navigate('/setup/wizard')}
              className="rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.62)] px-4 py-2.5 text-sm font-medium text-[hsl(var(--foreground))] transition-colors hover:bg-[hsl(var(--accent))]"
            >
              {t('auto-setup:page.manualConfig')}
            </button>
            <button
              onClick={() => navigate('/')}
              className="rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.62)] px-4 py-2.5 text-sm font-medium text-[hsl(var(--foreground))] transition-colors hover:bg-[hsl(var(--accent))]"
            >
              {t('auto-setup:page.backHome')}
            </button>
          </div>
        }
      />

      <SectionCard title={t('auto-setup:progress.title')} description={t('auto-setup:progress.description')}>
        <div className="grid gap-3 md:grid-cols-4">
          {[
            { key: 'detect', label: t('auto-setup:progress.step1'), active: phase === 'detect' },
            { key: 'mode', label: t('auto-setup:progress.step2'), active: phase === 'mode' },
            { key: 'bootstrap', label: t('auto-setup:progress.step3'), active: phase === 'bootstrap' },
            { key: 'complete', label: t('auto-setup:progress.step4'), active: phase === 'complete' }
          ].map((item) => (
            <div
              key={item.key}
              className={`rounded-lg border px-4 py-3 shadow-sm ${
                item.active
                  ? 'border-[hsl(var(--primary)_/_0.24)] bg-[hsl(var(--primary)_/_0.08)]'
                  : 'border-[hsl(var(--border)_/_0.82)] bg-[hsl(var(--card))]'
              }`}
            >
              <p className="text-sm font-medium text-[hsl(var(--foreground))]">{item.label}</p>
            </div>
          ))}
        </div>
      </SectionCard>

      {error && (
        <div className="rounded-lg border border-[hsl(var(--google-red)_/_0.18)] bg-[hsl(var(--google-red)_/_0.12)] p-4 shadow-sm">
          <p className="text-sm text-[hsl(var(--destructive))]">{error}</p>
        </div>
      )}

      <SectionCard title={t('auto-setup:trail.title')} description={t('auto-setup:trail.description')}>
        <div className="mb-4 flex flex-wrap items-center gap-3 text-sm text-[hsl(var(--muted-foreground))]">
          <span>{t('auto-setup:trail.completed', { count: completedStepCount, total: activeStepCount })}</span>
          {detectionId && <span>{t('auto-setup:trail.detectionId', { id: detectionId })}</span>}
          {bootstrapResult?.profileId && <span>{t('auto-setup:trail.profileId', { id: bootstrapResult.profileId })}</span>}
        </div>

        <div className="space-y-3">
          {WIZARD_STEPS.map((item, index) => {
            const status = stepStatuses[item]
            const backendStep = bootstrapResult?.steps.find((step) => step.step === item)
            const detailText = backendStep?.error || backendStep?.message

            return (
              <div
                key={item}
                className="rounded-lg border border-[hsl(var(--border)_/_0.82)] bg-[hsl(var(--card))] p-4 shadow-sm"
              >
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[hsl(var(--muted))] text-sm font-semibold text-[hsl(var(--foreground))]">
                        {index + 1}
                      </span>
                      <div>
                        <h3 className="text-sm font-semibold text-[hsl(var(--foreground))]">{t(`auto-setup:stepItems.${item}.title`)}</h3>
                        <p className="text-sm text-[hsl(var(--muted-foreground))]">{t(`auto-setup:stepItems.${item}.description`)}</p>
                      </div>
                    </div>
                    {detailText && (
                      <p className="pl-11 text-sm text-[hsl(var(--muted-foreground))]">{detailText}</p>
                    )}
                  </div>
                  <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-medium ${getStatusClassName(status)}`}>
                    {getStatusText(status, t)}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </SectionCard>

      <SectionCard title={t('auto-setup:detectSection.title')} description={t('auto-setup:detectSection.description')}>
        <div className="space-y-6">
          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleDetect}
              disabled={isDetecting || isBootstrapping}
              className="rounded-full bg-[hsl(var(--primary))] px-6 py-2.5 text-sm font-medium text-[hsl(var(--primary-foreground))] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isDetecting ? t('auto-setup:detectSection.detecting') : t('auto-setup:detectSection.startDetect')}
            </button>
            <button
              onClick={handleRestart}
              disabled={isDetecting || isBootstrapping}
              className="rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.62)] px-4 py-2.5 text-sm font-medium text-[hsl(var(--foreground))] transition-colors hover:bg-[hsl(var(--accent))] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {t('auto-setup:detectSection.reset')}
            </button>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-lg border border-[hsl(var(--border)_/_0.82)] bg-[hsl(var(--background))] p-4">
              <p className="mb-3 text-sm font-medium text-[hsl(var(--foreground))]">{t('auto-setup:detectSection.runParams')}</p>
              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-[hsl(var(--foreground))]">
                    Workspace ID
                  </label>
                  <input
                    type="text"
                    value={workspaceId}
                    onChange={(event) => setWorkspaceId(event.target.value)}
                    className="w-full rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-4 py-2.5 text-sm text-[hsl(var(--foreground))] focus:border-[hsl(var(--google-blue)_/_0.35)] focus:outline-none focus:ring-4 focus:ring-[hsl(var(--google-blue)_/_0.14)]"
                    placeholder={t('auto-setup:detectSection.workspaceIdPlaceholder')}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-[hsl(var(--foreground))]">
                    {t('auto-setup:detectSection.dockerImageLabel')}
                  </label>
                  <input
                    type="text"
                    value={imageName}
                    onChange={(event) => setImageName(event.target.value)}
                    className="w-full rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-4 py-2.5 text-sm text-[hsl(var(--foreground))] focus:border-[hsl(var(--google-blue)_/_0.35)] focus:outline-none focus:ring-4 focus:ring-[hsl(var(--google-blue)_/_0.14)]"
                    placeholder="openclaw/gateway:latest"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-[hsl(var(--border)_/_0.82)] bg-[hsl(var(--background))] p-4">
              <p className="mb-3 text-sm font-medium text-[hsl(var(--foreground))]">{t('auto-setup:detectSection.detectResult')}</p>
              {!detection ? (
                <p className="text-sm text-[hsl(var(--muted-foreground))]">{t('auto-setup:detectSection.noDetection')}</p>
              ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="rounded-md border border-[hsl(var(--border)_/_0.82)] bg-[hsl(var(--background))] p-3 text-sm text-[hsl(var(--muted-foreground))]">
                    <div className="mb-3 flex items-center justify-between gap-3 border-b border-[hsl(var(--border)_/_0.6)] pb-2">
                      <p className="text-sm font-semibold text-[hsl(var(--foreground))]">{t('auto-setup:detectSection.status')}</p>
                      <span className="rounded-full bg-[hsl(var(--muted))] px-2 py-0.5 text-xs text-[hsl(var(--muted-foreground))]">{t('auto-setup:detectSection.detectInfo')}</span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <p>
                        <span className="font-medium text-[hsl(var(--foreground))]">{t('auto-setup:detectSection.foundStatus')}</span>
                        {detection.detected
                          ? t('auto-setup:detectSection.detected')
                          : detection.details.installation?.available
                            ? t('auto-setup:detectSection.installTraceNoService')
                            : t('auto-setup:detectSection.notFound')}
                      </p>
                      <p>
                        <span className="font-medium text-[hsl(var(--foreground))]">{t('auto-setup:detectSection.method')}</span>
                        {detection.method}
                      </p>
                      <p>
                        <span className="font-medium text-[hsl(var(--foreground))]">{t('auto-setup:detectSection.portStatus')}</span>
                        {detection.details.port?.available ? t('auto-setup:detectSection.portAvailable') : detection.details.port?.error || t('auto-setup:detectSection.portUnavailable')}
                      </p>
                      <p>
                        <span className="font-medium text-[hsl(var(--foreground))]">{t('auto-setup:detectSection.dockerStatus')}</span>
                        {detection.details.docker?.available
                          ? detection.details.docker.running
                            ? `${detection.details.docker.containerName || t('auto-setup:detectSection.containerRunning')} · ${detection.details.docker.image || t('auto-setup:detectSection.imageUnknown')}`
                            : `${detection.details.docker.containerName || t('auto-setup:detectSection.containerStopped')} · ${detection.details.docker.status || t('auto-setup:detectSection.stopped')}`
                          : detection.details.docker?.error || t('auto-setup:detectSection.noContainer')}
                      </p>
                    </div>
                    <p className="mt-3">
                      <span className="font-medium text-[hsl(var(--foreground))]">{t('auto-setup:detectSection.installTrace')}</span>
                      {detection.details.installation?.available
                        ? detection.details.installation.executablePath
                          ? t('auto-setup:detectSection.foundPath', { path: detection.details.installation.executablePath })
                          : t('auto-setup:detectSection.foundTrace')
                        : detection.details.installation?.error || t('auto-setup:detectSection.noTrace')}
                    </p>
                  </div>

                  <div className="rounded-md border border-[hsl(var(--border)_/_0.82)] bg-[hsl(var(--background))] p-3 space-y-2 lg:min-w-0 lg:justify-self-end">
                    <div className="flex items-center justify-between gap-3 border-b border-[hsl(var(--border)_/_0.6)] pb-2">
                      <p className="text-sm font-semibold text-[hsl(var(--foreground))]">{t('auto-setup:detectSection.actions')}</p>
                      <span className="rounded-full bg-[hsl(var(--muted))] px-2 py-0.5 text-xs text-[hsl(var(--muted-foreground))]">{t('auto-setup:detectSection.startControl')}</span>
                    </div>
                    {(canStartDocker || canStartNative) && (
                      <div className="flex flex-wrap gap-2">
                        {canStartDocker && (
                          <button
                            onClick={() => handleStartOpenClaw('docker')}
                            disabled={isStarting || isDetecting || isBootstrapping}
                            aria-label={t('auto-setup:detectSection.startDocker')}
                            title={t('auto-setup:detectSection.startDocker')}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.62)] text-[hsl(var(--foreground))] transition-colors hover:bg-[hsl(var(--accent))] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {isStarting ? <span className="text-xs">…</span> : <DockerIcon />}
                          </button>
                        )}
                        {canStartNative && (
                          <button
                            onClick={() => handleStartOpenClaw('native')}
                            disabled={isStarting || isDetecting || isBootstrapping}
                            aria-label={t('auto-setup:detectSection.startNative')}
                            title={t('auto-setup:detectSection.startNative')}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.62)] text-[hsl(var(--foreground))] transition-colors hover:bg-[hsl(var(--accent))] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {isStarting ? <span className="text-xs">…</span> : <PlayIcon />}
                          </button>
                        )}
                      </div>
                    )}
                    {startMessage && !error && (
                      <div className="inline-flex rounded-full border border-[hsl(var(--google-green)_/_0.18)] bg-[hsl(var(--google-green)_/_0.08)] px-3 py-1 text-xs font-medium text-[hsl(var(--success))]">
                        {startMessage}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            {[
              {
                mode: 'auto' as SetupMode,
                title: t('auto-setup:modes.auto.title'),
                description: t('auto-setup:modes.auto.description')
              },
              {
                mode: 'manual' as SetupMode,
                title: t('auto-setup:modes.manual.title'),
                description: t('auto-setup:modes.manual.description')
              },
              {
                mode: 'skip' as SetupMode,
                title: t('auto-setup:modes.skip.title'),
                description: t('auto-setup:modes.skip.description')
              }
            ].map((option) => {
              const selected = selectedMode === option.mode

              return (
                <button
                  key={option.mode}
                  type="button"
                  onClick={() => handleModeChange(option.mode)}
                  className={`rounded-lg border p-4 text-left shadow-sm transition-colors ${
                    selected
                      ? 'border-[hsl(var(--primary)_/_0.24)] bg-[hsl(var(--primary)_/_0.08)]'
                      : 'border-[hsl(var(--border)_/_0.82)] bg-[hsl(var(--card))] hover:bg-[hsl(var(--accent)_/_0.35)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold text-[hsl(var(--foreground))]">{option.title}</h3>
                    {selected && (
                      <span className="rounded-full bg-[hsl(var(--primary))] px-2 py-1 text-xs font-medium text-[hsl(var(--primary-foreground))]">
                        {t('auto-setup:currentMode')}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-[hsl(var(--muted-foreground))]">{option.description}</p>
                </button>
              )
            })}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleBootstrap}
              disabled={isDetecting || isBootstrapping || phase === 'detect'}
              className="rounded-full bg-[hsl(var(--primary))] px-6 py-2.5 text-sm font-medium text-[hsl(var(--primary-foreground))] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isBootstrapping
                ? t('auto-setup:bootstrap.running')
                : selectedMode === 'manual'
                  ? t('auto-setup:bootstrap.goManual')
                  : selectedMode === 'skip'
                    ? t('auto-setup:bootstrap.skipAndBind')
                    : t('auto-setup:bootstrap.startAuto')}
            </button>
            {failedStep && (
              <button
                onClick={handleBootstrap}
                disabled={isBootstrapping}
                className="rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.62)] px-4 py-2.5 text-sm font-medium text-[hsl(var(--foreground))] transition-colors hover:bg-[hsl(var(--accent))] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t('auto-setup:bootstrap.retry')}
              </button>
            )}
          </div>
          {isOpenClawRunning && (
            <button
              type="button"
              onClick={() => setShowRunningHint((previous) => !previous)}
              className="flex w-full items-start justify-between gap-3 rounded-full border border-[hsl(var(--google-green)_/_0.18)] bg-[hsl(var(--google-green)_/_0.08)] px-4 py-2 text-left text-sm text-[hsl(var(--success))] transition-colors hover:bg-[hsl(var(--google-green)_/_0.12)]"
            >
              <span className="min-w-0">
                <span className="font-medium">{t('auto-setup:runningHint.title')}</span>
                <span className="ml-2 text-[hsl(var(--muted-foreground))]">
                  {showRunningHint ? t('auto-setup:runningHint.collapse') : t('auto-setup:runningHint.expand')}
                </span>
                {showRunningHint && (
                  <span className="block pt-1 text-[hsl(var(--success))]">
                    {t('auto-setup:runningHint.detail')}
                  </span>
                )}
              </span>
              <span className="shrink-0 text-[hsl(var(--muted-foreground))]">
                <ChevronIcon expanded={showRunningHint} />
              </span>
            </button>
          )}
        </div>
      </SectionCard>

      <SectionCard title={t('auto-setup:complete.title')} description={t('auto-setup:complete.description')}>
        {isComplete ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-[hsl(var(--google-green)_/_0.18)] bg-[hsl(var(--google-green)_/_0.12)] p-6 shadow-sm">
              <h3 className="mb-3 text-lg font-semibold text-[hsl(var(--success))]">{t('auto-setup:complete.done')}</h3>
              <div className="space-y-2 text-sm text-[hsl(var(--success))]">
                <p>{t('auto-setup:complete.bound')}</p>
                <p>{t('auto-setup:complete.defaultAddress')}</p>
                <p>{t('auto-setup:complete.execMode', { mode: selectedMode === 'skip' ? t('auto-setup:complete.skipMode') : t('auto-setup:complete.autoMode') })}</p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => navigate('/')}
                className="rounded-full bg-[hsl(var(--primary))] px-6 py-2.5 text-sm font-medium text-[hsl(var(--primary-foreground))] transition-opacity hover:opacity-90"
              >
                {t('auto-setup:complete.goHome')}
              </button>
              <button
                onClick={() => navigate('/openclaw-config')}
                className="rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.62)] px-4 py-2.5 text-sm font-medium text-[hsl(var(--foreground))] transition-colors hover:bg-[hsl(var(--accent))]"
              >
                {t('auto-setup:complete.openConfig')}
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-[hsl(var(--border)_/_0.82)] bg-[hsl(var(--card))] p-4 shadow-sm">
            <p className="text-sm text-[hsl(var(--muted-foreground))]">
              {phase === 'complete' && !bootstrapResult?.success
                ? t('auto-setup:complete.incomplete')
                : t('auto-setup:complete.pending')}
            </p>
          </div>
        )}
      </SectionCard>
    </div>
  )
}
