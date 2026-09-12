/**
 * 插件页面动态加载器
 *
 * 作为 /plugins/:pluginId/* 静态路由的 element：
 * 根据 URL 中的 pluginId 从 API 拉取插件路由配置，
 * 动态 import 对应组件后渲染。
 *
 * 说明：React Router 的 <Routes> 直接子元素必须是 <Route>，
 * 因此不能在 <Routes> 内渲染动态 Route 数组，只能以静态通配路由 +
 * 容器组件内部动态加载的方式实现插件页面。
 */

import { useState, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import type { ComponentType } from 'react'
import { apiFetch, type ApiResponse } from '../../lib/api'
import { LoadingState } from '../ui/LoadingState'

export interface PluginRoute {
  path: string
  component: string
  pluginId: string
  label: string
}

const componentCache = new Map<string, ComponentType>()

function fetchPluginRoutes(): Promise<PluginRoute[]> {
  return apiFetch<ApiResponse<PluginRoute[]>>('/api/plugins/routes').then(r => r.data ?? [])
}

async function loadPluginComponent(componentPath: string): Promise<ComponentType | null> {
  if (componentCache.has(componentPath)) {
    return componentCache.get(componentPath) || null
  }
  try {
    const mod = await import(/* @vite-ignore */ componentPath)
    const Comp = (mod as { default?: ComponentType }).default || (mod as ComponentType)
    if (Comp) componentCache.set(componentPath, Comp)
    return Comp || null
  } catch {
    return null
  }
}

export function PluginPageLoader() {
  const params = useParams()
  const pluginId = params.pluginId
  const [component, setComponent] = useState<ComponentType | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading')

  useEffect(() => {
    if (!pluginId) {
      setState('missing')
      return
    }

    let cancelled = false
    ;(async () => {
      setState('loading')
      try {
        const routes = await fetchPluginRoutes()
        if (cancelled) return
        const match = routes.find(r => r.pluginId === pluginId)
        if (!match) {
          setState('missing')
          return
        }
        const Comp = await loadPluginComponent(match.component)
        if (cancelled) return
        if (Comp) {
          setComponent(() => Comp)
          setState('ready')
        } else {
          setState('missing')
        }
      } catch {
        if (!cancelled) setState('missing')
      }
    })()

    return () => {
      cancelled = true
    }
  }, [pluginId])

  if (state === 'missing') {
    return (
      <div className="p-12 text-center text-[hsl(var(--muted-foreground))]">
        插件页面不存在或未启用（pluginId: {pluginId || '-'}）
      </div>
    )
  }

  if (state === 'loading' || !component) {
    return <LoadingState message="插件页面加载中..." className="min-h-[400px]" />
  }

  const Comp = component
  return <Comp {...params} />
}
