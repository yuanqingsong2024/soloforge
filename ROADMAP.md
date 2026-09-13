# SoloForge 路线图

> 当前版本：`0.1.0`（内部技术预览）
> 更新时间：2026-08-28

## 当前状态

SoloForge 当前面向内部受控测试，不是公开 SaaS、商业订阅产品或生产部署承诺。当前工作树已有 Linux AppImage 构建产物和本地测试基础；Windows/macOS 构建、签名、安装启动以及真实 OpenClaw/SSH/Docker 链路仍需对应环境证据。

已实现或已有代码覆盖的主要方向：

- Electron + React + TypeScript + Vite 桌面应用
- Prisma + SQLite 本地数据
- 工单、Agent/Role/Tool、审批、审计
- Local/Remote OpenClaw 连接与配置管理（受运行环境限制）
- Workspace、Jobs、Policy、变更单和 Outbox 等控制面能力
- Dashboard、部署/升级控制面页面
- Linux AppImage 本地构建；基础单元、Renderer、集成和受控 E2E 测试命令

“已有代码”不等于“已完成发布验证”。没有测试、安装、失败处理和审计证据的能力，仍标记为待验证或受限。

## 下一阶段优先级

### P0：发布阻断项

- [x] 集成测试闭环：E2E 69 通过 / 1 跳过（需真实 OpenClaw）/ 0 失败
- [x] 生产依赖漏洞：npm audit（--omit=dev）0 vulnerabilities
- [x] electron-builder 可复现构建：macOS（arm64）DMG 本机可复现
- [ ] 跨平台构建签名证据：macOS 本机已产出 DMG（未签名，缺有效证书）；Windows NSIS 待对应平台 runner
- [x] 备份、恢复与回滚演练：E2E 覆盖（backup-recovery-drill）导出→导入新 workspace→数据完整性→损坏包哈希拒绝；数据库迁移（prisma migrate）演练待补
- [ ] 真实失败闭环验证：审批/重试/外发链路已有 E2E 覆盖；真实 OpenClaw 投递需外部环境

### P1：验证与可维护性

- [ ] 扩大 E2E 覆盖；当前基线主要覆盖 Dashboard 受控场景
- [ ] 验证真实 OpenClaw、SSH、Docker 链路（不纳入默认本地测试）
- [ ] 性能、启动时间、内存和数据库查询基线
- [ ] 补齐 API/架构文档并清理过时命令

### 后续规划（未承诺时间）

- [x] 多语言支持
- [x] 主题切换
- [x] 插件系统（基础闭环：动态加载 + 管理页面 API + 动态路由）
- [x] 数据导入/导出 UI 统一

以下项目明确不在当前版本范围：公网 SaaS、多租户、自助注册、支付订阅、自动更新和合规认证。路线图中的条目均为规划，不可作为已完成能力证明。

## 版本门槛

- `0.1.x`：内部技术预览/候选版，仅限指定人员和受控环境。
- `1.0.0`：只有在发布清单 P0 全部关闭、三平台证据齐全、负责人 Go 决策完成后才可考虑。
