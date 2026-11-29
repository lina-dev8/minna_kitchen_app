> F1 只读审计／目标设计，2026-11-28。基线 `50ebfac`，分支 `feature/batch-b2-discovery`。源码证据优先于旧报告。本文不表示浏览器验收通过。未启动服务器、未运行测试、未调用外部服务、未读取环境变量值或真实活动内容。目标路由与新增模型均为设计，尚未实施。

# APP_SITEMAP｜现状与F1目标

## 1. 当前实现（不是框架路由）

```mermaid
flowchart TD
 H[首页 /] --> S[搜索 ?page=search]
 H --> C[创建弹窗 create]
 H --> M[账号与我的活动弹窗 accountModal]
 S --> D[详情弹窗 activity=ID]
 D --> L[Google外部登录]
 L --> CB[服务器callback /api/auth/callback]
 CB --> M
 D --> AP[申请表模块 publicApply]
 AP --> P[待审核状态]
 P -->|主办批准并刷新| R[房间 ?e=ID 默认home]
 D -->|已有approved| R
 C --> R
 M -->|本人活动链接| R
 I[私人 ?e=ID&invite=安全凭证] --> W[guestWelcome]
 W --> J[昵称头像加入弹窗]
 J --> P
 R --> N[房间导航 tab]
 N --> RM[menu 菜单视图]
 N --> RS[shopping 采购视图]
 N --> RT[team 成员与整菜任务]
 N --> RF[settle 费用视图]
 N --> RL[schedule 四阶段倒推]
 N --> RG[settings 设置]
 R --> LONG[同页嵌入菜单/食材/采购/任务/记录]
 RG --> INV[邀请弹窗/换链]
 RT --> APPROVE[审核/拒绝/移除]
 N -->|backhome清e/tab| H
```

首页/搜索全局导航目前5项（含disabled消息），房间另有7项导航。活动详情、创建、我的页面没有独立page路由。`data-nav`是真正切换渲染＋tab URL，不是滚动定位；总览仍嵌入重复功能。browser back通过popstate reload恢复URL；closeModal移除activity，但进入房间清activity，返回首页也不自动回原详情。位置筛选保存在URL；OAuth safeReturnPath只保留部分参数。

## 2. F1目标结构

页面编号与12页标准一致：P01–P05全局，P06房间总览，P07–P12六个房间子页面；其中P12为主办管理入口。因此不额外虚构第13个“食材页”：食材汇总在P08内，材料编辑在P07详情。成员审批从P09移到P12，P09保持料理任务。

建议继续使用query参数，F3再决定兼容映射，不引入框架：P01 `/`；P02 `?page=search`；P03 `?page=search&activity=ID`保留兼容并以详情主内容呈现；P04 `?page=create`；P05 `?page=my`；P06–P12沿用 `?e=ID&tab=home|menu|shopping|team|settle|schedule|settings`。新page=create/my只是设计，当前未实现。无权限时不因tab存在而获得权限。

```mermaid
flowchart TD
 NAV[固定主导航 4项] --> H[P01 ホーム]
 NAV --> S[P02 探す]
 NAV --> C[P04 つくる]
 NAV --> ME[P05 マイページ]
 H --> S
 S --> D[P03 イベント詳細]
 ME --> D
 D --> LOGIN[Google登录 外部提供方]
 LOGIN -->|保留原意图/需兼容评估| D
 D --> APPLY[参加申请/直接加入]
 APPLY --> WAIT[本人报名状态]
 WAIT -->|批准或符合直接加入规则| R[P06 料理ルーム概要]
 C --> PUBLISH[信息→公开招募→共同料理→审核方式→发布]
 PUBLISH --> R
 ME -->|本人已批准活动| R
 INV[私人邀请] --> SAFE[安全简介→访客昵称头像→审核]
 SAFE --> R
 R --> MENU[P07 メニュー]
 R --> SHOP[P08 買い物与食材汇总]
 R --> TASK[P09 役割分担]
 R --> COST[P10 費用精算]
 R --> TIME[P11 スケジュール]
 R --> ADMIN[P12 イベント管理 主办人]
 MENU --> MD[桌面详情弹层/手机全屏详情]
 MD --> EDIT[授权编辑/修改申请]
 MENU -->|主办整套确认/影响预览| SHOP
 SHOP -->|实际付款事实| COST
 MENU --> TASK
 TASK --> TIME
 ADMIN -->|审批成员| WAIT
 ADMIN --> IL[私人邀请弹层/撤销换链]
 MENU -->|房间总览| R
 SHOP --> R
 TASK --> R
 COST --> R
 TIME --> R
 ADMIN --> R
 R -->|全局首页/我的活动| H
```

## 3. A–E路径与数据联动

| 路径 | 当前链路 | F1目标与关键返回 |
|---|---|---|
| A 公开参加 | 首页→搜索→详情弹窗→Google→账号弹窗/详情恢复→join→pending→team批准→canEnter | 保持匿名简介；登录返回原活动且不自动重复报名；审核等待可回My，批准后入P06；保存搜索返回条件 |
| B 主办 | create弹窗→POST events→home→team审核→逐菜selectDish→makeShopping→team任务→schedule→settle | P04分步发布，P12管理，P07整套确认，后续共享event.id；每页提示下一步，不能只滚动 |
| C 私人 | invite query→GET welcome→join弹窗→pending/approved→home | 保留免注册；无权限只显示安全简介；换链阻止旧链新增成员，不把已批准成员自动踢出 |
| D 菜单采购 | vote→逐菜确认→手动makeShopping→materialPlan库存/已购分配→sources→buyItem→expenseLedger | 整套菜单确认事务与影响预览待开发；保护已购actual/payer/人工estimate/assignee；缺货替代需新状态 |
| E 任务时间 | selected→ownerId/pending→accept→done；时间只是event.datetime四阶段派生 | 子任务/依赖/时间/设备数据待设计；AI只提案，人确认后持久化，不能把当前冲突提示当真实排程 |

## 4. 导航和返回契约（设计）

1. 四个全局入口始终有清晰归属；消息不占当前主导航。房间二级导航与主导航视觉分层，移动端可用总览＋二级横栏/更多，但每项是URL视图切换，不是锚点滚动。
2. 详情关闭/后退回搜索并保留place/date/theme/language/offset或滚动恢复状态；不得清除活动ID后再无条件跳首页。分页恢复方式需F3设计，当前offset不写URL。
3. 房间子页返回P06保持e与语言；P06离开去My/原搜索时提示未保存草稿。刷新重建会话与当前tab，不能从客户端缓存绕过服务端权限。
4. 手机菜品全屏详情有顶部返回与固定底部主操作；桌面弹层有关闭与焦点归还；只有一个详情实体，不能保存两份菜品。
5. pending/rejected/removed/cancelled各自明确，未批准不渲染受保护内容。主办管理缺权限显示拒绝，服务器授权仍为最终边界。
6. Google返回筛选/房间tab当前存在缺口；F3先做意图状态与回归方案，不擅自改认证算法。
