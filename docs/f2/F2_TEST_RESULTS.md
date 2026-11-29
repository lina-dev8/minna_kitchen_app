# F2-FINAL 实际测试记录

执行日期：2026-11-29。范围仅匿名独立原型；未启动真实App、未修改真实数据。

## 自动化

执行全部10个 `docs/f2/prototype/test-*.mjs`，均退出0；合计1261项断言：

| 脚本 | 断言 |
|---|---:|
| test-prototype.mjs | 658 |
| test-enrollment.mjs | 68 |
| test-create-my.mjs | 76 |
| test-room.mjs | 45 |
| test-menu.mjs | 55+6 |
| test-shopping.mjs | 96 |
| test-tasks.mjs | 66 |
| test-schedule.mjs | 49+4 |
| test-finance.mjs | 68+5 |
| test-admin.mjs | 65 |

另对原型36个.js/.mjs执行`node --check`通过。

重跑：
```sh
for f in docs/f2/prototype/test-*.mjs; do node "$f" || break; done
```

新增贯通测试位于test-prototype末尾：A公开报名逐份批准、B邀请E免注册审批、C发布新房间→菜单材料→确认→采购小票→任务执行→时间表→我的活动返回；另测成员地址快照、D后批未授权、独立授权D、无效ID、角色及语言导航。test-shopping新增采购来源导入、已购抵扣、历史记录不变与幂等测试。

此类测试使用Node VM与合成DOM，不证明Chrome渲染或正式服务器安全。正式`npm test`未运行：本轮没有正式业务代码改动，不能声称正式回归已通过。

## 浏览器与截图

实际执行：`node docs/f2/prototype/capture-browser.mjs --final`。
结果：退出1，Chrome启动SIGABRT，completedChecks=[]，screenshots=[]。
证据：`prototype/screenshots/f2-final/BROWSER_RESULTS.json`。

未取得手机或电脑截图。375、390、768、1024、1440宽度的横向溢出、导航遮挡、弹层全屏、视觉与控制台均未验收。runner现已配置14目的地×5宽度，MacBook可重跑；成功后才会生成final-*.png。该runner验证加载、工具可见和横向溢出，不替代三条路径的人工端到端验收。

## 问题分级

| 级别 | 问题 | 状态 |
|---|---|---|
| P0已修 | 首页占位/未统一入口 | 已加首页与独立query目的地；合成测试 |
| P0已修 | 不同页面/身份key复制同活动状态 | 整合模式用活动ID统一key；创建→我的活动返回测试 |
| P0已修 | 菜单需求不能到采购 | 确认后导入，保护已有记录；仍非完整库存引擎 |
| P0已修 | 地址全局授权误覆盖后来成员风险 | 仅当时已批准ID快照；D独立授权测试 |
| P0待确认 | 浏览器实际断链/遮挡与状态错误 | 无法断言为0，待MacBook完整验收 |
| P1未完 | 刷新业务内存重置 | 明示限制；URL条件保留，业务恢复未实现 |
| P1未完 | 全内页三语言覆盖/角色独立资料编辑 | 仅部分文案与基础导航；不得称全站完成 |
| P1未完 | 完整库存与菜单变更差额、活动取消/结束全链路 | 未纳入本轮贯通测试 |
| P2待验 | 各断点间距、图片、焦点和触控细节 | 浏览器受限，未证明符合设计 |

结论：代码与模拟流程有实测证据，但F2最终验收尚不能签字通过，也未开始F3。

## F2-BROWSER追加记录（2026-11-29）

历史1261项是F2-FINAL当时结果。本轮发现旧A/B菜单白名单拒绝canonical C/D/E；先增加失败回归，再在独立原型menu-model/menu控制器中同步approved名单修复。新增16项断言；最终全套 **1277项、10个脚本退出0，36个脚本语法检查通过**。这是模型/合成DOM证据，不是Safari验收。

另用匿名合成DOM/模型探针确认：
- 设置split=host保存后费用仍显示AA：**未解决，REM-01/P0**。
- 删除全部需求后旧未购行仍留在模型：需求差额能力缺口，REM-07；尚无普通UI批准菜单变更完整路径。
- 付款申报、请求确认均不改变净额，正确收款人确认才变化；原两张小票保留。这是模型证据。

本轮尝试Python静态HTTP8765：bind EPERM，未取得HTTP200；Chrome --final：SIGABRT，0浏览器检查/0截图。Safari全部NOT_RUN。新手册提供本机HTTP启动、三路径及五档视口检查与人工记录模板：

- [F2_BROWSER_ACCEPTANCE](F2_BROWSER_ACCEPTANCE.md)
- [F2_REMAINING_ISSUES](F2_REMAINING_ISSUES.md)
- [F2_GO_NO_GO](F2_GO_NO_GO.md)

结论NO-GO；不能因为模拟测试通过而关闭已复现缺口或改写Safari为PASS。未运行正式npm test，未修改正式业务或数据。
