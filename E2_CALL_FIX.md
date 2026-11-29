# E2 调用失败 精准修复

基线0996f4a。先运行npm test全部通过，再定位。用户E1在MacBook日语/英语真实HTTP200保留，不修改有效环境配置或认证。

## 可证明故障

旧错误处理对e.code调用可选链startsWith，实际DOMException TimeoutError的code为数字23，AbortError为数字20。注入真正DOMException可精确复现TypeError「e.code?.startsWith is not a function」，导致check-assistant兜底FAILED且httpStatus:null。此前测试使用普通Error伪装name，未覆盖数字code。

这证明错误处理会掩盖真实超时/中止，但不能据此断言Mac当次一定超时。无响应也可能是网络或调用前错误；新诊断用于确认。

E1/E2本来共用REST、Token读取、fetch、messages和响应提取；差异为匿名协作事实/提示、输出上限2200相对1400及E2结构校验。无需新AI系统。E2更长输出原先也只有20秒，本次仅将E2超时设60秒；E1保持20秒。没有自动重试，也不增加额度。

## 修复与诊断

translation.js先检查code类型，正确处理真正DOMException。只输出白名单阶段、HTTP状态、耗时、错误类型、已知网络错误码和固定校验原因；不输出Error.message/stack、URL、原始模型内容、请求、Token或账号ID。

check-assistant.mjs同时检查adapter版本、supportsAnalyze和旧模块不匹配；临时缓存和合成匿名数据保持。预检/请求构造失败有明确错误，不再只报FAILED。API返回同样脱敏诊断供浏览器Network查看。

| 阶段 | 含义/示例 |
|---|---|
| preflight/provider_api | 未配置、存储失败、请求构造失败、旧适配器；尚未请求 |
| request | fetch未收到响应；TRANSLATION_TIMEOUT或TRANSLATION_NETWORK_FAILED |
| http_response | 收到非成功HTTP；保留401/429/5xx等真实httpStatus |
| response_body | 已收HTTP头，读取正文失败/超时 |
| response_json | HTTP200但外层JSON无效，或Cloudflare success:false |
| model_envelope | 缺失文本、tool_calls、finish_reason:length截断 |
| model_json | 模型自然语言或不完整JSON，ASSISTANT_NON_JSON_OUTPUT |
| model_schema | JSON可读但不符合E2结构，ASSISTANT_INVALID_OUTPUT及固定validationReason |
| cache_write | 模型结果已验证但不能安全写缓存，不伪报成功 |

允许单个完整JSON代码围栏（可含json标签）解包后严格校验；不从混合自然语言中拼接JSON，不补字段、不采用截断片段。权限、源版本、建议编号、数值限制、日额度、去重与人工确认机制保持。

## 验证

npm test全部通过，新增assistant-diagnostics-tests.mjs覆盖真正DOMException数值code、网络、HTTP401/429、正文超时、外层JSON、缺失内容、截断、自然语言、错误schema、完整围栏仍需校验、预检/存储失败及日志脱敏；API脱敏回归通过。E1和全部业务测试保留通过。语法和git diff --check通过。

工程师真实尝试node check-assistant.mjs ja：adapter cloudflare-ai-v2-diagnostics，configured:true，supportsAnalyze:true，stage:request，httpStatus:null，TRANSLATION_NETWORK_FAILED，successes:0。没有取得真实E2 HTTP200，不能把模拟Provider成功当真实证明。

MacBook下一条：在项目目录执行node check-assistant.mjs ja。必须同时HTTP200、status:analyzed、真实日语建议才算通过。失败时提供脱敏输出的code/stage/httpStatus/elapsedMs/errorName/validationReason即可，不提供密钥或原始请求。单独CLI无需先启动3000；网页使用须重新启动旧Node服务。
