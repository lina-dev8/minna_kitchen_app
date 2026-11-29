# Batch E2 真实模型协作建议

基线a8ab6c5。集中回归独立提交626c9b9；发现预算提醒漏掉杂费和计费库存，另以0ebbbbd修复，只读汇总全部实际费用，不改账本。E2不开发聊天、社区、好友、邮箱或新首页。

## 已连接的功能

房间新增「AIに相談する」（按个人ja/zh/en切换标签）。用户阅读外部处理告知并确认后，POST /api/events/:id/assistant/explain，只接受{language:'ja'|'zh'|'en'}，不接收自由问题、原始prompt或客户端活动快照。

后端取当前活动、确认已批准成员身份，构建匿名事实。Provider返回解释和最多3条建议。UI分开显示规则提醒、确定性金额/人数、AI理由、规则依据及待人工核实信息。普通成员可读；只有主办人显示确认/忽略按钮。

支持assignDish、assignShopping、reviewIngredients、reviewShopping。接受是打开现有分工/采购/菜品弹窗，不是执行；必须再保存。保存仍走原action、主办人权限、成员校验与expectedVersion。忽略仅隐藏本浏览器本次建议，不写活动、不标记完成。活动版本变化后旧建议禁用。

## 实际模型调用

server.js → assistantContext → translationService.analyze → translation.js → Cloudflare REST：
POST https://api.cloudflare.com/client/v4/accounts/{ACCOUNT_ID}/ai/run/{MODEL}

默认模型@cf/qwen/qwen3.8-27b，复用现有AI_MODEL、CLOUDFLARE_ACCOUNT_ID、CLOUDFLARE_API_TOKEN。没有新增环境变量、服务、依赖或套餐。系统指令与匿名facts分开messages发送，stream:false、max_completion_tokens:2200、reasoning_effort:low。支持result.response或result.choices[0].message.content提取。

## 给模型的数据

assistant-context.js构造：
- revision、已批准人数、总预算、全部已记实际支出、待采购总估算/已知部分；金额由expenseLedger/materialPlan计算。
- participants:[{alias:P1,activeTasks}]；没有姓名、邮箱、账号ID。
- menu:[{alias:D1,type,servings,prepMinutes,cookMinutes,status,ownerAlias}]；没有菜名、原始说明或步骤。
- shopping:[{alias:S1,quantity,unit,ownerAlias,dishAliases}]；单位仅白名单，其他为unconfirmed。
- requirements:[{alias:M1,dishAlias,quantity,unit}]；没有原始材料名。
- rules:已触发的非饮食规则code、匿名关联及确定性数值；equipmentConfirmed固定false，表示本项目未记录器具确认。

不把整个活动发给模型，不发送地点/住址、Cookie、Token、姓名、个人资料、饮食备注。饮食规则仍在本地显示，E2不发送dietReview/dietConflict。真实名称仅在返回后通过本地引用映射显示，模型看不到名称中的指令或隐私。

当前上限70成员、25道已选料理、50条未购采购、100条材料需求、序列化上下文20000字符；超出时AI不可用但规则/业务继续。

## 输出与安全

严格JSON且只允许explanations和suggestions。解释项{ruleCode,text}；建议项{kind,targetAlias,ownerAlias,ruleCode,reason,uncertainty}。检查真实触发的规则、存在的匿名编号、获准成员、非完成任务、当前不同负责人、可支持的建议类型、重复建议和文本长度。不接收工具调用、额外字段、HTML/脚本格式或明显绝对安全保证。

生成文案不允许引用金额/数量/时间数值或货币标识；这些数据由后端factsSummary提供给UI。模型不能靠文字生成新商品价格。结构校验不能证明所有解释语义正确，因此始终显示不确定性并要求人工确认；不承诺设备已知或过敏安全。已完成状态来自现有账本/任务，不由AI写入。

请求结束后再次检查当前权限和事实哈希；原文/成员/任务或活动版本变化返回409，失去权限返回403，不返回过期结果。缓存也先过授权。没有新增自动执行API。

## 缓存及额度

复用E1同一Provider实例和0600 sidecar缓存，既有E1缓存键保持兼容。E2用独立assistant-v1命名空间，键含活动/事实哈希（包括版本）/目标语言/模型，缓存命中也验证结构。只在点击时分析，不随语言切换或轮询自动发模型请求。

共享原每日上限（默认100次尝试）、用户每分钟20次未缓存调用、并发去重、最多3并发、E1为20秒/E2为60秒超时、Provider429/402冷却。E2另有UTC每日20次上限，计入共享上限，重启不重置当天计数。HTTP接口另每IP每分钟10次。统计新增assistantCalls/assistantDailyLimit，失败仍计尝试。调用次数不是账单保证，不自动开通付费。

超时、网络、429、无效JSON、错误编号、额度不足或缓存保存失败，均显示“AI暂不可用”，rules-v1及其他功能不受影响。不用固定建议冒充模型结果。材料/预算/做法生成旧按钮仍明确未接入，本批只实现协作解释/建议。

## 测试

npm test全部通过，原登录/邀请/公私权限、费用、E1和演示隔离回归保留。新增assistant-tests.mjs与服务器/UI测试：
- 匿名事实不含原始姓名/菜名/地址/邮箱/饮食；请求只含匿名数据。
- 模拟ja/zh/en请求与响应，编号/schema/数值/已完成任务/恶意输出拒绝。
- 同快照缓存/重启/去重，版本变化换缓存，共享日上限及E2子上限。
- 未登录、其他账号、待审成员拒绝；获准成员可读但不能指派。
- 分析中变化/撤销会话分别409/403。
- 分析/确认弹窗/忽略前零业务写入；主办人通过真实action保存，旧版重提409，已记实际费用保留。
- 模型429/500/超时及UI失败保留规则式助手与原活动。

模拟建议示例（不是实网模型证明）：D1无人负责，规则unassigned；建议P2参与，理由是任务尚无人认领，不确定性要求询问本人意愿和经验。编号由服务器映射回真实料理与成员。

## 实网与浏览器状态

用户已确认MacBook真实E1 Cloudflare HTTP200翻译，保留该验收。工程师执行node check-assistant.mjs ja，用合成匿名事实实际尝试E2：configured:true、模型@cf/qwen/qwen3.8-27b，但未收到HTTP响应，TRANSLATION_NETWORK_FAILED；不当作已证明的产品故障，也不能宣称真实E2成功。

npm start在本环境仍EPERM 0.0.0.0:3000；没有浏览器工具，375/390/768/桌面、真实双账号E2及新共享Provider下E1实网回归未执行。测试全部是明确隔离夹具，不覆盖正式数据。

## MacBook集中验收

1. 停止旧Node，cd /Users/lina/Desktop/minna_kitchen_app，npm start（正常数据）或npm run demo（全新临时活动库）。访问http://localhost:3000/。不要同时占用3000，不用file或5500。
2. 可先运行node check-assistant.mjs ja、zh、en。只使用合成匿名事实与临时缓存，不打印密钥；必须真实HTTP200、status:analyzed并通过结构校验才算各语言真实模型通过。它不是浏览器验收，严格schema拒绝应保留错误码排查，不伪造成功。
3. 两独立浏览器账号进入同一活动；A为主办人、B已批准。创建/确认料理，故意保留未分工料理和无人认领采购，设置份数与人数不同及预算不足。只用演示资料。
4. 各自选择日/中/英，点击AIに相談する并确认告知，查看规则依据、AI理由、不确定性和模型标签。模型未接通应保留规则，不出现虚假建议。
5. B不得看到执行按钮；A打开分工建议，尚未保存前另一会话任务不变。A保存后B刷新/轮询应更新。已有实际费用不变；忽略仅隐藏建议。
6. 再请求相同版本/语言应命中缓存。另一会话修改活动时旧建议禁用；分析过程中移除成员不得收到结果。分别验证私人未授权、待审核及跨活动访问。
7. 模型失败/额度不足仍可菜单投票、采购付款、任务操作；刷新后正常业务数据保留。E1翻译再烟测一次，因为共享Provider有增量扩展。
8. 检查375/390/768/桌面按钮换行、遮挡、控制台。新增样式只限定ai-collaboration卡片，无首页重构。

## 五分钟视频推荐E2场景

前两分钟完成公开活动发现/报名审批、多语言同房菜单投票；第三分钟展示食材汇总和规则问题。第四分钟A点击AIに相談する，展示“规则事实→AI解释→待人工核实建议”，接受一条未分工料理建议，保存前后对比B的任务。最后一分钟展示B执行任务、实际费用保留，切英语/日语并说明外部AI只看匿名事实、失败时仍可协作。录制前先完成真实模型与双浏览器彩排，不把测试夹具/固定示例拍成真实响应。
