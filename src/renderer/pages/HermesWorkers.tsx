/**
 * Hermes Workers 管理页面
 *
 * 功能：
 * - Worker 列表与状态监控
 * - 添加/编辑/删除 Worker
 * - 任务派发
 * - 任务历史查看
 */

import { useState, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { apiFetch } from '../lib/api'
import { LoadingState } from '../components/ui'
import { useToast } from '../components/ui/Toast'
import { ConfirmDialog } from '../components/ui/Dialog'

// ============================================
// 类型定义
// ============================================

interface HermesWorker {
  id: string
  name: string
  description: string
  baseUrl: string
  wsUrl: string | null
  enabled: boolean
  tags: string[]
  capabilities: {
    code?: boolean
    analysis?: boolean
    general?: boolean
    tools?: string[]
    [key: string]: unknown
  }
  lastHealthAt: string | null
  lastHealthStatus: string | null
  createdAt: string
  updatedAt: string
}

interface HermesTask {
  id: string
  workerId: string
  ticketId: string | null
  taskType: string
  prompt: string
  status: 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELED'
  result: Record<string, unknown> | null
  error: string | null
  logs: string | null
  traceId: string
  createdAt: string
  updatedAt: string
  worker?: HermesWorker
}

interface WorkerStats {
  total: number
  byType: Record<string, number>
  byHealth: Record<string, number>
}

// ============================================
// 组件
// ============================================

export default function HermesWorkersPage() {
  const { t } = useTranslation(['hermes', 'common'])
  const { success, error: showError, warning: showWarning } = useToast()
  const [activeTab, setActiveTab] = useState<'workers' | 'tasks' | 'dispatch'>('workers')
  const [workers, setWorkers] = useState<HermesWorker[]>([])
  const [tasks, setTasks] = useState<HermesTask[]>([])
  const [stats, setStats] = useState<WorkerStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [confirmDeleteWorker, setConfirmDeleteWorker] = useState<string | null>(null)
  const [confirmCancelTask, setConfirmCancelTask] = useState<string | null>(null)

  // Worker 表单状态
  const [showWorkerModal, setShowWorkerModal] = useState(false)
  const [editingWorker, setEditingWorker] = useState<HermesWorker | null>(null)
  const [workerForm, setWorkerForm] = useState<{
    name: string
    description: string
    baseUrl: string
    wsUrl: string
    authToken: string
    tags: string[]
    capabilities: {
      code?: boolean
      analysis?: boolean
      general?: boolean
      tools?: string[]
      [key: string]: unknown
    }
  }>({
    name: '',
    description: '',
    baseUrl: 'http://localhost:8080',
    wsUrl: '',
    authToken: '',
    tags: [],
    capabilities: {
      code: true,
      analysis: true,
      general: true
    }
  })

  const [dispatchForm, setDispatchForm] = useState({
    taskType: 'general',
    prompt: '',
    preferredWorkerId: '',
    requireApproval: false
  })

  // 加载数据
  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [workersRes, tasksRes, statsRes] = await Promise.all([
        apiFetch<{ success: boolean; data: HermesWorker[] }>('/api/hermes/workers'),
        apiFetch<{ success: boolean; data: HermesTask[] }>('/api/hermes/tasks'),
        apiFetch<{ success: boolean; data: WorkerStats }>('/api/hermes/stats')
      ])

      if (workersRes.success) setWorkers(workersRes.data || [])
      if (tasksRes.success) setTasks(tasksRes.data || [])
      if (statsRes.success) setStats(statsRes.data || null)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('hermes:message.loadFailed'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  // Worker 健康检查
  const handlePing = async (workerId: string) => {
    try {
      const result = await apiFetch<{ success: boolean; latency: number; error?: string }>(
        `/api/hermes/workers/${workerId}/ping`,
        { method: 'POST' }
      )
      if (result.success) {
        success(t('hermes:health.success'), `${t('hermes:health.success')}: ${result.latency}ms`)
      } else {
        showError(t('hermes:health.failed'), result.error || t('hermes:health.noResponse'))
      }
      void loadData()
    } catch (err) {
      showError(t('hermes:health.failed'), err instanceof Error ? err.message : t('hermes:message.unknownError'))
    }
  }

  // 创建/更新 Worker
  const handleSaveWorker = async () => {
    try {
      if (editingWorker) {
        await apiFetch(`/api/hermes/workers/${editingWorker.id}`, {
          method: 'PUT',
          body: JSON.stringify(workerForm)
        })
      } else {
        await apiFetch('/api/hermes/workers', {
          method: 'POST',
          body: JSON.stringify(workerForm)
        })
      }
      setShowWorkerModal(false)
      setEditingWorker(null)
      resetWorkerForm()
      void loadData()
    } catch (err) {
      showError(t('hermes:message.saveFailed'), err instanceof Error ? err.message : t('hermes:message.unknownError'))
    }
  }

  // 删除 Worker
  const handleDeleteWorkerClick = (workerId: string) => {
    setConfirmDeleteWorker(workerId)
  }

  const handleDeleteWorker = async () => {
    const workerId = confirmDeleteWorker
    if (!workerId) return
    setConfirmDeleteWorker(null)
    try {
      await apiFetch(`/api/hermes/workers/${workerId}`, { method: 'DELETE' })
      success(t('hermes:message.deleteSuccess'), t('hermes:message.deleted'))
      void loadData()
    } catch (err) {
      showError(t('hermes:message.deleteFailed'), err instanceof Error ? err.message : t('hermes:message.unknownError'))
    }
  }

  // 派发任务
  const handleDispatch = async () => {
    if (!dispatchForm.prompt.trim()) {
      showWarning(t('hermes:form.inputError'), t('hermes:form.taskDescription'))
      return
    }
    try {
      const result = await apiFetch<{
        success: boolean
        data: { taskId: string; workerId: string; workerName: string }
      }>('/api/hermes/tasks', {
        method: 'POST',
        body: JSON.stringify({
          taskType: dispatchForm.taskType,
          prompt: dispatchForm.prompt,
          preferredWorkerId: dispatchForm.preferredWorkerId || undefined,
          requireApproval: dispatchForm.requireApproval
        })
      })
      if (result.success) {
        success(t('hermes:message.dispatchSuccess'), t('hermes:message.dispatchDetail', { workerName: result.data.workerName, taskId: result.data.taskId }))
        setDispatchForm({ taskType: 'general', prompt: '', preferredWorkerId: '', requireApproval: false })
        setActiveTab('tasks')
        void loadData()
      }
    } catch (err) {
      showError(t('hermes:message.dispatchFailed'), err instanceof Error ? err.message : t('hermes:message.unknownError'))
    }
  }

  // 取消任务
  const handleCancelTaskClick = (taskId: string) => {
    setConfirmCancelTask(taskId)
  }

  const handleCancelTask = async () => {
    const taskId = confirmCancelTask
    if (!taskId) return
    setConfirmCancelTask(null)
    try {
      await apiFetch(`/api/hermes/tasks/${taskId}/cancel`, { method: 'POST' })
      success(t('hermes:message.cancelSuccess'))
      void loadData()
    } catch (err) {
      showError(t('hermes:message.cancelFailed'), err instanceof Error ? err.message : t('hermes:message.unknownError'))
    }
  }

  // 重置表单
  const resetWorkerForm = () => {
    setWorkerForm({
      name: '',
      description: '',
      baseUrl: 'http://localhost:8080',
      wsUrl: '',
      authToken: '',
      tags: [],
      capabilities: { code: true, analysis: true, general: true }
    })
  }

  // 打开编辑 Worker 弹窗
  const openEditWorker = (worker: HermesWorker) => {
    setEditingWorker(worker)
    setWorkerForm({
      name: worker.name,
      description: worker.description,
      baseUrl: worker.baseUrl,
      wsUrl: worker.wsUrl || '',
      authToken: '',
      tags: worker.tags,
      capabilities: worker.capabilities
    })
    setShowWorkerModal(true)
  }

  // 渲染状态徽章
  const renderStatusBadge = (status: string) => {
    const config: Record<string, { bg: string; text: string }> = {
      healthy: { bg: 'bg-green-100', text: 'text-green-800' },
      degraded: { bg: 'bg-yellow-100', text: 'text-yellow-800' },
      offline: { bg: 'bg-red-100', text: 'text-red-800' },
      unknown: { bg: 'bg-gray-100', text: 'text-gray-800' },
      OK: { bg: 'bg-green-100', text: 'text-green-800' },
      ERROR: { bg: 'bg-red-100', text: 'text-red-800' }
    }
    const style = config[status] || { bg: 'bg-gray-100', text: 'text-gray-800' }
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${style.bg} ${style.text}`}>
        {status}
      </span>
    )
  }

  // 渲染任务状态
  const renderTaskStatusBadge = (status: string) => {
    const config: Record<string, { bg: string; text: string }> = {
      PENDING: { bg: 'bg-gray-100', text: 'text-gray-800' },
      RUNNING: { bg: 'bg-blue-100', text: 'text-blue-800' },
      SUCCEEDED: { bg: 'bg-green-100', text: 'text-green-800' },
      FAILED: { bg: 'bg-red-100', text: 'text-red-800' },
      CANCELED: { bg: 'bg-yellow-100', text: 'text-yellow-800' }
    }
    const style = config[status] || { bg: 'bg-gray-100', text: 'text-gray-800' }
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${style.bg} ${style.text}`}>
        {status}
      </span>
    )
  }

  if (loading) {
    return <LoadingState message={t('hermes:message.loading') + '...'} />
  }

  if (error) {
    return (
      <div className="p-4 bg-red-50 text-red-700 rounded-lg">
        {t('hermes:form.inputError')}: {error}
        <button onClick={() => void loadData()} className="ml-4 underline">
          {t('hermes:retry')}
        </button>
      </div>
    )
  }

  return (
    <>
    <div className="p-6">
      {/* 页面标题 */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t('hermes:pageTitle')}</h1>
          <p className="text-gray-500 mt-1">{t('hermes:subtitle')}</p>
        </div>
        <button
          onClick={() => void loadData()}
          className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
        >
          {t('hermes:action.refresh')}
        </button>
      </div>

      {/* 统计卡片 */}
      {stats && (
        <div className="grid grid-cols-4 gap-4 mb-6">
          <div className="bg-white p-4 rounded-lg shadow">
            <div className="text-2xl font-bold text-gray-900">{stats.total}</div>
            <div className="text-gray-500 text-sm">{t('hermes:stats.totalWorkers')}</div>
          </div>
          <div className="bg-white p-4 rounded-lg shadow">
            <div className="text-2xl font-bold text-green-600">{stats.byHealth.healthy || 0}</div>
            <div className="text-gray-500 text-sm">{t('hermes:stats.healthy')}</div>
          </div>
          <div className="bg-white p-4 rounded-lg shadow">
            <div className="text-2xl font-bold text-yellow-600">{stats.byHealth.degraded || 0}</div>
            <div className="text-gray-500 text-sm">{t('hermes:stats.degraded')}</div>
          </div>
          <div className="bg-white p-4 rounded-lg shadow">
            <div className="text-2xl font-bold text-red-600">{stats.byHealth.offline || 0}</div>
            <div className="text-gray-500 text-sm">{t('hermes:stats.offline')}</div>
          </div>
        </div>
      )}

      {/* 标签页 */}
      <div className="border-b border-gray-200 mb-6">
        <nav className="flex space-x-8">
          {(['workers', 'tasks', 'dispatch'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`py-4 px-1 border-b-2 font-medium text-sm ${
                activeTab === tab
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              {tab === 'workers' ? 'Workers' : tab === 'tasks' ? t('hermes:task.title') : t('hermes:action.dispatch')}
            </button>
          ))}
        </nav>
      </div>

      {/* Workers 列表 */}
      {activeTab === 'workers' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-medium">{t('hermes:worker.list')}</h2>
            <button
              onClick={() => {
                setEditingWorker(null)
                resetWorkerForm()
                setShowWorkerModal(true)
              }}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              {t('hermes:worker.add')}
            </button>
          </div>

          {workers.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              {t('hermes:table.emptyWorkers')}
            </div>
          ) : (
            <div className="bg-white shadow rounded-lg overflow-hidden">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('hermes:table.name')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('hermes:table.url')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('hermes:table.status')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('hermes:table.capability')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('hermes:table.lastCheck')}</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">{t('hermes:table.actions')}</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {workers.map((worker) => (
                    <tr key={worker.id}>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="font-medium text-gray-900">{worker.name}</div>
                        <div className="text-sm text-gray-500">{worker.description}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {worker.baseUrl}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {renderStatusBadge(worker.lastHealthStatus || 'unknown')}
                          {!worker.enabled && (
                            <span className="px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-600">
                              {t('hermes:table.disabled')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex flex-wrap gap-1">
                          {Object.entries(worker.capabilities)
                            .filter(([, v]) => v)
                            .map(([k]) => (
                              <span key={k} className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-xs">
                                {k}
                              </span>
                            ))}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {worker.lastHealthAt
                          ? new Date(worker.lastHealthAt).toLocaleString()
                          : '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                        <button
                          onClick={() => void handlePing(worker.id)}
                          className="text-blue-600 hover:text-blue-800 mr-3"
                        >
                          {t('hermes:action.check')}
                        </button>
                        <button
                          onClick={() => openEditWorker(worker)}
                          className="text-gray-600 hover:text-gray-900 mr-3"
                        >
                          {t('hermes:action.edit')}
                        </button>
                        <button
                          onClick={() => handleDeleteWorkerClick(worker.id)}
                          className="text-red-600 hover:text-red-800"
                        >
                          {t('hermes:action.delete')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 任务列表 */}
      {activeTab === 'tasks' && (
        <div className="space-y-4">
          <h2 className="text-lg font-medium">{t('hermes:task.history')}</h2>

          {tasks.length === 0 ? (
            <div className="text-center py-12 text-gray-500">{t('hermes:table.emptyTasks')}</div>
          ) : (
            <div className="bg-white shadow rounded-lg overflow-hidden">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('hermes:table.id')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('hermes:table.type')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('hermes:table.description')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('hermes:table.status')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('hermes:table.worker')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('hermes:table.time')}</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">{t('hermes:table.actions')}</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {tasks.map((task) => (
                    <tr key={task.id}>
                      <td className="px-6 py-4 whitespace-nowrap text-xs font-mono text-gray-500">
                        {task.id.slice(0, 8)}...
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="px-2 py-1 bg-purple-50 text-purple-700 rounded text-xs">
                          {task.taskType}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-gray-900 max-w-xs truncate">
                          {task.prompt}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {renderTaskStatusBadge(task.status)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {task.worker?.name || task.workerId.slice(0, 8)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {new Date(task.createdAt).toLocaleString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right">
                        {(task.status === 'PENDING' || task.status === 'RUNNING') && (
                          <button
                            onClick={() => handleCancelTaskClick(task.id)}
                            className="text-red-600 hover:text-red-800"
                          >
                            {t('hermes:task.cancel')}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 派发任务 */}
      {activeTab === 'dispatch' && (
        <div className="max-w-2xl">
          <h2 className="text-lg font-medium mb-4">{t('hermes:task.dispatchNew')}</h2>
          <div className="bg-white shadow rounded-lg p-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('hermes:form.taskType')}</label>
              <select
                value={dispatchForm.taskType}
                onChange={(e) => setDispatchForm({ ...dispatchForm, taskType: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="code">{t('hermes:option.code')}</option>
                <option value="analysis">{t('hermes:option.analysis')}</option>
                <option value="general">{t('hermes:option.general')}</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('hermes:form.taskDescription')}</label>
              <textarea
                value={dispatchForm.prompt}
                onChange={(e) => setDispatchForm({ ...dispatchForm, prompt: e.target.value })}
                rows={6}
                placeholder={t('hermes:form.promptPlaceholder')}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('hermes:form.preferredWorker')}</label>
              <select
                value={dispatchForm.preferredWorkerId}
                onChange={(e) => setDispatchForm({ ...dispatchForm, preferredWorkerId: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">{t('hermes:form.autoSelect')}</option>
                {workers.filter((w) => w.enabled).map((worker) => (
                  <option key={worker.id} value={worker.id}>
                    {worker.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center">
              <input
                type="checkbox"
                id="requireApproval"
                checked={dispatchForm.requireApproval}
                onChange={(e) => setDispatchForm({ ...dispatchForm, requireApproval: e.target.checked })}
                className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
              />
              <label htmlFor="requireApproval" className="ml-2 text-sm text-gray-700">
                {t('hermes:form.requireApproval')}
              </label>
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => void handleDispatch()}
                className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                {t('hermes:action.dispatch')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Worker 编辑弹窗 */}
      {showWorkerModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-lg p-6">
            <h3 className="text-lg font-medium mb-4">
              {editingWorker ? t('hermes:worker.edit') : t('hermes:worker.add')}
            </h3>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('hermes:form.name')}</label>
                <input
                  type="text"
                  value={workerForm.name}
                  onChange={(e) => setWorkerForm({ ...workerForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('hermes:form.description')}</label>
                <input
                  type="text"
                  value={workerForm.description}
                  onChange={(e) => setWorkerForm({ ...workerForm, description: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('hermes:form.baseUrl')}</label>
                <input
                  type="text"
                  value={workerForm.baseUrl}
                  onChange={(e) => setWorkerForm({ ...workerForm, baseUrl: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('hermes:form.wsUrl')}</label>
                <input
                  type="text"
                  value={workerForm.wsUrl}
                  onChange={(e) => setWorkerForm({ ...workerForm, wsUrl: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('hermes:form.authToken')}</label>
                <input
                  type="password"
                  value={workerForm.authToken}
                  onChange={(e) => setWorkerForm({ ...workerForm, authToken: e.target.value })}
                  placeholder={editingWorker ? t('hermes:form.leaveBlank') : ''}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t('hermes:form.capability')}</label>
                <div className="space-y-2">
                  {(['code', 'analysis', 'general'] as const).map((cap) => (
                    <label key={cap} className="flex items-center">
                      <input
                        type="checkbox"
                        checked={workerForm.capabilities[cap] || false}
                        onChange={(e) =>
                          setWorkerForm({
                            ...workerForm,
                            capabilities: { ...workerForm.capabilities, [cap]: e.target.checked }
                          })
                        }
                        className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                      />
                      <span className="ml-2 text-sm text-gray-700">{cap}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => {
                  setShowWorkerModal(false)
                  setEditingWorker(null)
                }}
                className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                {t('hermes:form.cancel')}
              </button>
              <button
                onClick={() => void handleSaveWorker()}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                {t('hermes:action.save')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>

    <ConfirmDialog
      open={confirmDeleteWorker !== null}
      onClose={() => setConfirmDeleteWorker(null)}
      onConfirm={handleDeleteWorker}
      title={t('hermes:dialog.deleteTitle')}
      description={t('hermes:dialog.deleteDescription')}
      confirmText={t('hermes:dialog.deleteConfirm')}
      variant="danger"
    />

    <ConfirmDialog
      open={confirmCancelTask !== null}
      onClose={() => setConfirmCancelTask(null)}
      onConfirm={handleCancelTask}
      title={t('hermes:dialog.cancelTitle')}
      description={t('hermes:dialog.cancelDescription')}
      confirmText={t('hermes:dialog.cancelConfirm')}
      variant="warning"
    />
    </>
  )
}
