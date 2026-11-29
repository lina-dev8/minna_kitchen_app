# E2 响应契约修复

基线76dcda3。用户Mac真实结果HTTP200、model_schema、target_or_basis，证明已收到响应并成功解析JSON，不是Token或网络失败。未提供原始模型JSON，不能断言原响应确切哪个字段；也没有把重建的测试样本冒充真实响应。

## 已证明的问题

旧提示只列字段名及现有别名，没有明确每种kind的目标类型和有效的依据组合；校验却要求：料理类目标为menu中的D别名，采购类目标为shopping中的S别名，材料M不能直接当作任务目标。check-assistant合成场景shopping为空，但requirements里存在M1，且规则有unclaimed；这容易诱发模型生成不存在的S目标或用M1作为reviewIngredients目标。

旧target_or_basis合并了三条不同拒绝：目标不存在/类型错误、料理已完成、规则与目标不匹配。缺少原响应，以上是可复现的契约缺口及可能诱因，不是对Mac原始字段的猜测性定论。

## 修复

- 后端从当前事实枚举可支持的(kind,targetAlias,ownerAlias,ruleCode)组合，逐个通过同一个严格校验器。每类最多6个候选，只是允许选项，不是固定AI建议；不虚构人、任务或依据。模型可以不选建议。
- prompt明确D/S/M/P用途、采购为空不可提采购操作、复查材料使用料理D目标；四个引用字段须从同一个候选原样选择，不得混搭；review的ownerAlias必须空字符串。生成reason/uncertainty仍由真实模型完成。
- outputSchema保留全部根字段、解释字段及六个建议必填字段，禁止额外字段，枚举当前引用并用anyOf描述有效组合。作为请求上下文提供给模型。
- E2增加response_format:{type:'json_object'}。模型页列出response_format，JSON Mode官方说明见下方。此模式约束JSON格式，不宣称供应商会代替业务语义校验；最终仍由原严格校验器决定是否接受。
- 响应解析兼容result.response对象，以及原有文本JSON/choices.message.content；对象也走相同Schema，不补字段、不改target、basis、负责人，不从自然语言猜测结果。
- 细分target_not_found、target_completed、basis_not_applicable；脱敏诊断增加suggestionIndex（从0开始）、validationField、targetAlias（只允许匿名编号）、expectedTargetType、suggestionKind、ruleCode。没有原文、私人成员资料或完整请求。
- 记录finishReason、completionTokens、reasoningTokens、modelContentChars（供应商提供时），截断/工具调用/过滤仍拒绝。用户这次不是已知截断证据，继续保留2200上限；prompt建议更短的解释与较少建议，不盲目扩大token费用或自动重试。
- E2缓存改contract版本命名空间，旧记录不删除，避免契约变更后误用。E1请求格式、缓存键、Token配置及权限/额度/人工确认机制不变。

官方参考：
https://developers.cloudflare.com/workers-ai/models/qwen3.8-27b/
https://developers.cloudflare.com/workers-ai/features/json-mode/

## 测试

npm test全部通过；新增assistant-schema-tests.mjs测试“按真实诊断重建的同类错误”，不是原始模型响应：M1误作料理、D1误作采购、shopping为空却引用S1、依据属于另一料理、已完成目标、缺ownerAlias、增加basis字段、截断及不完整JSON。验证所有允许候选均能被原校验器接受、JSON对象/文本封装同样受校验、原文和facts不变、错误输出不回填成建议。

UI测试验证ASSISTANT_INVALID_OUTPUT时没有AI成功数据，规则助手仍可用且业务数据未修改。原Google/翻译/角色/费用/旧数据/撤权测试均保留。

工程师再次运行node check-assistant.mjs ja，当前环境仍在request阶段TRANSLATION_NETWORK_FAILED，没有修复后的真实analyzed证明。用户本次已取得HTTP200的事实保留。

## MacBook复验

在/Users/lina/Desktop/minna_kitchen_app执行node check-assistant.mjs ja；adapter应为cloudflare-ai-v3-contract。成功必须HTTP200、status:analyzed及实际生成的日语内容。若仍校验失败，提供新的脱敏输出即可；它将显示具体第几条建议、字段、匿名目标类型和原因，无需上传原始私密活动JSON。

若response_format在实际服务不可用，明确返回HTTP错误而不绕过校验。失败仍回到规则助手，不包装成AI成功。CLI不需要3000；网页测试需重启Node读取新后端。
