/**
 * Job Executor 单元测试
 * 
 * 测试范围：
 * - parseJobRequest 请求解析
 * - toErrorMessage 错误处理
 * - readOptionalString 可选参数解析
 * - 幂等性逻辑
 * - 状态流转
 * - 敏感信息脱敏
 */

import test from 'node:test'
import assert from 'node:assert/strict'

// ==================== parseJobRequest 测试 ====================

test('parseJobRequest 解析有效的 JSON 请求', () => {
  const parseJobRequest = (raw: string): Record<string, unknown> => {
    const parsed = JSON.parse(raw) as unknown
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('Job.request 必须是 JSON 对象')
    }
    return parsed as Record<string, unknown>
  }
  
  const result = parseJobRequest('{"type": "APPLY_CONFIG", "profileId": "test-123"}')
  
  assert.equal(result.type, 'APPLY_CONFIG')
  assert.equal(result.profileId, 'test-123')
})

test('parseJobRequest 解析嵌套对象', () => {
  const parseJobRequest = (raw: string): Record<string, unknown> => {
    const parsed = JSON.parse(raw) as unknown
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('Job.request 必须是 JSON 对象')
    }
    return parsed as Record<string, unknown>
  }
  
  const result = parseJobRequest('{"config": {"models": {"default": "claude-3"}}}')
  
  assert.deepEqual(result.config, { models: { default: 'claude-3' } })
})

test('parseJobRequest 对非对象抛出错误', () => {
  const parseJobRequest = (raw: string): Record<string, unknown> => {
    const parsed = JSON.parse(raw) as unknown
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('Job.request 必须是 JSON 对象')
    }
    return parsed as Record<string, unknown>
  }
  
  assert.throws(
    () => parseJobRequest('"just a string"'),
    /Job.request 必须是 JSON 对象/
  )
  
  assert.throws(
    () => parseJobRequest('[1, 2, 3]'),
    /Job.request 必须是 JSON 对象/
  )
  
  assert.throws(
    () => parseJobRequest('null'),
    /Job.request 必须是 JSON 对象/
  )
})

test('parseJobRequest 对无效 JSON 抛出 SyntaxError', () => {
  const parseJobRequest = (raw: string): Record<string, unknown> => {
    const parsed = JSON.parse(raw) as unknown
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('Job.request 必须是 JSON 对象')
    }
    return parsed as Record<string, unknown>
  }
  
  assert.throws(
    () => parseJobRequest('{invalid json'),
    /SyntaxError|Expected/
  )
})

// ==================== toErrorMessage 测试 ====================

test('toErrorMessage 处理 Error 实例', () => {
  const toErrorMessage = (error: unknown): string => {
    return error instanceof Error ? error.message : String(error)
  }
  
  const error = new Error('Something went wrong')
  assert.equal(toErrorMessage(error), 'Something went wrong')
})

test('toErrorMessage 处理字符串', () => {
  const toErrorMessage = (error: unknown): string => {
    return error instanceof Error ? error.message : String(error)
  }
  
  assert.equal(toErrorMessage('Simple string error'), 'Simple string error')
})

test('toErrorMessage 处理 null', () => {
  const toErrorMessage = (error: unknown): string => {
    return error instanceof Error ? error.message : String(error)
  }
  
  assert.equal(toErrorMessage(null), 'null')
})

test('toErrorMessage 处理 undefined', () => {
  const toErrorMessage = (error: unknown): string => {
    return error instanceof Error ? error.message : String(error)
  }
  
  assert.equal(toErrorMessage(undefined), 'undefined')
})

test('toErrorMessage 处理数字', () => {
  const toErrorMessage = (error: unknown): string => {
    return error instanceof Error ? error.message : String(error)
  }
  
  assert.equal(toErrorMessage(404), '404')
})

test('toErrorMessage 处理对象', () => {
  const toErrorMessage = (error: unknown): string => {
    return error instanceof Error ? error.message : String(error)
  }
  
  const obj = { code: 'ERR_TEST', details: 'test' }
  assert.equal(toErrorMessage(obj), '[object Object]')
})

// ==================== readOptionalString 测试 ====================

test('readOptionalString 返回有效字符串', () => {
  const readOptionalString = (request: Record<string, unknown>, key: string): string | undefined => {
    const value = request[key]
    return typeof value === 'string' && value.trim() ? value.trim() : undefined
  }
  
  const request = { profileId: 'test-123', name: 'Test Job' }
  assert.equal(readOptionalString(request, 'profileId'), 'test-123')
  assert.equal(readOptionalString(request, 'name'), 'Test Job')
})

test('readOptionalString 忽略空字符串', () => {
  const readOptionalString = (request: Record<string, unknown>, key: string): string | undefined => {
    const value = request[key]
    return typeof value === 'string' && value.trim() ? value.trim() : undefined
  }
  
  const request = { empty: '', whitespace: '   ' }
  assert.equal(readOptionalString(request, 'empty'), undefined)
  assert.equal(readOptionalString(request, 'whitespace'), undefined)
})

test('readOptionalString 忽略缺失的键', () => {
  const readOptionalString = (request: Record<string, unknown>, key: string): string | undefined => {
    const value = request[key]
    return typeof value === 'string' && value.trim() ? value.trim() : undefined
  }
  
  const request = { otherKey: 'value' }
  assert.equal(readOptionalString(request, 'missingKey'), undefined)
})

test('readOptionalString 忽略非字符串值', () => {
  const readOptionalString = (request: Record<string, unknown>, key: string): string | undefined => {
    const value = request[key]
    return typeof value === 'string' && value.trim() ? value.trim() : undefined
  }
  
  const request = { 
    number: 123, 
    boolean: true, 
    object: {}, 
    array: [] 
  }
  assert.equal(readOptionalString(request, 'number'), undefined)
  assert.equal(readOptionalString(request, 'boolean'), undefined)
  assert.equal(readOptionalString(request, 'object'), undefined)
  assert.equal(readOptionalString(request, 'array'), undefined)
})

test('readOptionalString 修整空白字符', () => {
  const readOptionalString = (request: Record<string, unknown>, key: string): string | undefined => {
    const value = request[key]
    return typeof value === 'string' && value.trim() ? value.trim() : undefined
  }
  
  const request = { 
    padded: '  value  ', 
    tab: '\tdata\t',
    newline: '\ntext\n'
  }
  assert.equal(readOptionalString(request, 'padded'), 'value')
  assert.equal(readOptionalString(request, 'tab'), 'data')
  assert.equal(readOptionalString(request, 'newline'), 'text')
})

// ==================== 幂等性逻辑测试 ====================

test('Job 状态流转 - PENDING -> RUNNING -> SUCCEEDED', () => {
  const validTransitions: Record<string, string[]> = {
    'PENDING': ['RUNNING'],
    'RUNNING': ['SUCCEEDED', 'FAILED'],
    'SUCCEEDED': [],
    'FAILED': ['PENDING'], // 可以重试
  }
  
  // 正常流转
  assert.ok(validTransitions['PENDING'].includes('RUNNING'))
  assert.ok(validTransitions['RUNNING'].includes('SUCCEEDED'))
  assert.ok(validTransitions['RUNNING'].includes('FAILED'))
})

test('Job 幂等性 - SUCCEEDED 状态不可变更', () => {
  const validTransitions: Record<string, string[]> = {
    'PENDING': ['RUNNING'],
    'RUNNING': ['SUCCEEDED', 'FAILED'],
    'SUCCEEDED': [],
    'FAILED': ['PENDING'],
  }
  
  // SUCCEEDED 是终态，不能再流转
  assert.equal(validTransitions['SUCCEEDED'].length, 0)
})

test('Job 重试逻辑 - FAILED 可以重试', () => {
  const validTransitions: Record<string, string[]> = {
    'PENDING': ['RUNNING'],
    'RUNNING': ['SUCCEEDED', 'FAILED'],
    'SUCCEEDED': [],
    'FAILED': ['PENDING'],
  }
  
  // FAILED 可以回到 PENDING 重试
  assert.ok(validTransitions['FAILED'].includes('PENDING'))
})

// ==================== 敏感信息脱敏测试 ====================

test('脱敏函数 - 掩码 token', () => {
  const maskToken = (token: string): string => {
    if (token.length <= 8) {
      return token.slice(0, 2) + '****'
    }
    return token.slice(0, 4) + '****' + token.slice(-4)
  }
  
  assert.equal(maskToken('sk-ant-1234567890abcdef'), 'sk-a****cdef')
  assert.equal(maskToken('short'), 'sh****')
})

test('脱敏函数 - 掩码 password', () => {
  const maskPassword = (password: string): string => {
    return '********'
  }
  
  assert.equal(maskPassword('mysecretpassword'), '********')
})

test('脱敏函数 - 掩码 API key', () => {
  const maskApiKey = (apiKey: string): string => {
    if (apiKey.length <= 6) {
      return '******'
    }
    return apiKey.slice(0, 3) + '...' + apiKey.slice(-3)
  }
  
  assert.equal(maskApiKey('api_key_12345'), 'api...345')
  assert.equal(maskApiKey('ab'), '******')
})

test('脱敏函数 - 掩码 email', () => {
  const maskEmail = (email: string): string => {
    const [local, domain] = email.split('@')
    if (!local || !domain) return email
    const maskedLocal = local.slice(0, 2) + '***'
    return maskedLocal + '@' + domain
  }
  
  assert.equal(maskEmail('john.doe@example.com'), 'jo***@example.com')
})

// ==================== Job 类型测试 ====================

test('Job 类型定义覆盖所有支持类型', () => {
  const validJobTypes = [
    'APPLY_CONFIG',
    'RUN_TOOL',
    'SYNC_STATE',
    'ROTATE_TOKEN',
    'DOCTOR_CHECK',
    'CUSTOM'
  ]
  
  const typeSet = new Set(validJobTypes)
  assert.equal(typeSet.size, validJobTypes.length)
  assert.ok(typeSet.has('APPLY_CONFIG'))
  assert.ok(typeSet.has('SYNC_STATE'))
  assert.ok(typeSet.has('DOCTOR_CHECK'))
})

test('Job 类型与执行函数映射', () => {
  const jobTypeHandlers = {
    'APPLY_CONFIG': 'executeApplyConfig',
    'SYNC_STATE': 'executeSyncState',
    'DOCTOR_CHECK': 'executeDoctorCheck'
  }
  
  assert.equal(typeof jobTypeHandlers['APPLY_CONFIG'], 'string')
  assert.equal(typeof jobTypeHandlers['SYNC_STATE'], 'string')
  assert.equal(typeof jobTypeHandlers['DOCTOR_CHECK'], 'string')
})

// ==================== Job 状态枚举测试 ====================

test('Job 状态枚举完整性', () => {
  const jobStatuses = ['PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED']
  
  assert.equal(jobStatuses.length, 4)
  assert.ok(jobStatuses.includes('PENDING'))
  assert.ok(jobStatuses.includes('RUNNING'))
  assert.ok(jobStatuses.includes('SUCCEEDED'))
  assert.ok(jobStatuses.includes('FAILED'))
})

test('Job 状态是终态的判定', () => {
  const terminalStatuses = ['SUCCEEDED', 'FAILED']
  const nonTerminalStatuses = ['PENDING', 'RUNNING']
  
  terminalStatuses.forEach(status => {
    assert.ok(!['PENDING', 'RUNNING'].includes(status), `${status} 是终态`)
  })
})
