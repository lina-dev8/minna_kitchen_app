# F2-5｜活动详情双端原型验收记录

日期：2026-11-28。仅独立F2原型；未进入F3，未提交Git。

## 交付入口

在Chrome打开：

```text
file:///Users/lina/Desktop/minna_kitchen_app/docs/f2/prototype/index.html?page=detail&activity=sample-01
```

搜索入口为同目录index.html。搜索列表/网格卡片进入详情，返回保留关键词、地区/市区町村/车站等筛选、view及ui；URL刷新可恢复。模拟状态存URL，不是账号权限。

## 已实现的原型

- 390px：顶部返回/分享、主图、名称状态简介、日期地区人数费用语言、内容/流程、主办介绍、参加/饮食注意、场所隐私、固定报名操作栏，避让4项主导航及safe-area。
- 1440px：顶部主导航与面包屑、大幅主图、左侧详情、右侧局部sticky报名卡、返回/分享入口。
- 七种状态：未报名、待审核、已批准、主办人、满员、截止、取消。
- 审核制表单提交后待审核，可用明确模拟按钮批准后进入房间边界示意；直接加入按活动设置直接批准。
- 住址授权与批准独立；仅批准/主办且模拟授权启用才显示虚构集合地点，公开和未批准状态均不显示；不存在任何真实详细地址。
- 固定/预计/未知费用分开；费用承担、取消规则独立弹窗；无实际付款。
- 分享弹窗只复制file原型链接，不含模拟身份/地址授权，不伪装公网邀请；剪贴板失败提示手动复制。
- 都道府县47项；关键词支持市区町村和车站；搜索默认列表、网格切换保留数据。
- 引用Pexels真实共同料理素材；人物不代表活动成员。图片外部加载失败时清楚标示并回退插画，不能称回退为真实照片。

## 实际执行命令及结果

```sh
node --check docs/f2/prototype/model.js
node --check docs/f2/prototype/detail.js
node --check docs/f2/prototype/prototype.js
node --check docs/f2/prototype/capture-browser.mjs
node docs/f2/prototype/test-prototype.mjs
```

全部语法检查退出0。独立测试输出：

```text
PASS: 170 isolated model/handler assertions. Synthetic DOM only; not real browser/layout verification.
```

测试包含原F2-3全部回归和F2-5的状态/规则/模型及处理器测试。**这不是170项真实浏览器测试**，也不是正式App认证、报名或权限验收。没有运行正式npm test，没有启动业务服务器或写入活动数据。

## 真实浏览器与截图

本轮执行：

```sh
node docs/f2/prototype/capture-browser.mjs --f25
```

结果：Chrome退出SIGABRT；`screenshots/f2-5/BROWSER_RESULTS.json`为not-passed、completedChecks为空、screenshots为空。**实际PNG数量为0**。未拍到390或1440截图，不使用静态生成图/插画冒充截图。

照片来源页与许可页已查阅，但工程环境curl无法解析images.pexels.com，没有下载本地照片或目视验证照片。素材采用固定公开图片URL；浏览器截图、照片实际加载及裁切仍须MacBook验收。当前限制不能当作正式App产品故障证明。

## MacBook集中验收

1. 打开index.html，无需npm start。先以390宽度搜索“志木市”，切网格→详情→返回→刷新；检查条件及结果恢复。
2. 打开sample-01，检查全部信息与底部CTA，表单只填虚构昵称、勾选示例规则。提交后应为待审核，不能进入房间。
3. 在下方状态模拟器点击“主催者の承認を再現する（模擬）”，进入房间边界示意；这里不是正式协作房间。
4. 打开sample-03，模拟直接加入，提交后直接批准，无多余待审核步骤。
5. 依次选择满员、截止、取消，检查CTA禁用；直接room URL带pending也应安全说明，不展示模拟房间内容。
6. 打开sample-02的approved状态，详细地址仍隐藏；再勾选独立授权模拟才显示“虚构集合地点”。切回pending应隐藏，即使URL带address=granted也不能显示。
7. sample-01为固定费、sample-02预计费、sample-04未知；打开费用/取消弹窗，不出现假付款或取消成功。
8. 打开分享，链接仅用于本机原型且无scenario/address参数；若剪贴板不可用应提示手动复制，不显示复制成功。
9. 切1440宽度，验证大图、双列、报名卡局部sticky、长文、返回/分享；再验390、375及768，无整体横滚、键盘遮CTA、焦点丢失。
10. 检查照片真实加载及素材标记；断网/屏蔽图片时明确回退；控制台错误与读屏/Tab/Escape需实际记录。

自动生成截图（已有Chrome＋Node，无新依赖）：

```sh
cd /Users/lina/Desktop/minna_kitchen_app
node docs/f2/prototype/capture-browser.mjs --f25
```

成功后输出到screenshots/f2-5/：desktop-detail-1440.png、mobile-detail-390.png、mobile-application-390.png、mobile-pending-390.png、mobile-room-handoff-390.png、desktop-private-approved-1440.png、mobile-share-390.png、mobile-cost-rules-390.png及其他状态截图。只有脚本真正成功生成后，才能报告这些PNG存在。

## 文件与保护边界

修改：docs/f2/DESIGN_SPEC.md；prototype内index.html、model.js、prototype.js、prototype.css、test-prototype.mjs、capture-browser.mjs、README.md。
新增：prototype/detail.js、ASSET_SOURCES.md、本验收记录、screenshots/f2-5/BROWSER_RESULTS.json。

正式App的HTML/CSS/JS、Google/Supabase、E1/E2、server、package、配置及真实数据均不在修改范围。没有加载.env值、运行迁移、重置或启动真实活动脚本。F1文档保持不变。未擅自开发F3，未创建实际报名或执行主办审批。
