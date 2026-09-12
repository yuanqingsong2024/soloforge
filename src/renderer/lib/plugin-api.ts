/**
 * 插件管理 API 客户端（Renderer 端调用主进程 API）
 */

import { apiFetch, type ApiResponse } from '../lib/api'

export interface PluginApiItem {
  id: string
  name: string
  displayName: string
  version: string
  description: string | null
  author: string | null
  homepage: string | null
  enabled: boolean
  builtIn: boolean
  configJson: string
  manifestJson: string
  entryPoint: string | null
  createdAt: string
  updatedAt: string
  isRegistered?: boolean
}

export interface PluginRoute {
  path: string
  component: string
  pluginId: string
  label: string
}

/** 获取所有插件 */
export async function fetchPlugins(): Promise<PluginApiItem[]> {
  const res = await apiFetch<ApiResponse<PluginApiItem[]>>('/api/plugins')
  return res.data ?? []
}

/** 获取单个插件 */
export async function fetchPlugin(id: string): Promise<PluginApiItem | null> {
  const res = await apiFetch<ApiResponse<PluginApiItem>>(`/api/plugins/${id}`)
  return res.data ?? null
}

/** 扫描插件目录 */
export async function scanPlugins(): Promise<string[]> {
  const res = await apiFetch<ApiResponse<{ found: string[] }>>('/api/plugins/scan', { method: 'POST' })
  return res.data?.found ?? []
}

/** 创建插件记录 */
export async function createPlugin(data: {
  name: string
  displayName: string
  version?: string
  description?: string
  entryPoint?: string
}): Promise<PluginApiItem> {
  const res = await apiFetch<ApiResponse<PluginApiItem>>('/api/plugins', {
    method: 'POST',
    body: JSON.stringify(data)
  })
  if (!res.success) throw new Error(res.error)
  return res.data!
}

/** 更新插件 */
export async function updatePlugin(id: string, data: Partial<PluginApiItem>): Promise<PluginApiItem> {
  const res = await apiFetch<ApiResponse<PluginApiItem>>(`/api/plugins/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  })
  if (!res.success) throw new Error(res.error)
  return res.data!
}

/** 删除插件 */
export async function deletePlugin(id: string): Promise<void> {
  const res = await apiFetch<ApiResponse<{ deleted: boolean }>>(`/api/plugins/${id}`, {
    method: 'DELETE'
  })
  if (!res.success) throw new Error(res.error)
}

/** 启用插件 */
export async function enablePlugin(id: string): Promise<void> {
  const res = await apiFetch<ApiResponse<{ enabled: boolean }>>(`/api/plugins/${id}/enable`, {
    method: 'POST'
  })
  if (!res.success) throw new Error(res.error)
}

/** 禁用插件 */
export async function disablePlugin(id: string): Promise<void> {
  const res = await apiFetch<ApiResponse<{ enabled: boolean }>>(`/api/plugins/${id}/disable`, {
    method: 'POST'
  })
  if (!res.success) throw new Error(res.error)
}

/** 更新插件配置 */
export async function updatePluginConfig(id: string, configJson: Record<string, unknown>): Promise<void> {
  const res = await apiFetch<ApiResponse<unknown>>(`/api/plugins/${id}/config`, {
    method: 'PUT',
    body: JSON.stringify({ configJson })
  })
  if (!res.success) throw new Error(res.error)
}

/** 获取动态路由 */
export async function fetchPluginRoutes(): Promise<PluginRoute[]> {
  const res = await apiFetch<ApiResponse<PluginRoute[]>>('/api/plugins/routes')
  return res.data ?? []
}
