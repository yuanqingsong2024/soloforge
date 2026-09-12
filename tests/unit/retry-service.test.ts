import test from 'node:test'
import assert from 'node:assert/strict'
import { withRetry, RetryPresets } from '../../src/main/services/retry-service'
import { success, failure, ErrorType } from '../../src/main/services/error-types'

// 使用极小延迟配置，避免测试等待时间过长
const FAST_TEST_CONFIG = {
  maxAttempts: 3,
  initialDelayMs: 1,
  maxDelayMs: 5,
  backoffMultiplier: 2
}

test('withRetry：首次成功不重试', async () => {
  let attempts = 0
  const result = await withRetry(async () => {
    attempts++
    return success({ ok: true })
  }, FAST_TEST_CONFIG)
  assert.equal(result.success, true)
  assert.equal(attempts, 1)
})

test('withRetry：可重试失败后按退避重试并最终成功', async () => {
  let attempts = 0
  const result = await withRetry(async () => {
    attempts++
    if (attempts < 3) {
      return failure(ErrorType.NETWORK_ERROR, 'transient', undefined, true)
    }
    return success({ ok: true })
  }, FAST_TEST_CONFIG)
  assert.equal(result.success, true)
  assert.equal(attempts, 3)
})

test('withRetry：达到最大尝试次数后停止', async () => {
  let attempts = 0
  const result = await withRetry(async () => {
    attempts++
    return failure(ErrorType.NETWORK_ERROR, 'always fails', undefined, true)
  }, { ...FAST_TEST_CONFIG, maxAttempts: 3 })
  assert.equal(result.success, false)
  assert.equal(attempts, 3)
})

test('withRetry：不可重试错误不重试', async () => {
  let attempts = 0
  const result = await withRetry(async () => {
    attempts++
    return failure(ErrorType.INVALID_INPUT, 'permanent', undefined, false)
  }, FAST_TEST_CONFIG)
  assert.equal(result.success, false)
  assert.equal(attempts, 1)
})

test('withRetry：抛出异常时包装为失败结果并可重试', async () => {
  let attempts = 0
  const result = await withRetry(async () => {
    attempts++
    if (attempts === 1) throw new Error('connection refused')
    return success({ ok: true })
  }, FAST_TEST_CONFIG)
  assert.equal(result.success, true)
  assert.equal(attempts, 2)
})

test('RetryPresets：预设配置结构完整', () => {
  assert.ok(RetryPresets.FAST.maxAttempts >= 1)
  assert.ok(RetryPresets.STANDARD.maxAttempts >= RetryPresets.FAST.maxAttempts)
  assert.ok(RetryPresets.PERSISTENT.maxAttempts >= RetryPresets.STANDARD.maxAttempts)
  assert.ok(RetryPresets.NETWORK.retryableErrors && RetryPresets.NETWORK.retryableErrors.length > 0)
})
