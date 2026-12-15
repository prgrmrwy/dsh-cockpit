# Tasks

## 1. 桥接实现

- [x] 1.1 客户端入口的 `inject` 增加 `uiSession.sessionStatus`，插件版本常量改为 0.7.0。
- [x] 1.2 包元数据：`version` 0.7.0，`engines.dsh` 为 `>=0.3.0-rc.1 <0.4.0-0`，`dsh.client.inject` 增加 `@deepseek-ai/dsh-client-ui-session-status`，React peer 改为 `^19.0.0`，bridge 的 React 与 `@types/react` 开发依赖升到 19 并更新锁文件。核对官方包的实际装载顺序。
- [x] 1.3 测试：断言导出的 `inject` 含 `uiSession.sessionStatus`，hello 断言改为 0.7.0，保留读不到状态源时静默的用例。
- [x] 1.4 运行 bridge 的 typecheck、test、build，提交重新构建的 `lib/`。按需运行根目录 `pnpm build`、`pnpm typecheck`、`pnpm test`、`pnpm lint`。

## 2. 文档

- [x] 2.1 bridge README 增加 0.7.0 发布说明：现象、原因、修复、影响面、宿主范围（0.2 设备留 0.6.5）、回滚方式（0.3 设备出问题时停用 bridge 与两个 shim）。
- [x] 2.2 CHANGELOG 的 Unreleased 补一行。

## 3. 发布前验收

- [x] 3.1 `npm pack` 生成 tgz，记录字节数、sha256 与 integrity。
- [x] 3.2 用该 tgz 在隔离的 DSH 0.3 Web 上验证：插件加载、握手 hello 报 0.7.0，同一会话运行、完成未读、切回清除三阶段快照均到达，全程不改写官方脚本。两个配套 shim 的接线另做诊断轮，与不改写轮分开记录。

## 4. 发布

- [x] 4.1 合入 main 并推送，创建 `dsh-cockpit-bridge-v0.7.0` Release，标签指向实际构建所在的提交，上传 tgz。
- [x] 4.2 下载 Release 附件，与本地 tgz 逐字节比对，核对字节数与 sha256。
