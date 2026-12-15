# dsh-cockpit-bridge

官方 DSH web 客户端插件：把"用户点击了哪个会话"从浏览器本地状态无损桥接给
本机 dsh-cockpit，使驾驶舱顶栏的完成提醒（绿点）按官方 select 语义精确清除，
并在快速连续切换会话、打开后立即归档、网络瞬断等场景下也不丢失确认。

从 0.4.0 起，插件还是设备 DSH 页面与驾驶舱之间的**唯一通信切面**：它以稳定
Cordis 服务名 `cockpitBridge.editorOpen` 向任意同页面插件提供远程编辑器打开能力，
0.6.0 起以 `cockpitBridge.forwards` 提供设备回环端口的转发申请能力（取代 0.5.x 的 `cockpitBridge.portForward`）。
消费方只传绝对路径；bridge 使用父页面握手下发的 SSH config alias，在原始用户点击
链路中生成 `vscode://vscode-remote/ssh-remote+<alias><path>?windowId=_blank`。

## 0.7.0 发布说明（支持 DSH 0.3 的独立会话状态服务）

**只支持 DSH `>=0.3.0-rc.1 <0.4.0-0`。** DSH 0.2.x 设备继续使用 0.6.5。

- **现象**：设备 DSH 0.3 上，会话经历运行、完成未读、切回清除时，bridge 0.6.5 不发送官方状态快照（`status-snapshot`），驾驶舱无法据此反映官方未读集合。
- **原因**：DSH 0.3 把每会话状态从 `uiSession` 上的属性拆成独立服务 `uiSession.sessionStatus`，由 `@deepseek-ai/dsh-client-ui-session-status` 提供。0.6.5 不注入该服务，读不到状态源，于是保持静默。
- **修复**：客户端插件注入 `uiSession.sessionStatus`，包元数据声明提供该服务的官方包，并声明 `engines.dsh`。React peer 改为 `^19.0.0`，hello 上报版本 0.7.0。
- **影响面**：上报协议、协议版本、最小字段、会话打开确认、pending snapshot、`cockpitBridge.forwards` 与 `cockpitBridge.editorOpen` 均未变。读不到官方状态源时仍保持静默，不发伪造的空快照。
- **为什么不兼容 0.2**：0.2 没有注册 `uiSession.sessionStatus` 服务。客户端插件的注入项只要有一个解析不到，整个插件就静默不加载，所以 0.7.0 装到 0.2 设备上会连会话打开确认一起失效。
- **回滚**：0.7.0 在 0.3 设备上出问题时，在该设备的清单里停用 bridge 与两个配套 shim，再 `dsh build` 并重启该设备 DSH web。0.6.5 在 0.3 上不上报状态，不能作为 0.3 的回退版本。

## 0.6.5 发布说明（设置导航图标改用官方图标槽）

只影响设备 DSH 设置导航里「驾驶舱转发」那一行的图标：接缝 `cockpitBridge.forwards`、
上报协议、区块内容与任何服务端行为均未变。

- **现象**：设备 DSH 升级到 0.2.2 后，设置导航的「驾驶舱转发」一行同时出现转发箭头与宿主默认齿轮。
- **原因**：0.2.2 把设置导航行改为 `<button><span class="navIcon"><svg/></span><span class="navLabel">…</span></button>`，并新增官方 `settings.section.icon` 槽。0.6.4 及更早版本的适配依赖「按 label 文案给按钮打 marker + 按钮 `::before` 遮罩 + `>svg{display:none}` 隐藏官方图标」；`>svg` 不再命中被 `span` 包住的官方 svg，官方图标于是与自绘字形并存。
- **修复**：改用官方 `settings.section.icon` 槽，以与 section 相同的 id（`dsh-cockpit-forwards`）注册 16px transfer（相向双箭头）字形，尺寸取宿主传入的 `size`、颜色继承 `currentColor`、标记 `aria-hidden`；删除 marker、按文案定位、MutationObserver 与按钮伪元素等旧适配。槽缺席（旧宿主）或贡献释放时由宿主保留默认图标，页面与区块照常可用。
- **影响面**：仅设置页导航行图标；区块的 `dshcf-*` 结构与颜色令牌用法、样式表注入、协议版本、会话/状态上报与端口转发均未变。
- **回滚**：把设备的 bridge pin 改回 0.6.4 并 `dsh build` + 重启该设备 DSH web 即可（0.6.4 在 DSH 0.2.2 上仍有双图标缺陷）；无须迁移。

## 为什么存在

官方侧栏打开会话（`ctx.sessions.open` → `SessionManager.select`）是纯浏览器端
内存状态，事件流上没有任何"选中"信号；驾驶舱又按架构原则不读 iframe DOM。
**这个插件运行在官方 web 客户端**（同源），订阅 `sessions.list` 的当前选择
变化（旧版 `current`，DSH 0.2.0 使用 `byId` 中 `retainedBy.mainView > 0` 的会话），在用户点击会话时把该会话 ID 上报给驾驶舱。驾驶舱切回一个已加载的设备
iframe 时，插件会重新确认当前选中的会话，使该会话若刚好处于完成未读状态，
其绿点按官方 select 语义清除。

- 驾驶舱按请求 `Origin` 匹配设备，**插件不需要知道自己是哪台设备**——它也不
  再假设驾驶舱固定跑在某个端口，实际 Origin 由父页面握手动态提供。
- 旧版订阅官方 `ctx.uiSession.pendingInteractions`；DSH 0.2.0 读取 `ctx.uiSession.sessionStatus`
  中每会话的 `pendingInteraction`（仅当前最高优先级交互，不推断隐藏队列）。缺少已识别来源时不发送假空快照；订阅异常不阻断原生 Web 启动。
  变化时只发送当前可见的 `sessionId/kind/key` 集合；不注册 approval/question listener，不做决定，
  不读不传交互内容、会话内容、settings、credentials 或 provider token。
- 驾驶舱不可达时保留待确认队列并按退避重试，绝不影响 DSH 页面；outbox 有
  固定容量与 TTL，避免驾驶舱长期离线时无界增长。

## 协议版本 2（可靠确认）

当前版本实现协议 v2（插件版本 0.4.0；pending snapshot seam 仍为 v3）：

1. **父页面握手**：驾驶舱父页面在 iframe `load`、设备被激活、或能力需要刷新
   时，通过精确 `targetOrigin` 向 iframe `postMessage`：
   `{ type: 'dsh-cockpit:bridge-config', cockpitOrigin, capability, sshAlias? }`。插件
   只接受 `event.source === window.parent` 且 `event.origin` 与声明的
   `cockpitOrigin` 完全一致的消息，并把该 origin 固定为本页生命周期内的驾驶舱
   目标——不会再退回任何硬编码端口。
2. **hello**：收到握手后，插件 `POST <cockpitOrigin>/api/bridge/hello`，body
   为 `{ version, protocolVersion: 2, current }`，请求头带
   `X-DSH-Cockpit-Bridge-Capability: <capability>`。
3. **会话选择**：订阅回调**立即捕获**变化时的 `current` 值（不是等 250ms
   定时器触发时才重新读取，避免归档在这期间清空 `current` 导致确认丢失），
   写入按 ID 去重的有界 outbox；250ms 只合并网络请求，不合并/丢弃 ID。逐个
   `POST <cockpitOrigin>/api/bridge/session-opened`，body 为
   `{ protocolVersion: 2, sessionId?, current }`；`current` 为空时上报
   `{ current: null }`（省略 `sessionId`）。**只有服务端明确 2xx 成功后才从
   outbox 移除该项**；网络异常、401、其它非 2xx 均保留并按有上限的指数退避
   单飞重试。
4. **capability 失效自愈**：capability 是短期凭据（服务端 TTL 60s）；父页面
   会在到期前自动换发并重发握手，使长时间停留在同一设备也能持续确认。作为
   隐藏 iframe（定时器被浏览器节流）的兜底，插件在收到 **401** 或
   `bridge-capability-invalid`（400）时重置 hello 状态，并向父页面
   `postMessage { type: 'dsh-cockpit:capability-expired' }` 请求换发；换发前
   待确认项继续保留在 outbox 中。
5. **恢复触发**：新的会话选择、设备被重新激活（`dsh-cockpit:device-activated`
   或新的 `bridge-config`）、一次成功的 hello、以及 capability 换发成功，
   都会重新尝试发送 outbox 中尚未确认的项。
6. **outbox 上限**：固定容量与 TTL，容量压力下优先保留当前选择与最近的
   selection，淘汰最旧的非当前项。

旧版本（协议 1）插件仍可继续工作：驾驶舱按尽力而为方式接受其上报，顶栏会
标注为「已连接但非可靠协议」，并保留 Device Tab 上的人工清除兜底。

## 同页面能力服务

- **稳定服务名**：`cockpitBridge.editorOpen`（跨仓契约；改名属于 breaking change）。
- **调用**：`open(path: string): void`。未收到合法 alias、路径非绝对路径或含 `..` 段时同步抛错，消费方应回落自身默认行为。
- **生命周期**：服务随 bridge fiber 注册/注销；对象身份稳定，每次调用读取最新握手配置。
- **安全边界**：服务只接受路径，不接收任意 method/命令；不新增 iframe→父页面动作消息，不经 SSH 执行命令。所有跨边界通信仍只经 bridge。
- **前置条件**：宿主机安装 VS Code Remote-SSH，且 `sshAlias` 可由宿主机 SSH config 解析。未安装扩展时 URI 可能被静默丢弃；路径名含点时 VS Code URI handler 可能将目录判断为文件。

### `cockpitBridge.forwards`（0.6.0，取代 `cockpitBridge.portForward`）

把设备上**只监听回环**的服务转发到宿主机，使宿主机浏览器可以访问它（首个消费方：设备上的 memex 卡片浏览 UI）。

- **稳定服务名**：`cockpitBridge.forwards`（跨仓契约；改名属于 breaking change）。0.6.0 直接替换 `cockpitBridge.portForward`，旧服务与驾驶舱旧端点同版本移除，不保留适配层。
- **调用**：
  - `acquire(devicePort, holder): Promise<ForwardHandle>`：立即返回条目当前状态；就绪时带 `address`（`{ host: '127.0.0.1', port, url }`）。建立在后台进行，地址经父页面推送的快照交付。
  - `handle.onChange(listener)`：状态或本地端口变化时通知（`retrying` → `ready` 带新地址）；条目从快照消失时通知 `removed`，bridge **不会**自动重新申请。
  - `release(handle)`、`list()`（最近一次快照）、`subscribe(listener)`。
  - 握手未完成或不在驾驶舱 iframe 中时，`acquire` / `list` **同步**抛出 `code: 'unavailable'`，消费方据此回落本机地址。
- **错误**：业务拒绝以 `code` 抛出（`forward-limit`、`reserved-port`、`invalid-port`、`invalid-holder`、`invalid-label`、`local-device`、`device-unavailable`），不换发能力串、不重试；能力串失效（400/401）换发一次后重试。
- **消费方必须区分两类失败**：`unavailable`（不在驾驶舱中）与 `local-device`（本设备就是驾驶舱宿主机）表示**没有转发可言**，浏览器与设备端口在同一台机器，消费方回落本机地址；其余 `code` 表示驾驶舱在但拒绝或失败，消费方**不得**回落本机地址（浏览器通常在另一台机器上，`localhost:<port>` 会解析到错误的机器）。按 `code` 字段结构性判定，不依赖类同一性。
- **页面实例**：每次 effect 启动与 bfcache 恢复（`pageshow` 且 `persisted`）生成新的一次性实例标识；`pagehide` 与 dispose 时经父页面发送 `dsh-cockpit:bridge-instance-ended`，驾驶舱据此释放该实例的全部持有。
- **边界**：只转发设备回环地址、只在宿主机回环监听、每条绑定单个端口、每设备至多 8 条、只作用于调用页面自己的设备；不能建立常驻条目或删除任何条目。驾驶舱不进入被转发流量的数据路径。
- **设置页区块**：`settings.section` 可用时，注入只读的「驾驶舱转发」区块；settings 缺席时其它能力不受影响。区块内容见下节。

### 「驾驶舱转发」设置区块

DSH 设置页里那个只读区块（design D9）。它存在的理由是：读者可能正坐在设备前、但并不在操作驾驶舱，所以区块要先说明再列数据。

- **说什么**：隧道由驾驶舱建立；表里的 `127.0.0.1:<localPort>` **只在运行驾驶舱的那台机器上有效**（在这台设备上打开它没有意义）；创建与删除在驾驶舱的设备面板里，本页只读。未连接驾驶舱、本机设备、表为空三种情况各自给出下一步，而不是一句结论。
- **列什么**：主通道单独成行（不可删除、不受上限约束），附加条目挂在 `N / 8` 的占用计下面，每条显示设备端口 → 本地地址、状态、寿命（常驻 / 随持有者）、标签与持有者标签，失败时另起一行显示诊断。
- **样式从哪来**：宿主拥有主题。`settings-styles.ts` 只把颜色角色映射到官方 `--dsw-alias-*` 令牌（`label-*` / `border-l*` / `state-*-primary`），因此深色与浅色都由宿主决定；规则只匹配自己的 `dshcf-` 类名，不写死任何色值、不引入字体或图片、不发网络请求。样式表按标记幂等注入，插件卸载时移除。
- **导航行图标**：走官方 `settings.section.icon` 槽（DSH 0.2.2 起；`nav-icon.ts` 的图标组件），注册 id 与 section 相同（`dsh-cockpit-forwards`），宿主以 `only: row.id` 把字形放进该行的 `navIcon` 座位；尺寸取宿主传入的 `size`，颜色继承 `currentColor` 并标记 `aria-hidden`。宿主没有该槽或贡献被释放时回退宿主默认图标，页面与区块照常可用。不使用导航行 marker、按文案定位、MutationObserver 或伪元素改写宿主 DOM。
  - 字形按宿主自身标准画：`Icon*OutlineMedium` 的 `viewBox="0 0 16 16"` / `fill="none"` / `stroke="currentColor"` / `stroke-width: 1.3`（`ICON_MEDIUM_STROKE`）/ `aria-hidden`，圆头圆角取自该图标集里的箭头形 `IconChevronsUpDownOutlineMedium`，几何落在 1.5–14.5 的方框内。
- **不做什么**：不提供创建、删除或释放；不改动宿主导航结构与其它插件的行。

## 安装

每台要接入驾驶舱的设备，在其 `dsh.yaml`（ohmydsh manifest）的 bundles 里加入：

```yaml
- "dsh-cockpit-bridge"
```

依赖（file: 指向本仓库的包路径）需要出现在 profile 的 dependencies 中，然后
`dsh build`（ohmydsh 会物化到 `~/.dsh/profiles/web`）并重启该设备的 DSH web。

**已经安装旧版本插件的设备**：升级到本版本同样需要重新 `dsh build` 并重启该
设备的 DSH web 才能获得协议 v2 的可靠确认；重启前旧版本仍按尽力而为方式工作，
不影响原生 DSH 工作台。

## 0.6.4 发布说明（上报官方完成未读状态）

新增一条只读上报通道，不动接缝 `cockpitBridge.forwards`、会话打开确认协议、待处理交互快照与端口转发。

- 新增 `POST /api/bridge/status-snapshot`（`protocolVersion` 1）：把设备官方 `uiSession.sessionStatus`（DSH UI 渲染会话状态点所用的同一张 map）里每个**正在运行或持有未读完成**的会话，以 `{ sessionId, running, completionUnread }` 上报——**只有标识符和两个布尔值**，不含会话内容、工作区文件、settings、credentials 或 provider token。
- 驾驶舱据此以设备自己的 `completionUnread` 为准显示「已完成」，因此**驾驶舱重启、离线或断连期间完成的会话**也能照实显示（此前只能靠观测到的 `running → idle` 边沿，错过就永远补不回）。
- 沿用既有 capability 校验、按内容指纹去重、有界重试与「激活 / hello 成功」恢复机会；缺少官方状态来源（旧 DSH）时**静默不上报**，不伪造空快照，驾驶舱对该设备保持原有的运行轮次模型。
- 需与驾驶舱服务端 `2f51565` 及之后配合使用；服务端旧版收到未知路由只会拒绝该上报，不影响其它通道。
- 回滚：改回 0.6.3 pin 即可，无须迁移（该设备退回运行轮次模型）。

## 0.6.3 发布说明（当前会话改读官方绑定）

只影响「会话打开确认」的上报来源：接缝 `cockpitBridge.forwards`、协议版本、端口转发与任何服务端行为均未变。

- **修正 0.6.1 起的选择适配。** `retainedBy.mainView` 是**保留计数**，不是当前选择：同一时刻可以有多个会话被保留（每个打开的 DSH 页面各保留自己的 currentId，官方 `publishMain` 正是为此才要额外保留上一个 currentId），而 `byId` 按活跃时间排序、刚完成的会话恰好排最前。按它推导「当前打开」会把**刚完成的会话**当成打开对象上报，驾驶舱据此把它刚刚亮起的「已完成」提醒立刻清掉——表现为 DSH 侧有绿点、驾驶舱没有。
- 现改读官方 UI 自己的当前绑定 `ctx.uiSession.adapter.current`（快照 `.key` 即当前打开会话；`dsh-client-ui-sidebar-right` 是同源用法），并订阅它，使「切换打开对象但保留集合与列表顺序都没变」也能上报。旧形状（0.1.x 的 `current`、或没有绑定但 `byId` 携带 `retainedBy`）继续作为回退路径。
- 回滚：改回 0.6.2 pin 即可，无须迁移（退回「按保留集合猜当前会话」的旧行为）。

## 0.6.2 发布说明（设置区块可读性与导航图标）

只影响设备 DSH 设置页里那个只读区块，不动接缝、协议、事件上报与任何服务端行为。

- 「驾驶舱转发」区块重做呈现：先说明（隧道由驾驶舱建立、表里的本地地址**只在运行驾驶舱的那台机器上有效**、创建与删除在驾驶舱设备面板、本页只读）再列数据；主通道与附加条目分组，附加条目挂在八格占用计下；未连接 / 本机设备 / 空表三种情况各给下一步；状态同时有文字，诊断独立成行。此前是裸 `<p>` + 六列 `<table>`：无类名、无样式，且在窄栏会溢出。
- 区块自带样式表 `settings-styles.ts`：颜色只映射官方 `--dsw-alias-*` 令牌（深色/浅色由宿主决定），规则只匹配自有 `dshcf-` 类名或本区块自己的导航标记；不引入字体、图片或网络请求。样式表按标记幂等注入，插件卸载时移除。
- 设置导航行图标：`settings.section` 只投影 `id/order/label`，图标由宿主按 id 在闭集里选，第三方区块一律回退齿轮。故改为**有界 DOM 适配**（`nav-icon.ts`）：标记只写到「可见文案等于本区块 label」的那一行，配对 CSS 用 mask 自绘 transfer（相向双箭头）字形并隐藏该行官方 svg；字形按宿主 `Icon*OutlineMedium` 标准绘制（`viewBox="0 0 16 16"` / `stroke-width: 1.3` / 几何 1.5–14.5 / 圆头圆角取自 `IconChevronsUpDownOutlineMedium`）。定位失败时**静默保留官方齿轮**，不猜、不改宿主导航结构、不碰其它插件的行。
- 回滚：改回 0.6.1 pin 即可，无须迁移（区块退化为原样式）。
- 注：其中「导航行图标」的有界 DOM 适配已被 0.6.5 的官方 `settings.section.icon` 槽取代（DSH 0.2.2 起 `>svg` 不再命中被 `span` 包住的官方图标）。

## 0.6.1 发布说明（DSH 0.2.0 兼容）

- 适配 DSH 0.2.0：当前会话改读 `sessions.list` 的 `byId[*].retainedBy.mainView`（0.2.0 删除了 `current`），待处理交互改读 `uiSession.sessionStatus`；0.1.x 旧形状继续兼容。未知 pending 来源不再发送假的空快照。
- 修复快照在途期间到达的解除被旧响应覆盖而漏报的问题（在途后比较实时指纹并补发）。
- 与驾驶舱服务端同时发布的认证修复：DSH 0.2.0 成功交换 launch token 返回 `Location: ./`，服务端现精确接受 `/` 与 `./` 两种根表示，其余重定向仍拒绝。
- 服务名、协议与 `cockpitBridge.forwards` 契约不变；0.6.0 → 0.6.1 无需迁移，回滚只需改回 0.6.0 pin（但 0.6.0 在 DSH 0.2 下页面会加载失败）。

## 0.6.0 发布说明（升级与回滚）

- **必须与驾驶舱同时发布**：0.6.0 删除了 `cockpitBridge.portForward`，驾驶舱同一版本删除了 `/api/bridge/publishable-port` 与 `/api/bridge/publish-port`。bridge 0.5.x 配新驾驶舱，或 bridge 0.6.0 配旧驾驶舱，端口转发都不可用（消费方回落本机地址，原生 DSH 工作台不受影响）。
- **消费方需迁移**：仍调用 `cockpitBridge.portForward` 的同页面插件（例如 ohmydsh 的 memex 浏览 shim）会发现服务缺席并回落本机地址，直到它改用 `cockpitBridge.forwards.acquire`。发布顺序：驾驶舱 + bridge 0.6.0 同时发布 → 更新消费方的 bridge pin 与调用。
- **回滚**：驾驶舱与 bridge **必须一起回滚**，因为旧 bridge 依赖的端点已被删除。回滚后，设备记录中的常驻转发标记（`forwards` 字段）会被旧版本忽略，并在旧版本**下次写入注册表时丢失**；重新升级后需在设备面板重新创建常驻条目。

## 配置

无需手动配置端口或凭据：驾驶舱的实际 Origin（对应其 `COCKPIT_PORT`）与认证
能力均由父页面在运行时通过安全握手动态提供给插件，插件不再需要与驾驶舱端口
保持源码内的硬编码一致，也从不读取持久 HttpOnly token。
