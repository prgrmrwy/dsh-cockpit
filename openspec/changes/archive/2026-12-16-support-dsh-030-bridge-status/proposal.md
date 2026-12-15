# Proposal

## Why

DSH 0.3 把每会话状态从 `uiSession` 对象上的属性拆成独立服务 `uiSession.sessionStatus`（由新包 `@deepseek-ai/dsh-client-ui-session-status` 提供）。bridge 0.6.5 不注入该服务，读不到状态源。ohmydsh 0.3 隔离验收中，会话经历运行、完成未读、切回清除时，bridge 0.6.5 未发送官方状态快照，驾驶舱无法据此反映官方未读集合。ohmydsh 0.3 默认配置已暂时停用 bridge 与两个配套 shim，需要一个能在 0.3 上恢复状态上报的桥接版本。

## What Changes

- 发布 bridge **0.7.0**，只支持 DSH `>=0.3.0-rc.1 <0.4.0-0`。**BREAKING**：0.7.0 不再支持 DSH 0.2.x，0.2 设备继续使用 0.6.5。
- 客户端插件声明注入 `uiSession.sessionStatus`，使 0.3 上的官方状态源在插件启动前就绪，并在包元数据里声明提供该服务的官方包。
- React peer 改为 `^19.0.0`，与 DSH 0.3 一致。Cordis peer 不变。
- 握手上报的插件版本同步为 0.7.0。
- 上报协议、最小字段、会话打开确认、pending snapshot、端口转发与远程编辑器服务名均不变。驾驶舱 server 与 web 不改。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `cockpit-workbench`：「可选桥接上报官方完成未读状态」补充 DSH 0.3 状态源拆分后的上报场景，以及宿主版本与 bridge 版本的对应关系。

## Impact

- 代码：`packages/dsh-cockpit-bridge` 的客户端入口、包元数据、测试与入库的 `lib/` 构建产物。
- 发布：GitHub Release `dsh-cockpit-bridge-v0.7.0` 的 tgz 附件。
- 下游：ohmydsh 将 bridge pin 改为 0.7.0，并重新启用 bridge 与两个配套 shim。安装 0.6.5 的 0.2 设备不受影响。
