## MODIFIED Requirements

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
