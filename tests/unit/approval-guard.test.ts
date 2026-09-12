import test from 'node:test'
import assert from 'node:assert/strict'
import { ApprovalGuard } from '../../src/main/services/approval-guard'
import { prisma } from '../../src/main/services/db'

test('requiresApproval 会识别已声明的高危动作', () => {
  assert.equal(ApprovalGuard.requiresApproval('SEND_EXTERNAL'), true)
  assert.equal(ApprovalGuard.requiresApproval('CHANGE_CONFIG'), true)
  assert.equal(ApprovalGuard.requiresApproval('UNLOCK_WORKSPACE'), true)
  assert.equal(ApprovalGuard.requiresApproval('DELETE_DEPLOYMENT'), true)
})

test('requiresApproval 对未知或低风险动作返回 false', () => {
  assert.equal(ApprovalGuard.requiresApproval('READ_DASHBOARD'), false)
  assert.equal(ApprovalGuard.requiresApproval('LIST_TICKETS'), false)
  assert.equal(ApprovalGuard.requiresApproval(''), false)
})

test('requiresApproval 区分大小写，避免意外放宽策略', () => {
  assert.equal(ApprovalGuard.requiresApproval('send_external'), false)
  assert.equal(ApprovalGuard.requiresApproval('change_config'), false)
})

test('executeProtected 对默认高危动作直接要求审批', async () => {
  const guard = new ApprovalGuard()
  const result = await guard.executeProtected(
    'CHANGE_CONFIG',
    { workspaceId: 'ws-1' },
    'user-1',
    () => Promise.resolve('executed')
  )
  assert.equal(result.needsApproval, true)
  assert.ok(result.approvalId)
})

test('executeProtected 低风险动作默认直接执行，不创建审批', async () => {
  prisma.workspacePolicy.findFirst = (async () => null) as typeof prisma.workspacePolicy.findFirst
  const guard = new ApprovalGuard()
  let executed = false
  const result = await guard.executeProtected(
    'SYNC_AGENTS',
    { workspaceId: 'ws-1' },
    'user-1',
    () => {
      executed = true
      return Promise.resolve('done')
    }
  )
  assert.equal(result.needsApproval, false)
  assert.equal(executed, true)
  assert.equal(result.approvalId, undefined)
})

test('executeProtected workspace 策略追加审批：required_actions 命中时要求审批', async () => {
  prisma.workspacePolicy.findFirst = (async () => ({
    id: 'policy-1',
    workspaceId: 'ws-1',
    version: 1,
    policyJson: JSON.stringify({
      approval_policy: { required_actions: ['SYNC_AGENTS'] }
    }),
    createdAt: new Date(),
    updatedAt: new Date()
  })) as typeof prisma.workspacePolicy.findFirst

  prisma.approval.create = (async ({ data }: { data: { actionType: string } }) => {
    assert.equal(data.actionType, 'SYNC_AGENTS')
    return { id: 'approval-1', status: 'PENDING' } as never
  }) as typeof prisma.approval.create

  const guard = new ApprovalGuard()
  const result = await guard.executeProtected(
    'SYNC_AGENTS',
    { workspaceId: 'ws-1' },
    'user-1',
    () => Promise.resolve('executed')
  )
  assert.equal(result.needsApproval, true)
  assert.equal(result.approvalId, 'approval-1')
})

test('executeProtected 无 workspaceId 时跳过策略检查，保持直接执行', async () => {
  prisma.workspacePolicy.findFirst = (async () => ({
    id: 'policy-1',
    workspaceId: 'ws-1',
    version: 1,
    policyJson: JSON.stringify({
      approval_policy: { required_actions: ['SYNC_AGENTS'] }
    }),
    createdAt: new Date(),
    updatedAt: new Date()
  })) as typeof prisma.workspacePolicy.findFirst

  const guard = new ApprovalGuard()
  let executed = false
  const result = await guard.executeProtected(
    'SYNC_AGENTS',
    { someOtherField: 'x' },
    'user-1',
    () => {
      executed = true
      return Promise.resolve('done')
    }
  )
  assert.equal(result.needsApproval, false)
  assert.equal(executed, true)
})
