# Batch B1：Google OAuth 与本地会话安全

> B2开始时的用户验收记录：真实Google登录、创建活动、退出后重新登录恢复本人活动已通过。不同账号隔离和私人访客邀请手验被用户暂时跳过，仍是未验收风险。下文SDK安装/DNS/EPERM记录属于B1开发过程，不替代当前用户验收结论；B2进度以BATCH_B2.md为准。

## 当前实现与真实验收边界

正式用户使用 Supabase Auth + Google OAuth；私人活动继续允许邀请访客。没有付费 SMTP、自建密码、社区功能或公网部署。

`google-auth.js` 使用官方 `@supabase/supabase-js` 2.119.2：`signInWithOAuth` → PKCE 授权码交换 → `getUser` 服务器核实 → 本站 HttpOnly Cookie。需要 Node.js 22+。该依赖仅在服务器运行，浏览器不加载 SDK，也不读取环境密钥。Supabase/Google access/refresh token 仅短时用于服务器验证，不写活动 JSON 或 localStorage。

自动化测试注入 SDK 边界夹具，不能替代真实 Google 验收。本执行环境 npm registry DNS 请求失败，官方依赖未能安装；监听端口也受 EPERM 限制。不要把代码测试通过或健康检查的配置标记当作 Google 联调成功。

官方说明：
- https://supabase.com/docs/guides/auth/social-sign-in/auth-google
- https://supabase.com/docs/reference/javascript/auth-signinwithoauth
- https://supabase.com/docs/reference/javascript/auth-exchangecodeforsession
- https://supabase.com/docs/reference/javascript/auth-getuser

## “Google login is not configured” 的排查结果与修复

- `.env.local` 已存在且被 Git 忽略。`load-env.mjs` 在 npm start 和直接 node server.js 两种启动方式下统一读取它；不会打印值。已经存在的 shell 环境变量优先，修改文件后需重启服务器。
- 实际 SUPABASE_URL 包含同一项目 REST 子路径。适配器现在仅对合法 Supabase 项目的 `/rest/v1` 和 `/rest/v1/` 做安全归一化，使用同一 HTTPS 项目根地址创建 SDK。不会把 Dashboard 或任意未知路径静默转换。原环境文件没有被改写。
- 缺配置或无效配置的错误只列配置项名称。缺官方 SDK 单独报 GOOGLE_SDK_MISSING，要求 npm install；不再将其混同于缺环境变量。
- `GET /api/health` 返回 authAdapter、googleConfigValid、googleSdkInstalled、googleAuthConfigured 和 googleConfigurationFields，不含密钥或项目地址。emailAuthConfigured=false 仅表示邮箱 OTP 未接入，不代表 Google 登录未配置。
- Node 业务端口由 PORT 决定，默认3000；APP_ORIGIN 应为 http://localhost:3000。5500 Live Server 不提供这些 API，不能用来验收共享或登录。

## MacBook 重启与真实验收

先在旧业务服务器的终端按 Ctrl+C。若找不到该终端，用 `lsof -nP -iTCP:3000 -sTCP:LISTEN` 查进程，再用 `lsof -a -p <PID> -d cwd` 确认它属于本项目，才停止对应进程，不要 killall node。

```sh
cd /Users/lina/Desktop/minna_kitchen_app
node --version
npm install
npm start
```

官方 SDK 已固定版本；首次 npm install 会生成 package-lock.json。当前环境网络限制导致这里未能生成锁文件，不要手工编造锁文件。Node须22或更新版本。

使用 http://localhost:3000/，不要用 file:// 或5500。打开 http://localhost:3000/api/health，核对 authAdapter=supabase-google-pkce-v1、googleConfigValid=true、googleSdkInstalled=true、googleAuthConfigured=true。配置成功不等于真实登录已验收。

本地 `.env.local` 配置项：PORT、APP_ORIGIN、SUPABASE_URL、SUPABASE_PUBLISHABLE_KEY（也兼容旧 anon key）、COOKIE_SECURE。本地HTTP设COOKIE_SECURE=0；HTTPS部署需设1。不需要 Google Client Secret、Supabase Secret/service_role key 或数据库密码进入本 App。Google Client Secret 只留在 Supabase Provider 配置中。

Supabase Site URL：http://localhost:3000。Supabase Redirect URLs：http://localhost:3000/api/auth/callback。Google Authorized redirect URI 是 Supabase 的 `https://<项目引用>.supabase.co/auth/v1/callback`，不是 App 的回调地址。配置时 localhost 与127.0.0.1不要混用。

验收步骤：
1. 点击首页的 Googleでログイン。此入口沿用现有 header/button；主视觉、搜索、活动卡片及样式保持不变。
2. 选择 Google 测试账号，授权后应返回 App 并打开账号/会话弹窗，显示服务端核实的账号和本人活动。
3. 登录后创建活动，编辑菜单、投票、生成采购和认领任务；刷新后仍保留。
4. 从会话弹窗退出，再选同一个 Google 账号登录，应在本人活动列表中找回该活动的主办权限。App退出不会退出Google其他产品。
5. 先作为私人访客主办人创建活动，再登录：确认绑定后，活动与该账号关联。若跳过绑定，登录后可在会话弹窗点击绑定当前活动。绑定要求同时持有该访客授权和服务端验证后的账号。
6. 切换 Google 账号B，不能读取/管理账号A的私人活动。不能凭同名或同邮箱自称恢复旧活动。
7. Safari/独立无痕窗口使用邀请链接免注册加入；验证审核、地址权限、采购、任务、移除和换链仍正常。
8. 检查三语言、浏览器控制台、取消登录、回调过期；不要把带code的回调URL或Cookie粘贴到报告。

## OAuth 事务与账号恢复

- 登录由同源 JSON POST /api/auth/login 启动，沿用CSRF、Origin和限流；callback为GET /api/auth/callback。
- 本站原Cookie保持SameSite=Strict；跨站回调使用独立的 HttpOnly SameSite=Lax 短期Cookie，仅5分钟、一次性、至多200个事务。PKCE verifier仅存在单次SDK客户端的服务器内存中。重启会取消未完成登录，需要重新点击。
- SDK交换授权码后，必须再向所配置的Supabase项目getUser核实身份。仅接受真实Google identity且邮箱已确认的用户，不接受浏览器提交的userId/email/emailVerified。
- 身份键使用Supabase项目来源 + Supabase用户UUID，不按昵称/邮箱匹配。再次登录恢复已绑定账号的活动角色。
- 账号A切到B时清除A的旧成员授权；actorFor即使遇到遗留错误映射，也要求已绑定活动的accountId匹配。不会把旧身份转给B。
- 原访客授权只在有效同浏览器会话下可绑定，绑定前需明确确认。已绑定另一账号、已被移除或登录期间撤销的旧会话不能重新认领。
- 保存失败时不签发新本站Cookie、不提交账号或绑定。供应商JWT不持久化；供应商全局撤销/删除与本站会话的实时Webhook同步尚未实现，本站会话仍按12小时期限与本地撤销控制。
- 邮箱验证码 /api/auth/verify 仍明确未配置。Google OAuth不依赖收费邮件；本地Supabase + Mailpit邮件测试尚未在本环境安装/运行。

## 身份边界

- 新私人活动允许访客主办人和受邀访客，获授权活动通过服务器会话中的 eventId/personId 关联，不能凭一个访客会话读取其他房间。私人住所继续强制主办人审核。
- 正式账号仅接受 google-auth.js 服务器端验证后的身份断言。HTTP 不接受用户自行声明的 accountId、role 或 emailVerified 来升级权限。`acceptVerifiedIdentity()` 是服务器内部适配边界，不是对浏览器开放的认证接口。
- Google登录代码已接入，但本执行环境缺少可安装的SDK和真实浏览器联调条件。测试中的 verified user/Google SDK 是隔离夹具，不代表真实授权成功。
- `POST /api/auth/link-event {eventId}` 要求同时持有已验证账号会话与原活动成员授权，才可将该成员绑定自己的账号；不能绑定别人或覆盖另一账号，绑定不提升活动角色。Google登录保留有效访客授权后，用户可明确绑定，以便新会话恢复已绑定活动。
- 有受信任已验证账号会话时，活动创建/报名关联其 accountId，个人资料修改仅可改自己的 displayName，不能修改邮箱验证状态。未验证账号/普通访客不能报名公开活动。社区成员校验尚未实现，社区创建/报名仍关闭。
- 个人饮食档案和地址继续按已有 publicView 最小化。会话哈希、旧凭证哈希、邀请哈希和内部 accountId 不发送给前端。

## 会话与邀请

- `mk_session` 为256位随机不透明会话值，仅在 HttpOnly、SameSite=Strict、Path=/ Cookie 中发送。本站响应不再包含身份 Token，localStorage 不保存新服务器成员凭证或活动快照。本地演示仍用其隔离的本地数据，不代表真实身份。
- Cookie 的原值不落服务器文件；服务器保存 SHA-256 校验键。账号会话固定12小时，访客会话固定7天；服务端检查 expiresAt，Cookie Max-Age 不是唯一检查。创建/加入/迁移会轮换会话值并保留该浏览器已有授权。
- HTTPS 部署必须设置 COOKIE_SECURE=1（或由直连TLS socket自动启用）。本地HTTP可用非Secure Cookie，不能称为安全的公网传输。服务器不盲信 X-Forwarded-Proto。
- `GET /api/auth/session` 返回当前身份（若有）、期限、非敏感会话列表和 CSRF 值；该 CSRF 值由原始 Cookie 值导出，本身不是身份凭证。所有带有效 Cookie 的 POST 必须携带 X-CSRF-Token，保留 Batch A JSON/Origin/限流检查。
- `POST /api/auth/logout` 立即删除当前服务器会话并清空 Cookie；`POST /api/auth/revoke {sessionId}` 只能撤销自己（或同一正式账号）的会话。会话撤销保存失败时不假报成功。
- 移除成员会在同一个持久化事务中清除其所有会话对应的活动授权和旧凭证校验；该账号其他活动的权限不受影响。异步请求读完 body 后重新检查权限，不能趁撤销提交旧操作。
- 新邀请是独立的256位 secret，以 `?e=<eventId>&invite=<secret>` 分享。服务器只保存哈希、版本和7天期限。邀请不是成员登录凭证，受邀人仍需昵称/头像和活动要求的审核。
- 主办人可在原邀请弹窗撤销旧邀请并换链；`POST /api/events/:id/invite {expectedVersion}` 做版本检查。换链不移除已批准成员，但旧链接不能新增成员或继续读取邀请概要。过期链接同样拒绝。低权限邀请值可保存在本机以便主办人再次复制；若丢失只能重新签发，服务器不能恢复明文邀请。
- 旧活动的旧链接为兼容暂时允许，直到主办人第一次换链；请对私人活动尽快换链。没有偷偷让旧链接绕过新邀请的撤销规则。

## JSON 存储、迁移与回滚

维持单 Node 进程，暂不迁移 SQLite：活动、账号、会话和邀请都在**同一个版本化安全 JSON 文档**内，成功写临时文件并 rename 后才提交内存，避免跨文件提交半成功。新文件0600，写入临时文件用独占创建。此机制没有多实例锁或 fsync 的断电持久保证，不能当作多服务器数据库；进入正式运营前再迁移 SQLite/托管库。模块边界使后续可替换存储而不用重写菜单业务。

- `DB_FILE`：旧活动文件，只读输入，默认 data/events.json。
- `SECURE_DB_FILE`：新活动与安全文档，默认旧文件同目录下的 secure-store.json。两路径（含规范化/符号链接别名）不能指向同一个文件。
- 新文件存在时只读取新文件；不存在时在内存中转换旧活动，在首个成功修改时写入新文件。不会修改原活动文件，不会因为读取就写盘。损坏或不支持的文件直接拒绝启动，不视为空库。
- 转换保持 eventId、personId、菜品、材料ID、库存、已购记录、actual付款与采购关联。旧成员 token 和 hostToken 转为旧凭证哈希，明文从活动副本删除；新版本仍使用原 event schemaVersion 2，文档本身 storeVersion 1。
- `POST /api/auth/migrate {eventId,token}` 只供旧浏览器一次性证明身份，签发Cookie后删除该成员旧哈希。重放旧凭证失败。旧客户端 X-Access-Token 不能作为持续业务认证方式。
- 前端恢复旧服务器活动时先交换旧 localStorage Token，成功后删除该活动旧 Token/快照。未访问的旧活动凭证暂留浏览器，按活动惰性迁移；没有自动清空所有旧数据导致失联。

可先离线预检/创建新库（目标存在时拒绝覆盖）：

```sh
cd /Users/lina/Desktop/minna_kitchen_app
node migrate-security-store.mjs --source data/events.json --target data/secure-store.json
# 上一条为只读 dry run；确认后执行：
node migrate-security-store.mjs --source data/events.json --target data/secure-store.json --write
npm start
```

也可直接 npm start，由新服务器在内存中转换并在第一次成功写入时落新文件。`session.env.example` 只是模板，npm start 不会自动读取它；可用 shell 环境变量明确指定路径。

回滚：先停服务器，备份整个 secure-store.json 和只读原始文件，在另一个目录检出2910075或检查点b2a85fd，并使用原始 events.json。不要用旧服务器直接读取安全文档；不要把原文件覆盖进新文档。原文件不包含 B1 后新增数据，不能无损回滚 B1 后写入；如需保留这些数据，须另外做业务记录导出/重放。回滚旧服务器会复活旧凭证/旧邀请规则，不能保留本批撤销保证，不能在公网直接这样回退。

## 操作入口与限制

- 房间 → 设置 → 会话安全：查看期限、退出或撤销。邀请弹窗：主办人换链。新增文本覆盖中/日/英，使用现有弹窗和按钮，没有修改首页布局或样式。
- **未注册的访客主办人：Cookie丢失、登出或7天到期后，不能自动恢复主办权限。** 旧凭证只能交换一次。创建弹窗与会话界面已说明；Google登录并绑定后，才能用账号再次找回活动。不要把未绑定的访客身份当作长期账号使用。
- 用户主动撤销不能清除另一浏览器已看过的截图或内存；后端立即拒绝，前端在下一次轮询或刷新清理失效房间（约6.5秒、弹窗关闭时）。
- 旧源文件和阶段备份可能仍含旧明文 Token，虽然不再是新活动的活跃存储，也仍是敏感资料。请私下保管；本批为保护历史不擅自删除。惰性迁移中尚未交换的旧哈希仍可证明身份，强制迁移截止时间需后续与恢复方案一起决定。
- 没有举报/屏蔽、账号删除/导出页面、邮箱变更、供应商撤销Webhook、多因素、无凭据的访客主办人找回、公开搜索或社区。真实Google联调及这些边界未验收，不进入Batch B2。

## 测试

`npm test` 保留原业务/Batch A场景，测试传输层改为模拟浏览器Cookie容器，旧测试里的 token 参数只是测试助手的 Cookie 别名，并非生产 API 仍返回 Token。专项测试使用 raw 响应明确检查没有 Token、Cookie属性、CSRF、到期、登出、主动撤销、移除成员、并发撤销、邀请版本/撤销/过期、跨活动隔离、公开活动的已验证/未验证权限分支、哈希存储、一次性交换、失败不落盘、迁移CLI不覆盖以及重启读取。

已验证用户仅在隔离状态内从可信适配器断言夹具产生。真实Google授权和供应商验证邮件尚未测试；工具环境真实浏览器/网络端口验证仍受限制，不计为通过。
