# F2-5 图片来源与加载边界

本原型引用真实摄影素材，不使用AI生成图冒充实拍。照片中的人物不是匿名活动的主办人或参加者，不表示其支持本App，也不代表任何一场真实招募。

- 摄影：Gustavo Fring。
- 作品：[People Preparing Food](https://www.pexels.com/photo/people-preparing-food-7489003/)。来源页说明为两人一起制作饺子的厨房场景。
- 素材地址：https://images.pexels.com/photos/7489003/pexels-photo-7489003.jpeg?auto=compress&cs=tinysrgb&w=1600
- 许可：[Pexels License](https://www.pexels.com/license/)，本轮已查阅来源与许可页。不得暗示图中人物为产品代言。
- 用途：搜索卡片与活动详情的共同料理场景图；页面标明“イメージ写真”，所有活动资料仍为匿名模拟数据。

工程环境curl无法解析images.pexels.com，因此没有保存本地照片副本，不能宣称已目视验证照片裁切或本机加载。照片使用外部公开素材链接，在MacBook联网时由浏览器加载；如失败，详情明确说明照片未加载并使用原插画回退，搜索卡片也改标插画，不把回退图称为照片。

原型没有业务API请求。新增的唯一图片外部源是images.pexels.com，CSP仅对img-src开放该域，connect-src仍为none；页面设置no-referrer，不向素材站发送活动文本、报名表单或身份凭据。来源链接由用户主动打开，不自动跳转。

其余assets/*.svg仍是F2-3原创代码插画，保留为离线回退。工程环境图片与浏览器限制不是已证明的正式产品故障。实际照片显示、裁切及390/1440截图需在可运行浏览器的环境验收。
