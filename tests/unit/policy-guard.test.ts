import test from 'node:test'
import assert from 'node:assert/strict'
import { PolicyGuard } from '../../src/main/services/policy-guard'
import { prisma } from '../../src/main/services/db'

// ==================== 测试辅助 ====================

interface PolicyRow {
  id: string
  workspaceId: string
  version: number
  policyJson: string
  createdAt: Date
  updatedAt: Date
}

/** 覆盖 prisma.workspacePolicy.findFirst 返回指定策略 */
function mockPolicy(policyJson: unknown): void {
  prisma.workspacePolicy.findFirst = (async () => ({
    id: 'policy-1',
    workspaceId: 'ws-1',
    version: 1,
    policyJson: JSON.stringify(policyJson),
    createdAt: new Date(),
    updatedAt: new Date()
  })) as typeof prisma.workspacePolicy.findFirst
}

/** 恢复为“无策略”（回退默认策略） */
function mockNoPolicy(): void {
  prisma.workspacePolicy.findFirst = (async () => null) as typeof prisma.workspacePolicy.findFirst
}

// ==================== 存在性 ====================

test('PolicyGuard.checkToolAccess 方法存在', () => {
  assert.equal(typeof PolicyGuard.checkToolAccess, 'function')
})

test('PolicyGuard.checkCommsTarget 方法存在', () => {
  assert.equal(typeof PolicyGuard.checkCommsTarget, 'function')
})

test('PolicyGuard.checkConfigPath 方法存在', () => {
  assert.equal(typeof PolicyGuard.checkConfigPath, 'function')
})

test('PolicyGuard.checkApprovalRequired 方法存在', () => {
  assert.equal(typeof PolicyGuard.checkApprovalRequired, 'function')
})

// ==================== 行为（策略强制接线） ====================

test('checkCommsTarget：显式 allowed_targets 时，白名单外目标被拒绝', async () => {
  mockPolicy({
    comms_policy: { allowed_targets: ['allowed@example.com'] }
  })
  const denied = await PolicyGuard.checkCommsTarget('ws-1', 'other@example.com')
  assert.equal(denied.allowed, false)
  assert.match(denied.reason || '', /not allowed/)

  const allowed = await PolicyGuard.checkCommsTarget('ws-1', 'allowed@example.com')
  assert.equal(allowed.allowed, true)
})

test('checkCommsTarget：未配置 allowed_targets 时默认不限制', async () => {
  mockNoPolicy()
  const result = await PolicyGuard.checkCommsTarget('ws-1', 'anything@example.com')
  assert.equal(result.allowed, true)
})

test('checkApprovalRequired：默认策略对低风险动作不要求审批', async () => {
  mockNoPolicy()
  const result = await PolicyGuard.checkApprovalRequired('ws-1', 'LIST_TICKETS')
  assert.equal(result.required, false)
})

test('checkApprovalRequired：workspace 策略 required_actions 扩展审批动作', async () => {
  mockPolicy({
    approval_policy: { required_actions: ['SYNC_AGENTS'] }
  })
  const result = await PolicyGuard.checkApprovalRequired('ws-1', 'SYNC_AGENTS')
  assert.equal(result.required, true)
  assert.match(result.reason || '', /workspace policy/)
})

test('checkToolAccess：默认 deny 列表包含高危工具', async () => {
  mockNoPolicy()
  const result = await PolicyGuard.checkToolAccess('ws-1', 'execute_shell')
  assert.equal(result.allowed, false)
})