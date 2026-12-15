## Purpose

驾驶舱承载远端 DSH 工作台的方式：通过 iframe 直接呈现该设备原生 DSH Web（零协议耦合），懒加载、建了不销毁，并规定远端零改造与状态独立性。

## Requirements

### Requirement: 会话选择恢复维持原生边界

用户主动刷新后，会话选择的持久化与恢复 SHALL仍由设备原生DSH负责。Cockpit MUST NOT为掩盖恢复缺陷读取跨源iframe DOM、保存并强制重放会话选择、代理远端会话操作或向设备安装补丁。验证报告 SHALL把“没有多余导航”与“主动刷新后恢复原会话”分别记录；未证明的原生缺陷 MUST NOT被报告为已确认原因，未通过的会话恢复 MUST NOT被报告为已修复。

#### Scenario: 无多余导航后仍未恢复会话
- **GIVEN** 用户此前选中已有会话，Cockpit仅执行合法单次启动导航
- **WHEN** 主动刷新后仍进入新会话
- **THEN** 验证报告独立记录该失败，区分已确认原生问题与原因未明，不修改原生DSH或部署patch，不以保活成功宣称会话恢复通过

### Requirement: 工作台直接承载远端原生 DSH，零协议耦合

系统 SHALL在用户选中设备时通过iframe加载该设备原生DSH Web，让用户直接使用远端workspace/session/conversation/settings/usage/已装插件。系统 MUST NOT接管设备操作API、改写事件或代替其处理交互。

对typert设备，Cockpit SHALL把服务端连接认证与当前浏览器认证视为独立生命周期。iframe首次创建、auth generation变化或用户明确重试时，Web客户端 SHALL通过受 `cockpit_token`保护的启动请求取得当前tokenized root URL；服务端 SHALL在当前endpoint严格验证已保存launch token，或在失效且设备已显式授权ohmydsh自动恢复时取得并验证当前token。验证 MUST要求官方303、干净Location、可解析到期时间，以及cookie名称精确等于当前endpoint authority的确定性名称；仅有 `dsh-auth-`前缀不足以通过。

`workbench-launch` MUST在任何token读取/discovery前要求浏览器 `Origin`精确等于服务端观察到的 `http://127.0.0.1:<当前Host端口>`，并拒绝缺失/重复/非法Origin或Host。该接口同时位于 `cockpit-api-auth`全局Host/来源守卫之后：Host非法、携带与 `http://`+Host不相等的Origin、或 `Sec-Fetch-Site`不是 `same-origin`/`none`的请求 SHALL先由全局守卫以403 `cross-origin-rejected`拒绝而不进入本接口；通过全局守卫但不满足本接口更严格条件的请求（缺失Origin、重复Host、`localhost`形式的Host等）SHALL由本接口以403 `workbench-origin-forbidden`拒绝。两种拒绝都 MUST发生在任何token读取/discovery之前且不泄露认证材料，Web SHALL对两个错误码显示同一固定“来源不被允许”文案。以 `localhost`访问Cockpit时可通过全局守卫但不能启动工作台，这是有意保留的更严格边界。`Forwarded`/`X-Forwarded-*`一律忽略：它们不得改变expected origin；若原始Origin与Host本来精确匹配，请求可继续，否则仍403。该gate SHALL缓解其它loopback网页的浏览器CSRF/CORS读取，但 MUST NOT声明能阻止任意本机进程；任意本机进程仍属于既有loopback信任边界。成功响应 SHALL为 `Cache-Control: no-store`且不得通过referrer泄露token。Cockpit不得接受客户端指定token/authority/endpoint；DSH cookie不得经过Cockpit响应；token不得进入SSE、日志、界面、持久前端状态或缓存。启动JSON与父页面临时引用 SHALL有界存在；已赋给iframe的DOM `src`属性 SHALL按下述不中断导航契约处理。

父页面在跨源iframe导航后无法权威观察HTTP状态、最终cookie或认证成功。系统 SHALL只把“URL签发前验证成功”作为可判定事实；iframe load不得被解释为认证成功。tokenized URL不得写入业务React/registry状态，只可为已接受的启动结果向iframe赋值一次。系统 MUST NOT在等待启动结果时因状态更新抢先加载裸endpoint；已有页面 SHALL保留至合法启动结果到来。load或deadline发生后，系统 SHALL清除父页面临时token引用，但 MUST NOT为擦除DOM `src`而导航干净endpoint、删除/改写 `src`或重建iframe。DOM `src`可以继续保留启动URL直到iframe销毁或合法新导航，系统 MUST明确记录该残留边界，不宣称DOM已清理或认证成功。目标DSH自己的官方303继续清理其实际文档URL；这不等于父页面可以确认认证结果或DOM属性已清理。失败的启动API SHALL不导航裸401 iframe，显示稳定脱敏恢复遮罩；同一tuple只自动一次，用户可明确重试。rc.2继续加载原endpoint，不执行typert token逻辑。

#### Scenario: 选中设备即见其完整工作台
- **GIVEN** 一台 `READY`设备具有当前可启动的原生DSH Web
- **WHEN** 用户在Cockpit顶栏选中设备
- **THEN** 内容区显示其原生工作台，设置、插件和usage可用

#### Scenario: 新浏览器使用当前可重复交换的token首次进入
- **GIVEN** 服务端cookie保持typert设备 `READY`，新浏览器无设备cookie，且已保存token仍被当前受支持DSH进程接受
- **WHEN** 浏览器从Cockpit首次选中设备
- **THEN** 服务端严格验证token后返回当前endpoint的tokenized URL，iframe发起官方交换；父页面只记录“URL已签发”且不把load当作成功证明

#### Scenario: 陈旧token通过已授权自动恢复更新
- **GIVEN** 服务端cookie仍有效、token因DSH重启失效，且设备已显式授权ohmydsh自动恢复
- **WHEN** 新浏览器请求启动工作台
- **THEN** Cockpit用既有受限discovery取得并严格验证当前token，以generation fence提交新材料，并返回当前tokenized URL

#### Scenario: 自动恢复未授权或失败
- **GIVEN** token失效且自动恢复未授权，或受限discovery未取得可严格验证的当前token
- **WHEN** 浏览器请求启动工作台
- **THEN** Cockpit返回稳定 `workbench-auth-required`错误，不返回旧token/URL；Web显示人工粘贴或启用恢复的遮罩且不创建裸401 iframe

#### Scenario: 非精确Cockpit Origin被拒绝
- **GIVEN** 请求可能带有效cookie，但Origin/Host缺失、重复、非法或来自另一loopback端口/host
- **WHEN** 请求调用工作台启动接口（typert或rc.2），即使附带Forwarded/X-Forwarded-*试图改变expected origin
- **THEN** Cockpit忽略forwarded头并按原始Origin/Host在读取认证材料前拒绝，无token、cookie或可逆派生值泄露：携带与 `http://`+Host不相等Origin（含空Origin）的请求由全局守卫返回403 `cross-origin-rejected`；缺失Origin、重复Host、`localhost`形式Host等通过全局守卫的请求由本接口返回403 `workbench-origin-forbidden`；无可用Host的请求可在路由前以400拒绝

#### Scenario: 来源被拒时Web显示固定文案
- **GIVEN** 工作台启动请求被以 `cross-origin-rejected`或 `workbench-origin-forbidden`拒绝
- **WHEN** Web渲染启动失败遮罩
- **THEN** 两者都显示“请求来源不被允许。”，不显示服务端message，也不创建tokenized iframe

#### Scenario: 精确Origin不受forwarded头影响
- **GIVEN** 原始Origin与Host精确匹配当前Cockpit origin，但请求附带任意Forwarded/X-Forwarded-*值
- **WHEN** 请求调用工作台启动接口
- **THEN** Cockpit忽略forwarded头并继续正常鉴权，而不是用这些头改写expected origin或仅因其存在而拒绝

#### Scenario: 启动响应最小暴露认证材料
- **GIVEN** 当前token已严格验证
- **WHEN** Cockpit生成启动响应并由Web客户端处理
- **THEN** JSON只含tokenized URL和非敏感generation，响应为no-store，iframe使用no-referrer；token不进入SSE、日志、界面、前端持久状态或缓存；父页面临时引用在load或deadline时清除，DOM属性残留不被误报为已擦除

#### Scenario: 旧连接代的启动结果不得覆盖新连接代
- **GIVEN** 启动期间endpoint、auth generation或连接代变化
- **WHEN** 旧验证/discovery/响应晚到
- **THEN** 服务端不提交旧结果，Web不导航旧URL；新tuple可独立尝试

#### Scenario: 同一认证代失败不循环
- **GIVEN** 一个tuple的启动API已失败或导航后结果不可观测
- **WHEN** React重渲染、iframe load或重复SSE发生且tuple未变
- **THEN** Cockpit不隐式重复请求/刷新；API失败保持遮罩，导航未知则保留iframe且不宣称成功，只有tuple变化或用户明确重试才再请求

#### Scenario: 启动等待期不抢先加载裸endpoint
- **GIVEN** 启动请求尚未返回，首次创建的iframe尚未加载设备页面，或已有页面正在等待新tuple启动
- **WHEN** 首包快照、重复SSE、StrictMode或状态重渲染发生
- **THEN** Cockpit不导航裸endpoint；首次页面等待启动结果，已有页面保持挂载；接受启动结果后只为该结果导航一次

#### Scenario: load后清理token DOM属性

此历史场景名保留以兼容delta合并；本change将其原“DOM属性擦除”承诺改为下述“父引用清理且不重载”，不再承诺DOM属性清除。

此历史场景名保留以兼容delta合并；本change将其原“DOM属性擦除”承诺改为下述“父引用清理且不重载”，不再承诺DOM属性清除。

- **GIVEN** iframe已获得tokenized URL并触发无法判定成败的load
- **WHEN** 父页面收到该load及后续重复load或状态更新
- **THEN** 父页面清除临时token引用，不改写/删除iframe `src`、不重建iframe、不导航干净endpoint；接受DOM属性残留，不把load解释为认证成功

#### Scenario: deadline优先不中断在途导航
- **GIVEN** iframe已获得tokenized URL但在deadline前没有load
- **WHEN** deadline到期以及后续load、状态更新或设备切换发生
- **THEN** 父页面清除临时引用但不改写在途或已加载iframe `src`，明确接受DOM属性残留至销毁或合法新导航，不宣称认证成功或DOM已清理且不自动重试

#### Scenario: 远端零改造
- **GIVEN** 设备仅运行标准受支持 `dsh web`
- **WHEN** 用户启动工作台
- **THEN** 无需bridge或其它远端组件

#### Scenario: rc.2 工作台
- **GIVEN** 用户选中 `READY` rc.2设备且Origin gate通过
- **WHEN** Cockpit创建/恢复iframe
- **THEN** iframe直接加载endpoint一次，不执行typert token验证/discovery，load不追加导航

#### Scenario: typert 工作台首次认证
- **GIVEN** 当前token通过严格验证且浏览器无authority cookie
- **WHEN** 用户首次选择设备
- **THEN** iframe获得一次tokenized导航，父页面随后有界清理临时引用但不主动重载；URL签发前失败不呈现由启动API导致的裸401，签发后结果仍不可观测

#### Scenario: typert 工作台缺少认证材料
- **GIVEN** 无可严格验证token且未成功自动恢复
- **WHEN** 用户启动工作台
- **THEN** 显示可操作恢复遮罩，不返回旧token、不创建裸401 iframe

#### Scenario: DSH cookie 静默重新签发
- **GIVEN** 连接层恢复出新token/cookie并增加公开generation
- **WHEN** 已挂载iframe观察到新generation，或启动响应先返回该新generation而后SSE同步
- **THEN** 对已接受的新tuple最多签发并导航一次tokenized URL；load或deadline只清父页面临时引用不再导航，后续同步和设备切换不重复启动，且不把load解释为成功确认

#### Scenario: 重认证失败
- **GIVEN** URL签发前token验证/discovery失败，或连接代变化；或者URL签发后交换结果不可观测
- **WHEN** Cockpit处理对应阶段
- **THEN** 可观测的前置失败显示脱敏恢复遮罩且不导航；签发后的未知结果只做有界父引用清理、不自动循环、不声称成功或失败

### Requirement: 工作台懒加载、建了不销毁

系统 SHALL 首次点入某台已启用设备时才创建其 iframe；创建后不因切换设备而销毁，以保留其输入内容、滚动位置与连接状态。设备被禁用或移除时，系统 SHALL 销毁该设备的 iframe 并释放其页面连接；重新启用后再次选中 SHALL 创建新的 iframe，而不是恢复禁用前页面。

#### Scenario: 首次点入设备
- **WHEN** 用户第一次点击某台已启用设备
- **THEN** 系统创建该设备的 iframe 并加载其工作台

#### Scenario: 切换设备后保留工作台
- **WHEN** 用户从已启用设备 A 切换到已启用设备 B 再切回 A
- **THEN** A 的工作台保持在原状态（未重新加载），无需再次建立

#### Scenario: 已加载设备被禁用
- **WHEN** 一台已创建 iframe 的设备被禁用
- **THEN** 系统销毁该设备的 iframe，不再保留或重试其页面连接

#### Scenario: 禁用设备重新启用
- **WHEN** 用户重新启用设备并再次选择它
- **THEN** 系统使用新连接端点创建新的 iframe，不恢复禁用前的页面实例

### Requirement: 工作台与状态聚合独立

系统 SHALL 保持工作台（iframe 内远端 GUI）与驾驶舱状态聚合（驾驶舱直连 ws/RPC）相互独立；一方故障不影响另一方。iframe 加载或运行异常不得影响驾驶舱对设备状态的聚合。

#### Scenario: 工作台 iframe 异常
- **WHEN** 某设备工作台 iframe 加载失败或崩溃
- **THEN** 驾驶舱对该设备的运行状态/待办聚合不受影响

#### Scenario: 状态聚合异常
- **WHEN** 某设备状态聚合 ws 断开
- **THEN** 该设备工作台仍可正常操作，不受影响

### Requirement: 设备离线时保留工作台并覆盖明确遮罩

系统 SHALL 在已启用设备意外断连时保留其 iframe 内容，覆盖遮罩显示连接层具体原因与最后连接时间；用户可重连。系统不得在遮罩后静默允许操作（以免用户在已断连状态下误操作远端）。设备被明确禁用不属于意外离线，MUST NOT 显示连接遮罩或重连操作。

#### Scenario: 当前工作台设备断连
- **WHEN** 用户正在某台已启用设备工作台操作且其隧道意外断开
- **THEN** 系统显示遮罩并阻断误操作，用户可查看原因或等待自动重连

#### Scenario: 当前工作台设备被禁用
- **WHEN** 用户明确禁用当前工作台设备
- **THEN** 系统移除该工作台而不是显示离线遮罩，且不提供对禁用设备的重连操作

### Requirement: 用户重连即明确重试当前设备工作台

用户在驾驶舱显式触发“重连当前设备”（顶栏重连按钮、顶栏菜单中的同一动作、离线遮罩上的重连按钮）时，系统 SHALL 在重建该设备连接的同时，把当前设备工作台视为一次用户明确重试：丢弃该设备当前 tuple 的“已尝试”记录，待设备回到 `READY` 或 `DEGRADED` 后重新请求一次工作台启动，并仅为该次被接受的启动结果导航 iframe 一次。该行为 SHALL 同样适用于启动 API 已失败、导航结果不可观测和已正常加载三种状态，以及 typert 与 rc.2 两类设备。

该重试 SHALL 只由用户的显式点击触发。iframe load、SSE 状态更新、设备自动重连、设备切换或重渲染 MUST NOT 触发它，同一 tuple 仍只自动尝试一次。重试 MUST 遵守既有启动契约：tokenized URL 不进入业务状态、等待期间不导航裸 endpoint、晚到或旧 tuple 的结果不导航。重试只作用于触发时的当前设备，MUST NOT 重新加载其它设备的 iframe。

触发该动作的界面入口 SHALL 用文案说明它会重新加载设备页面（例如“重连并重新加载当前设备”），且顶栏按钮与菜单项使用同一文案。

#### Scenario: 不可观测导航留下错误页后由用户恢复
- **GIVEN** 当前设备的工作台导航结果不可观测，iframe 停在连接错误页，隧道恢复后复用同一本地端口，auth generation 未变
- **WHEN** 用户点击顶栏重连按钮
- **THEN** 设备重新连接；回到 `READY` 后驾驶舱重新请求一次启动，iframe 导航到新结果一次，用户无需整页刷新驾驶舱

#### Scenario: 自动路径仍不重试
- **GIVEN** 当前设备的工作台导航结果不可观测
- **WHEN** iframe 再次 load、收到重复 SSE、设备自动重连后回到同一 tuple，或用户切换设备再切回
- **THEN** 驾驶舱不发起新的启动请求，也不重新导航 iframe

#### Scenario: 只重载当前设备
- **GIVEN** 已挂载多台设备的工作台 iframe
- **WHEN** 用户对当前设备触发重连
- **THEN** 只有当前设备的 iframe 重新启动并导航，其它设备的 iframe 不被导航

#### Scenario: 重连后启动失败
- **GIVEN** 用户触发重连，设备回到 `READY`
- **WHEN** 重新请求的工作台启动失败
- **THEN** 驾驶舱显示既有脱敏启动失败遮罩，不自动再次请求

### Requirement: 工作台启动结果写入脱敏诊断日志

服务端 SHALL 在每次工作台启动请求结束时写一条诊断日志，至少包含设备 ID、协议类型（typert 或 rc.2）、auth generation，以及结果（成功或稳定错误码）。日志 MUST NOT 包含 launch token、tokenized URL、查询串、cookie 名称或值，以及任何可还原认证材料的派生值。

#### Scenario: 成功启动的日志不含认证材料
- **WHEN** typert 设备的一次工作台启动成功
- **THEN** 日志记录设备 ID、协议类型、auth generation 和成功结果，且不出现 token、tokenized URL 或 cookie

#### Scenario: 失败启动记录稳定错误码
- **WHEN** 一次工作台启动以 `workbench-unavailable` 或 `workbench-auth-required` 失败
- **THEN** 日志记录设备 ID 与该稳定错误码，不包含服务端内部异常中可能携带的认证材料

### Requirement: 远端边界与安全

系统 SHALL 在用户对工作台目录/路径操作时，尊重远端环境：远端 workspace 路径在中央不映射，且 MUST NOT 以**本机路径语义**把远端路径交给本机工具。系统 MUST NOT 自动下载/同步/devices 共享工作区文件，MUST NOT 调用远端 `host.openPath` 打开本机应用。

系统 MAY 把远端路径连同**显式远端 authority**（例如 `ssh-remote+<alias>`）一并交给本机应用，前提是该引用在语义上不可被解释为本机路径，且经由本规范另行约束的 bridge 接缝。裸远端路径 MUST NOT 以任何形式交给本机打开器。

#### Scenario: 裸远端路径给本机工具
- **WHEN** 用户在工作台中复制远端文件路径并希望用本机应用打开
- **THEN** 系统不将该裸路径交给本机打开器；用户明确可选择复制路径或在远端适当方式处理

#### Scenario: 带远端 authority 的显式引用
- **WHEN** bridge 接缝产出携带显式远端 authority 的引用
- **THEN** 允许交给本机应用；该引用明确标注路径归属设备，不构成按本机路径解释远端路径

#### Scenario: 目录操作
- **WHEN** 用户在远端工作台选择目录
- **THEN** 目录操作在远端环境下执行，不按本机路径解释

#### Scenario: 不经远端 host 打开本机应用
- **WHEN** 任何路径打开需求出现
- **THEN** 系统不调用远端 `host.openPath`；打开动作只可由宿主机浏览器交给本机系统 handler

### Requirement: 工作台 iframe 显式授予剪贴板读写权限

系统 SHALL 在承载设备原生 DSH Web 的工作台 iframe 上声明剪贴板权限（`clipboard-read` 与 `clipboard-write`），使嵌入的 DSH 页面在浏览器 Permissions Policy 收紧的默认 allowlist（Chrome 136+ 将 `clipboard-read`/`clipboard-write` 默认从 `*` 收紧为 `self`，跨源 iframe 必须显式授权）下仍可直接使用剪贴板 API。系统 MUST NOT 借此读取、代理、上报或存储设备页面剪贴板的内容；剪贴板操作由浏览器在设备 DSH 页面内直接完成，驾驶舱代码零参与。

#### Scenario: 工作台内复制正常可用
- **WHEN** 用户通过驾驶舱工作台操作设备 DSH，点击 DSH 页面中的复制按钮（如复制消息或代码块）
- **THEN** 复制成功完成，无需其它用户操作；粘贴到任意应用可见复制的文本内容

#### Scenario: 驾驶舱不接触剪贴板内容
- **WHEN** 用户在工作台内发起任意复制操作
- **THEN** 仅浏览器按权限策略在设备 DSH 页面与系统剪贴板之间完成写入；驾驶舱不读取、不转发、不持久化剪贴板内容

#### Scenario: 默认策略收紧环境（Chrome 136+）
- **WHEN** 用户在 Chrome 136+ 中打开驾驶舱并进入任一设备工作台
- **THEN** 该工作台 iframe 已携带显式剪贴板权限声明，DSH 页面调用 `navigator.clipboard` 不因权限策略抛出 `NotAllowedError`

### Requirement: 可选桥接无损上报会话打开事实

当设备安装兼容的桥接插件时，系统 SHALL 将设备 DSH 页面当前打开的根会话 ID 上报给 Cockpit，用于完成提醒的精确已读确认。短时间内连续打开多个不同会话时，每个不同会话 ID MUST 至少被提交一次，系统 MUST NOT 因 trailing debounce 只保留最终 ID。桥接只可传输完成提醒协调所需的设备来源、插件版本和会话标识，MUST NOT 读取或传输会话内容、settings、credentials 或 provider token。

#### Scenario: 快速连续打开多个会话
- **WHEN** 用户在一个合并窗口内依次打开完成会话 A、B、C
- **THEN** 桥接最终向 Cockpit 提交 A、B、C 的打开确认，而不是只提交 C

#### Scenario: 打开后立即归档
- **WHEN** 用户打开会话 A 后在延迟发送窗口结束前立即归档，使当前选择清空
- **THEN** 桥接仍提交打开时捕获的 A，而不是在延迟任务中重新读取空的当前选择并丢弃确认

#### Scenario: 归档后恢复同一会话
- **WHEN** 当前选择因归档变为空，之后恢复并重新打开相同会话 ID
- **THEN** 桥接将其视为新的可确认选择并允许再次提交该 ID

#### Scenario: 普通列表刷新保持同一选择
- **WHEN** 会话列表刷新但当前打开会话未变化，且该会话没有待重试的失败确认
- **THEN** 桥接不产生无界重复请求

#### Scenario: 最小化桥接数据
- **WHEN** 桥接提交 hello、当前选择或打开确认
- **THEN** 请求不包含对话正文、工作区文件内容、settings、credentials 或 provider token

### Requirement: 桥接确认可检测失败并最终重试

桥接 SHALL 只在 Cockpit 明确接受打开确认后将其视为已交付。网络异常、非成功 HTTP 响应、认证失败或当前 Cockpit 暂不可达时，桥接 MUST 保留有界且按会话去重的待确认状态，并在后续明确的恢复机会重试，例如新的会话选择、设备 iframe 激活或连接 hello 成功。capability 失效（未认证或 capability 无效类响应）时，桥接 MUST 请求父页面换发 capability 并在换发成功后重试；父页面 SHALL 在 capability 到期前自动续签并重发握手，使长时间停留在同一设备也持续可确认。失败处理 MUST 保持静默，不得阻断或报错到设备 DSH 工作台。

#### Scenario: 网络请求失败
- **WHEN** 会话打开确认因网络异常或 Cockpit 暂不可达而失败
- **THEN** 设备工作台继续正常运行，桥接保留该会话的待确认状态，并在后续恢复机会重试

#### Scenario: 非认证类 HTTP 错误
- **WHEN** Cockpit 对打开确认返回 401 以外的非成功状态
- **THEN** 桥接不得把该确认视为成功，也不得仅因当前选择未变化而永久抑制重试

#### Scenario: 认证失效
- **WHEN** 打开确认或 hello 返回未认证或 capability 失效响应
- **THEN** 桥接请求父页面换发 capability，仅在换发后的重试收到成功响应后删除待确认状态；期间设备工作台不受影响

#### Scenario: capability 到期自动续签
- **WHEN** 父页面持有的 capability 临近过期，且用户未做任何设备切换
- **THEN** 父页面在到期前换发新 capability 并重发 bridge-config 握手，打开确认无需用户操作即可继续生效

#### Scenario: 自动续签失败仍可自愈
- **WHEN** 自动续签因网络异常或 Cockpit 重启而失败
- **THEN** 父页面按有上限的退避重试换发；设备切换、iframe 激活等既有恢复机会继续生效，设备级人工清除兜底保持可用

#### Scenario: 设备重新激活
- **WHEN** 含有待确认会话的 keep-alive iframe 从隐藏状态重新成为当前设备
- **THEN** 桥接重试待确认会话，并重新确认当前打开会话

#### Scenario: 待确认集合有界
- **WHEN** 长时间无法连接 Cockpit 且用户打开了许多会话
- **THEN** 桥接按确定的容量或时效策略限制本地待确认状态，不造成无界内存增长，并保留最新当前会话的确认机会

### Requirement: 桥接端口与认证配置一致且失败可见

系统 SHALL 确保桥接请求的 Cockpit origin 与实际 Cockpit 页面 origin 一致，并使用浏览器可在跨设备端口请求中实际提供、且不向插件暴露持久 token 明文的认证机制。若运行配置无法支持桥接，系统 MUST 明确显示桥接未就绪或配置不兼容。

系统 SHALL 使桥接拒绝的服务端日志区分「可自愈的常规拒绝」与「需要人介入的自愈失败」，并把日志级别与后者对齐，使告警级恢复「需要人看」的语义：

- 常规拒绝——capability 过期或失效、错设备、origin 不匹配——SHALL 以调试级记录，且 SHALL 保留可定位归属的结构字段（设备标识、origin、协议版本、归因分类）。
- 系统 SHALL 仅在该设备的桥接**自愈失败**时才记录告警级日志：判定条件是同一设备在同一时间窗内的常规拒绝次数达到阈值，且该窗口内没有任何一次成功的桥接上报。该条件是「桥接不再自愈、完成提醒可能停止清除」的可观测表征。
- 同一设备同一归因的连续常规拒绝 SHALL 聚合计数，MUST NOT 逐条输出；聚合输出 SHALL 包含该窗口内的条数、归因与设备标识。
- 系统 SHALL 使调试级桥接日志可被有意开启，使降级不损失诊断能力；开启后 MUST NOT 因此改变任何拒绝的判定或响应。
- 上述日志 MUST NOT 包含 token 或 capability 明文、会话正文、provider 凭据或远端命令输出以外的敏感材料。

本要求只约束服务端日志的级别与聚合。系统 MUST NOT 因本要求改变：拒绝的 HTTP 状态码与响应体（含 `bridge-capability-invalid` 错误码）、桥接收到拒绝后的换发与重投行为、设备级人工清除兜底、以及任何鉴权边界——被拒绝的请求仍然被拒绝。

#### Scenario: Cockpit 使用默认端口
- **WHEN** Cockpit 页面运行在受支持的默认 origin
- **THEN** bridge hello、打开确认和父页面 activation 的 origin 校验使用同一 origin，认证成功后可完成精确清除

#### Scenario: Cockpit 使用配置端口
- **WHEN** Cockpit 通过受支持配置运行在非默认端口
- **THEN** bridge 请求和父子页面消息使用实际 Cockpit origin，而不是静默发送到固定默认端口

#### Scenario: 配置端口暂不受支持
- **WHEN** 当前部署无法安全地把非默认 Cockpit origin 提供给设备 bridge
- **THEN** 启动或界面明确说明精确 bridge 功能不受支持，并保持设备级人工清除可用，不得显示误导性的已连接状态

#### Scenario: 跨端口认证
- **WHEN** bridge 从设备 DSH origin 请求 Cockpit API
- **THEN** 认证流程不依赖浏览器不会随该跨端口请求发送的 cookie 属性，也不要求插件读取 HttpOnly token

#### Scenario: 常规拒绝不进入告警级
- **WHEN** 某设备的桥接请求因 capability 过期或失效被拒绝，且该设备随后通过换发 capability 成功重投
- **THEN** 该拒绝以调试级记录并携带设备标识、origin、协议版本与归因，告警级不产生条目

#### Scenario: 自愈失败提升为告警
- **WHEN** 同一设备在同一时间窗内的常规拒绝次数达到阈值，且该窗口内没有任何成功的桥接上报
- **THEN** 系统记录一条告警级日志，指明该设备标识、归因分类与窗口内拒绝条数，使「完成提醒可能停止清除」可从服务端日志直接定位

#### Scenario: 重复拒绝聚合而非刷屏
- **WHEN** 同一设备因同一归因在短时间内被连续拒绝多次
- **THEN** 系统聚合计数并在聚合输出中给出条数与归因，MUST NOT 为每次拒绝各输出一条独立记录

#### Scenario: 调试级可有意开启
- **WHEN** 运维者显式开启调试级服务端日志
- **THEN** 常规桥接拒绝的结构化条目可见，使其可按设备与归因排查；未开启时这些条目不出现在默认输出中

#### Scenario: 拒绝语义与响应不变
- **WHEN** 任一桥接请求被拒绝
- **THEN** 其 HTTP 状态码与响应体保持既有语义（capability 类失效仍为 400 且错误码为 `bridge-capability-invalid`），桥接的换发与重投行为、人工清除兜底与鉴权边界均不受日志分级影响

### Requirement: 未安装桥接时核心工作台与人工兜底保持可用
bridge SHALL 继续是可选配套。设备未安装、安装旧版或 bridge 暂不可用时，系统 SHALL 保持原生 DSH 工作台、running/完成提醒/会话/归档等可由官方 Host API 获得的只读状态、设备切换及完成提醒人工清除可用。

由于 typert Host API 不再向已放行的旁观订阅者提供 approval/question resolved 信号，未加载兼容 bridge 时，该设备的 pending SHALL 明确标记为“不可观测”，MUST NOT 以数值 0 表示确认没有等待。此限制不得使设备连接状态变成错误，也不得影响其它聚合字段。

#### Scenario: typert 未安装兼容 bridge
- **WHEN** typert 设备已连接，但没有兼容 bridge pending snapshot
- **THEN** 原生工作台和其它状态聚合正常，pending 显示不可观测，完成提醒人工清除仍可用

#### Scenario: typert bridge 开始上报
- **WHEN** 兼容 bridge 成功上报第一份当前 pending snapshot
- **THEN** pending 变为可观测并按该 snapshot 呈现；不得把启用 bridge 表示为设备连接状态变化

#### Scenario: rc.2 设备
- **WHEN** rc.2 设备没有 bridge
- **THEN** pending 仍由其既有 Host 事件流观测，行为不因本 change 改变

#### Scenario: 设备运行旧版桥接
- **WHEN** hello 报告的 bridge 版本不具备可靠 pending snapshot 协议
- **THEN** 系统保持原生工作台、其它只读状态聚合与设备级完成提醒人工清除可用，并将 typert pending 明确标记为不可观测

#### Scenario: 桥接故障不影响工作台
- **WHEN** bridge 的 hello、确认、pending snapshot 或重试持续失败
- **THEN** iframe 内的 DSH 会话操作、输入、滚动和连接不受影响，设备级完成提醒人工清除保持可用

### Requirement: bridge 旁路上报 typert 官方 pending snapshot
对 typert 设备，兼容 bridge SHALL 只读订阅官方 `ctx.uiSession.pendingInteractions` observable，并经现有 device-origin-bound、短 TTL capability 通道上报完整的最小 snapshot。每项只包含状态聚合所需的 `sessionId`、`kind` 与不透明 `key`；MUST NOT 包含问题正文、审批原因、工具参数、回答、对话、settings、credentials 或 provider token。

bridge SHALL 在 snapshot 变化及既有 hello/activation 恢复点上报当前完整 snapshot；Cockpit server SHALL 以新 snapshot 替换该设备上一份 bridge pending 状态，使页面重载、请求解除或中间通知丢失后仍可收敛。bridge MUST NOT 注册 approval/question Remote Event listener，MUST NOT 回答或延迟官方 waterfall。

#### Scenario: 官方 UI 出现并解除 pending
- **WHEN** typert 官方 client 的 pending snapshot 加入一个 approval/question，之后又将其移除
- **THEN** bridge 分别上报含该项和不含该项的完整 snapshot，设备等待提示相应出现并解除

#### Scenario: bridge 重载时已有 pending
- **WHEN** bridge 页面加载时官方 pending snapshot 已非空
- **THEN** bridge 首次成功握手后上报当前完整 snapshot，不要求重新触发请求边沿

#### Scenario: 上报失败后恢复
- **WHEN** pending snapshot 上报因网络或 capability 失效失败，之后 hello、activation 或 capability 续签成功
- **THEN** bridge 重发最新完整 snapshot；失败保持静默，不影响官方工作台和交互处理

#### Scenario: 最小化旁路数据
- **WHEN** bridge 上报 pending snapshot
- **THEN** 请求只含设备能力协议元数据及 `sessionId/kind/key` 集合，不读取或发送交互内容

### Requirement: 驾驶舱为设备提供远程编辑器打开接缝

驾驶舱 SHALL 经 bridge 插件向设备 DSH 页面提供稳定的远程编辑器打开服务。完整服务名 SHALL 为 `cockpitBridge.editorOpen`，这是跨仓契约的唯一真相源；变更该名字属于 breaking change。

服务 SHALL 面向任意同页面插件，MUST NOT 引用、命名或假设任何具体消费方。服务 SHALL 在 bridge fiber 生命周期内稳定提供，调用时读取最新的握手配置；握手尚未完成、本机设备无 alias 或 alias 非法时 SHALL 拒绝调用，使消费方可回落其默认行为。

`sshAlias` SHALL 经既有 `bridge-config` 握手下发，沿用该通道的精确 `targetOrigin` 与 origin 校验。alias MUST 满足 `^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$`；不满足时 MUST 视为能力不可用。

服务调用 SHALL 接收一个路径并在设备 iframe 内、原始用户激活链路中直接产出 `vscode://vscode-remote/ssh-remote+<alias><absolute-path>?windowId=_blank`，交给浏览器系统 handler。系统 MUST NOT 为此新增 iframe→父页面反向动作消息。

调用前 SHALL 校验路径：MUST 为 POSIX 绝对路径或 Windows drive 绝对路径，MUST NOT 含 `..` 路径段。校验失败 SHALL 拒绝且不产出 URI。

#### Scenario: 远端设备打开目录
- **WHEN** bridge 已收到合法 sshAlias，消费方在用户点击调用服务并传入绝对路径
- **THEN** 服务在同一用户激活链路中产出 `vscode://vscode-remote/ssh-remote+<alias><path>?windowId=_blank` 并交给系统 handler

#### Scenario: 本机设备无 alias
- **WHEN** 当前设备是本机设备、握手未携带 sshAlias
- **THEN** 服务拒绝调用且不产出 URI；消费方可回落其默认行为

#### Scenario: alias 不满足字符约束
- **WHEN** 握手携带的 alias 含 `@`、`:`、空白或其它约束外字符
- **THEN** bridge 不采纳该 alias，服务拒绝调用且不产出 URI

#### Scenario: 相对路径被拒绝
- **WHEN** 服务收到的路径不是绝对路径
- **THEN** 服务拒绝该调用，不产出 URI

#### Scenario: 路径含上跳段被拒绝
- **WHEN** 服务收到的路径含 `..` 段
- **THEN** 服务拒绝该调用，不产出 URI

#### Scenario: 配置续签即时生效
- **WHEN** 父页面续签 capability 并重发 bridge-config
- **THEN** 服务后续调用读取最新配置，不持有旧 alias 或旧 origin 快照

#### Scenario: 编辑器未注册 scheme
- **WHEN** URI 已交给系统 handler，但宿主机没有注册处理该 scheme 的编辑器或未安装 Remote-SSH
- **THEN** 系统不伪造成功；行为由操作系统/浏览器标准处理决定

#### Scenario: bridge 卸载
- **WHEN** bridge fiber 卸载
- **THEN** 远程编辑器服务自动注销，不留下失效实现

### Requirement: bridge 是唯一跨边界通信切面

设备页面与驾驶舱之间的一切通信 SHALL 经 bridge 插件完成。其它设备页面插件 MUST NOT 直接向驾驶舱发送 postMessage 或 HTTP 请求；驾驶舱 MUST NOT 为单个消费方新增第二条跨文档通道。

bridge 对同页面插件暴露的能力 SHALL 使用稳定、完整、可运行时探测的服务名。每项服务契约 MUST 封闭且用途明确，MUST NOT 演化为通用 RPC 或任意动作入口。

本能力只传递既有握手中的 alias，并在浏览器内产生 URI。它 MUST NOT 传输凭据、token、会话内容、settings 或 provider token，MUST NOT 新增任何远端命令执行面；驾驶舱 SSH 用途仍仅为 `-L` 端口转发。

#### Scenario: 不新增第二条跨文档通道
- **WHEN** 同页面插件需要使用驾驶舱能力
- **THEN** 它运行时探测 bridge 暴露的服务；不得自行与父页面或驾驶舱 HTTP API 通信

#### Scenario: 能力不绑定具体消费方
- **WHEN** 审阅驾驶舱与 bridge 的源码及服务契约
- **THEN** 其中不出现任何具体消费方 package 名或产品名；能力对任意同页面插件一视同仁

#### Scenario: 服务契约封闭
- **WHEN** 消费方调用 `cockpitBridge.editorOpen`
- **THEN** 服务只接受路径并执行远程编辑器打开，不接受任意 method、命令或附加载荷

#### Scenario: 不新增远端执行面
- **WHEN** 远程打开能力被使用
- **THEN** 系统仅在浏览器中产出 URI 交给本机系统 handler，不经 SSH 或其它通道执行远端命令

#### Scenario: 接缝故障不影响工作台
- **WHEN** 服务缺少配置、拒绝调用或 `window.open` 抛错
- **THEN** bridge 不向宿主 DSH 页面泄漏未捕获错误，既有会话上报与 pending snapshot 不受影响

### Requirement: 可选桥接上报官方完成未读状态

当设备安装兼容的桥接插件时，系统 SHALL 让桥接上报每会话的官方状态快照，供 Cockpit 以设备真相源显示完成未读：每条为 `sessionId` 与两个布尔值 `running`、`completionUnread`。快照 MUST 覆盖「当前有未读完成」与「正在运行」的全部根会话，并 MUST 在官方状态变化时更新（不依赖轮询）。桥接只可传输设备来源、插件版本、会话标识与这两个布尔值，MUST NOT 读取或传输会话内容、工作区文件、settings、credentials 或 provider token。

兼容关系按设备 DSH 版本区分：DSH 0.2.x 设备继续使用 bridge 0.6.5；DSH 0.3.0-rc.1 起的 0.3.x 设备使用 bridge 0.7.x，其状态源为官方独立服务。bridge 0.7.x MUST 声明其支持的 DSH 版本范围，使不兼容宿主在安装阶段即可识别。设备上读不到官方状态源时，桥接 MUST 保持静默，MUST NOT 发送表示「没有运行或未读」的伪造空快照。

#### Scenario: 上报官方未读集合
- **WHEN** 设备上两个根会话处于官方「已完成未读」状态、一个正在运行
- **THEN** 桥接上报三条记录（各自的 `running` 与 `completionUnread`），Cockpit 无需自行推导即可判定完成未读数量

#### Scenario: 用户打开未读会话后官方标记翻转
- **WHEN** 用户打开某个未读完成会话，设备官方把该会话的 `completionUnread` 置为 false
- **THEN** 桥接在下一次快照中反映该变化，Cockpit 据此清除该会话的完成呈现

#### Scenario: 状态快照最小字段
- **WHEN** 桥接提交状态快照
- **THEN** 请求不包含对话正文、工作区文件内容、settings、credentials 或 provider token

#### Scenario: DSH 0.3 设备经独立状态服务上报完整三阶段
- **WHEN** DSH 0.3 设备安装 bridge 0.7.x 并完成握手，同一根会话先运行，用户切到其它会话后它完成，用户再切回该会话
- **THEN** 桥接依次上报该会话 `running` 为 true、`completionUnread` 为 true，以及切回后不再含该会话未读的快照，期间不改写宿主页面任何官方脚本

#### Scenario: 读不到官方状态源时保持静默
- **WHEN** 桥接所在页面没有可订阅的官方每会话状态源
- **THEN** 桥接不发送状态快照，Cockpit 继续按无桥接状态的既有规则呈现该设备

### Requirement: 工作台 iframe 委派麦克风权限给嵌入的 DSH 页面

系统 SHALL 在承载设备原生 DSH Web 的工作台 iframe 上显式声明 `microphone` 权限（iframe `allow` 属性），使跨源 iframe 内的设备 DSH 页面可使用麦克风：Permissions Policy 中 `microphone` 的默认 allowlist 为 `self`，顶层驾驶舱文档不会自动把该能力委派给端口不同（即跨源）的工作台 iframe，未显式委派时设备页面内的 `navigator.mediaDevices.getUserMedia` 在弹出任何授权框之前即抛 `NotAllowedError`。

委派只解除权限策略层面的钳制。实际授权 SHALL 仍由浏览器以设备 DSH 页面自身 origin 为单位向用户请求；用户拒绝时系统 MUST NOT 重试、伪造成功或代替用户授权。系统 MUST NOT 代理、读取、上报、录制或存储设备页面的音频流，也不得记录或推断其麦克风授权状态；媒体采集全部由浏览器在设备 DSH 页面内直接完成，驾驶舱代码零参与，驾驶舱自身 MUST NOT 因此声明而请求麦克风。该声明 MUST NOT 顺带引入其它浏览器权限（如 `camera`、`geolocation`）。

#### Scenario: 工作台内语音输入可用
- **GIVEN** 用户在浏览器中打开驾驶舱并进入某台已启用设备的工作台
- **WHEN** 设备 DSH 内已安装的语音输入插件调用 `navigator.mediaDevices.getUserMedia({ audio: true })`
- **THEN** 请求不再被 Permissions Policy 直接拒绝，浏览器以设备 DSH 页面 origin 弹出麦克风授权；用户允许后录音正常开始

#### Scenario: 驾驶舱不接触音频与授权状态
- **WHEN** 用户在工作台内录音、停止录音或拒绝授权
- **THEN** 只有浏览器与设备 DSH 页面参与媒体采集与授权；驾驶舱不读取、不转发、不持久化音频内容或权限结果，且其自身从未请求麦克风

#### Scenario: 用户拒绝授权仍呈现真实失败
- **GIVEN** 工作台 iframe 已声明 `microphone` 权限
- **WHEN** 用户在浏览器授权框中明确拒绝麦克风
- **THEN** 设备 DSH 页面观察到真实拒绝结果并显示其原有提示，驾驶舱不得静默重试、伪造成功或以任何方式代替用户授权

#### Scenario: 权限声明保持最小集合
- **WHEN** 检查工作台 iframe 的 `allow` 声明
- **THEN** 其权限集合仅为剪贴板读写（`clipboard-read`、`clipboard-write`）与 `microphone`，未包含 `camera`、`geolocation` 等无需求证据的权限

### Requirement: 工作台弹出的新标签页不继承 iframe 沙箱

系统 SHALL 让承载设备原生 DSH Web 的工作台 iframe 允许弹出窗口脱离沙箱（`sandbox` 令牌包含 `allow-popups-to-escape-sandbox`）。这样，设备 DSH 页面从工作台打开的新标签页是普通顶层页面，设备页面可以按自身逻辑继续导航它，例如先预开空白页、拿到授权地址后再跳转的浏览器登录流程，行为与单独打开设备 DSH 时一致。

iframe 自身的沙箱 MUST 保持最小权限集合。`sandbox` 令牌集合 MUST 恰为 `allow-scripts`、`allow-same-origin`、`allow-forms`、`allow-popups`、`allow-popups-to-escape-sandbox`、`allow-downloads`，MUST NOT 顺带引入 `allow-top-navigation`、`allow-modals` 等无需求证据的令牌。驾驶舱 MUST NOT 代为打开、导航、读取或记录设备页面弹出的标签页及其地址，弹窗由浏览器在设备 DSH 页面内直接完成。

#### Scenario: 工作台内 DSH 浏览器登录可完成跳转
- **GIVEN** 用户在驾驶舱中进入某台设备的工作台
- **WHEN** 用户点击 DSH 的登录，设备页面在点击时预开一个 `about:blank` 标签页、断开 `opener`，随后对该标签页执行 `location.replace(<授权地址>)`
- **THEN** 该标签页跳转到授权地址，不因沙箱继承抛出 `SecurityError`，也不会停在 about:blank

#### Scenario: iframe 自身沙箱保持不变
- **WHEN** 检查工作台 iframe 的 `sandbox` 属性
- **THEN** 令牌集合恰为 `allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads`，不包含 `allow-top-navigation` 等其它令牌

#### Scenario: 驾驶舱不接触弹出标签页
- **WHEN** 设备 DSH 页面从工作台打开任意新标签页
- **THEN** 只有浏览器与设备页面参与打开和导航；驾驶舱不代开、不改写、不上报或持久化该标签页的地址

### Requirement: 工作台允许原生页面的浏览器下载

系统 SHALL 在工作台及使用相同沙箱配置的转发标签页 iframe 中声明 `allow-downloads`，使原生页面的文件下载可以交给浏览器处理。驾驶舱 MUST NOT 代理文件内容、接管远端文件 API、推断本地保存路径或把已请求下载解释为文件保存完成；实际文件保存与拦截仍由浏览器管理。

#### Scenario: 用户下载远端交付文件
- **WHEN** 用户点击工作台内原生 DSH 文件卡片的下载按钮
- **THEN** 浏览器可以接收文件下载，不因缺少 iframe 下载沙箱令牌而静默拒绝，文件名和原始字节保持不变

#### Scenario: 浏览器保存策略仍生效
- **WHEN** 浏览器因用户设置或其它策略拒绝或取消下载
- **THEN** 驾驶舱不绕过浏览器策略，也不宣称文件已保存

### Requirement: 同端口转发标签页在驾驶舱内承载设备上的其它 Web 服务

带工作台标签页标记的条目被选中时，系统 SHALL 以 iframe 承载 `http://127.0.0.1:<设备端口>` 上的服务。sandbox 与 allow 设置和设备工作台 iframe 相同，并带 `referrerPolicy="no-referrer"`。

- 首次选中时才创建；之后切换标签页、切换设备都 MUST NOT 销毁它。条目被删除、标记被取消，或者设备被禁用、被移除时，SHALL 销毁。
- 条目不是 `ready` 时，SHALL 显示状态文字与诊断，不创建 iframe；已创建的 iframe 保留在遮罩后面。
- 驾驶舱 MUST NOT 读取、代理或改写该服务的流量。

#### Scenario: 首次选中后创建，切走再切回不重载
- **GIVEN** 设备 A 的同端口条目 3082 带标签页标记且为 `ready`，未配打开地址命令，打开路径为 `/dashboard`
- **WHEN** 用户首次选中该标签页，然后切到 A 的工作台，再切到设备 B，最后切回该标签页
- **THEN** 首次选中时创建一个 iframe，并导航到 `http://127.0.0.1:3082/dashboard`；切回时仍是同一个 iframe，未重新加载

#### Scenario: 条目未就绪时只显示诊断
- **GIVEN** 带标签页标记的条目 3082 处于 `retrying`，诊断为 `local port 127.0.0.1:3082 is in use`，标签页从未创建 iframe
- **WHEN** 用户选中该标签页
- **THEN** 内容区显示「重试中」与该诊断，不创建 iframe；条目变为 `ready` 后，标签页创建 iframe 并加载

#### Scenario: 取消标记后销毁标签页
- **GIVEN** 标签页 3082 已创建 iframe
- **WHEN** 用户在面板取消该条目的标签页标记
- **THEN** 顶栏不再显示该标签页，其 iframe 被销毁；若它是当前视图，则回到该设备的工作台

### Requirement: 转发标签页的启动地址只交给 iframe 一次

标签页的启动地址 SHALL 按以下规则取得：

- 条目配有打开地址命令时，经驾驶舱解析端点取得；
- 未配命令时，在本地组装为 `http://127.0.0.1:<本地端口><打开路径或 />`。

地址的使用规则：

- 地址 SHALL 只赋值给该 iframe 一次；load 或导航超时后，父页面 SHALL 清除对它的引用；
- 地址 MUST NOT 写入 React 状态、存储、日志或事件流；
- 解析失败时 SHALL 显示该错误码对应的固定说明与「重试」，MUST NOT 显示服务端原始消息或命令输出；
- 标签页项的快捷菜单 SHALL 提供「重新加载」，按同样规则重新取得地址并导航；
- 系统 MUST NOT 自动重试。

#### Scenario: 经设备命令取得地址并只导航一次
- **GIVEN** 带标签页标记的条目 3082 为 `ready`，配有打开地址命令，解析端点返回 `http://127.0.0.1:3082/?token=T`
- **WHEN** 用户首次选中该标签页，之后又切走、切回
- **THEN** 只请求一次解析端点；iframe 被导航一次到该地址；切回时既不请求也不导航；页面状态与日志中不出现 `T`

#### Scenario: 解析失败可重试
- **GIVEN** 带标签页标记的条目 3082 的命令输出为空
- **WHEN** 用户选中该标签页，随后修好命令来源并点「重试」
- **THEN** 首次显示「没有在命令输出中找到该端口的地址。」与「重试」，不导航 iframe；点「重试」后再请求一次解析端点，成功后导航

#### Scenario: token 轮换后由用户重新加载
- **GIVEN** 标签页 3082 已加载，设备上的服务重启后换了 token
- **WHEN** 用户在该标签页项的快捷菜单中选「重新加载」
- **THEN** 系统再请求一次解析端点，并把同一个 iframe 导航到新地址；在此之前，系统不发起任何解析请求

### Requirement: 转发标签页不参与 bridge 握手

驾驶舱 MUST NOT 向转发标签页 iframe 发送 bridge 配置、设备激活消息或转发表快照，也 MUST NOT 为它签发能力串。来自它的 bridge 消息，例如能力串过期、实例结束，SHALL 被忽略。

- 即使该服务的页面装有 `dsh-cockpit-bridge`，它也因从未握手而保持不可用，MUST NOT 向驾驶舱上报会话。
- 同一设备的主工作台 bridge 不受影响。

#### Scenario: 装有 bridge 的服务在标签页中保持静默
- **GIVEN** 设备 A 的主工作台 bridge 已握手，标签页 3082 加载的页面也装有 `dsh-cockpit-bridge`
- **WHEN** 观察父页面发出的 postMessage、能力串签发请求与设备 A 的会话上报
- **THEN** 父页面只向 A 的主工作台 iframe 发送 bridge 配置，从未向 3082 的 iframe 发送；不为 3082 的 origin 签发能力串；A 的会话上报只来自主工作台

#### Scenario: 来自标签页的 bridge 消息被忽略
- **GIVEN** 标签页 3082 的 iframe 已挂载
- **WHEN** 它向父页面发送能力串过期消息与实例结束消息
- **THEN** 父页面不换发能力串，也不调用释放实例端点
