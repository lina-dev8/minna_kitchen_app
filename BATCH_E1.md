# Batch E1 自动翻译验收

本批仅自动翻译，不接入料理生成。Google核心认证和首页布局保持原样。

## 范围与调用

Node后端 POST /api/events/:id/translate，只接收活动内字段位置和目标语言，原文由服务器读取。已批准成员可翻译活动title/description、料理name/desc/steps、采购note。现有任务复用料理name/steps，不创建新任务模型。匿名或未批准成员只可翻译仍在公开招募中的活动title/description。返回之前再次检查当前权限和原文。

后端translation.js通过messages调用：
https://api.cloudflare.com/client/v4/accounts/{ACCOUNT_ID}/ai/run/@cf/qwen/qwen3.8-27b

使用现有CLOUDFLARE_ACCOUNT_ID、CLOUDFLARE_API_TOKEN、AI_MODEL；兼容CLOUDFLARE_AUTH_TOKEN。可选AI_TRANSLATION_DAILY_LIMIT，不要求新增服务或购买。参考官方模型文档：https://developers.cloudflare.com/workers-ai/models/qwen3.8-27b/

模型内容只允许JSON包含sourceLanguage和translation。适配result.response以及result.choices[0].message.content。验证字段、类型、语言码、长度和明显代码格式，显示时仍HTML转义。不能自动保证语义翻译质量。

## 原文与显示

房间和公开详情首次显示告知，用户开启后按个人ja/zh/en语言自动翻译可见文本。默认不开启，不自动发送用户文本。显示AI翻訳与查看原文按钮，失败显示原文，不影响其他业务。采购备注增加手动编辑字段；任务说明是现有料理步骤。

缓存独立于活动JSON，记录original、sourceLanguage（模型检测，不确定为und）、targetLanguage、text、model、sourceHash（SHA256）、status和时间。成功状态缓存；失败只记录计数，前端提示暂不可用并回退。编辑界面始终编辑原文，不把译文保存为正式数据。原文/语言/模型变化使用不同缓存键；旧结果不显示。结构化食材身份、数量、单位、预算、过敏信息及角色不提交翻译接口也不由模型写入。

## 隐私与控制

仅发送单个允许字段，不发送整个活动、成员档案、Cookie或邮箱。拒绝包含已保存完整住址、邮箱、明显Bearer/Cookie/JWT/旧凭证或本服务Token的文本。人为把未知住址或隐私写入说明仍可能绕过规则，因此告知用户勿在公开文字中填写私人信息。翻译不替代隐私审查。

每个活动隔离缓存，查权限先于缓存；只支持单Node进程。缓存最多1000条，储存在SECURE_DB_FILE后缀.translations.json的0600文件。会保留原文和旧译文直到淘汰，没有新增删除管理界面。文件不应公开或提交Git；默认正式路径位于已忽略data/，demo路径位于临时目录。

默认UTC每日100次模型尝试，可配置1至200；调用前持久化预留次数，重启不重置当天计数。用户每分钟最多20次未缓存模型请求（访客按会话、匿名按IP），HTTP另有限流；相同活动/原文/语言/模型并发去重，全局最多3个请求，20秒超时。前端失败等待60秒再试，额度/429返回原文。Provider429冷却60秒，402阻止至下一UTC日。没有自动重试或升级套餐。

本地调用次数上限不是Cloudflare账单金额保证。保持用户已有Free配置，供应商免费额度用尽时允许不可用，不购买服务。统计含UTC日calls/successes/failures/cacheEntries，保存在缓存文件，独立实时检查命令也输出本次临时统计。

## 验证结果

npm test全部通过，新增Provider单元测试使用明确模拟响应，不是真实模型：中文到日/英、缓存/重启、去重、源哈希、异常JSON、超时、429/402/500、日上限/用户限流、存储失败。真实HTTP处理器配模拟Provider验证公开字段限制、无权限私人拒绝、不同账号拒绝、原文冲突、模型不修改业务、失败回退和HTML转义；已有所有业务回归通过。

真实调用执行node check-translation.mjs：配置项存在，模型@cf/qwen/qwen3.8-27b，但本环境没有收到HTTP响应，错误TRANSLATION_NETWORK_FAILED，successes为0。不能报告真实翻译成功；此前用户独立REST200是用户提供的前置结果，不是本批端到端验收。

npm start仍listen EPERM 0.0.0.0:3000，真实浏览器未执行。node --check及单文件演示模块检查通过。没有改.env.local或Google核心代码，未向正式活动写测试内容。

## MacBook集中验收

1. 在项目目录执行node check-translation.mjs。它只发送固定无敏感信息样例，用临时缓存；成功须分别看到真实HTTP200、ja/en译文、模型名称和源哈希。程序不会打印密钥、账号ID或原始响应。失败仅显示错误码。
2. 停止旧3000服务，npm start，访问http://localhost:3000/；或npm run demo使用隔离活动库。不要使用5500/file://。
3. 两个独立浏览器Google账号进入同一活动；B设日语，C设英语，分别阅读告知并开启自动翻译。A填写中文标题、简介、菜名、说明和步骤。应显示真实译文和AI翻訳，点击查看原文。
4. 编辑采购项的采购备注，检查两种语言；确认任务名称和步骤显示译文。切语言、刷新、重复打开，相同内容应命中服务器缓存。
5. 修改原文，应立即显示新原文/翻译中，旧译文不得套用；确认投票、食材数量、预算、角色、任务与采购继续共享原数据。
6. 使用无权限账号访问私人活动翻译接口，应403且不调用模型；匿名只能翻译公开简介字段。测试切私人/取消/移除成员后的权限。
7. 断网或临时将每日上限设1（重启后仅对新的UTC计数状态测试，勿删除正式缓存以重置），失败应原文且报名/投票/采购不受影响。检查控制台、375/390与桌面布局。

待验收：真实模型格式兼容和译文质量、双浏览器自动加载、原文按钮、限额回退、布局、移除时正在进行的翻译权限。未进入E2。规则式助手和食材词典仍不是生成式AI；只有本批翻译接入模型路径。
