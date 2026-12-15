# Design

## Context

见 proposal.md 的 Why。实测证据来自 ohmydsh 的隔离验收（已归档的 `upgrade-dsh-0-3-0-runtime`）：

- DSH 0.2.2 的 `sessionStatus` 是 `@deepseek-ai/dsh-client-ui-session` 中 `uiSession` 实例上的字段，没有注册为可单独注入的服务。
- DSH 0.3.0-rc.1 新增 `@deepseek-ai/dsh-client-ui-session-status`，以服务名 `uiSession.sessionStatus` 注册。插件不注入它时，`ctx.uiSession.sessionStatus` 不可订阅，`statusSource` 返回空，bridge 保持静默。
- 同一 0.3 组合下，只在浏览器响应中给 bridge 的 `inject` 补上 `uiSession.sessionStatus`，驾驶舱替身就收到覆盖运行、完成未读和切回清除三阶段的快照，两个配套 shim、握手、设置行均正常。

客户端插件的 `inject` 中任何一项解析不到，整个插件都会静默不加载（入口注释已记录，设置区块因此改用子 fiber）。

## Goals / Non-Goals

**Goals:**
- 在 DSH 0.3 上恢复官方状态快照上报，且不依赖改写宿主页面脚本。
- 明确声明 0.7.0 支持的宿主范围，保留 0.6.5 给 0.2 设备。

**Non-Goals:**
- 不做同时兼容 0.2 和 0.3 的单包。
- 不改上报协议、协议版本号、驾驶舱 server 或 web。
- 不触碰进行中的 `forward-tab-session-status`、`cross-device-session-relay` 等 change。

## Decisions

1. **顶层 `inject` 直接加 `uiSession.sessionStatus`。** 用户已选择只支持 0.3。备选方案是像设置区块那样用子 fiber 等待服务，同时兼容 0.2 的属性读取；它需要两条状态源路径和两个宿主的实测，收益只对混合版本的设备群有意义，本次不采用。
2. **包元数据 `dsh.client.inject` 增加 `@deepseek-ai/dsh-client-ui-session-status`。** 该字段列的是包名，和运行时服务名是两回事。声明后宿主的客户端加载顺序与依赖关系和实际注入一致。实施时核对官方包的实际装载顺序。
3. **`engines.dsh` 设为 `>=0.3.0-rc.1 <0.4.0-0`。** 与本轮其它升级到 0.3 的插件一致，让不兼容宿主在安装阶段识别，而不是装上后静默失效。
4. **React peer 改为 `^19.0.0`，bridge 自身的 React 与 `@types/react` 开发依赖同步到 19，并更新锁文件。** `cockpit-web` 保持 React 18，不在本次范围。Cordis peer `^4.0.1` 已覆盖 0.3 的 4.2，没有用到新 API，不改。
5. **插件版本常量与握手断言同步为 0.7.0。** hello 上报的版本供驾驶舱判断协议能力，必须和包版本一致。
6. **按仓库约定提交重新构建的 `lib/`。** 设备侧从 Release tgz 安装，tgz 用 `pnpm build` 后的 `npm pack` 生成，Release 标签指向实际构建所在的提交。

## Risks / Trade-offs

- [0.7.0 被装到 0.2 设备，插件静默不加载] → `engines.dsh` 声明范围，README 与 Release 说明写明 0.2 设备留在 0.6.5。
- [React 19 类型变化导致类型检查或测试失败] → 只升级 bridge 包的 React 依赖，按失败点做最小修正。
- [宿主客户端装载顺序与声明不符] → 发布前用打包出的 tgz 在隔离 0.3 Web 上做不改写官方脚本的三阶段实测。

## Migration Plan

1. 合入 main 后创建 `dsh-cockpit-bridge-v0.7.0` Release 并上传 tgz，下载后逐字节比对。
2. ohmydsh 把 bridge pin 改为 0.7.0 的 tarball，重新启用 bridge 与两个 shim，隔离构建两次且第二次零变化。
3. 回滚：0.7.0 在 0.3 设备上出问题时，在该设备的清单里停用 bridge 与两个 shim，重新构建。0.6.5 在 0.3 上不上报状态，不能作为 0.3 的回退版本。
