# 阶段0 源码审计基线

基线3b0374c，2026-11-28。只读源码和Git历史检查后形成，npm test基线全通过。浏览器工具不可用；3000存在Node进程，但不代表加载当前代码或验收通过。下表的“用户B2已验”只代表用户明确报告的范围，其他均不凭报告认定浏览器通过。

实现分类：A=已实现且自动化验证；B=已实现但实网/浏览器未验；C=仅界面；D=未开发。A不代表真实浏览器验证。

| 页面/功能 | 前端入口 | 实际处理器/API | 是否实现 | 自动化测试 | 浏览器验收 | 问题 | 优先级 |
|---|---|---|---|---|---|---|---|
| 首页搜索主按钮/快捷条/底部搜索 | homeSearch | loadPublicEvents → GET /api/public-events | A | 路由/空结果/错误通过 | 用户B2已验搜索 | 筛选未写URL，刷新丢失 | P1 |
| 顶部地区/附近标题 | landing | 硬编码Tokyo/nearby | C | 静态渲染通过不代表正确定位 | 未验 | 未定位仍暗示附近 | P0 |
| 活动卡片 | homeCards | publicRecruitmentView | A | 真实处理器/隐私白名单通过 | 用户B2已验列表 | 字段缺失无防御；独立数字1未复现；无费用说明 | P0/P1 |
| 公开筛选/状态 | place/station/date/theme/language | GET /api/public-events | A | 私人/草稿/取消/非匹配/容量/日期通过 | 用户B2已验基础 | 个人报名状态与招募状态未独立展示 | P1 |
| Google登录/登出 | googleLogin/logout | /api/auth/login/callback/session/logout | A+B | 官方SDK契约、Cookie/CSRF与撤销通过，身份夹具 | 用户B1登录/恢复、B2报名已验 | UI不会主动同步其他标签页身份变化；不改OAuth核心 | P1 |
| 创建/发布 | create/form | POST /api/events | A | 公开必填、草稿、保存失败通过 | 用户B2已验 | 提交无明确进行中状态，可能重复点击 | P1 |
| 报名/审核/房间 | publicApply/approveMember/enterPublicRoom | join/action/GET event | A | 重复/容量/越权/状态/完整链通过 | 用户B2已验 | 我的活动待审批链接对已取消活动会404；部分按钮失败无统一反馈 | P1 |
| 个人中心/我的活动 | 顶部sessionSettings；底部homeUnavailable | accountModal → GET auth/session | A+C | 本人活动恢复与隔离通过 | 重新登录恢复已验 | 底部入口未复用已有账号弹窗；活动未分组 | P1 |
| 消息 | homeUnavailable | 仅提示未开发 | C | 无消息业务 | 未验 | 标签有准备中但仍可点击 | P1 |
| 两个Demo按钮 | demo | 同一createDemo/localStorage | A | 本地恢复/服务器隔离通过 | D1未验 | 两按钮未明确本地单机、不代表多人；npm run demo才是隔离服务器 | P1 |
| 菜单/投票/确认 | addDish/vote/toggleDish | action | A | 旧数据、版本、完整链通过 | 用户B2添加/投票已验 | 确认/编辑需要更明确进行中反馈 | P1 |
| 食材/库存/采购 | makeShopping/editShopping | materialPlan/generateShopping/action | A | 字典、单位、部分库存、已购/付款保留通过 | 未验 | 人工门店/规格仍需核实，未知别名不合并 | P1 |
| 任务/成员移除 | claimDish/dishTask/rejectMember | action/revocation | A | 主办人权限、释放任务、历史费用保留通过 | 未验 | 需要真实双账号集中验收 | P1 |
| 费用/分摊 | settle | expenseLedger/settlement | A | 旧数据、成员移除、无效付款人、保存失败通过 | 未验 | 预算不进入实际账本；不同金额类型应清楚标注 | P1 |
| 时间计划/返回 | schedule/mobile-nav/backhome | 同活动内nav，事件URL e | A | 移动入口与状态通过 | 未验 | 房间子页nav刷新回总览；不影响活动ID | P2 |
| E1翻译 | consent/contentText | POST event/translate → translation.js | A+B | 模拟Provider、权限、异步失效/撤权通过 | 真实模型/浏览器未验 | 数字/语言码也会调用；仅瞬时并发去重，客户端排队重复/过期请求仍有空间 | P1 |
| 规则式助手 | assistantPanel | ruleAssistantProvider/GET assistant | A | 预算/任务/饮食提示/确认通过 | 未验 | 非大模型，不保证食品安全；无精确排程 | P2 |
| E2料理建议 | aiPlaceholder | ai/(ingredients,budget,steps)返回501 | C+D | 未配置状态通过 | 不适用 | 未接入模型，本轮只设计 | P2 |
| 手机/桌面导航 | aside/mobile-nav/home-bottom-nav | 原生路由/房间nav | A+B | 渲染/入口通过 | 375/390/768/桌面均未本轮实测 | 不可把静态CSS检查当布局验收 | P1 |
| 私人/地址/邀请撤销 | invitationPath/addressVisible | invite/session-security/publicView | A+B | 跨活动拒绝、地址脱敏、撤销、移除通过 | 部分安全手验待补 | 公开自填文字可能含手动输入隐私；JSON单进程限制 | P0风险 |
| 持久化/隔离 | npm start/npm run demo | atomic JSON/temp dir | A+B | 真实临时文件重载、隔离配置通过 | 真实重启未验 | demo重启新库；Google服务本身不是独立测试租户 | P1 |

## 执行计划

阶段1仅修正首页文字、字段/费用、筛选URL、我的活动和本地Demo说明及响应式防御，保留绿色/奶油白风格。阶段2补齐提交进行中与失败反馈、活动链接恢复，不改身份策略或付款数据。阶段3限制E1无意义字段、优化去重和限额、验证真实调用；E2只给最小设计。各阶段独立提交与测试。

取消活动不接收新报名/批准，但保留已批准成员查阅历史与账本，这是现有策略；本轮不擅自撤销历史访问。食材/费用/成员数据不迁移，正式数据不作为测试夹具。
