# F2-FINAL 路由与操作入口

本地原型使用现有 query-string 路由，不占用正式 App 路由。不是服务端 `/rooms` API。必须带 `integrated=1` 才启用此次贯通状态；未带参数的历史分阶段原型保留。

入口：`prototype/index.html?integrated=1&page=home&testRole=A`。

| 建议目的地 | 实际参数（均附 integrated=1） | 可点击来源 |
|---|---|---|
| /home | page=home | 全站ホーム、品牌标识 |
| /discover | page=search | 首页探す、全站探す、すべて見る |
| /events/:id | page=detail&activity=:id | 首页/搜索卡片、我的申请 |
| /create | page=create&step=1 | 全站つくる；整合场景仅A能发布 |
| /me | page=my | 全站マイページ |
| /rooms/:id | page=room&activity=:id&roomTab=overview | 已批准详情、我的活动、测试工具 |
| /rooms/:id/menu | 同上，roomTab=menu | 概要入口、房间二级导航 |
| /rooms/:id/shopping | roomTab=shopping | 整套菜单确认后、房间导航 |
| /rooms/:id/tasks | roomTab=tasks | 概要、房间导航 |
| /rooms/:id/schedule | roomTab=schedule | 分工、房间导航 |
| /rooms/:id/expenses | roomTab=costs | 概要、房间导航 |
| /rooms/:id/members | roomTab=members | 概要、房间导航 |
| /rooms/:id/applications | roomTab=management | 仅主办人的イベント管理 |
| /rooms/:id/settings | roomTab=settings | 仅主办人的イベント設定 |

房间子页都带 `page=room&activity=sample-01`，不是滚动锚点。发布的新活动先使用原有 `page=created-room&createdId=created-a-1`，再从我的页面进入统一 `page=room&activity=created-a-1`；共享相同内存key。

报名、菜单详情、整套确认、小票、任务详情等继续使用既有 dialog；CSS设计为手机全屏、桌面弹层/面板。真实全屏与焦点行为尚待浏览器验收。

## 返回与状态

- `M.parse/serialize` 保存筛选、列表/网格、语言、活动ID与当前子页；pushState/popstate沿用现有代码。
- 语言切换和站内跳转不重建整合的活动业务store。
- 刷新：URL可恢复页面/筛选，但业务内存重置；页面测试工具明确告知。不是持久化原型。
- 无效活动ID返回不可访问页；无效/撤销邀请不显示加入表单。
- 邀请原型入口：主办人→イベント管理→新建邀请→测试工具「最新の招待を開く」。仅本地模拟，不可用于真实跨设备共享。

```mermaid
flowchart LR
 H[ホーム] --> S[探す]
 S --> D[公開詳細]
 D --> L[模拟登录引导/切换D]
 L --> F[报名表单]
 F --> P[审核中]
 P --> M[主办人逐份审核]
 M --> R[料理ルーム概要]
 C[つくる四步] --> R
 ME[マイページ] --> R
 R --> MENU[メニュー]
 MENU --> SHOP[買い物]
 R --> T[役割分担]
 T --> SC[スケジュール]
 SHOP --> E[費用精算]
 R --> MB[メンバー]
 R --> M
 R --> SET[イベント設定]
 M --> I[模拟邀请]
 I --> G[免注册访客E申请]
 G --> M
```
