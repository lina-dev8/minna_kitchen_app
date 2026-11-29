# F2_BROWSER_ACCEPTANCE｜Safari真实验收手册与记录

日期：2026-11-29。仅独立F2原型；不是正式App、真实登录、真实AI、真实支付或跨设备同步验收。

## 1. 本轮实际执行结果

| 检查层级 | 实际结果 | 能证明什么 |
|---|---|---|
| 源码检查 | 已检查原型控制器/模型及F2文档 | 页面处理链、文案缺口；不证明浏览器行为 |
| Node模型与合成DOM | **PASS [SYN]：1277项断言**；10个脚本退出0 | 模拟处理器/模型分支；不证明Safari渲染 |
| 语法检查 | **PASS [SYNTAX]：36个脚本** | JavaScript语法可解析 |
| 独立HTTP启动尝试 | **BLOCKED [ENV]**：端口8765 bind发生PermissionError/EPERM | 当前执行环境不允许监听；不是产品HTTP故障结论 |
| 内置浏览器 | **BLOCKED [ENV]**：未发现可执行浏览器工具 | 没有连接到Safari或内置浏览器 |
| 现有Chrome截图程序 | **BLOCKED [ENV]**：启动SIGABRT，退出1 | 0次浏览器断言，0张截图；也不是Safari结果 |
| Safari真实交互/截图 | **NOT_RUN** | 以下所有Safari记录待MacBook执行 |

不能将环境限制、源码阅读和合成DOM的PASS填写到Safari结果栏。本轮没有Safari截图，不存在“所有宽度通过”的结论。

## 2. MacBook本地HTTP启动

终端1运行（无需npm start，无需安装新依赖；需要已有python3）：

```sh
cd /Users/lina/Desktop/minna_kitchen_app
python3 -m http.server 8765 --bind 127.0.0.1 --directory /Users/lina/Desktop/minna_kitchen_app/docs/f2/prototype
```

保持此终端运行。只服务prototype目录，**不要将directory改成项目根目录**，避免开放环境配置及真实数据。127.0.0.1仅供此Mac访问，不用于多人设备测试。Python静态服务不读.env，不运行正式Node接口。

终端2运行：

```sh
curl --fail --silent --output /dev/null --write-out 'HTTP %{http_code}\n' http://127.0.0.1:8765/index.html
open -a Safari 'http://127.0.0.1:8765/index.html?integrated=1&page=home&testRole=A'
```

浏览器地址必须以`http://127.0.0.1:8765/`开头，保留`integrated=1`。不要使用正式App的3000端口代替此原型，也不要把未带整合参数的旧阶段页面当成本轮联动入口。

- curl应为HTTP 200；仍须检查页面脚本与样式是否加载。curl成功不等于Safari测试成功。
- 端口占用：不要终止未知进程；改用8766，并同步替换curl和Safari URL。
- 若python3不存在，不安装依赖，先报告环境；当前工程师环境已安装Python但bind被限制。
- 终止本次静态服务：回到终端1按Control-C；不会停止原有3000业务服务器。
- 原型没有真实API；请求列表中不应有OAuth、/api活动写入、Cloudflare或Supabase请求。图片可能是GET静态资源，不能把图片请求误判为业务同步。

## 3. Safari设置与五档视口

1. 在Safari“设置→高级”勾选面向网页开发者的功能，显示“开发”菜单；旧版本文案可能是显示开发菜单。
2. 打开原型，选择“开发→进入响应式设计模式”（Control-Command-R）。
3. 点击视口宽高直接输入，不以拖动浏览器外窗尺寸代替CSS视口。
4. 依次设置下表；每次先确认实际innerWidth，再做交互。DPR建议先保持1，另记实际值；不要求更改Mac系统显示分辨率。
5. 打开开发者控制台，清空本次记录；不要粘贴任何真实账号/活动资料。

| 目标宽度 | 建议高度 | 重点 |
|---:|---:|---|
| 375 | 812 | 最窄手机；按钮换行、表单键盘与底栏 |
| 390 | 844 | 主线手机流程；全屏详情与报名 |
| 768 | 1024 | 平板窄屏；当前CSS仍走≤800移动布局 |
| 1024 | 900 | 桌面/窄宽屏侧栏与详情面板 |
| 1440 | 1000 | 桌面多列、管理面板、报名侧栏 |

可在控制台只读核对：

```js
({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,
  horizontalOverflow:document.documentElement.scrollWidth>innerWidth,
  route:location.pathname+location.search})
```

`horizontalOverflow:false`只是一个指标；仍需实际检查按钮是否被裁切、正文是否被底栏覆盖。1440视口若在Mac屏幕中被缩小显示，应记录Safari预览缩放；截图的物理像素不能直接当成CSS宽度。

Safari响应式模式不是实际iPhone硬件。软键盘、安全区、触摸和iOS返回手势仍需真机补测；本轮不要求安装Xcode或其他工具。

操作依据：[Apple开发者功能设置](https://developer.apple.com/documentation/safari-developer-tools/enabling-developer-features)、[Apple响应式设计模式](https://developer.apple.com/documentation/safari-developer-tools/responsive-design-mode)。

## 4. 测试纪律

- 每条路线从**全新空白标签手动粘贴入口URL**开始。不要复制带进程内状态的标签来冒充共享。
- 同一条路线只在同一标签中通过页面按钮与F2测试工具切角色；不要在地址栏回车重载来切角色。
- 所有资料使用“参加者D”等匿名示例，不填写真实饮食信息或地址。
- 每次先关闭正在打开的dialog，再点击其后方的角色工具。手机可能需要向上滚动找到工具；被modal遮挡时不能跳过关闭步骤。
- “リセット”主要重建主线活动状态，不等于彻底清空所有已发布活动/草稿。完全重新开始使用新标签加载入口。
- 每步记录实际结果与证据；未执行写NOT_RUN；因前置失败无法继续写BLOCKED；实际执行不符合预期写FAIL，不填PASS。

## 5. 三条端到端路线

### A：公开报名 → 逐份批准 → 房间（优先390与1440完整执行）

| 编号 | 实际操作 | 必须观察到 | Safari结果 |
|---|---|---|---|
| A01 | 入口首页→工具“公開参加の起点”→未登录 | D回到未申请；无GPS或真实登录调用 | NOT_RUN |
| A02 | 首页探す→关键词“餃子”，选地区/日期；切列表/网格 | 结果匹配；切换不丢条件 | NOT_RUN |
| A03 | 点主线活动→返回搜索→再次进入 | 筛选、视图保留；活动ID仍sample-01 | NOT_RUN |
| A04 | 未登录点击报名 | 仅模拟登录引导，不声称已Google登录 | NOT_RUN |
| A05 | 关闭引导，工具切D→报名 | 报名表单；未选过敏情况不能提交 | NOT_RUN |
| A06 | 填匿名昵称、选择过敏情况、勾选两项同意→提交 | 审核中；不可进入受保护房间 | NOT_RUN |
| A07 | 关闭表单→工具切A→当前房间→イベント管理→打开D | 逐份详情；核对必要饮食信息后批准；不批量审批 | NOT_RUN |
| A08 | 关闭审核层→切D→搜索到同活动详情 | 状态已批准，有进入房间操作；进入对应概要 | NOT_RUN |
| A09 | D→菜单→投票/撤回→手动提议；再切C检查 | 操作成功，共享同一菜单；不能最终确认 | NOT_RUN |
| A10 | D→成员；再切A检查 | D获批不等于地址授权；公开详情不含私人字段 | NOT_RUN |

额外失败分支在新标签重做：拒绝D、撤回申请、模拟提交失败后重试、满员/关闭状态。拒绝/未批准时不得靠改roomTab进入房间。

### B：私人邀请 → E免注册 → 审批 → 房间

| 编号 | 实际操作 | 必须观察到 | Safari结果 |
|---|---|---|---|
| B01 | 新标签A→房间设置→范围招待のみ、私人住宅、审核制→预览保存 | 规则确认清晰；不公开详细地址；搜索不再发现主线 | NOT_RUN |
| B02 | A→イベント管理→招待中→新建邀请 | 新模拟邀请及状态；无真实链接发送 | NOT_RUN |
| B03 | 工具“最新の招待を開く” | 切E；仅允许公开的简介及匿名昵称表单，不强制Google登录 | NOT_RUN |
| B04 | E填昵称提交 | 审核中；不可进入房间 | NOT_RUN |
| B05 | 切A→当前房间→逐份审批guest-1 | 核实未确认饮食事项后批准；不会开放地址 | NOT_RUN |
| B06 | 关闭dialog→切E→当前房间 | 获得对应房间权限；提议/投票可用，主办操作不可用 | NOT_RUN |
| B07 | A另建新邀请并撤销→尝试打开最新邀请 | 拒绝新加入，无成功假提示 | NOT_RUN |
| B08 | 对已加入E撤销其旧邀请 | 不等于移除已加入E；移除成员是单独操作 | NOT_RUN |

现有guestJoin使用固定模拟时间；不能声称Safari已验证“实际时钟到期”。复制URL到另一标签不会带入邀请内存，不能当作真实跨浏览器邀请失败的产品结论。

### C：创建 → 菜单 → 采购 → 分工 → 时间表 → 费用

| 编号 | 实际操作 | 必须观察到 | Safari结果 |
|---|---|---|---|
| C01 | 新标签A→つくる，完成四步骤，检查必填与返回 | 输入保留、公开住宅必须审核；未完成不假发布 | NOT_RUN |
| C02 | 可先保存草稿→我的页面→继续；再发布 | 新活动ID→对应房间；空账本，不能复制主线4000円 | NOT_RUN |
| C03 | 菜单手动提议，材料行“白菜,500,g”、做法，投票 | 材料数量单位分开；原文保留；不是AI生成 | NOT_RUN |
| C04 | A选择候选→整套预览→确认检查→一次确认 | 最终菜单；采购需求包含白菜500g | NOT_RUN |
| C05 | 采购认领商品→小票录入500円 | 采购完成，实际费用500円只计一次 | NOT_RUN |
| C06 | 到费用页及返回采购，尝试再记录同商品 | 仍500円；已记录不可重复计费 | NOT_RUN |
| C07 | 分工→审核规则生成的子任务草稿→认领下准备→开始→完成 | 分配/执行状态独立，完成结果保存于当前标签 | NOT_RUN |
| C08 | 时间表→总览→我的页面→返回该房间 | 同一任务完成，采购/费用仍500円；不是另一个空store | NOT_RUN |
| C09 | 查看排程草案、延误与调整前后，拒绝/确认 | AI示例不自动执行；已完成实际记录不被覆盖 | NOT_RUN |

新建房间仅有A时无法凭空产生B的权限；成员指派接受/拒绝应在主线已有B/C房间另测。不要通过角色按钮让B进入一个尚未批准其加入的新活动。

## 6. 关键不变量专项

### P：地址成员级授权（新标签，先不要批准D）

1. A→设置，使用“当前已批准成员授权”操作，预览并勾选确认保存。
2. 切B、C→成员页，应显示虚构地址占位；切待审核D，不得进入受保护成员页。
3. A逐份批准D；D现在可进房间，但成员页**无地址**。
4. A设置单独勾选D，预览保存；D才可看占位地址。
5. A移除D，核实任务/费用影响后确认；D不能继续进入房间或地址页。
6. 回首页、搜索、公开详情及未登录视角检查：DOM也不应带虚构地址占位、申请留言或私人饮食明细。
7. 实际私人地址从未录入；这里只是前端行为模拟。已看到的地址不能从记忆中撤回。

各步P01～P07均 **Safari NOT_RUN**。已有模型/合成DOM覆盖部分正反向授权，不等于真实后端安全验收。

### R：小票去重与购买人/付款人

- 新标签主线初始两张小票：2450+1550=4000円。第二张C购买、A付款；不要把C当付款人。
- 查看单品未细分明细，不应追加计费。返回/切tab不增加记录数或总额。
- A对未购的追加商品录入一张500円小票后应为4500円；双击/重试/重录同商品不能变5000円。
- 必须观察实际提示及记录数。若按钮已禁用也应记录，不用控制台绕过写入来假装用户能操作。
- 更正/退款保留原小票，另记差额；不把预算当作已付款。

R01～R05均 **Safari NOT_RUN**；模型测试已覆盖重复来源/operationKey/已购保护。

### S：结算必须双方确认（独立新标签，避免C路线的500円污染）

1. 先批准D，得到A/B/C/D四名正式成员，保留两张原小票4000円。否则初始3名成员的AA不应被误断言为每人1000円。
2. 进入费用页，在**费用页自己的分担确认**中依次测试AA（各1000）、A全额承担、C/D各2000，核对负担合计4000；最后恢复AA，再开始付款测试。
3. 切C→支払確認，选择C→A的550円“申告済み”（按当前建议核对，不用真实转账）。C未精算净额不因单方报告立即减少。
4. C点击请求收款确认，应显示受取確認待ち，仍不是精算完成。
5. 切B，不应替A确认这笔收款；切A，核对收款确认层后确认，C未精算纯额才从1000变450円，A的550円应收变0。
6. 重复确认不得再次扣款；其余未结清款项仍未结清，不能仅一笔成功就显示全活动结算完成。
7. 新标签重做“先报告→更正小票或改变分担→再收款确认”，应提示金额/版本重新确认，不能盲用旧申报。

S01～S07均 **Safari NOT_RUN**。本轮模型探针另确认：仅申报/请求时净额不变；收款人确认才变化。**设置页split与费用规则未完全贯通，见REM-01；不能将费用页独立确认操作当成该缺口已修复。**

## 7. 返回、异常、角色与语言

| 编号 | 检查 | 预期 | Safari |
|---|---|---|---|
| N01 | 搜索→详情→页面返回/浏览器后退/前进 | 筛选及列表网格保留，活动ID正确 | NOT_RUN |
| N02 | 子页→概要→另一子页 | 活动ID不变，已写入模拟状态保留 | NOT_RUN |
| N03 | 关闭详情/小票/报名dialog | 返回来源页，不伪造保存；焦点可返回触发按钮 | NOT_RUN |
| N04 | A→B/C/D/E/未登录 | 不显示其他人的敏感申请；已批准才有房间权 | NOT_RUN |
| N05 | 无效ID/失效邀请 | 明确错误，不展示受保护数据 | NOT_RUN |
| N06 | 加载/空/错误/重试/无权限 | 不假成功、不清空原账本，不永久卡在loading | NOT_RUN |
| N07 | 切ja→zh→en | 当前页面、筛选、票、任务、小票不重置；记录未译文案 | NOT_RUN |
| N08 | 刷新原主线与新建房间 | 当前设计会清空业务内存；新建ID可能找不到，必须记录限制 | NOT_RUN |
| N09 | 开发者控制台/网络 | 无未捕获异常；不向真实业务API发送状态 | NOT_RUN |
| N10 | 模态层内Tab/Shift-Tab/Escape | 焦点不漏出、能关闭、不误触保存，长表单可滚到底 | NOT_RUN |

## 8. 14目的地 × 5宽度记录

所有单元格初始NOT_RUN。执行后在对应格填结果及记录ID，不能只截图首页就把整列填PASS。至少390和1440各完成三条主线；其余宽度逐页完成导航、主操作、长文、全屏层与底部遮挡检查。

| 页面/主办人路由（另带integrated=1&testRole=A） | 375 | 390 | 768 | 1024 | 1440 |
|---|---|---|---|---|---|
| 首页 `page=home` | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN |
| 搜索 `page=search` | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN |
| 详情 `page=detail&activity=sample-01` | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN |
| 创建 `page=create` | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN |
| 我的 `page=my` | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN |
| 概要 `page=room&activity=sample-01&roomTab=overview` | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN |
| 菜单 `page=room&activity=sample-01&roomTab=menu` | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN |
| 采购 `page=room&activity=sample-01&roomTab=shopping` | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN |
| 分工 `page=room&activity=sample-01&roomTab=tasks` | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN |
| 时间表 `page=room&activity=sample-01&roomTab=schedule` | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN |
| 费用 `page=room&activity=sample-01&roomTab=costs` | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN |
| 成员 `page=room&activity=sample-01&roomTab=members` | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN |
| 申请管理 `page=room&activity=sample-01&roomTab=management` | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN |
| 活动设置 `page=room&activity=sample-01&roomTab=settings` | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN | NOT_RUN |

## 9. 人工截图方法及证据命名

1. Safari响应式模式选择目标视口，显示测试页面及真实当前状态，先核对innerWidth。
2. 按Shift-Command-5，选“捕捉所选部分”，框住原型视口；Options选择“其他位置”并保存到本项目`docs/f2/prototype/screenshots/f2-browser-manual/`（可在Finder新建该文件夹）。
3. 需要证明视口时另留一张带响应式工具栏尺寸的截图；对长页面分别截顶部/中部/底部，不把缩小整页截图当作按钮可点击证明。
4. dialog截打开状态及关闭后状态；地址截图只用虚构占位；报错截消息和无敏感内容的控制台。
5. 截图文件名例：`390-A-A08-approved-room.png`、`1440-P-P03-D-no-address.png`、`390-S-S04-awaiting.png`、`1440-S-S05-received.png`。
6. 每张图记Safari/macOS版本、CSS宽高、角色、步骤ID；截图尺寸可能受DPR影响，不冒称截图物理像素即视口CSS像素。

截图快捷键依据：[Apple Mac截图说明](https://support.apple.com/en-gb/102646)。本轮没有创建任何上述PNG；这些仅是未来文件名。

最小证据集：两端首页/搜索/详情；A批准前后；B有效及撤销邀请；C最终菜单/采购小票/任务/时间表/费用；P授权前后；S申报与收款确认前后。其余375/768/1024至少各留导航/长表单/底部截图。截图不替代逐步交互记录。

## 10. 可复制的人工记录模板

```markdown
### 执行批次
- 日期/执行人：
- Safari版本 / macOS版本：
- 入口：127.0.0.1:8765，integrated=1
- CSS视口 / DPR / 预览缩放：
- 新标签初始化 / 当前角色 / 活动ID：
- 仅匿名模拟数据：是/否

| 检查ID | 前置条件 | 实际操作 | 预期 | 实际结果（不要照抄预期） | 结果 | 截图/录屏 | 问题ID |
|---|---|---|---|---|---|---|---|
| A01 | | | | | NOT_RUN | | |

结果仅填：PASS [SAFARI] / FAIL [SAFARI] / BLOCKED / NOT_RUN。
- Console错误（脱敏）：
- 异常后的数据是否保留：
- 复现是否稳定：
- 本条是否影响其他验收步骤：
- 复测日期与证据：
```

验收时可将填好的记录追加本文件或放同目录Markdown，保留旧失败及复测结果。不能通过改文字为PASS代替重测。
