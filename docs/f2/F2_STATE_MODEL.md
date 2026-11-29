# F2-FINAL 状态模型与边界

## 一套贯通状态

`prototype/integration.js` 是F2专用协调器；复用既有模型，不调用真实API、Cookie、GPS、OAuth或Cloudflare。

整合key：`final-{resetEpoch}-{activityId}`，不再因主办人/参加者切换或created-room/my-room页面变化而复制业务store。菜单、采购、任务、时间表、费用、管理仍各司其职，通过协调器衔接；不是生产数据库设计。

| 状态域 | 权威原型模型 | 联动 |
|---|---|---|
| 活动/成员/申请/邀请/地址授权 | admin-model + integration的每活动实例 | EN报名写入后导入同一申请；审批桥接EN并回滚失败 |
| 搜索公开投影 | model.events | syncPublic从管理设置投影；不含地址/申请资料 |
| 新活动与草稿 | create-model/create controller | publish注册公开投影及新的空房间；草稿继续原有保存逻辑 |
| 菜单/投票/整套确认 | menu-model | 同房间共享；确认后导入采购需求；正式菜单变更保留请求流程 |
| 采购/小票 | shopping-model | sources保存料理名称；小票只计一次；不是正式sources ID方案 |
| 分工/执行 | tasks-model | 确认菜单生成草稿，人工审核后成为正式任务 |
| 时间表 | schedule-model引用同一tasks store | 执行状态同步；计划候选与确认分别保留 |
| 结算 | finance-model读取shopping记录 | 新小票即时计入；更正/退款沿用追加记录；不覆盖原小票 |

## 主线匿名数据

活动sample-01：「みんなで餃子づくり交流会」。A=host；B=participant、C=c已批准；D=self待审核；E通过有效模拟邀请申请后分配guest-1。容量6。匿名访客没有房间权限。

初始3道候选菜，保留现有投票规则与选票。主办人一次确认整套，不逐道最终确认。初始两张历史模拟小票共4000円（2450由B付款，1550由A付款、C购买）。未批准D不参加当前正式成员AA分摊；批准后名单联动。主线角色D未申请起点可在工具面板重置。

新建活动从空菜单、空采购和空任务开始，不复制主线已购记录。

## 状态语义

- 报名：notApplied→pending→approved/rejected；withdrawn用于撤回。approved不等于地址授权。
- 菜单：候选/投票→整套确认；确认后通过变更请求，不静默覆盖。
- 采购：assignment none/pending/accepted；购买执行 unbought/shopping/recordPending/bought 等独立。指派未接受不能标已认领。
- 任务：assignment与execution分离；notStarted/inProgress/done/paused；前置任务未完成不能开始。
- 时间表：原计划、建议方案、确认后最新计划、实际执行情况独立。
- 结算：申报已付款与收款确认独立；存在争议与更正历史，不执行真实转账。

## 采购需求导入

已确认菜单requirements按原名称+单位合并；不同单位不擅自换算。导入幂等签名，稳定保留已有商品ID、负责人、小票及实际付款。相同材料已购数量抵扣后只补剩余需求。没有执行正式库存算法、跨单位身份标准化和受控菜单变更后的完整差额处理；不能称为F3采购引擎。

## 生命周期限制

业务状态仅存在当前页面JS内存，同一标签站内切换共享；刷新/新标签重置。角色切换是测试工具，不是认证；不具备跨设备实时同步。未实施持久化导出/导入。旧阶段路由未带integrated=1时仍独立，不能混用并声称数据一致。

## 已知未贯通

完整三语言内页文案、各角色独立资料编辑、非A发起者身份、新活动取消/结束全链路、库存抵扣及已确认菜单变更差额仍需完善。参见验收和F3缺口清单。
