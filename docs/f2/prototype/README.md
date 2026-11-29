# F2-3 / F2-5｜搜索与活动详情双端可点击原型

这是独立 F2 原型，不是正式 App 功能，不进入 F3。原型实现文件均位于 `docs/f2/prototype/`；F2-5同时更新了上级 `docs/f2/DESIGN_SPEC.md`。F1和正式App文件保持不变。

## 打开方式

在 MacBook Finder 中打开本目录的 **index.html**，或将下列地址粘贴到 Chrome：

```text
file:///Users/lina/Desktop/minna_kitchen_app/docs/f2/prototype/index.html
```

无需 npm start、登录、API Key 或新依赖。真实场景素材照片需要网络；图片失败时明确标识并回退插画。不使用正式 3000 端口；无需更改正式 Node 静态文件白名单。

## 设计和数据

- 深绿色、奶油白；F2-5引用真实共同料理场景照片并标明素材属性，原创插画保留为回退。所有活动、主办人及费用仍是匿名模拟数据。
- 模拟参考日固定为 **2026-11-28 JST**，便于重复演示；“今度の週末”指2026-12-05～06。不是实时名额或动态定位。
- 默认全国、不请求GPS、不强制登录，默认列表、开始时间升序；搜索显示全部匹配模拟项（首页6项限制不套到完整搜索）。
- 47都道府县选择，关键词支持地区、市区町村与车站。6场可见模拟活动＋5条排除规则测试记录；没有真实姓名、邮箱、详细私人地址、饮食档案或认证信息。
- 模拟活动名/说明保留日语样例原文；切换App语言不冒充AI内容翻译。
- `model.js` 是本原型独立筛选模型；正式版未来仍必须使用服务器授权的公开DTO与报名状态，不可搬模拟数组上线。

## 双端布局

- **手机≤800px**：顶部关键词、地区与周末快捷条件；“絞り込み”底部原生dialog抽屉，滚动内容＋底部应用/重置；4项全局导航。
- **电脑>800px**：顶部关键词，左筛选侧栏，右列表/网格与结果数；列表展示介绍、地区车站、时间、语言、主办样例、费用、名额及参加方式。
- **375/390px**：列表完整信息、网格双列图片优先；**768px**采用触屏抽屉；**1440px**宽侧栏＋结果区。
- 断点以当前独立原型为准，不修改正式CSS。实际无横滚、软键盘及焦点体验仍须真实浏览器验收。

## 筛选及状态契约

| 项目 | 行为 |
|---|---|
| 关键词 | 提交搜索；对标题/介绍/地区/车站/主题匹配，多词同时满足 |
| 一级 | 地区＋车站文本、日期区间、料理类型、活动交流语言 |
| 二级 | 每人参加费（免费/≤1000/≤2000/不限）、场所、审核/直接加入、剩余名额下限 |
| 未知费用/人数 | 无相关筛选时展示“未确定”；限定费用或名额时不把未知当0或假定有位 |
| 电脑筛选 | 点“適用する”提交；“リセット”清所有条件（含关键词），保留列表/网格与界面语言 |
| 手机筛选 | 打开时复制已应用条件；修改与重置只改草稿，点“適用する”才影响结果；关闭或Escape取消草稿 |
| 抽屉重置 | 清全部条件含关键词；仍须应用才生效，应用按钮数量按草稿计算 |
| 快捷条件 | 地区/周末立即应用；周末可再次点击清除日期；已应用条件可点标签×单独删除 |
| 列表/网格 | 只改view，保留筛选、界面语言、当前模拟状态 |
| 交流语言/App语言 | language筛选活动；ui只切界面ja/zh/en，不改变活动语言条件或结果 |
| 地区偏好 | 本原型只在URL保留主动选择；不写localStorage；长期偏好保存非本批必做 |
| 空结果 | 由不匹配条件自然产生，可重置；不插入假活动补齐 |
| 加载/错误 | 页面底部“プロトタイプの状態確認”明确标注模拟；错误重试经过模拟加载恢复，不产生真实请求 |
| 私人地址 | 模拟数据不含详细地址；住宅活动仅标类型和地区，仍显示需审核 |

## 页面和URL

同一原型入口内用 `history.pushState` 切换搜索与详情，浏览器前进后退重新读取URL；不是滚动锚点。

- 搜索：`?page=search`
- 网格：`?page=search&view=grid`
- 示例筛选：`?page=search&region=埼玉県&language=zh`
- 区间：`?page=search&from=2026-12-05&to=2026-12-06`
- 详情：`?page=detail&activity=sample-01`，从卡片进入会携带全部筛选与view。
- 英语界面、中文交流活动：`?page=search&ui=en&language=zh`
- 可恢复条件：q、region、station、from、to、theme、language、fee、venue、enrollment、seats；另有view、ui、page、activity、state。
- 自然空结果：`?page=search&region=宮城県`
- 状态演示：`?page=search&state=loading` / `state=error` / `state=empty`。

F2-5详情支持七种模拟状态、审核制/直接加入、虚构表单和房间跳转边界。所有报名和批准都明确标为模拟，不表示正式提交成功；返回保留条件与展示方式。详见F2_5_ACCEPTANCE.md。

主导航保留「ホーム／探す／つくる／マイページ」。仅搜索和详情在本次制作范围，其他三项打开明确的范围说明，不跳正式业务、不假装已有对应原型页；搜索项保持当前选中。

## 实际执行的验证

```sh
cd /Users/lina/Desktop/minna_kitchen_app
node --check docs/f2/prototype/model.js
node --check docs/f2/prototype/prototype.js
node --check docs/f2/prototype/capture-browser.mjs
node docs/f2/prototype/test-prototype.mjs
```

本次执行结果：**75项独立模型/模拟DOM处理器断言通过**。包括8类筛选及组合、未知值、公开/草稿/取消/关闭/过期排除、排序、筛选应用/取消/重置、视图切换、详情返回、URL重载、日期区间错误、App语言独立、模拟加载/错误/重试、原始样例数据不变及无网络/存储调用。

这不是75项真实浏览器验收，也不验证正式服务器或真实报名权限。未执行正式项目 `npm test`；本批未修改正式业务，测试仅针对独立原型。

## 浏览器截图与验收结果

当前工程环境没有可用的内置浏览器执行接口；现有Chrome两次截图启动以退出码134中止，独立浏览器验收脚本启动也收到 **SIGABRT**，未生成任何PNG。已记录 `screenshots/BROWSER_RESULTS.json` 为 **not-passed**，表示浏览器无法运行，不能据此判定原型或正式产品故障。不能宣称已目视检查布局、点击抽屉或控制台无错误。

可在你的MacBook运行，无需安装依赖：

```sh
cd /Users/lina/Desktop/minna_kitchen_app
node docs/f2/prototype/capture-browser.mjs
```

该脚本仅使用已有Chrome及Node内置API，创建临时独立浏览器配置，读取本目录file页面，不触碰当前登录浏览器或业务服务。成功后生成真实PNG及浏览器结果JSON；失败保留not-passed，不伪造截图。

待生成截图：

- screenshots/desktop-list.png、desktop-grid.png、desktop-detail.png
- screenshots/tablet-list-768.png
- screenshots/mobile-list-375.png、mobile-list-390.png、mobile-grid-390.png
- screenshots/mobile-filters-390.png、mobile-detail-390.png
- screenshots/mobile-empty-390.png、mobile-loading-390.png、mobile-error-390.png

### 真实浏览器待验项目

| 项目 | 本轮状态 | MacBook操作 |
|---|---|---|
| 375/390/768/1440布局及无横溢 | 未执行 | Chrome设备模式切尺寸，检查长标题/语言标签/按钮/底栏 |
| 八类筛选、抽屉草稿、应用重置 | 模拟DOM通过；浏览器未执行 | 先选埼玉、打开抽屉改大阪并关闭；结果不应变；再应用应改变 |
| 列表网格、详情返回、刷新与后退 | 模拟DOM通过；浏览器未执行 | 选地区/语言→网格→详情→返回→刷新→浏览器后退 |
| 空/加载/错误重试 | 模拟处理器通过；浏览器未执行 | 地区选宮城得到自然0项；页面底部切模拟状态并重试 |
| 键盘/焦点/软键盘遮挡 | 未执行 | Tab/Enter/Escape、抽屉滚动、手机输入框唤起键盘 |
| 控制台及真实渲染 | 未执行 | 无异常/CSP资源错误；插画和文字正常显示 |
| 正式API/Google/E1/E2/实际报名 | 不在本次验收范围 | 本原型不调用，不声称通过 |

浏览器脚本可以覆盖自动化DOM交互、截图与横向溢出检查；真实触屏手感、软键盘、读屏和人工视觉质量仍需手动确认。


## F2-5 最新交付与入口

最新详情：`index.html?page=detail&activity=sample-01`；已批准但地址未授权：`index.html?page=detail&activity=sample-02&scenario=approved`；直接加入：`index.html?page=detail&activity=sample-03`；费用未知：`index.html?page=detail&activity=sample-04`。

- 详情视图及状态控制器：detail.js；布局：prototype.css中F2-5局部规则。
- 七种状态在页面下方模拟器可切换；地址授权独立于批准，并且只显示虚构集合地点。
- 分享仅本地原型链接，不是其他设备可用的邀请；费用规则不进行收费；房间只是跳转边界示意。
- 当前语法及独立测试结果以F2_5_ACCEPTANCE.md为准，上文75项是F2-3历史记录。
- F2-5真实浏览器截图运行：`node docs/f2/prototype/capture-browser.mjs --f25`，结果放入screenshots/f2-5/。
- 图片来源和加载限制：ASSET_SOURCES.md。CSP只增加公开素材图片域，业务请求仍被connect-src none阻止。

## F2-6 最新报名与审核原型

当前完整说明及实际验收结果见 [F2_6_DESIGN_AND_ACCEPTANCE.md](F2_6_DESIGN_AND_ACCEPTANCE.md)，优先于上文F2-3/F2-5历史表单说明。

- 手机全屏报名、电脑居中弹窗；新增过敏（无默认答案）/必要说明、禁忌偏好、可选留言、费用规则及隐私共享两项确认。
- 申请数据只在当前页面内存；刷新清空。提交中、失败保留重试、审核中、批准、拒绝、撤回均明确模拟，不真实发送。
- 完整路径：详情→报名→待审→“主催者ビューへ切替（模擬）”→房间→管理→参加申请→批准→返回参加者→房间示意。
- 审核手机卡片/全屏详情、电脑左右分栏；查看和决策限模拟host角色。过敏资料只向本人/主办人显示；更新需重新确认，不自动公开私人住所。
- 直接加入sample-03；免注册私人访客 `?page=detail&activity=sample-invite&joinMode=guest`。
- F2-5的URL状态仅视觉预览；不能用scenario=approved替代本批内存模型批准进入房间。URL的viewer也是显式模拟角色，不是正式账号授权。
- 当前测试：`node docs/f2/prototype/test-prototype.mjs`（243项）；`node docs/f2/prototype/test-enrollment.mjs`（68项）。均非浏览器/API真实验收。
- 本批截图命令：`node docs/f2/prototype/capture-browser.mjs --f26`；输出在screenshots/f2-6/。本轮Chrome仍SIGABRT，截图0，未伪报成功。

## F2-7 / F2-8｜创建与My联动（当前最新）

- 创建：`index.html?page=create&step=1`；[四步设计与验收](F2_7_CREATE_DESIGN_AND_ACCEPTANCE.md)。手机分步单栏/电脑左步骤右表单；默认仅邀请；保存草稿从My继续；发布直达模拟房间总览。
- My：`index.html?page=my`；[双端设计、正式源码差异及验收](F2_8_MY_DESIGN_AND_ACCEPTANCE.md)。予定/主催/参加/申請中/下書き、资料编辑、语言/隐私、模拟登出与独立访客入口。
- 资料、草稿、申请及发布内容仅本页内存，刷新消失；URL只保留视图/分类等参数，不写个人文本。默认账号A明确标模拟；A/B数据隔离不等于真实账号安全验收。
- 首页仍是现有范围说明；搜索、创建、My及相关详情为可切换原型视图，不宣称全站业务已经实现。
- 新测试：`node docs/f2/prototype/test-create-my.mjs`（76项）；当前主回归324项、报名模型68项，均非真实浏览器/API测试。
- 完整截图命令：`node docs/f2/prototype/capture-browser.mjs --f27` / `--f28`。本轮两次都SIGABRT，PNG数量0；分别见screenshots/f2-7/与f2-8/结果JSON。脚本在可运行Chrome的MacBook成功后才生成完整手机/电脑PNG。
- 所有改动在本目录，不修改正式App或上级F1/F2文档，不提交Git、不进入F3。

### F2-9 料理ルーム総覧

入口：`index.html?page=room&activity=sample-01&viewer=host`。新增总览、六个可寻址子视图和主办人管理入口；创建结果及我的活动也接入总览。全部为匿名原型，不调用真实AI或业务API。

设计、F1差异及验收说明：[F2_9_ROOM_DESIGN_AND_ACCEPTANCE.md](F2_9_ROOM_DESIGN_AND_ACCEPTANCE.md)。新增模型检查：`node docs/f2/prototype/test-room.mjs`；真实浏览器截图命令：`node docs/f2/prototype/capture-browser.mjs --f29`。本环境 Chrome SIGABRT，尚无手机/电脑截图，不能视为浏览器验收通过。

### F2-10 メニュー協作

双端可点击预览：[device.html](device.html)，可保持同一原型状态切换390px／1440px。

直接入口：`index.html?page=room&activity=sample-01&viewer=host&roomTab=menu`。菜单卡片、手机全屏/电脑居中详情、单票撤回、手动提议、整套菜单预览确认、受控变更申请与采购需求预览均使用匿名内存数据。AI草稿仅明确的未接入入口；译名为预设示例，不是机器翻译。

详见 [F2_10_MENU_DESIGN_AND_ACCEPTANCE.md](F2_10_MENU_DESIGN_AND_ACCEPTANCE.md)。新增检查 `node docs/f2/prototype/test-menu.mjs`；截图 `node docs/f2/prototype/capture-browser.mjs --f210`。当前环境 Chrome SIGABRT，手机/电脑截图及真实浏览器验收未完成。

### F2-11 買い物リスト

双端预览：`device.html?page=room&activity=sample-01&viewer=host&roomTab=shopping`。
直接入口：`index.html?page=room&activity=sample-01&viewer=host&roomTab=shopping`。

同一份匿名模拟商品支持店舗別／食材別／自分の担当、单品与整店认领、主办人指派后受諾、缺货替代审批、小票与单品记录。小票总额只计一次，内訳不重复计费。所有操作仅存内存。

[F2-11设计与验收说明](F2_11_SHOPPING_DESIGN_AND_ACCEPTANCE.md)包含正式源码复用点、未来数据/API建议及未验收项。测试：`node docs/f2/prototype/test-shopping.mjs`；截图：`node docs/f2/prototype/capture-browser.mjs --f211`。本环境Chrome SIGABRT，尚无手机/电脑截图。

### F2-12 役割分担

双端预览：`device.html?page=room&activity=sample-01&viewer=host&roomTab=tasks`。
直接入口：`index.html?page=room&activity=sample-01&viewer=host&roomTab=tasks`。

初次无确认菜单时显示空状态；主办人可正常模拟菜单确认，或显式加载匿名确认菜单样例。支持料理別／自分のタスク、料理负责人、子任务、协助成员、认领、指派受諾/拒绝、依赖阻断、开始/完成。分工、时间表和总览共用任务状态；采购分工独立。AI仅规则说明示例，不调用模型。

详见 [F2-12设计与验收说明](F2_12_TASKS_DESIGN_AND_ACCEPTANCE.md)。检查：`node docs/f2/prototype/test-tasks.mjs`；截图：`node docs/f2/prototype/capture-browser.mjs --f212`。当前Chrome SIGABRT，尚无手机/电脑截图或真实布局验收结论。

### F2-13 料理スケジュール

双端预览：`device.html?page=room&activity=sample-01&viewer=host&roomTab=schedule`。
先确认菜单、审核规则子任务草案，再预览倒推／顺推计划。分工与时间表共用任务数据；原计划、最新、延误、候选和实绩分开。支持人员/设备冲突例、食材未购提醒、B延误15分钟、变更对比、主办人见送/确认；AI仅明确的规则显示例。

本批起，F2-12的规则模板任务先为草案，须显式审核，不自动成为正式任务。

[F2-13设计、F1对照与验收](F2_13_SCHEDULE_DESIGN_AND_ACCEPTANCE.md)。检查：`node docs/f2/prototype/test-schedule.mjs`。截图：`node docs/f2/prototype/capture-browser.mjs --f213`；当前Chrome SIGABRT，尚无手机或电脑截图，真实布局未验收。

### F2-14 費用精算

四人/两张小票双端入口：`device.html?page=room&activity=sample-01&viewer=host&roomTab=costs&financeSample=1`。

初始实际费用4000円、预算4500円；支持AA/主办承担/C-D指定分摊、个人净额、共享账目、本人申告和收款人确认、更正/退款历史及库存合意。采购与精算共用该独立匿名样例账本，原F2-11样例不覆盖。所有操作只存内存，不会送金。

[F2-14设计、F1差异与验收](F2_14_FINANCE_DESIGN_AND_ACCEPTANCE.md)。检查：`node docs/f2/prototype/test-finance.mjs`；截图：`node docs/f2/prototype/capture-browser.mjs --f214`。本环境Chrome SIGABRT，尚无手机/电脑截图，真实布局未验收。

### F2-15 メンバー・メンバー管理・イベント設定

双端入口：

- 成员管理：`device.html?page=room&activity=sample-01&viewer=host&roomTab=management`
- 活动设置：`device.html?page=room&activity=sample-01&viewer=host&roomTab=settings`
- 成员目录：`device.html?page=room&activity=sample-01&viewer=host&roomView=participant&roomTab=members`

复用匿名申请审核，区分普通成员和主办信息；逐份审批、邀请撤销、按人地址授权、设置差异/旧规则保护及移除影响均为内存模拟。邀请ID不是真实token，不发出通知或真实权限。

[F2-15设计、F1差异与验收](F2_15_MEMBERS_SETTINGS_DESIGN_AND_ACCEPTANCE.md)。检查：`node docs/f2/prototype/test-admin.mjs`；截图：`node docs/f2/prototype/capture-browser.mjs --f215`。当前Chrome SIGABRT，四张双端截图未生成，真实布局未验收。
