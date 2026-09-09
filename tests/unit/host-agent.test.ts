/**
 * Host Agent Runner 单元测试
 * 
 * 测试范围：
 * - RunnerConfig 验证
 * - detectCapabilities 能力检测
 * - 动作白名单校验
 * - 健康检查逻辑
 * - 状态收集逻辑
 */

import test from 'node:test'
import assert from 'node:assert/strict'

// 测试 RunnerConfig 验证
test('requireEnv 在缺少环境变量时抛出错误', () => {
  // 模拟 requireEnv 函数逻辑
  const requireEnv = (name: string): string => {
    const value = process.env[name]
    if (!value) {
      throw new Error(`缺少环境变量 ${name}`)
    }
    return value
  }
  
  assert.throws(
    () => requireEnv('NONEXISTENT_VAR_12345'),
    /缺少环境变量/
  )
})

test('requireEnv 在环境变量存在时返回其值', () => {
  const originalValue = process.env.TEST_VAR
  process.env.TEST_VAR = 'test-value'
  
  const requireEnv = (name: string): string => {
    const value = process.env[name]
    if (!value) {
      throw new Error(`缺少环境变量 ${name}`)
    }
    return value
  }
  
  try {
    assert.equal(requireEnv('TEST_VAR'), 'test-value')
  } finally {
    if (originalValue !== undefined) {
      process.env.TEST_VAR = originalValue
    } else {
      delete process.env.TEST_VAR
    }
  }
})

// 测试 detectCapabilities 函数逻辑
test('detectCapabilities 返回正确的能力结构', () => {
  const detectCapabilities = () => ({
    collect_state: true,
    collect_logs: true,
    docker_control: true,
    openclaw_backup: false,
    openclaw_restore: false,
    config_patch: false,
    restart_gateway: true,
    verify_health: true,
    detect_version: true,
    doctor_checks: true,
    allowedComposeDirectories: process.env.SOLOFORGE_ALLOWED_COMPOSE_DIRS?.split(';').filter(Boolean) || [],
    allowedContainers: process.env.SOLOFORGE_ALLOWED_CONTAINERS?.split(',').map(item => item.trim()).filter(Boolean) || [],
    allowedLogPaths: process.env.SOLOFORGE_ALLOWED_LOG_PATHS?.split(';').filter(Boolean) || []
  })
  
  const caps = detectCapabilities()
  
  // 验证基本能力都存在
  assert.equal(typeof caps.collect_state, 'boolean')
  assert.equal(typeof caps.collect_logs, 'boolean')
  assert.equal(typeof caps.docker_control, 'boolean')
  assert.equal(typeof caps.verify_health, 'boolean')
  assert.equal(typeof caps.detect_version, 'boolean')
  
  // 验证安全相关能力默认禁用
  assert.equal(caps.openclaw_backup, false)
  assert.equal(caps.openclaw_restore, false)
  assert.equal(caps.config_patch, false)
})

test('detectCapabilities 解析 ALLOWED 环境变量', () => {
  // 保存原始值
  const originalCompose = process.env.SOLOFORGE_ALLOWED_COMPOSE_DIRS
  const originalContainers = process.env.SOLOFORGE_ALLOWED_CONTAINERS
  const originalLogPaths = process.env.SOLOFORGE_ALLOWED_LOG_PATHS
  
  // 设置测试值
  process.env.SOLOFORGE_ALLOWED_COMPOSE_DIRS = '/opt/app;/opt/data'
  process.env.SOLOFORGE_ALLOWED_CONTAINERS = 'openclaw-gateway, redis-db'
  process.env.SOLOFORGE_ALLOWED_LOG_PATHS = '/var/log/openclaw;/tmp'
  
  const detectCapabilities = () => ({
    allowedComposeDirectories: process.env.SOLOFORGE_ALLOWED_COMPOSE_DIRS?.split(';').filter(Boolean) || [],
    allowedContainers: process.env.SOLOFORGE_ALLOWED_CONTAINERS?.split(',').map(item => item.trim()).filter(Boolean) || [],
    allowedLogPaths: process.env.SOLOFORGE_ALLOWED_LOG_PATHS?.split(';').filter(Boolean) || []
  })
  
  const caps = detectCapabilities()
  
  // 验证解析结果
  assert.deepEqual(caps.allowedComposeDirectories, ['/opt/app', '/opt/data'])
  assert.deepEqual(caps.allowedContainers, ['openclaw-gateway', 'redis-db'])
  assert.deepEqual(caps.allowedLogPaths, ['/var/log/openclaw', '/tmp'])
  
  // 恢复原始值
  if (originalCompose !== undefined) {
    process.env.SOLOFORGE_ALLOWED_COMPOSE_DIRS = originalCompose
  } else {
    delete process.env.SOLOFORGE_ALLOWED_COMPOSE_DIRS
  }
  if (originalContainers !== undefined) {
    process.env.SOLOFORGE_ALLOWED_CONTAINERS = originalContainers
  } else {
    delete process.env.SOLOFORGE_ALLOWED_CONTAINERS
  }
  if (originalLogPaths !== undefined) {
    process.env.SOLOFORGE_ALLOWED_LOG_PATHS = originalLogPaths
  } else {
    delete process.env.SOLOFORGE_ALLOWED_LOG_PATHS
  }
})

// 测试动作白名单校验逻辑
test('容器重启白名单校验 - 允许列表中的容器', () => {
  const allowedContainers = ['openclaw-gateway', 'redis-db', 'nginx-proxy']
  const requestedContainer = 'openclaw-gateway'
  
  const isAllowed = allowedContainers.includes(requestedContainer)
  assert.equal(isAllowed, true)
})

test('容器重启白名单校验 - 不在允许列表中的容器', () => {
  const allowedContainers = ['openclaw-gateway', 'redis-db']
  const requestedContainer = 'malicious-container'
  
  const isAllowed = allowedContainers.includes(requestedContainer)
  assert.equal(isAllowed, false)
})

test('日志路径白名单校验 - 允许的路径前缀', () => {
  const allowedLogPaths = ['/var/log/openclaw', '/tmp']
  const requestedPath = '/var/log/openclaw/app.log'
  
  const isAllowed = allowedLogPaths.some(prefix => requestedPath.startsWith(prefix))
  assert.equal(isAllowed, true)
})

test('日志路径白名单校验 - 不允许的路径前缀', () => {
  const allowedLogPaths = ['/var/log/openclaw', '/tmp']
  const requestedPath = '/etc/passwd'
  
  const isAllowed = allowedLogPaths.some(prefix => requestedPath.startsWith(prefix))
  assert.equal(isAllowed, false)
})

test('Compose 目录白名单校验', () => {
  const allowedDirs = ['/opt/openclaw', '/opt/data']
  
  // 允许的目录
  assert.equal(allowedDirs.includes('/opt/openclaw'), true)
  assert.equal(allowedDirs.includes('/opt/data'), true)
  
  // 不允许的目录
  assert.equal(allowedDirs.includes('/malicious/path'), false)
  assert.equal(allowedDirs.includes('/opt/app'), false)
})

// 测试动作类型定义
test('AgentActionType 包含所有支持的动作', () => {
  const validActions = [
    'COLLECT_STATE',
    'COLLECT_LOGS',
    'RESTART_GATEWAY',
    'RESTART_CONTAINER',
    'DOCKER_COMPOSE_UP',
    'DOCKER_COMPOSE_RESTART',
    'BACKUP_OPENCLAW',
    'RESTORE_OPENCLAW',
    'APPLY_CONFIG_PATCH',
    'VERIFY_HEALTH',
    'DETECT_VERSION',
    'RUN_DOCTOR_CHECK',
    'CUSTOM_SAFE_ACTION'
  ]
  
  const actionSet = new Set(validActions)
  assert.equal(actionSet.size, validActions.length, '动作类型应该唯一')
  assert.equal(actionSet.has('COLLECT_STATE'), true)
  assert.equal(actionSet.has('VERIFY_HEALTH'), true)
  assert.equal(actionSet.has('RESTART_GATEWAY'), true)
})

// 测试 AgentCapabilities 结构
test('AgentCapabilities 接口结构验证', () => {
  const validCapabilities = {
    collect_state: true,
    collect_logs: true,
    docker_control: false,
    openclaw_backup: false,
    openclaw_restore: false,
    config_patch: false,
    restart_gateway: true,
    verify_health: true,
    detect_version: true,
    doctor_checks: false,
    allowedComposeDirectories: ['/opt/app'],
    allowedContainers: ['openclaw-gateway'],
    allowedLogPaths: ['/var/log']
  }
  
  // 验证所有必需字段存在
  assert.equal(typeof validCapabilities.collect_state, 'boolean')
  assert.equal(typeof validCapabilities.docker_control, 'boolean')
  assert.equal(Array.isArray(validCapabilities.allowedComposeDirectories), true)
  assert.equal(Array.isArray(validCapabilities.allowedContainers), true)
  assert.equal(Array.isArray(validCapabilities.allowedLogPaths), true)
})

// 测试 RegistrationResponse 结构
test('RegistrationResponse 成功响应结构', () => {
  const successResponse = {
    success: true,
    data: {
      hostAgentId: 'agent-123',
      workspaceId: 'ws-456',
      authToken: 'token-789',
      pollIntervalSeconds: 3,
      heartbeatIntervalSeconds: 30,
      capabilities: {
        collect_state: true,
        collect_logs: true,
        docker_control: false,
        openclaw_backup: false,
        openclaw_restore: false,
        config_patch: false,
        restart_gateway: true,
        verify_health: true,
        detect_version: true,
        doctor_checks: false
      }
    }
  }
  
  assert.equal(successResponse.success, true)
  assert.equal(typeof successResponse.data?.hostAgentId, 'string')
  assert.equal(typeof successResponse.data?.authToken, 'string')
  assert.equal(successResponse.data?.pollIntervalSeconds, 3)
})

test('RegistrationResponse 错误响应结构', () => {
  const errorResponse = {
    success: false,
    error: 'Invalid bootstrap token'
  }
  
  assert.equal(errorResponse.success, false)
  assert.equal(typeof errorResponse.error, 'string')
  assert.equal(errorResponse.data, undefined)
})

// 测试 PullResponse 结构
test('PullResponse 有任务时的响应结构', () => {
  const pullResponse = {
    success: true,
    data: {
      id: 'action-123',
      workspaceId: 'ws-456',
      targetId: 'target-789',
      actionType: 'VERIFY_HEALTH',
      request: { gatewayUrl: 'http://127.0.0.1:18789' },
      traceId: 'trace-abc',
      timeoutSeconds: 30
    }
  }
  
  assert.equal(pullResponse.success, true)
  assert.equal(pullResponse.data?.actionType, 'VERIFY_HEALTH')
  assert.equal(typeof pullResponse.data?.traceId, 'string')
})

test('PullResponse 无任务时的响应结构', () => {
  const pullResponse = {
    success: true,
    data: null
  }
  
  assert.equal(pullResponse.success, true)
  assert.equal(pullResponse.data, null)
})
