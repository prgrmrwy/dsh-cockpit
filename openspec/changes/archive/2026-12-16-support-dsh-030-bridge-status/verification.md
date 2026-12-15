# Verification

## 构建与测试（1.4）

- Node 24.22.3、pnpm 10.23.0。`pnpm install --frozen-lockfile` 通过，锁文件只改 bridge 的 React 两项并新增 `react@19.3.1`、`@types/react@19.3.4`、`csstype@3.2.4`，构建工具 rolldown 保持 1.2.9。cockpit-web 仍为 React 18.3.1。
- bridge `typecheck`、`test` 58/58、`build` 通过。重建的 `lib/` 只有 `client.js` 及其 map 变化，差异为 `inject` 数组和插件版本两处。
- 根目录 `pnpm build`、`pnpm typecheck`、`pnpm lint` 通过。`pnpm test`：根 14/14、bridge 58/58、cockpit-web 161/161、cockpit-server 395/395。
- 克隆后首次跑 bridge 测试会因 `@dsh-cockpit/shared` 未构建而解析失败，先构建该包即可，与本次改动无关。

## 打包（3.1）

- `npm pack`：`dsh-cockpit-bridge-0.7.0.tgz`，52618 B，sha256 `72de4ff583f94de20a20c797f7da0fee6ebddecb32ea00658d1b66d0d4510d21`，integrity `sha512-Z++G2DWMDhmUPLyLvXkNdNjbyif9MSkU9d6bzLqQSLLAAvPGiTDsqKaBP00kuZPBHfjv/7B2ok1FSQY8CN6v0A==`。9 个文件，无测试、源码或依赖目录。

## DSH 0.3 隔离实测（3.2）

环境：ohmydsh `f0531e4f` 的独立检出，Node 24.22.3，DSH 0.3.0-rc.1。一次性副本的清单重新启用 bridge 与两个 shim，bridge 指向上述 tgz 的 `file:` 路径，其余不变。全新 DSH_HOME、HOME、XDG 数据目录，25 个唯一 bundle，安装的 bridge 为 0.7.0 且 `lib/client.js` 与 tgz 逐字节一致。用裸路径作 spec 时 pnpm 记录为 `file:` 前缀，每次构建都判定漂移重装。改为 `file:` 形式后连续两次构建均无变化。正式 Release URL 作 spec 时的幂等性留到 ohmydsh 接入时验证。

Host 监听 127.0.0.1:3246，合成 Magpie 网关 3247，驾驶舱替身 3248，进程级与 Landlock 限制只允许这三个回环端口。无真实 SSH、驾驶舱、账号或共享记忆库。

**不改写轮。** 宿主下发的拼接批次按其格式去除 `sourceURL`/`sourceMappingURL` 后，逐段匹配 tgz 中的 bridge 客户端与官方发布的 status 客户端，响应原样放行，改写数为 0，三批客户端无缺失、失败或重复。匿名访问壳与旧端点 401，认证文档与 Pet 200。设置页无订阅入口，驾驶舱区块在握手前显示未连接。握手后 hello 为 `{version: '0.7.0', protocolVersion: 2}`。用真实 UI 新建会话并提交，网关挂起生成时收到该会话 `running` 快照；切到新会话后放行，收到该会话 `completionUnread` 快照；再提交第二条后点回原会话，收到对应 `session-opened` 和不再含该会话未读的快照。共 6 次 `status-snapshot`，字段只有 `sessionId`、`running`、`completionUnread`。页面错误、注入错误、越界请求均为 0，无 Service Worker。两笔正文 high/low 和两笔自动标题均 200，按进程身份停服后端口释放。

**shim 诊断轮（单独记录）。** bridge 批次仍为 tgz 原样，只在官方 status 客户端挂观察器以调用两个 shim 的注册点，改写记录仅该一项。Worktree shim 经已安装注册点生成 Remote-SSH 编辑器 URI，Memex shim 两次浏览只发起一次 acquire，就绪后两次都得到地址，设置页显示转发行与 1/8。观察器读到官方状态依次为运行、完成未读、清除，桥接线路同样收到三阶段快照，共 6 次。其余检查与不改写轮一致。

本轮只覆盖 DSH 0.3。0.7.0 未在 0.2 宿主上实测，按设计依靠 `engines.dsh` 与发布说明让 0.2 设备留在 0.6.5。

## 发布（4.1、4.2）

- 提交 `e83a7117f98bc4d9666119ad7b319151227a6644` 快进推送到 main。提交后重新 `npm pack` 与已验收 tgz 逐字节一致。
- [`dsh-cockpit-bridge-v0.7.0`](https://github.com/prgrmrwy/dsh-cockpit/releases/tag/dsh-cockpit-bridge-v0.7.0) 指向上述提交，非草稿、非预发布。下载附件与已验收 tgz 逐字节一致，52618 B，sha256 同上。

## 下游接入

- ohmydsh `a1adc8c7` 把 bridge pin 改为本 Release URL 并重新启用两个 shim。正式 URL 下全新 profile 连续构建 69→0，旧 27 项组合升级 3→0，实装 bridge 文件与附件逐字节一致，浏览器不改写轮与 shim 诊断轮均通过。记录见 ohmydsh 归档 change `2026-12-16-restore-cockpit-on-dsh-0-3`。
