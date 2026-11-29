# E2 explanation 精准校验修复

基线669e48b。用户真实测试已证明HTTP200、finishReason:stop、870 completionTokens、573 content chars，失败在model_schema/explanation。没有截断证据，本次保持2200上限、60秒E2超时、原额度和人工确认机制，不提高Token或补写内容。

## 原校验全部条件与问题

explanation原先必须：对象且恰有ruleCode/text；ruleCode属于实际触发规则；text为非空字符串、trim后非空、原始长度不超过650；只能引用实际存在的匿名编号；不含数字/货币、无依据完成/设备/安全声明、不安全格式。所有错误都合并成explanation，无法定位字段。

旧代码没有自动语言识别，语言不符不是原explanation分支的触发条件。也没有固定的“最少日语字数”；短但非空文本原本就允许。此次整体模型文本仅573字符，不能据此猜测是超过650的解释；没有真实JSON，不能确认具体字段。

已复现一个不必要的误判：货币检测无条件拒绝任何“円”，导致正常的“調理を円滑に進めるため、担当者を確認してください。”被拒绝。不能断言Mac原响应一定用了这个词。本次仅在校验副本中排除円滑/円満/円卓这三个非金额词；不改写模型返回文本，金额/数字/事实/引用校验继续存在，一万円、100円、JPY等仍拒绝。

## 细分诊断

新增explanationIndex（从0开始）、validationSection:explanations、validationField，以及白名单actualType、textLength/textTrimmedLength、missingFields、unexpectedFieldCount。未知字段名称、失败文本、原始响应、私人成员数据均不输出。

- explanation_item_type：解释项不是对象。
- explanation_missing_field：缺ruleCode或text，列出已知缺失字段。
- explanation_extra_field：存在额外字段，只输出数量。
- explanation_rule_type / explanation_rule_not_found：依据类型或实际规则枚举不符。
- explanation_text_type / explanation_empty_text / explanation_text_too_long：文本类型、空白、长度问题。
- explanation_unknown_alias / explanation_numeric_literal：未知引用或数字/金额。
- explanation_unverified_claim / explanation_unsafe_format：无依据声明或不安全格式。

语言要求继续通过targetLanguage及明确prompt传达，不把不可靠脚本猜测伪装成语言验证。真实日语质量仍需MacBook验收。

## 输出生成

explanation只有ruleCode/text两个字段，不必改变业务协议。保留确定性事实与允许建议；模型只写解释和建议理由，不负责造事实。本次增加allowedExplanationRuleCodes，并在prompt明确恰好两个字段、string而非数组/对象、短的目标语言句子、不编号/不报价。Schema保持所有必填字段、实际依据枚举、additionalProperties:false，补齐非空白pattern和字段说明。原建议目标、负责人、依据及权限校验不删除。

E2契约版本更新，避免继续使用旧prompt缓存；E1请求、翻译解析、缓存键和环境变量不变。共享诊断扩展只添加白名单元数据。adapter为cloudflare-ai-v4-explanations。

## 测试与结果

先运行原npm test全通过，再加入assistant-explanation-tests.mjs：所有解释错误分类、第二条解释序号、各种JSON类型、空/空白/超长、未知依据/编号、数字货币、已完成声明、HTML、正常円字词及字段白名单。测试确认通过后的模型文本原样保留，诊断不含测试敏感文本。用模拟Cloudflare stop/870指标验证端到端失败阶段和诊断转发；这些是合成夹具，不是用户真实响应。

npm test全部通过，JS语法和git diff --check通过。已有权限、撤权、E1、账本、人工确认测试保留。未改Google、首页、正式活动或密钥。

工程师执行node check-assistant.mjs ja，显示v4 adapter但仍TRANSLATION_NETWORK_FAILED/request/httpStatus:null。不能算修复后的真实AI成功，也不推翻Mac已取得HTTP200的事实。

## MacBook下一步

cd /Users/lina/Desktop/minna_kitchen_app
node check-assistant.mjs ja

确认adapter为cloudflare-ai-v4-explanations。成功仍须HTTP200、status:analyzed及真实日语内容；若失败，新的explanationIndex/validationField/validationReason可精确定位，不需上传原始私密文本。结构失败继续显示规则助手，不包装AI成功。网页版需重启Node加载后端变更，CLI无需先开3000。
