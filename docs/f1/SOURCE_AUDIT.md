> F1 只读审计／目标设计，2026-11-28。基线 `50ebfac`，分支 `feature/batch-b2-discovery`。源码证据优先于旧报告。本文不表示浏览器验收通过。未启动服务器、未运行测试、未调用外部服务、未读取环境变量值或真实活动内容。目标路由与新增模型均为设计，尚未实施。

# SOURCE_AUDIT｜真实源码审计

## 1. 范围、版本与证据等级

项目 `/Users/lina/Desktop/minna_kitchen_app`。工作区审计前仅有未跟踪 `.DS_Store`，原样保留。Git 通过 `project_backups/batch-b1-20261125-182745/history.git` 与当前 work-tree 配对；根目录没有普通 `.git`。读取最近提交：50ebfac（开发终端诊断）、9921b61（数字事实验证）、40479d4（解释校验）、669e48b（目标契约）、76dcda3（调用诊断）。未切换分支、未提交。

统一状态：**已实现**＝完整代码和明确数据链；**部分实现**＝存在核心逻辑但缺目标能力；**仅 UI**＝入口存在但不执行业务；**未实现**＝未发现对应实现；**无法确认**＝静态源码不足。与验证等级分开：T＝发现自动化测试源码，本轮未运行；B＝本轮真实浏览器未执行；U＝用户曾报告成功，仅限报告范围。

用户曾确认 B2 创建/搜索/匿名简介/登录报名/审批/房间/双账号提菜投票；E1 CLI 真实翻译、E2 CLI analyzed。真实房间 E2 仍曾报 ASSISTANT_INVALID_OUTPUT，50ebfac 仅加诊断，不能据此认定已修复。账号隔离、访客权限、任务与移动布局不能由用户之前跳过的项目推断通过。旧 AUDIT_STAGE0.md 仍称 E2 未实现，已落后于当前源码，不能作为现状依据。

## 2. 技术与项目结构

| 层 | 真实实现与证据 | 边界 |
|---|---|---|
| 入口 | index.html:1–18，app.js ES Module；offline_demo.html 为另一个内嵌代码的静态快照入口 | 主 App 只有一个 HTML，该快照不由服务器静态白名单提供，不可当主入口当前版本 |
| 页面 | app.js:279–321 appRoot/screen/render/landing；536 handleClickCore | 原生字符串模板＋根节点 innerHTML；无 React/Vue/Express/路由依赖 |
| URL | page=search、activity、e、tab；app.js:291–292、485、536、587–605、660 | pushState，popstate 整页 reload；详情是 URL 可恢复弹窗，不是独立文档 |
| 样式 | styles.css:1、35–59 | 全局旧 tokens、首页 .is-home 覆盖、.room-shell 覆盖共存；后者只包房间 home |
| 服务 | start-server.mjs → load-env.mjs → server.js；server.js:164 | Node>=22，原生 http，默认 PORT=3000，0.0.0.0，前后端同源 |
| 依赖 | package.json | 仅 @supabase/supabase-js 2.119.2；version 仍是0.1.0，不代表 UI 版本 |
| 业务 | logic.js normalizeEvent/applyAction/materialPlan/settlement | 浏览器本地演示和后端复用；不可用页面重构替代 |
| 文件库 | server.js:16–24 commitState；session-security.js:7–8 | 默认 data/events.json 只读旧输入，data/secure-store.json 原子写新库；不是 Supabase 业务数据库 |
| AI存储 | translation.js:34–88 | secure-store.json.translations.json 独立缓存＋计数；存在原文缓存，应按用户内容保护 |
| 身份 | google-auth.js:22–56、session-security.js:9–23 | Supabase Google PKCE＋服务器 getUser；服务端 HttpOnly Cookie、哈希校验、账号与访客边界 |
| 静态资源 | avatars.js、icon.svg、manifest.webmanifest、sw.js | 十二生肖 SVG、用户头像 JSON dataURL；菜图默认 emoji/CSS插画；未发现料理图上传表单 |
| PWA | sw.js:1–4、app.js:606 | 缓存壳和 logic.js，不缓存 API；当前只在 https 注册，localhost http 不会注册；不是离线多人协作 |
| 测试 | tests.mjs＋translation/assistant系列测试、budget-regression.mjs | handler/VM DOM/临时文件/模拟Provider；不等于真实双浏览器或真实模型 |

## 3. 盘点口径与页面数量

**9个可寻址内容视图**：首页 `/`、搜索 `?page=search`、房间7项 `?e=ID&tab=home|menu|shopping|team|settle|schedule|settings`。不是9个HTML文件。另有3个具有页面职责但以弹窗实现的界面：公开详情、创建、我的页面。因此F1列出的12个职责均有对应入口，但不是12个完整独立页面；整套F1目标没有一个页面可仅凭静态审计标成已全部验收。

房间总览有**9个主要业务模块**（以下口径，不统计通用输入框和头像等细粒度组件）：基本信息/成员、待处理摘要、规则助手、E2助手、菜单列表、食材汇总、嵌入采购、料理任务、活动记录。translationNotice/简介/标题是辅助块。其余视图内部模块见矩阵。不要把这些模块重复计算成独立页面。

**18种自绘弹窗内容形态**：13种表单（create、join、addDish、editOrder、recipe、addSupply、editShopping、buy、assignStore、assignDish、addExpense、customShares、editEvent）＋5种非通用形态（fullJoinModal、公开详情/申请、orderDetail、invite、accountModal）。orderDetail 分支调用同一弹窗，不重复计数。登录没有独立自绘登录弹窗：accountModal/创建/公开详情提供Google按钮，随后外跳Google；另有浏览器原生 confirm/alert/prompt，不计18种。

| 页面职责 | 类型、证据 | 当前状态/边界 |
|---|---|---|
| ホーム | A 视图，landing app.js:318 | 已实现真实列表、搜索入口、创建、账号、本地体验；固定日语，不是全站三语首页 |
| 探す | A 视图，searchForm/loadPublicEvents app.js:298–319 | 已实现同源API筛选分页，URL保存筛选；无GPS、不宣称距离 |
| イベント詳細 | C 弹窗，openPublicDetail app.js:320 | 已实现公开简介/申请/状态/入房；不是独立详情页，取消/过期公开详情API404 |
| つくる | C 表单弹窗 app.js:450、515–516 | 已实现草稿/发布/公开必填/共同料理；无分步确认页 |
| マイページ | C accountModal app.js:469–473 | 部分实现账号、主办/参加分组、会话撤销；无独立个人页/资料编辑表单 |
| 料理ルーム概要 | A homeScreen app.js:403 | 部分实现：功能丰富但长页重复菜单/采购/任务，无精简总览结构 |
| メニュー | A menuScreen/orderCard app.js:410、436 | 已实现提案/投票/单菜确认/菜谱审批；F1整套确认未实现 |
| 買い物 | A shoppingScreen app.js:437–438 | 部分实现门店分组/指派/实际费用/库存；独立页缺明显单件认领，商店指派无接受拒绝 |
| 役割分担 | A teamScreen app.js:439 | 部分实现成员审核＋整菜任务；无子任务/我的任务视图 |
| 費用精算 | A settleScreen app.js:440 | 部分实现逐项实支/AA/请客/自定义/历史付款；无小票、结清状态 |
| スケジュール | A scheduleScreen app.js:441 | 部分实现固定4阶段倒推，非任务级排程/设备约束 |
| イベント管理 | A settingsScreen app.js:442 | 部分实现设置/地址开关/账号；审批在team，换链在invite，取消在editEvent，无独立结束/取消规则模型 |

A=同一壳内可寻址视图；B=视图内模块；C=弹层；D=仅入口；E=不存在。命名沿用用户要求，不表示现状已有独立页。

## 4. 前端主要操作与实际链路

通用链 `handleClick → withOperation → modalFor/perform → api → server route → applyAction → commitState → publicView → render`；本地演示走localStorage，不能同步其他设备。所有下表 action 除特殊API外，均 POST `/api/events/:id/action`，payload带适用expectedVersion。按钮是否可见与服务端授权必须同时保留。

| 按钮/操作族 | 前端处理器与源码 | 实际业务/存储 | 状态、测试源码与待验 |
|---|---|---|---|
| 首页探す/搜索框/快捷筛选/底部検索、首页返回 | homeSearch/homeTop，writeSearchRoute，submitHomeSearch，app.js:291–319、538–541 | GET public-events，place/date/theme/language/offset | 已实现；tests.mjs:1503、1644；B |
| 重试/清空/更多/详情/刷新详情/入房 | homeRetry/homeReset/publicMore/publicDetail/refreshPublicDetail/enterPublicRoom | GET public-events / public-events/:id / events/:id | 已实现；错误与空结果区分；tests:1503、1657；B |
| 创建/编辑/发布 | modalFor create/editEvent、publicationMissingFields、recruitmentForm、submitFormCore | POST events；setEvent action；detailsVersion | 已实现；tests:1446、1513；U仅创建/发布流程 |
| 报名/邀请加入/满员刷新 | publicApply/join/refreshJoin/fullJoinModal | POST events/:id/join；approved/pending占位 | 已实现；tests:1420、1454、1463；访客B |
| Google/切换/绑定/退出/撤销 | googleLogin/linkAccountEvent/logout/revokeSession，app.js:579–581 | auth/login/callback/link-event/logout/revoke/session | 已实现；tests:1189、1335、1346；U登录恢复，不推断跨账号安全 |
| 菜品新增/编辑/详情 | addDish/editOrder/orderDetail、orderForm，app.js:429–435、518–522 | addDish/editOrder；dishes[]与version | 已实现dish/drink/food/other；tests Batch4/5、1526；U双人提菜 |
| 投票/确认 | vote/toggleDish，app.js:563–565 | vote切换；selectDish逐条，不生成购物 | 已实现逐菜，整套菜单未实现；tests:997、1420；U投票 |
| 菜谱修改/审批 | recipe/approveRecipe，app.js:455、524、566 | editRecipe写pendingRecipe；approveRecipe应用 | 已实现审批；T；B，不能绕过版本/已确认锁 |
| 食材增删/人工预算/建议草稿 | ingredientEditor/readIngredients/markMaterialManual，app.js:412–427、551–556 | editOrder/editRecipe；稳定ingredient.id | 人工编辑已实现；aiPlaceholder仅UI，adoptAiDraft仅已有建议草稿采用，三个生成接口501 |
| 采购生成/库存 | makeShopping/addSupply/removeSupply，app.js:456、525、572–573 | generateShopping/materialPlan/setPantry/removePantry | 已实现部分库存及多来源，未购过期保留、已购付款不覆盖；tests:1551、1595；B |
| 单件认领/编辑/整店指派 | roomClaimShopping/editShopping/assignStore，app.js:437、457、459、561 | editShopping/assignStore，assigneeId | 部分实现；roomClaimShopping仅总览渲染，整店host-only且立即写，无接受拒绝；T；B |
| 购买/撤销/删除旧项 | buy/undoBuy/removeObsolete，app.js:458、558、574 | buyItem/undoBuy/removeShopping；actual/payerId | 已实现单件，无缺货/替代申请；T；B |
| 整菜认领/主办指派/接受拒绝完成/会做 | claimDish/assignDish/dishTask/setCookingAbility | ownerId/taskStatus/cookingAbility | 已实现整菜；采购负责人不自动成为料理负责人；tests:1513、1595；B |
| 审批/拒绝/移除成员 | approveMember/rejectMember，app.js:568–569 | server action清membership，logic释放未完成任务/未购采购 | 已实现；历史付款保留；tests:1595；真实撤权B |
| 费用/分摊/删除 | addExpense/removeExpense/setSettlement/customShares | expenses、expenseLedger、settlement | 已实现计算，无实际转账/小票/收款回执；T；B |
| 邀请复制/LINE/换链 | inviteLink/copyLink/lineShare/rotateInvite | POST events/:id/invite，7天、版本校验 | 已实现；loopback警告；旧活动legacyInviteAllowed例外，见风险；T；B |
| 地址/审核模式 | toggleAddress/toggleInvite | setAddressVisible/setInviteMode | 已实现，住宅强制审核；T；B |
| 三语 | desktopLang/mobileLang，app.js:658 | mk_lang，仅本机；render() | 核心房间已实现；会重绘清空未提交表单，需实测；T；B |
| E1开关/原文 | toggleTranslation/showTranslationOriginal | POST translate，详情/房间启用，原文alert | 已实现；translation-tests及tests:1619–1663；U CLI不等浏览器 |
| E2咨询/查看/忽略 | askAiCollaboration/reviewAiAdvice/ignoreAiAdvice | POST assistant/explain；确认仍走既有form/action | 已实现代码但真实房间校验失败待诊断；assistant-tests系列，B |
| 本地体验/切换身份 | demo/switchDemo，app.js:511、584 | createDemo/localStorage，不是服务器账号切换 | 已实现单机；start-demo独立临时业务库，复用OAuth外部服务；T；B |
| 消息/社区/匹配 | landing消息disabled准备中 | homeUnavailable仅提示；community枚举后端501 | 消息仅UI；社区功能/匹配/聊天未实现，不作为可用主导航 |

## 5. 服务端接口全表

下表为server.js本次实际分支，非名称推测。POST经过同源写入检查、JSON限制、CSRF（有现存有效会话时）、限流；API不使用跨域通配授权。

| 接口 | 授权/处理 | 持久化/响应 |
|---|---|---|
| GET /api/health | 公开，server.js:54 | 能力标志，不返回密钥 |
| GET /api/auth/session | 当前cookie，可匿名 | 账号安全摘要、本人活动、会话/CSRF，不发原始session token |
| POST /api/auth/login；GET /api/auth/callback | Google PKCE、临时flow、getUser；google-auth.js:29–55 | verified identity→account→issueSession；303返回 |
| /api/auth/verify | 未配置 | 501，非邮箱验证服务 |
| POST /api/auth/logout、revoke | 当前/本人会话 | 删除会话、清cookie |
| POST /api/auth/link-event | 已验证账号＋原活动身份双证明 | 显式关联，不能冒领另一账号活动 |
| POST /api/auth/profile | 已验证本人 | displayName更新；没有前端表单调用 |
| POST /api/auth/migrate | 旧凭证哈希匹配、限流 | 一次迁移，清旧校验信息、Cookie替代 |
| GET /api/public-events[/:id] | 匿名可读，公开＋published＋未来＋sharedCooking | 白名单DTO；筛选、分页、满员状态；详情只限仍在公开招募条件的活动 |
| POST /api/events | invite可访客，public需已验证账号 | newEvent、invite、host session一次commit |
| GET /api/events/:id | 已有身份；或私人有效邀请仅welcome | publicView按角色脱敏；待审核无菜单/采购/支出 |
| POST /api/events/:id/join | public需verified；invite需validInvite | 幂等已有成员、人数上限、pending占位、账号拒绝重入控制 |
| POST /api/events/:id/action | actorFor＋applyAction hostOnly/owner验证 | 草稿验证、版本检查、写盘成功后替换内存 |
| POST /api/events/:id/invite | 已批准主办人＋inviteVersion | 旧邀请失效，已有成员不因此移除 |
| GET /api/events/:id/assistant | 已批准成员 | rules-v1，无LLM，无业务写入 |
| POST /api/events/:id/assistant/explain | 已批准成员，body仅language | E2匿名facts→模型→严格校验；调用后再验身份/sourceHash |
| POST /api/events/:id/translate | 已批准成员；公开招募仅event scope匿名可用 | 白名单取原文/敏感内容拒绝；响应前重查权限与原文 |
| POST /api/events/:id/ai/{ingredients,budget,steps} | 已批准成员，aiRequestContext | 501 AI_NOT_CONFIGURED，仅接口预留 |
| GET 静态白名单 | server.js:155–160 | 只提供8个壳资源；环境/数据/后端文件不公开 |

## 6. 数据一致性、权限与同步

`normalizeEvent` (logic.js:233) 保留旧记录并补 schemaVersion=2、头像、capacity、点单/材料预算等默认值。安全库storeVersion=1独立于活动schemaVersion。`applyAction` (285)先克隆再校验再提交，`commitState` (server.js:24)临时文件0600＋rename后才替换state，失败不提交内存。同步为6.5秒轮询；弹窗打开与本地演示时跳过轮询（app.js:605），因此长时间编辑仍需expectedVersion，不能称实时逐字协作。所有业务都关联同一event.id，切语言不会复制活动。

`publicView` (logic.js:314)不批准只给安全状态；批准成员只看到本人饮食信息，主办人可看全体；地址仅主办人或addressVisible时批准成员可看。`actorFor/liveSession` (session-security.js:10–17)每次校验，移除后服务端拒绝。session原值只在Cookie，JSON存哈希；账号12小时、访客7天；邀请7天且可换链。旧活动legacyInviteAllowed可能仍接受没有新inviteHash的旧链，为兼容例外，不能声称所有历史活动均须安全新链。JSON为单进程方案，无多实例事务/文件锁，水平扩展无法确认安全。

## 7. 多语言、食材与AI

UI `texts/t`＋mk_lang；首页/搜索主要硬编码日语，房间三语。`localizedContent`使用源文绑定/审核过的本地译文，否则原文标识；不是自动翻译。`standardIngredient` (logic.js:115–148)为预设中日英词典，未知按原字符串保留；仅g/kg、ml/L等确定单位换算。份数不自动更改食材量，collaborationAdvice只提醒，需要人工改。

E1 `contentText/translationMarkup/autoTranslateVisible` (app.js:334–367)→translate API→translation.js:57 Cloudflare REST；默认模型@cf/qwen/qwen3.8-27b，可AI_MODEL覆盖，未读当前env所以实际配置无法确认。原文/源语言/目标/模型/hash/状态/时间独立保存；原文变化前后校验；失败回原文；拒绝纯数字/语言码；前端2 worker、单pump，服务端去重/缓存。翻译字段：event.title/description、dish.name/desc/steps、shopping.note、task.name/steps（task实际仍指dishes，非独立任务表）。dish.steps可达4000但翻译入口最大1200，长步骤可能失败回原文。详情recipeContent部分直接esc，不是所有同字段显示位置都接翻译。

E2 `assistantContext`匿名化人数/预算/实际费用/菜单状态/采购任务/材料量/规则code，不发送名字/邮箱/地址/饮食档案；规则diet信息在外发facts排除。`assistantOutputContract/validateAssistantResponse`＋assistant-numbers.js提供确定目标/依据/数字验证，模型仅解释与允许建议，未通过则整次失败回规则。前端review仅开原有确认表单，不直接改数据；忽略是浏览器Map瞬时状态。E2并不是菜谱/预算生成器。

缓存键含活动、hash、语言、模型，E2另有contract版本；UTC每日默认共享100次（配置上限200），E2子上限20；用户20次/分、总并发3；E1超时20秒、E2 60秒；429/402冷却。缓存1000项，写失败AI不可用但不改业务库。计数/限流为单进程，不是多机配额服务。日志assistant-diagnostics.js仅NODE_ENV=development，错误摘要不返回普通浏览器；真实房间失败根因仍需脱敏日志，不能宣称已修复。

## 8. 缺陷、目标缺口与风险（只记录）

| ID/级别 | 事实/根因证据 | 影响与建议 |
|---|---|---|
| R01 P1 | homeScreen嵌套menu/shopping/tasks；room-shell仅nav=home，app.js:289、403 | 总览冗长、子视图视觉不同；先复用renderer再分离摘要与细节，不重写action |
| R02 P1 | 单菜selectDish＋独立makeShopping，logic.js:342、350 | 无整套确认事务；后续需菜单版本、影响预览与已购保留，不用UI循环多次写假装原子 |
| R03 P1 | assignStore/editShopping直接改assignee，logic.js:352–353 | 未建采购邀约/接受拒绝；总览才显示单件认领；需扩展状态与并发规则 |
| R04 P1 | expenseLedger仅shopping/pantry/expenses，logic.js:364 | 无小票关联去重；手工杂费与已购可人为重复；小票上线前必须设计唯一计费来源 |
| R05 P1 | scheduleScreen四个规则时间，logic.setSchedule仅改datetime | 无任务级时间/依赖/设备/顺推/手动排程，不能标AI调度已实现 |
| R06 P1 | teamScreen混成员与菜任务；无子任务模型 | 分工/管理需职责拆开但保留ownerId与历史付款 |
| R07 P1 | lang change直接render；modal字符串保留，输入DOM重建，app.js:658 | 未提交输入可能丢失；模态内译文语言可能旧，需浏览器复现后设计草稿保护 |
| R08 P1 | safeReturnPath只保留e/page/invite/activity，google-auth.js:17 | Google返回会丢tab/place/date/theme/language；回到activity后又打开account弹窗可能遮挡原详情；只记录，未经授权不改OAuth核心 |
| R09 P1 | E2真实房间失败报告＋50ebfac仅诊断 | 无法从静态源码确定具体失败字段；获取开发终端日志，严格区分CLI与房间上下文 |
| R10 P1 | source consent、原文和缓存敏感扫描仅模式匹配 | 原文中变体地址/个人资料不能保证自动识别；公开文本需告知/人工检查，不能声称全面DLP |
| R11 P1 | 旧legacyInviteAllowed；取消状态只阻止新报名/批准 | 旧邀请兼容例外；取消不等于撤销全部历史成员访问或禁止所有动作，需明确策略，不能擅自改权限 |
| R12 P2 | accountModal已有活动分组；profile仅API；消息disabled | My独立页及资料编辑待实施；消息不能作为可用导航；community501/匹配不存在 |
| R13 P2 | modal-backdrop/div，没有dialog语义/全套focus trap/Escape，app.js:445等 | 键盘和读屏需F4实测，新增统一弹层规范 |
| R14 P2 | sw注册仅https、缓存v18无旧缓存清理 | 本地PWA与旧壳缓存需验，不是业务数据离线可用 |
| R15 P2 | settings的noCloudAI仍称机器翻译未接入；aiPanel占位与E2并存 | 文案已过时，需明确三类AI能力，避免误导；不在F1修复 |
| R16 P1 | 实际费用可undoBuy；费用无结清标记、取消承担模型 | 不能把计算转账建议当已支付；新UI必须有确认、历史费用不因换任务消失 |
| R17 P2 | create默认area東京 app.js:450，首页已提示GPS未取 | 创建默认值不代表定位；未来建议空值/上次明确选择，不擅改首页设计 |

无法确认：当前运行进程是否为此commit、真实env配置、实际数据库健康、真实账户权限、真实模型各语言质量及移动布局。为避免读取私密数据或触发写入，本轮不请求API、不启动npm脚本、不跑模型/迁移/演示。没有自动修复任何问题。

## 9. 测试证据与待验

已有测试源码：tests.mjs:997房间双VM，1189会话，1335Google injected provider，1420公开招募，1503搜索，1526三语，1551规则，1595隔离演示/端到端handler，1619/1631 E1权限异步，1644–1663 UI路由，1694/1710 E2权限确认；translation-tests、assistant-tests、assistant-schema-tests、assistant-explanation-tests、assistant-numbers-tests、assistant-logging-tests补充Provider/Schema/数字/日志。测试的console文案不是本轮结果。本轮**未运行npm test**；最近上轮50ebfac报告全通过仅为历史证据，不代表本轮执行。

后续F4需真实两个隔离浏览器、三语、375/390/768/桌面，详情返回/筛选/登录续接，权限直接API与撤销，在独立测试库演示，不用正式数据。完整用例与完成标准见 IMPLEMENTATION_PLAN.md。

## 10. 自绘弹层、原生对话框与辅助入口逐项清单

| 形态 | 入口/函数 | 保存或退出行为 | 角色/缺口 |
|---|---|---|---|
| create | modalFor(create) | submitFormCore→POST events；取消closeModal | public验证账号/invite访客；目标独立页 |
| join | modalFor(join) | POST join；full时换fullJoinModal | 安全邀请访客；头像昵称必填 |
| addDish | modalFor(addDish)/orderForm | addDish action | approved；材料/份量/非菜品区分 |
| editOrder | modalFor(editOrder) | editOrder/expectedVersion | 作者或host且未锁 |
| recipe | modalFor(recipe) | editRecipe→pendingRecipe | host或料理owner；另需主办approveRecipe |
| addSupply | modalFor(addSupply) | setPantry | host；免费/计费区分 |
| editShopping | modalFor(editShopping) | editShopping | host/未领任务或本人；不能抢他人任务 |
| buy | modalFor(buy) | buyItem actual/payerId | 采购授权；非小票 |
| assignStore | modalFor(assignStore) | assignStore | host；无指派接受拒绝 |
| assignDish | modalFor(assignDish) | assignDish→pending | host；被指派者后续dishTask |
| addExpense | modalFor(addExpense) | addExpense | host；杂费非小票 |
| customShares | modalFor(customShares) | setCustomShares | host；分摊总额核对 |
| editEvent | modalFor(editEvent) | setEvent/expectedVersion | host；发布验证 |
| fullJoinModal | modalFor(join)/refreshJoin | GET事件刷新余位 | 不自动加入满员活动 |
| 公开详情及申请 | openPublicDetail | 读DTO，publicApply→join，close移除activity | 同一弹窗内嵌申请，非额外页面 |
| 菜品详情 | orderDetail | 阅读/审批/打开编辑；close | 现详情无独立投票按钮，当前不是手机全屏 |
| 邀请 | modalFor(invite) | copyLink/lineShare/rotateInvite | 换链host；本地不产生file邀请 |
| 账号与我的活动 | accountModal | 登录外跳、本人活动链接、登出/撤销 | 现不是独立My页，资料API无编辑UI |

原生confirm用于：AI外发同意/翻译同意、过期购物删除、成员拒绝/移除、保留已购重算、邀请换链、账号绑定及退出撤销。alert用于原文和localhost分享提醒；prompt仅复制剪贴板失败回退。这些不是自绘页面；F3统一弹层时需保留原副作用边界。没有独立Google自绘登录页、聊天/社区/匹配页。

内嵌offline_demo.html（1211行，style与module script内联，screen映射见834、landing864、homeScreen947）是另一份自包含界面代码，不是模块源码的自动运行入口；只读抽查未逐项验证与当前app.js一致。服务器白名单不提供该文件；F3不得编辑/重新生成它覆盖主App，快照与主源码可能偏离。其内部复用的视图不另计入主App9视图数字。

源码静态模板提取到 **63个字面data-act名称**（非按钮实例数量，不含data-nav和动态三元表达式的重复变体）：

`addDish`, `addExpense`, `addIngredient`, `addSupply`, `adoptAiDraft`, `aiPlaceholder`, `approveMember`, `approveRecipe`, `askAiCollaboration`, `assignDish`, `assignStore`, `backhome`, `buy`, `claimDish`, `closeModal`, `copyLink`, `create`, `customShares`, `demo`, `dishTask`, `editEvent`, `editOrder`, `editShopping`, `enterPublicRoom`, `googleLogin`, `homeReset`, `homeRetry`, `homeSearch`, `homeTop`, `homeUnavailable`, `ignoreAiAdvice`, `invite`, `lineShare`, `linkAccountEvent`, `logout`, `makeShopping`, `orderDetail`, `publicDetail`, `publicMore`, `recipe`, `refresh`, `refreshJoin`, `refreshPublicDetail`, `rejectMember`, `removeExpense`, `removeIngredient`, `removeObsolete`, `removeSupply`, `reviewAiAdvice`, `revokeSession`, `roomClaimShopping`, `rotateInvite`, `sessionSettings`, `setCookingAbility`, `setSettlement`, `showTranslationOriginal`, `switchDemo`, `toggleAddress`, `toggleDish`, `toggleInvite`, `toggleTranslation`, `undoBuy`, `vote`。

全部统一在app.js:534–585的handleClick/handleClickCore分派；表单提交另经submitHomeSearch/submitFormCore。动态setCookingAbility/approveRecipe等权限由模板和服务器双重判断。该清单用于F3按钮回归，不把出现名称当作实现完成。
