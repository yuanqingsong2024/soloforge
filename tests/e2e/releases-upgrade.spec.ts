import { test, expect } from '@playwright/test'
import {
  closeElectronApp,
  launchElectronApp,
  waitForDashboardReady,
  openPage
} from './helpers/electron'

test.describe('Releases 与升级管理', () => {
  test('Releases 页面版本目录验证', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    try {
      await waitForDashboardReady(context.page)
      await openPage(context.page, '/releases')

      // 验证页面标题（页面硬编码英文 "Releases"）
      await expect(context.page.getByRole('heading', { name: /release/i }).first()).toBeVisible({ timeout: 10000 })

      // 验证版本目录区块（默认 zh-CN 文案）
      await expect(context.page.getByText('版本目录').first()).toBeVisible()

      // 验证已安装版本区块
      await expect(context.page.getByText('已安装版本').first()).toBeVisible()

      // 验证手动录入版本表单与版本号输入框
      await expect(context.page.getByText('手动录入版本').first()).toBeVisible()
      await expect(context.page.getByPlaceholder(/版本号|镜像标签/).first()).toBeVisible()
    } finally {
      await closeElectronApp(context)
    }
  })

  test('Upgrade Plans 页面导航', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    try {
      await waitForDashboardReady(context.page)
      await openPage(context.page, '/upgrade-plans')

      // 验证页面标题（默认 zh-CN i18n：升级计划）
      await expect(context.page.getByRole('heading', { name: /升级计划/i }).first()).toBeVisible({ timeout: 10000 })

      // 验证创建升级计划表单
      await expect(context.page.getByText('创建升级计划').first()).toBeVisible()

      // 验证计划列表区块
      await expect(context.page.getByText('计划列表').first()).toBeVisible()

      // 验证筛选器与预检查（Dry Run）入口
      await expect(context.page.getByText('筛选器').first()).toBeVisible()
      await expect(context.page.getByText('预检查').first()).toBeVisible()
    } finally {
      await closeElectronApp(context)
    }
  })

  test('Maintenance Windows 维护窗口管理', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    try {
      await waitForDashboardReady(context.page)
      await openPage(context.page, '/maintenance-windows')

      // 验证页面标题（硬编码英文 "Maintenance Windows"）
      await expect(context.page.getByRole('heading', { name: /maintenance/i }).first()).toBeVisible({ timeout: 10000 })

      // 验证新建维护窗口表单
      await expect(context.page.getByText('新建维护窗口').first()).toBeVisible()

      // 验证输入字段：窗口名称 / 时区 / cron 规则
      await expect(context.page.getByPlaceholder('窗口名称')).toBeVisible()
      await expect(context.page.getByPlaceholder('时区')).toBeVisible()
      await expect(context.page.getByPlaceholder('weekly:sun:02:00-04:00')).toBeVisible()
    } finally {
      await closeElectronApp(context)
    }
  })

  test('Release Policies 策略管理', async ({}, testInfo) => {
    const context = await launchElectronApp(testInfo)
    try {
      await waitForDashboardReady(context.page)
      await openPage(context.page, '/release-policies')

      // 验证页面标题（硬编码英文 "Release Policies"；注意单词为复数 Policies）
      await expect(context.page.getByRole('heading', { name: /release.*polic/i }).first()).toBeVisible({ timeout: 10000 })

      // 验证新建策略表单
      await expect(context.page.getByText('新建策略').first()).toBeVisible()

      // 验证策略规则项：自动发现更新 / 允许自动回滚
      await expect(context.page.getByText('自动发现更新').first()).toBeVisible()
      await expect(context.page.getByText('允许自动回滚').first()).toBeVisible()

      // 验证策略列表区块
      await expect(context.page.getByText('策略列表').first()).toBeVisible()
    } finally {
      await closeElectronApp(context)
    }
  })
})
