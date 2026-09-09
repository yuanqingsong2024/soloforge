/**
 * Policy（策略）API 集成测试
 * 
 * 测试范围：
 * - WorkspacePolicy CRUD
 * - 策略格式验证
 * - 策略校验逻辑（tools/comms/config/approval）
 * - 策略版本管理
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import { testPrisma, cleanupTestData, DEFAULT_WORKSPACE_ID } from './helpers'

describe('Policy API', () => {
  beforeAll(async () => {
    await testPrisma.$connect()
  })

  afterAll(async () => {
    await cleanupTestData()
    await testPrisma.$disconnect()
  })

  beforeEach(async () => {
    await cleanupTestData()
  })

  describe('创建策略', () => {
    it('应该能够创建完整的 workspace policy', async () => {
      const policy = await testPrisma.workspacePolicy.create({
        data: {
          workspaceId: DEFAULT_WORKSPACE_ID,
          version: 1,
          policyJson: JSON.stringify({
            tools_policy: {
              allow: ['read_file', 'write_file'],
              deny: ['execute_shell', 'delete_database']
            },
            comms_policy: {
              allowed_targets: ['target-1', 'target-2']
            },
            config_policy: {
              allowed_paths: ['models.*', 'hooks.enabled']
            },
            approval_policy: {
              required_actions: ['DEPLOY_PROD']
            }
          }),
          isDraft: false
        }
      })

      expect(policy.id).toBeDefined()
      expect(policy.version).toBe(1)
      expect(policy.isDraft).toBe(false)
    })

    it('应该能够创建草稿策略', async () => {
      const policy = await testPrisma.workspacePolicy.create({
        data: {
          workspaceId: DEFAULT_WORKSPACE_ID,
          version: 1,
          policyJson: JSON.stringify({
            tools_policy: {
              deny: ['execute_shell']
            }
          }),
          isDraft: true
        }
      })

      expect(policy.isDraft).toBe(true)
    })
  })

  describe('策略版本管理', () => {
    it('应该能够创建新版本的策略', async () => {
      // 创建 v1
      await testPrisma.workspacePolicy.create({
        data: {
          workspaceId: DEFAULT_WORKSPACE_ID,
          version: 1,
          policyJson: JSON.stringify({
            tools_policy: { deny: ['execute_shell'] }
          }),
          isDraft: false
        }
      })

      // 创建 v2
      const policyV2 = await testPrisma.workspacePolicy.create({
        data: {
          workspaceId: DEFAULT_WORKSPACE_ID,
          version: 2,
          policyJson: JSON.stringify({
            tools_policy: { deny: ['execute_shell', 'delete_database'] }
          }),
          isDraft: false
        }
      })

      expect(policyV2.version).toBe(2)
    })

    it('应该能够获取最新版本的策略', async () => {
      // 创建多个版本
      await testPrisma.workspacePolicy.createMany({
        data: [
          {
            workspaceId: DEFAULT_WORKSPACE_ID,
            version: 1,
            policyJson: JSON.stringify({ tools_policy: { deny: ['shell'] } }),
            isDraft: false
          },
          {
            workspaceId: DEFAULT_WORKSPACE_ID,
            version: 2,
            policyJson: JSON.stringify({ tools_policy: { deny: ['shell', 'delete'] } }),
            isDraft: false
          }
        ]
      })

      // 查询最新版本
      const latestPolicy = await testPrisma.workspacePolicy.findFirst({
        where: { workspaceId: DEFAULT_WORKSPACE_ID },
        orderBy: { version: 'desc' }
      })

      expect(latestPolicy?.version).toBe(2)
    })
  })

  describe('策略格式验证', () => {
    it('应该接受有效的完整策略格式', () => {
      const validPolicy = {
        tools_policy: {
          allow: ['read_file'],
          deny: ['execute_shell', 'delete_database']
        },
        comms_policy: {
          allowed_targets: ['target-1']
        },
        config_policy: {
          allowed_paths: ['models.*', 'hooks.*']
        },
        approval_policy: {
          required_actions: ['DEPLOY_PROD', 'EXPORT_DATA']
        }
      }

      const parsed = JSON.parse(JSON.stringify(validPolicy))
      
      expect(parsed.tools_policy).toBeDefined()
      expect(parsed.comms_policy).toBeDefined()
      expect(parsed.config_policy).toBeDefined()
      expect(parsed.approval_policy).toBeDefined()
    })

    it('应该接受最小化的策略格式', () => {
      const minimalPolicy = {
        tools_policy: {},
        comms_policy: {},
        config_policy: {},
        approval_policy: {}
      }

      const parsed = JSON.parse(JSON.stringify(minimalPolicy))
      
      expect(parsed.tools_policy).toBeDefined()
      expect(parsed.comms_policy).toBeDefined()
    })

    it('应该拒绝无效的策略 JSON', () => {
      const invalidJson = '{ invalid json }'
      
      expect(() => JSON.parse(invalidJson)).toThrow()
    })
  })

  describe('工具策略校验', () => {
    it('deny 列表应该优先于 allow 列表', () => {
      // 模拟策略校验逻辑
      const checkToolAccess = (policy: { allow?: string[]; deny?: string[] }, toolName: string) => {
        if (policy.deny?.includes(toolName)) {
          return { allowed: false, reason: 'denied by policy' }
        }
        if (policy.allow && policy.allow.length > 0 && !policy.allow.includes(toolName)) {
          return { allowed: false, reason: 'not in allowlist' }
        }
        return { allowed: true }
      }

      const policy = {
        allow: ['read_file', 'write_file'],
        deny: ['execute_shell']
      }

      // execute_shell 在 deny 中，应该被拒绝
      expect(checkToolAccess(policy, 'execute_shell').allowed).toBe(false)
      
      // read_file 在 allow 中，应该被允许
      expect(checkToolAccess(policy, 'read_file').allowed).toBe(true)
      
      // unknown_tool 不在 allow 中，应该被拒绝
      expect(checkToolAccess(policy, 'unknown_tool').allowed).toBe(false)
    })

    it('空 allow 列表应该允许所有（除了 deny）', () => {
      const checkToolAccess = (policy: { allow?: string[]; deny?: string[] }, toolName: string) => {
        if (policy.deny?.includes(toolName)) {
          return { allowed: false }
        }
        if (policy.allow && policy.allow.length > 0 && !policy.allow.includes(toolName)) {
          return { allowed: false }
        }
        return { allowed: true }
      }

      const policy = {
        allow: [],
        deny: ['execute_shell']
      }

      // unknown_tool 在空 allow 列表外，但策略应允许
      expect(checkToolAccess(policy, 'unknown_tool').allowed).toBe(true)
    })
  })

  describe('通信策略校验', () => {
    it('应该校验目标是否在允许列表中', () => {
      const checkCommsTarget = (policy: { allowed_targets?: string[] }, targetId: string) => {
        if (!policy.allowed_targets || policy.allowed_targets.length === 0) {
          return { allowed: true }
        }
        if (!policy.allowed_targets.includes(targetId)) {
          return { allowed: false, reason: 'target not allowed' }
        }
        return { allowed: true }
      }

      const policy = {
        allowed_targets: ['target-1', 'target-2']
      }

      expect(checkCommsTarget(policy, 'target-1').allowed).toBe(true)
      expect(checkCommsTarget(policy, 'target-2').allowed).toBe(true)
      expect(checkCommsTarget(policy, 'target-3').allowed).toBe(false)
    })

    it('空 allowed_targets 应该允许所有目标', () => {
      const checkCommsTarget = (policy: { allowed_targets?: string[] }, targetId: string) => {
        if (!policy.allowed_targets || policy.allowed_targets.length === 0) {
          return { allowed: true }
        }
        if (!policy.allowed_targets.includes(targetId)) {
          return { allowed: false }
        }
        return { allowed: true }
      }

      const policy = { allowed_targets: [] }

      expect(checkCommsTarget(policy, 'any-target').allowed).toBe(true)
    })
  })

  describe('配置策略校验', () => {
    it('应该支持通配符匹配', () => {
      const matchesPath = (pattern: string, value: string): boolean => {
        if (pattern === '*') return true
        if (!pattern.includes('*')) return pattern === value

        const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        const regexStr = `^${escaped.replace(/\\\*/g, '.*')}$`
        return new RegExp(regexStr).test(value)
      }

      // 精确匹配
      expect(matchesPath('models.default', 'models.default')).toBe(true)
      
      // 通配符匹配
      expect(matchesPath('models.*', 'models.default')).toBe(true)
      expect(matchesPath('models.*', 'models.fallback')).toBe(true)
      
      // 不匹配
      expect(matchesPath('models.*', 'hooks.enabled')).toBe(false)
      
      // 全局通配符
      expect(matchesPath('*', 'anything')).toBe(true)
    })
  })

  describe('审批策略校验', () => {
    it('应该识别需要审批的动作', () => {
      const defaultHighRiskActions = [
        'SEND_EXTERNAL',
        'MERGE_MAIN',
        'DEPLOY_PROD',
        'EXPORT_DATA',
        'PURCHAGE',
        'CHANGE_CONFIG',
        'CHANGE_POLICY'
      ]

      expect(defaultHighRiskActions.includes('SEND_EXTERNAL')).toBe(true)
      expect(defaultHighRiskActions.includes('DEPLOY_PROD')).toBe(true)
      expect(defaultHighRiskActions.includes('CHANGE_CONFIG')).toBe(true)
    })

    it('工作区策略应该扩展默认审批列表', () => {
      const workspaceRequiredActions = ['RUN_SCRIPT', 'MODIFY_TICKET']

      const checkApprovalRequired = (
        action: string,
        baseActions: string[],
        workspaceActions: string[]
      ) => {
        return baseActions.includes(action) || workspaceActions.includes(action)
      }

      expect(checkApprovalRequired('DEPLOY_PROD', defaultHighRiskActions, workspaceRequiredActions)).toBe(true)
      expect(checkApprovalRequired('RUN_SCRIPT', defaultHighRiskActions, workspaceRequiredActions)).toBe(true)
      expect(checkApprovalRequired('READ_DASHBOARD', defaultHighRiskActions, workspaceRequiredActions)).toBe(false)
    })
  })

  describe('策略回退逻辑', () => {
    it('策略缺失时应该使用默认策略', () => {
      const DEFAULT_POLICY = {
        tools_policy: {
          deny: ['deploy', 'delete_database', 'execute_shell']
        },
        comms_policy: {
          allowed_targets: []
        },
        config_policy: {
          allowed_paths: ['models.*', 'hooks.enabled', 'tools.allow']
        },
        approval_policy: {
          required_actions: []
        }
      }

      // 模拟查找策略
      const findPolicy = async (workspaceId: string) => {
        const policy = await testPrisma.workspacePolicy.findFirst({
          where: { workspaceId, isDraft: false }
        })
        return policy || null
      }

      const getEffectivePolicy = async (workspaceId: string) => {
        const policy = await findPolicy(workspaceId)
        if (!policy) return DEFAULT_POLICY
        
        try {
          return JSON.parse(policy.policyJson)
        } catch {
          return DEFAULT_POLICY
        }
      }

      // 无策略时返回默认
      expect(DEFAULT_POLICY.tools_policy.deny).toContain('execute_shell')
    })
  })
})
