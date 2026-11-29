# F2-6｜参加报名与主办人审核

独立UI原型，2026-11-28。所有活动、昵称、饮食资料、留言、名额均为虚构示例；不连接正式API、账号或数据库。没有真实审批、支付或通知。刷新清空内存申请，不能据此声称正式业务或账号安全已验收。

## 原型入口

```text
file:///Users/lina/Desktop/minna_kitchen_app/docs/f2/prototype/index.html?page=detail&activity=sample-01
```

直接加入样例：activity=sample-03。私人免注册访客样例：`?page=detail&activity=sample-invite&joinMode=guest`，不会出现在公开搜索。不要求Google登录或账号；这不是正式安全邀请凭证。

独立主办审核预览：`?page=applications&activity=sample-01&viewer=host`；普通成员权限说明：viewer=member。这些query是原型角色显示开关，不是认证，不可用于正式权限设计。

## 双端布局

| 页面 | 手机390px（含375/768响应式） | 电脑1440px |
|---|---|---|
| 报名 | 原生dialog全屏、顶部关闭、可滚动表单、底部提交，适配safe-area | 最大620px居中弹窗，背景蒙层、长表单滚动 |
| 审核列表 | 单列匿名申请卡，显示昵称、时间、状态、确认事项标记 | 左侧列表＋右侧详情，默认选本人申请（若有） |
| 审核详情 | 点卡片打开全屏详情，顶部回列表、底部批准/拒绝 | 右侧固定信息区域内展示详情及操作 |
| 状态反馈 | 详情及底部操作反映状态；错误保留输入并允许重试 | 与手机使用相同模拟模型及数据 |

保留深绿/奶油白视觉、搜索筛选与列表/网格、F2-5详情和4项全局导航。主办审核路径是真正的原型视图切换，不是锚点滚动：料理ルーム→イベント管理→参加申請。

## 报名字段与校验

1. 显示昵称：必填，只用虚构昵称，不要求真实姓名。
2. 食品过敏：有／没有／不确定需沟通；**初始不预选任何选项**。
3. 具体过敏信息：有时必填；不确定可说明；选没有时不保留旧的隐藏详情。
4. 饮食禁忌及偏好：按需填写，不强制补无关资料。
5. 给主办人留言：可选。
6. 费用承担及取消规则确认：必须明确勾选，可查看现有规则弹窗。
7. 隐私及共享范围确认：必须明确勾选，与费用确认分开。

饮食信息/留言仅本人和主办人查看。告知料理必要共享须与本人沟通并最小化，不向AI发送资料，不保证过敏安全。原型不采集邮箱、家庭地址或其他身份资料。所有输入只存在当前页面内存及表单DOM，不写localStorage、sessionStorage、URL、日志或外部请求。

关闭报名弹窗不创建申请；已输入草稿通过input/change保留在当前页面内存，重新打开可继续。约550ms模拟提交期间防重复点击、禁用关闭/Escape；之后真实原型状态完成才返回详情。没有真实网络请求，因此不能称真实保存成功。

## 状态与流转

| 状态 | 显示/可执行操作 |
|---|---|
| 未申请 | 打开表单；规则确认与过敏答案未完成不得提交 |
| 提交中 | 明确模拟加载，按钮禁用，重复提交不创建额外记录 |
| 提交成功/审核中 | 审核制返回详情；可撤回/更新饮食信息；不能进入房间 |
| 已批准 | 经原型主办审核后进入同一活动房间示意；不自动开放私人地址 |
| 已拒绝 | 本人中性文案“今回は参加に至りませんでした”；不向其他成员展示申请或判断详情 |
| 申请已撤回 | 释放原型占位；不得进入房间，可在仍招募时重新申请 |
| 满员/截止/取消 | 禁止新提交；模型在提交/批准时再次检查状态和人数 |
| 模拟网络失败 | 表单保留，明确失败；再试不重复加入或审批 |
| 直接加入 | 按样例enrollment设置，提交后直接批准；私人住宅仍须审核 |
| 私人邀请访客 | 仅对应受邀样例，免注册，走独立guest展示，不推断为公开账号 |

页面下方F2-5状态选择器仅用于视觉预览；**不能替代F2-6内存申请的批准凭据**。仅修改URL scenario=approved不能获得原型房间访问。主办角色切换也明确标为模拟，不代表正式服务器认证。

## 主办人审核与饮食更新

- 详情的“主催者ビューへ切替（模擬）”进入主办人房间；依次打开イベント管理、参加申請。
- 列表显示最小摘要，详情仅主办人显示必要饮食资料、留言和待确认事项。
- 批准/拒绝均先弹确认框。过敏或待沟通事项须人工勾选确认后再批准；该动作不保证食品安全。
- 再次确认申请version和pending状态；重复审批/旧版本不提交状态。
- 拒绝保持中性结果，不收集或公开歧视性原因；普通成员不能读取未批准申请或留言。
- 参加者更新饮食信息后dietVersion递增，标needsReconfirm，主办看到重新确认标记。不会偷偷撤销已批准成员或开放地址；料理前必须人工复核。
- 主办可查看更新并记录再确认；普通成员不可执行该动作。
- 私人地址授权独立于报名批准；公开页面无详细地址。原型授权后也只有标明虚构的集合地点。

## 数据和未来服务器约束

`enrollment-model.js`：独立createStore，按eventId组织匿名records；申请id、status、version、dietVersion、reviewedDietVersion、needsReconfirm；pending及approved占位，拒绝/撤回释放。本人与host投影可见必要资料，其他成员最多看到已批准者的id/昵称/状态；没有pending、rejected及withdrawn申请详情。

`enrollment.js`：内存草稿、提交锁、模拟失败/重试、角色展示、报名和审核模板；不导入正式logic.js、server或认证模块。

正式版未来必须：服务器验证主办/本人身份、按活动隔离、事务内重查当前申请状态/版本/容量，保护重复申请与最后名额竞争，饮食资料使用服务端最小化投影，日志不含内容；审批不能顺带授权住址，取消/付款规则另走正式业务。当前模型是单页串行模拟，不提供跨浏览器、服务器持久化或真实并发事务保证。

## 实际执行与结果

```sh
node --check docs/f2/prototype/enrollment-model.js
node --check docs/f2/prototype/enrollment.js
node --check docs/f2/prototype/model.js
node --check docs/f2/prototype/detail.js
node --check docs/f2/prototype/prototype.js
node --check docs/f2/prototype/capture-browser.mjs
node docs/f2/prototype/test-prototype.mjs
node docs/f2/prototype/test-enrollment.mjs
```

- 语法检查通过。
- **243项**搜索/详情/报名/审核模拟DOM及处理器断言通过。
- **68项**报名模型断言通过。
- 覆盖：过敏无默认/有则必填、双确认、错误输入不提交、关闭不创建、重复提交、审核完整链、饮食确认、拒绝、撤回、直接加入、私人访客、失败保留重试、非host不可看/操作、跨活动房间隔离、最后名额串行交错模拟、旧版本/重复审批、未知容量、饮食更新重确认及资料最小化。
- 这些不是311项真实浏览器验收，也不是正式API安全测试。未运行正式项目npm test，未启动或操作真实业务服务。

### 浏览器和截图

本轮执行 `node docs/f2/prototype/capture-browser.mjs --f26`，Chrome启动收到SIGABRT。结果见screenshots/f2-6/BROWSER_RESULTS.json：not-passed、截图0、浏览器断言未执行。当前没有手机或电脑PNG，不能将设计代码或模拟DOM当作已验截图。该限制不证明正式App故障。

在MacBook可运行：

```sh
cd /Users/lina/Desktop/minna_kitchen_app
node docs/f2/prototype/capture-browser.mjs --f26
```

脚本使用已安装Chrome和Node内置API、全新临时浏览器配置，只访问原型file页面，不碰实际登录浏览器。成功后才会生成screenshots/f2-6/下的手机表单/提交中/审核中/列表/全屏审核/批准确认/已批准/房间/失败重试/撤回，以及电脑居中表单/左右审核/无权限截图。现阶段这些PNG尚不存在。

## 人工交互验收步骤

1. 打开sample-01，390px点报名；检查全屏、无默认过敏答案、未填说明/未勾规则/隐私无法提交。
2. 输入虚构昵称；过敏选有，填“えび（架空）”、偏好和留言，确认两项规则。提交中应禁重复；完成后返回详情为待审。
3. 切主办人示意→房间→管理→申请。手机先列表，点本人卡打开全屏；电脑1440同时左右两栏。
4. 确认必要饮食资料，批准；未确认过敏事项应提示不能批准。返回参加者详情→已批准→进入同一eventId房间示意，私人地址仍隐藏。
5. 新刷新重新开始同样流程，本次选择拒绝，检查本人中性文案和无法入房。另一次对pending撤回，检查确认、状态及占位释放。
6. 表单中展开模拟通信开关，第一次提交失败；输入仍在，重试变为待审。审核详情亦可开启“一次保存失败”，确认后原状态不变，再试才改变。
7. 已批准者更新饮食信息，切主办人查看重新确认提示；确认不会自动改住址授权。
8. sample-03直接加入不经待审；sample-invite&joinMode=guest无需登录且公开搜索看不到。
9. viewer=member进入applications应无他人饮食信息或申请留言；仅URL改scenario=approved进入room仍受模型拒绝。
10. 验Tab/Enter/Escape、手机软键盘、长文本及375/390/768/1440布局。真实照片加载、控制台、读屏和裁切仍需实机验证。

## 本批文件和保护

新增：enrollment-model.js、enrollment.js、test-enrollment.mjs、本设计验收文档、screenshots/f2-6/BROWSER_RESULTS.json。
修改：同目录index.html、model.js、detail.js、prototype.js、prototype.css、test-prototype.mjs、capture-browser.mjs、README.md。
所有改动均在docs/f2/prototype/；正式App源码、Google OAuth/Supabase、E1/E2、server、数据库、配置、依赖及既有真实记录不变。未自动提交Git，未开始F3。
