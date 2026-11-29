> F1 只读审计／目标设计，2026-11-28。基线 `50ebfac`，分支 `feature/batch-b2-discovery`。源码证据优先于旧报告。本文不表示浏览器验收通过。未启动服务器、未运行测试、未调用外部服务、未读取环境变量值或真实活动内容。目标路由与新增模型均为设计，尚未实施。

# PAGE_FUNCTION_MATRIX｜12页功能矩阵

状态只表示代码实现；「目标」不计入实现。所有浏览器验收本轮未执行；测试栏表示已找到测试源码，非本轮运行结果。P0为数据/权限/费用保护；P1为核心结构/交互；P2为新增复杂能力。API(action)统一指POST /api/events/:id/action，后端仍必须校验。

| 页 | 当前形态/状态 | 用户角色 | 前端依赖/源码 | API依赖 | 数据依赖 | F1目标交互/缺口 | 优先级 | 现有自动化证据 | 浏览器待验 |
|---|---|---|---|---|---|---|---|---|---|
| P01 ホーム | A：/，landing()；已实现（F1部分） | 匿名、账号用户、访客 | landing/publicCard/homeCards/homeArtwork/homeIcon；app.js:303–318 | GET /api/health、/api/auth/session、/api/public-events | publicRecruitmentView白名单，remaining/capacity/recruitmentStatus，不能用address | 全局4项导航；不重做已完成主视觉，减少开发术语提示干扰 | P1；授权/历史数据P0 | tests.mjs:1644 | 料理会を探す→P02；料理会をつくる→P04；活动详情→P03；三语/刷新/返回/375–桌面 |
| P02 探す | A：?page=search；已实现（F1部分） | 匿名和已登录用户 | readSearchFilters/writeSearchRoute/submitHomeSearch/loadPublicEvents/publicReadError；app.js:291–319；server.js:96–103 | GET /api/public-events?place=&date=&theme=&language=&offset= | items/total/nextOffset；homeFilters写query，不使用演示数组 | 统一导航；结果位置/分页恢复；三语自然适配（当前主要日语） | P1；授权/历史数据P0 | tests.mjs:1503,1644 | 探す→本页GET；条件クリア→重查；详情→P03；もっと見る→分页；三语/刷新/返回/375–桌面 |
| P03 イベント詳細 | C：activity=ID的详情弹窗；已实现（F1部分） | 匿名、申请者、批准成员、主办人 | openPublicDetail/enterPublicRoom/avatarPicker/publicStatusLabel；app.js:320–321；logic.js:30–34 | GET /api/public-events/:id；POST /api/events/:id/join；GET /api/events/:id | activity.canApply/canEnter/applicationStatus，avatar，当前本人身份 | 把当前窄弹窗改详情主内容/移动全屏；登录续接不被账号弹窗遮挡 | P1；授权/历史数据P0 | tests.mjs:1420,1446,1454 | Googleでログイン→服务器外跳；参加申請→join；料理ルームへ→P06；三语/刷新/返回/375–桌面 |
| P04 つくる | C：create表单弹窗，无独立路由；已实现（F1部分） | 验证账号公开主办人；私人活动可访客主办 | modalFor(create)/recruitmentForm/publicationMissingFields/capacityField/newEvent；app.js:322–333、450、513–517 | POST /api/events；GET health/session；编辑用setEvent action | title/description/datetime/area/station/venueType/capacity/budget/languages/visibility/publicationStatus/sharedCooking/inviteMode | 单长表改步骤与确认；当前地区默认東京须避免当定位；发布与邀请规则清晰 | P1；授权/历史数据P0 | tests.mjs:1513,1657 | 下書き保存→draft；公開内容を確認→预览；公開する→POST events；三语/刷新/返回/375–桌面 |
| P05 マイページ | C：accountModal，无独立My路由；部分实现 | 账号用户、受限活动访客、匿名 | accountModal/accountActivityRows/accountActivityHref/readSession/syncSessionUI；app.js:469–473、579–581 | GET /api/auth/session；POST logout/revoke/link-event；profile API目前无UI | user/events/sessions/expiresAt；不要在文档/截图泄露账号邮箱 | 独立My页＋基本资料编辑可复用profile；不开发人物匹配、聊天 | P1；授权/历史数据P0 | tests.mjs:1237,1335,1644 | 活动→P03或P06；登录/切换账号→OAuth；退出→撤销当前会话；三语/刷新/返回/375–桌面 |
| P06 料理ルーム概要 | A：?e=ID&tab=home，当前长页；部分实现 | 已批准成员与主办人；pending只安全状态页 | homeScreen/roomReminders/assistantPanel/aiCollaborationPanel/translationNotice；app.js:279–289、397–403 | GET /api/events/:id；轮询；POST translate、assistant/explain | event基本字段、people、selected、shopping状态、taskStatus、expenseLedger、activity | 移除总览重复明细的展示职责（不删业务），保留摘要与入口；统一room-shell到子视图 | P1；授权/历史数据P0 | tests.mjs:997,1694 | メニュー/買い物/役割/精算/時間表/管理→各tab；AIに相談する→现有E2区；三语/刷新/返回/375–桌面 |
| P07 メニュー | A：tab=menu；详情C；部分实现（核心CRUD已有） | approved可提议投票；作者未锁可改；host最终确认 | orderCard/orderDetail/orderForm/ingredientEditor/recipeContent/applyAction；app.js:410–436；logic.js:328–347 | GET event；POST action addDish/editOrder/vote/selectDish/editRecipe/approveRecipe；translate | dishes[].id/version/proposedBy/votes/selected/ownerId/taskStatus/ingredients/pendingRecipe/servings | 整套确认事务、菜单快照/版本、影响预览；手机全屏详情、详情内投票（现仅列表） | P1；授权/历史数据P0 | tests.mjs Batch4/5与1420 | 添加→表单；投票→vote；卡片→详情；整套确认→影响预览后一次提交（待开发）；三语/刷新/返回/375–桌面 |
| P08 買い物 | A：tab=shopping；库存/食材为模块；部分实现 | approved认领本人任务；host分配/重算；被指派者接受拒绝（目标） | shoppingScreen/roomMaterials/materialPlan/generateShopping/shoppingSourceNames；app.js:399、437–438、456–459；logic.js:140–197、350–355 | POST action makeShopping/editShopping/assignStore/buyItem/undoBuy/setPantry；GET event | shopping[].sources/assigneeId/status/actual/payerId/estimateEdited；pantry；requirementsRev/shoppingSourceRev | 独立页显式认领、整店自愿认领、指派接受拒绝、缺货替代、购买人与付款人分别建模 | P1；授权/历史数据P0 | tests.mjs:1551,1595 | 整店认领/单件认领；接受拒绝；购买→单件付款；更新清单→已购保留预览；三语/刷新/返回/375–桌面 |
| P09 役割分担 | A：tab=team，当前含成员管理；部分实现 | approved认领/接受/拒绝/更新本人；host指派 | teamScreen/roomTasks/abilityButtons/taskLabel/claimDish规则；app.js:400、439；logic.js:343–345 | POST action assignDish/claimDish/dishTask/setCookingAbility；GET event | dishes[].ownerId/taskStatus/cookingAbility/prep/cook/steps/version；新增subtasks仅设计 | 拆出成员审批职责、我的任务、子任务ID/负责人/状态/时间依赖 | P1；授权/历史数据P0 | tests.mjs:1513,1595 | 认领→立即accepted；主办指派→pending；本人接受/拒绝/完成；三语/刷新/返回/375–桌面 |
| P10 費用精算 | A：tab=settle；部分实现 | host维护分摊与杂费；成员查看本人/全体允许账本；采购人录单件 | settleScreen/expenseLedger/settlement/formModal(customShares)；app.js:440、458、461–462；logic.js:364–383 | POST action buyItem/addExpense/deleteExpense/setSettlement/setCustomShares；GET event | expenseLedger=已购actual＋收费pantry＋expenses；settlement.customShares；无receipt表 | 小票ID/明细关联/唯一计费、购买人≠付款人、付款收款确认；预算不得入实际 | P1；授权/历史数据P0 | budget-regression.mjs；tests成员结算 | 小票を登録→批量明细审核（待开发）；单件→既有buyItem；分摊→host确认；三语/刷新/返回/375–桌面 |
| P11 スケジュール | A：tab=schedule，规则派生视图；部分实现 | approved查看/本人任务；host确认安排 | scheduleScreen/fmtClock/selected/prep/cook/collaborationAdvice提醒；app.js:441；logic.js:360、403–430 | GET event；现action setSchedule/setEvent；暂无任务级排程API | event.datetime＋selected dishes prep/cook；无dependency/equipmentSchedule | 顺推、持久化任务时间、依赖设备模型、我的时间表、手动与AI排程 | P1；授权/历史数据P0 | tests时间格式/移动入口；非排程 | 开饭倒推（默认）/开始顺推；保存调整→host；AI建议→预览不自动覆盖；三语/刷新/返回/375–桌面 |
| P12 イベント管理 | A：tab=settings；审批/邀请分散；部分实现 | host操作；成员只安全只读信息/账号入口 | settingsScreen/teamScreen成员块/editEvent/invite/rotateInvite/removeMemberSessions；app.js:439、442、463–464、577；server.js:139–153 | POST action approveMember/rejectMember/setEvent/setAddressVisible/setInviteMode；POST invite | people/status/account关联（不公开）/capacity/visibility/publicationStatus/addressVisible/inviteVersion | 集中管理、移除影响预览、地址开放时机、取消费用规则、显式结束状态 | P1；授权/历史数据P0 | tests.mjs:1189,1595 | 批准/拒绝→action；移除→影响确认；换链→撤销旧邀请；保存设置→setEvent；三语/刷新/返回/375–桌面 |

## 功能级差异与设计决策对应

| F1/功能 | 当前状态 | 证据 | 角色/前端→API→数据 | 目标与缺口 | 优先级 | 自动化/浏览器 |
|---|---|---|---|---|---|---|
| F1-1 四主导航 | 部分实现 | app.js:318 | 匿名/账号，homeTop/homeSearch/create/sessionSettings | 四项真实入口已有，但后两者弹窗，另含disabled消息；移除当前主导航占位仅未来实施 | P1 | UI路由T；B |
| F1-2 精简总览 | 部分实现 | app.js:403 | approved，homeScreen→GET event→派生摘要 | 摘要/成员/AI已有，仍全量嵌入菜单采购任务；拆详情展示不删功能 | P1 | 双VM T；B |
| F1-3 菜卡/详情 | 部分实现 | app.js:410,429,467 | approved，orderCard→orderDetail→dishes | 图回退/提议者/票/量有；目前详情按钮非整卡，mobile非全屏，详情无投票 | P1 | 点单T；B |
| F1-4 整套菜单确认 | 未实现 | logic.js:342,350 | host；selectDish逐菜、makeShopping另一步 | 一次事务、菜单版本、影响预览、采购重算保护 | P0设计/P1实施 | 无整套事务测试，需新增 |
| 食材标准合并/库存抵扣 | 已实现 | logic.js:115–197 | approved读/host更新→makeShopping→pantry/sources | 原文/标准身份分开，换算合并、不重复抵扣；目标复用，人数变化不自动改量 | P0保护 | material/字典T；B |
| F1-5 单件自愿认领 | 部分实现 | app.js:437,561；logic.js:352 | approved→roomClaimShopping/editShopping→assigneeId | 总览才有显式按钮；需移至采购子页，防重复保留版本验证 | P1 | claim T；B |
| F1-5 整店/指派接受拒绝 | 部分实现 | logic.js:353 | host→assignStore立即改多个assignee | 整店指派已有；成员整店认领、指派生命周期未实现 | P1 | host assign T；新流程无测试 |
| 缺货/替代申请 | 未实现 | action分支无对应类型 | 采购成员/host | 新申请、审核与需求影响，不自动改原价/支出 | P2 | 无，需新增 |
| F1-6 逐件付款/AA | 已实现 | logic.js:354,364–383 | 采购权限/host→buyItem/settlement | 已购实际、付款人、免费/收费库存、AA/host/custom可复用 | P0保护 | 结算/无效付款人/保存失败T；B |
| F1-6 小票默认/去重 | 未实现 | expenseLedger无receipt | host/授权采购人 | receiptID与明细关系、唯一入账、购买人与付款人分离 | P0设计/P1实施 | 无小票去重测试 |
| 已付/已收状态/取消费用承担 | 未实现 | settlement仅transfers推导 | 相关成员/host | 非在线转账，记录确认、纠错审计需新模型 | P2 | 无 |
| F1-7 整菜任务 | 已实现 | logic.js:343–345 | self claim/host assign/owner更新 | 料理owner不同于采购assignee，pending/accept/decline/done可复用 | P0保护 | task T；真实手验未确认 |
| F1-7 我的任务/子任务 | 未实现 | teamScreen仅单一列表 | approved/host | 筛选可纯前端；子任务需模型/action，稳定ID，不重释ownerId | P1/P2 | 新增测试 |
| F1-8 四阶段倒推 | 已实现 | app.js:441 | approved读，host改datetime | 简单规则时刻，不考虑设备/依赖；不能标完整任务排程 | P1 | 时间格式T；B |
| 顺推/依赖/设备/AI排程 | 未实现 | scheduleScreen与setSchedule无模型 | host确认 | 规则校验独立、AI提案预览；先设计任务结构再做时间轴 | P2 | 新增测试 |
| F1-9 审批/移除/地址/换链 | 已实现但管理分散 | app.js:439,442,464；session-security.js:15–20 | host→action/invite→people/sessions/addressVisible | 集中入口、移除影响确认；地址开放时机目前只有手动布尔 | P0保护/P1归并 | 安全T；真实跨账号B |
| 取消/明确结束生命周期 | 部分实现 | recruitmentStatus/publicationStatus | host→setEvent(cancelled) | 日期派生ended已有，明确完成/取消规则与费用模型没有 | P1/P2 | 取消报名T；生命周期B |
| 日中英房间UI | 已实现（覆盖有缺口） | texts/t/app.js:658 | 本地mk_lang；同event.id | 不复制活动；输入保护、首页硬编码、模态重绘需补 | P1 | 三独立VM T；真实布局B |
| E1真实模型适配器 | 已实现；真实房间覆盖无法确认 | translation.js:24–88 | public event字段/approved其它→translate→hash缓存 | 原文/标签/失败回退已有；长步骤与详情部分渲染未接翻译 | P0保护/P1体验 | 模拟Provider T；U仅CLI成功 |
| E2真实模型解释/建议 | 已实现；房间故障未关闭 | assistant-context.js/assistant-numbers.js；app.js:370–395 | approved→assistant/explain→匿名facts与允许目标 | 主办确认才写；严格校验不可删除；开发终端日志定位真实故障 | P1阻断待证据 | 模拟/handler T；U CLI成功；房间失败报告 |
| AI材料/预算/做法按钮 | 仅UI＋未配置API | app.js:420；server.js:129–135 | aiPlaceholder→提示；API501 | 不与E1/E2混称；未来单独接入，不作为F1已实现 | P2 | 501 T；无需假成功 |
| My资料更新 | 部分实现 | accountModal；server.js auth/profile | account→profile API已有无表单 | 最小My页复用活动列表，资料更新需要补表单 | P1 | API权限T；UI无 |
| 消息/社区/匹配 | 消息仅UI；社区/匹配未实现 | app.js:318；requireEnrollment | disabled / community501 | 不纳入四主导航；无聊天后台，不在F3顺带开发 | P2不实施 | 无业务测试 |
