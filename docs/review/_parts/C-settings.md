# C 区审查报告:设置 / 同步 / 更新 / 备份 / 账号与设备

审查范围:`src/components/` 下 VoiceSettings、RelationalConfiguration、RelationalBackup、RelationalNativeSync、NativeUpdate、StoreSettings、SettingsOverview;`src/voice-player.js`、`src/native-update.js`、`src/notices.js`、`src/store-profile.js`;`src/NativeCashier.vue` 与 `src/OnlineCashier.vue` 的 `#account/#store/#voice/#update` 插槽;为核对布局另读了 `RelationalWorkbench.vue`、`mobile-workspace.css`、`style.css`、`relational-workspace.css`、`useAppUpdate.js`、`ConfirmModal.vue`、`admin/src/views/VoiceSettingsView.vue`、`StoreSettingsView.vue`、`admin/src/main.js`、`android/.../CloudDevicePlugin.java`(下载实现)。
方式:只读,未修改任何源码。行号均为本次打开文件后确认。无法在静态阅读中确认的标注「待验证」。

---

## 0. 前提更正与总体结论

1. **「浏览器与原生共用 max-w-4xl 单栏」只对了一半。** `NativeCashier.vue:26`、`OnlineCashier.vue:25` 确实写了 `max-w-4xl`(896px),但 `mobile-workspace.css:301-303` 在 ≥768px 追加了 `.app-shell .cashier-content { max-width: 672px; }`。该规则未放入 `@layer`,选择器权重也高于 Tailwind 工具类,所以电脑端实际内容宽度是 **672px**,不是 896px(详见 C-02;静态推断,待浏览器实测)。
2. 设置中心在手机与电脑上是同一套「分类列表 → 点进二级页 → 返回设置」的下钻结构(`RelationalWorkbench.vue:82-157`)。手机上合理,电脑宽屏上应改为「左侧分类 + 右侧内容」(C-01)。
3. 全应用在 `mobile-workspace.css:279-283` 强制 `color-scheme: light`,没有深色模式。属于有意决定,下文不再按「深色缺失」逐条报问题。
4. `.app-shell` 下的全局规则(`mobile-workspace.css:46-56`)已把按钮、输入框最小高度抬到 44px、输入框字号抬到 16px、`text-xs` 重映射为 13px、`text-slate-400` 重映射为 `#64748b`。因此页面里写的 `h-10`、`text-xs` 在原生 / OnlineCashier 里实际比源码看起来大。同一组件放到不含 `.app-shell` 的 admin 后台就是另一套尺寸(C-04)。

---

## 1. 跨页面发现(布局、复用、一致性)

### 【C-01】【严重】【操作友好性/美观】设置页在电脑宽屏上仍是手机式「列表 → 二级页」下钻,没有「左侧分类 + 右侧内容」
- 位置:`src/components/RelationalWorkbench.vue:84-91, 94-106, 134-157`;`src/components/SettingsOverview.vue:4-24`
- 现象与证据:
  - `<SettingsOverview v-if="settingsSubTab === 'overview'" … @navigate="settingsSubTab = $event" />`
  - 二级页顶部是 `返回设置` 小按钮加标题条(`:95-106`),整页只有一列,没有按视口宽度分支。
- 对用户的影响:电脑用户每次切换设置项都要「返回 → 点入」两步,屏幕大部分是空白,无法在语音、门店、账号之间快速对照。这是用户反复强调的「手机端和电脑端应该不一样」在设置区的直接体现。
- 建议方向:≥1024px 时把 `SettingsOverview` 常驻为左侧竖向菜单(已有 `settingsGroups` 数据),右侧渲染当前子页,手机保持下钻。

### 【C-02】【高】【美观/操作友好性】桌面端实际宽度被 CSS 压到 672px,与 `max-w-4xl`、底部导航 `max-w-lg`、页内 `max-w-4xl/2xl` 各自为政
- 位置:`src/mobile-workspace.css:301-303`;`src/NativeCashier.vue:26`;`src/OnlineCashier.vue:25`;`src/components/RelationalWorkbench.vue:162-163`;`src/components/VoiceSettings.vue:2`;`src/components/RelationalConfiguration.vue:2`
- 现象与证据:
  - `@media (min-width: 768px) { .app-shell .cashier-content { max-width: 672px; } }`
  - 底部导航容器 `<div class="grid h-16 max-w-lg mx-auto">`(512px)。
  - VoiceSettings 根节点 `max-w-4xl mx-auto`、Configuration 根节点 `max-w-2xl mx-auto`,都在 672px 容器内,实际不起作用。
- 对用户的影响:1440px 宽屏只用了约 47% 宽度,内容区(672)、底部导航(512)、固定 `nav` 横跨整屏边框三者宽度不一致,桌面端看起来像「手机界面放大居中」。
- 建议方向:统一一个桌面端容器策略(≥1024px 放宽或分栏),删除各组件内无效的 `max-w-*`。

### 【C-03】【高】【操作友好性/性能】OnlineCashier 直接复用 admin 的 VoiceSettingsView / StoreSettingsView,关键 props 缺失,行为与原生端不一致
- 位置:`admin/src/views/VoiceSettingsView.vue:2`;`admin/src/views/StoreSettingsView.vue:1-2`;`src/OnlineCashier.vue:64-68`;`src/components/VoiceSettings.vue:460-469`
- 现象与证据:
  - 包装层只传 `:active :api :player :user`:`<VoiceSettings :key=… :active="active" :api="adminApi" :player="voicePlayer" :user=… />`。
  - 因此取默认值:`online` 默认 `true`(没有离线面板和「重新连接」,断网只会在加载 / 保存时报原始错误);`canReadUsers` 默认 `true`(原生端传 `feature('staff')`,`NativeCashier.vue:95`;加载时 `Promise.all([getVoiceConfig(), …getUsers()])`,`VoiceSettings.vue:625`,`getUsers` 失败会让整个语音配置加载失败,待验证服务端对未开通 staff 功能的响应);`copyText` 默认 `navigator.clipboard.writeText`,在非安全上下文下 `navigator.clipboard` 为 `undefined`,`copyValue` 会把 TypeError 原文当提示显示(`:546-549`)。`OnlineCashier.vue:108-111` 写了带中文提示的 `copyText`,却没传给 VoiceSettings。
  - `StoreSettingsView` 不传 `readonly-reason`,`can-edit` 只看角色不看网络。原生端传的是「连接服务器后可修改云端门店设置。」(`NativeCashier.vue:90`)。
- 对用户的影响:同一页面在网页端遇到断网、复制失败、套餐功能受限时,提示质量低于原生端,甚至整页加载失败。
- 建议方向:让包装层补齐 `online / can-read-users / copy-text / readonly-reason`,或把这些适配收敛到一个共享 props 工厂。

### 【C-04】【中】【美观】同一组件在 admin 后台缺少 `mobile-workspace.css`,尺寸与触控规则不同
- 位置:`admin/src/main.js:3-4`;`admin/src/style.css`(仅 88 行);`admin/src/App.vue:111-119`;`src/mobile-workspace.css:46-56`
- 现象与证据:admin 只引入 `./style.css` 与 `../../src/relational-workspace.css`,没有 `mobile-workspace.css`,也没有 `.app-shell` 包裹。
- 对用户的影响:同一 VoiceSettings / Configuration / Backup,在 OnlineCashier 里按钮 ≥44px、输入框 16px,在 admin 里是源码原始的 `h-10`、`text-xs`(12px)、`text-[10px]`。电脑后台与手机收银呈现不一致,属于「依赖全局覆盖规则才好看」的脆弱写法。
- 建议方向:把触控尺寸写进组件自身(或共享的 UI 层),不要依赖 `.app-shell` 覆盖。

### 【C-05】【中】【操作友好性】危险操作混用原生 `confirm()` 与自带的 `ConfirmModal`
- 位置:`src/NativeCashier.vue:213`;`src/OnlineCashier.vue:148`;`src/components/RelationalBackup.vue:71`;`src/components/RelationalConfiguration.vue:311`(另 `RelationalBatches.vue:89,113`、`RelationalMembers.vue:687`、`RelationalPending.vue:59` 同类,超出本区范围)
- 现象与证据:
  - `confirm('确定要退出所有设备吗？所有手机和电脑上的该账号都需要重新登录。')`
  - `globalThis.confirm('将这份已核对的备份恢复到新空账本？')`
  - 更新提示却走 `ConfirmModal`(`NativeCashier.vue:164`,支持 `type: 'danger'`、`alertdialog`、初始焦点,`ConfirmModal.vue:9-30`)。
- 对用户的影响:系统弹窗样式、按钮文案(「确定/取消」)无法区分危险程度,也无法写后果清单;Android WebView 下的外观与应用风格割裂。
- 建议方向:退出所有设备、恢复备份、重读配置统一改用 `ConfirmModal` 的 danger 变体并写清后果。

### 【C-06】【中】【操作友好性】全区没有「未保存离开」保护
- 位置:`src/components/VoiceSettings.vue:26`;`RelationalConfiguration.vue:34`;`StoreSettings.vue:7`;全仓库检索 `beforeunload|onBeforeRouteLeave` 无命中
- 现象与证据:三处都只显示一行小字 `有未保存的修改，返回后可继续编辑`。草稿能保留靠的是 `RelationalWorkbench.vue:109-131` 的 `v-show`,只要切换账号(`:330-337` 清空 `visitedSettings`)、重启应用或网页刷新,草稿就丢,且没有任何拦截。
- 对用户的影响:店主改了很久的套餐或语音文案,误触返回键或刷新网页就丢;在语音页上还会误以为「开关已生效」(见 C-13)。
- 建议方向:对三处表单统一提供「dirty 时离开确认」,网页端加 `beforeunload`,并在设置概览里给有草稿的入口打标记。

### 【C-07】【中】【美观】两套视觉体系并存:`book-*` 全局样式 与 Tailwind 工具类卡片
- 位置:`RelationalBackup.vue:2`、`RelationalNativeSync.vue:2`、`NativeUpdate.vue:2`(`book-panel book-stack`);`VoiceSettings.vue:6,45,82,152`、`RelationalConfiguration.vue:45`、`NativeCashier.vue:62`(`bg-white rounded-2xl border …`);`StoreSettings.vue:2`(`rounded-3xl`)
- 现象与证据:`.book-panel` 圆角 `1.125rem`、渐变主按钮(`relational-workspace.css:78-86, 189-194`);Tailwind 卡片 `rounded-2xl` 加纯色 `bg-emerald-700` 按钮;StoreSettings 又是 `rounded-3xl` 加 `bg-indigo-700`。VoiceSettings 内部离线面板用 `book-panel`(`:3`),其余用 Tailwind。
- 对用户的影响:在同一个设置中心里,备份/同步/更新页和语音/服务页的卡片、按钮、标题字号明显不是同一个设计系统。
- 建议方向:抽出一个设置页卡片 / 表单行 / 主次按钮的共用组件,逐页替换。

---

## 2. SettingsOverview.vue(设置概览)与设置页壳

### 【C-08】【中】【美观/操作友好性】入口缺少状态摘要与徽标,声明的 props 未使用
- 位置:`SettingsOverview.vue:16-21, 31-36`
- 现象与证据:每个入口只显示图标、标题、(仅两项)描述和 `›`;`defineProps` 声明了 `storeName / connectionLabel / cloudOnline` 但模板中从未使用,`import { Settings … }` 的 `Settings` 也未使用。
- 对用户的影响:看不到「语音:已开启/已停用」「有新版本」「有未保存草稿」「授权到期」这类要点,只能逐个点进去看。更新提示依赖通知中心而不是设置入口上的红点。
- 建议方向:把这些 props 用起来,在入口行右侧显示一句状态摘要或徽标。

### 【C-09】【中】【无障碍】按钮的 `aria-label` 覆盖了内容,描述只给两项配置 `aria-describedby`
- 位置:`SettingsOverview.vue:11-12, 19`
- 现象与证据:
  - `:aria-label="entry.title"`
  - `:aria-describedby="entry.page === 'backup' || entry.page === 'batches' ? … : undefined"`;`<small v-if="['backup','batches'].includes(entry.page)">`
- 对用户的影响:读屏用户只听到标题;其余入口的描述(如「播报开关、音色与试听」)被隐藏,视觉用户也看不到,同一份 `description` 数据被浪费。分组标题用 `h3`,但页面上没有对应 `h2`,标题层级跳级。
- 建议方向:去掉多余的 `aria-label`,所有入口都显示描述并通过 `aria-describedby` 关联;分组改成 `h2` 或 `role="group"` 加 `aria-labelledby`。

### 【C-10】【低】【美观/可维护性】`settings-*` 样式在三处重复定义且字号冲突
- 位置:`src/style.css:102-113`;`src/style.css:1335-1349`;`src/mobile-workspace.css:150-156`
- 现象与证据:`.settings-entry-copy strong` 在三处分别是 17px、18px、15px;`padding` 分别是 18px 16px、20px 18px、10px 14px。实际生效的是权重最高、最后加载的 `.app-shell .settings-*`(`mobile-workspace.css`)。
- 对用户的影响:无直接影响,但改任一处都可能没有效果,后续做桌面分栏时容易踩坑。
- 建议方向:合并为一份定义,删除被覆盖的旧规则。

### 【C-11】【中】【操作友好性/无障碍】二级页返回条:按钮被 `busy` 无提示禁用,且标题重复
- 位置:`RelationalWorkbench.vue:95-106`;底部导航 `:168, 182, 195`;`StoreSettings.vue:3`
- 现象与证据:`<button class="settings-back … px-3 py-1.5 text-xs" :disabled="workspace.state.busy" @click="settingsSubTab = 'overview'">`。`workspace.state.busy` 期间(同步、重建、恢复)返回键与三个底部导航按钮同时禁用,没有任何文字说明原因。StoreSettings 页内还有自己的 `<h2 class="text-xl">门店设置</h2>`,与返回条的标题 `currentSettingsTitle` 重复。
- 对用户的影响:正在同步或重建时用户被「锁在」当前设置页,不知道要等多久、为什么点不了。
- 建议方向:busy 时显示一行原因(如「正在同步,请稍候」),或允许在不影响数据的前提下离开。

---

## 3. VoiceSettings.vue(809 行 / 约 41KB)与 voice-player.js

结构:日常区(音色 `:45-80`)→ 播报场景与模板(`:82-149`)→ 试听与音量(`:152-218`)→ 保存栏(`:221-239`)→ 折叠「智能音箱对接」(`:240-290`)→ 折叠「服务商与接口参数」(`:291-451`)。日常项与高级项已经分层,这一点做得对。

### 【C-12】【高】【操作友好性/无障碍】保存成功/失败提示出现在页面顶部,5 秒自动消失,且没有 `role`
- 位置:`VoiceSettings.vue:33-40, 579-587, 221-239`
- 现象与证据:
  - 提示栏在页面上方:`<div v-if="message" class="p-4 rounded-2xl … ">`,没有 `role="alert"/"status"`。
  - `tipTimer = setTimeout(() => { if (message.value === text) message.value = ''; }, 5000);`
  - 保存按钮在 `:221-239`,中间隔着音量、试听、模板等整屏内容。
- 对用户的影响:手机上点「保存播报配置」后,结果显示在屏幕外上方,5 秒后消失,用户可能根本没看到「保存失败 / 配置已被其他页面修改」。读屏也不会播报。
- 建议方向:结果提示放在保存按钮旁或固定吸底的保存栏里,失败时保留并用 `role="alert"`,保存成功后滚动到可见。

### 【C-13】【高】【操作友好性】总开关与场景开关看似即时生效,实际要点保存,状态文案容易误导
- 位置:`VoiceSettings.vue:11-22, 26, 92, 121, 232, 595-598`
- 现象与证据:
  - 开关按钮 `role="switch"` 旁边直接显示 `{{ form.enabled ? '已开启' : '已停用' }}`,点击只改草稿:`form.enabled = !form.enabled`。
  - 「有未保存的修改…」那行是 12px 灰色小字(`book-hint`,`:26`),位于开关下方。
  - 保存按钮 `:disabled="isSaving"`,与 dirty 无关(`:232`)。
- 对用户的影响:收银员/店主把开关拨到「已开启」就离开,实际仍未启用,交易时不会播报,且没有任何警示。
- 建议方向:草稿状态下开关旁显示「未保存」徽标,保存按钮仅在有修改时高亮,或把总开关改成即时保存。

### 【C-14】【中】【操作友好性/性能】单页控件过载,保存栏不吸底,保存按钮在高级配置之上
- 位置:`VoiceSettings.vue:221-239` 与 `:240-451`
- 现象与证据:日常区加模板加试听约 12 个控件;展开两个高级折叠后再增加约 25 个(天猫精灵启停 / 账号 / 密钥 / 设备白名单 / 待绑定音箱 / 校验文件;服务商卡片 / API URL / Key / Model / AppId)。保存栏位于两个折叠块**之前**,不是 `sticky`。
- 对用户的影响:店主展开高级配置改完参数后,要滚回上方才能找到保存按钮;展开状态下页面超过 3 屏。多数店员永远用不到智能音箱和接口参数。
- 建议方向:高级区拆成独立子页(或仅店主可见),保存栏做成 `sticky bottom` 且显示 dirty 状态。

### 【C-15】【高】【无障碍】Fish Audio / HeyGen 服务商卡片是带 `@click` 的 `div`,无法键盘或读屏操作
- 位置:`VoiceSettings.vue:312-315, 333-336`(对比 `:302` 的讯飞卡片是 `button`)
- 现象与证据:`<div @click="selectProvider('fish_audio')" class="p-4 rounded-xl border-2 … cursor-pointer …">`;三张卡片都没有 `role="radio"` / `aria-pressed`,也没有 `:disabled` 视觉(非店主点击只是被函数内部 `return`,`:590`)。
- 对用户的影响:键盘、TalkBack 用户无法选择这两家服务商;非店主看到可点击样式但点了没反应。
- 建议方向:三张卡片统一改为 `role="radiogroup"` 内的 `button`/`radio`,并带 `aria-checked` 与禁用态。

### 【C-16】【中】【操作友好性】切换服务商会静默覆盖草稿并清空已输入的密钥
- 位置:`VoiceSettings.vue:589-593`
- 现象与证据:`Object.assign(form, DEFAULTS[provider], { apiKey: '', appId: … })`,没有确认,也没有「撤销」。
- 对用户的影响:误点另一张卡片就丢了刚粘贴的长密钥和自定义 URL / Model / 音色,只能重输;切回原服务商时密钥栏也不会恢复。
- 建议方向:切换前若有改动给一次确认,或按服务商分别缓存草稿。

### 【C-17】【中】【操作友好性】「取消修改 / 重新加载」无确认,且加载时整个表单被卸载造成页面跳动
- 位置:`VoiceSettings.vue:221-229, 619-623, 44`;`StoreSettings.vue:16, 35-39`
- 现象与证据:
  - 按钮文案在无修改时是「取消修改」,点击直接 `loadConfig`;`loadConfig` 先设 `loaded.value = false`,而表单在 `<fieldset v-if="loaded">`,整块消失再重建。
  - StoreSettings 的「重新加载」同样直接覆盖草稿:`base.value = … form.value = { ...base.value }`。
  - 对比 Configuration 的重读有 `confirm`(见 C-35)。
- 对用户的影响:与「保存」并排的按钮一误触就丢草稿;加载期间滚动位置和折叠状态丢失。
- 建议方向:dirty 时加确认;加载时保留表单并覆盖一层 loading。

### 【C-18】【中】【操作友好性/美观】音量滑块只有 96px 宽,且挤在标题行
- 位置:`VoiceSettings.vue:152-168`
- 现象与证据:`<input type="range" … class="w-24 accent-emerald-600 cursor-pointer" />`,与「音量: 100%」文字一起放在标题行的右侧 flex 容器里;没有 `aria-valuetext`。
- 对用户的影响:手机上 96px 的滑轨很难精确拖到目标值(0.1–1.0 共 19 档),窄屏下标题与滑块可能换行错位。
- 建议方向:滑块独占一行并占满宽度,配 `aria-valuetext="音量 80%"`,可加 −/+ 步进按钮。

### 【C-19】【中】【无障碍】多个输入框的 `label` 与控件没有关联
- 位置:`VoiceSettings.vue:48(播报音色)、60(select 无 aria-label)、368(API 地址)、390(API Key 标签)、419(Model)、442(APPID)`
- 现象与证据:`<label class="text-xs font-bold text-slate-700">播报音色</label>` 后面的 `<select v-model="form.voiceId">` 既没有 `for/id`,也没有包裹,也没有 `aria-label`。API URL、Model、APPID 的输入框同样只靠相邻文字。
- 对用户的影响:TalkBack 聚焦时读不出这几个控件的名称。
- 建议方向:为每个控件加 `id` 与 `for`,或用 `aria-labelledby`。

### 【C-20】【低】【无障碍】关闭提示的「✕」没有可访问名称,提示容器无 `role`
- 位置:`VoiceSettings.vue:39, 212`
- 现象与证据:`<button @click="message = ''" class="text-slate-400 hover:text-slate-600">✕</button>`(`:212` 带了 `type="button"` 但同样无 `aria-label`);全局规则把它抬到 44px 高,但宽度由文字决定,约 20px。
- 对用户的影响:读屏读成「乘号/叉」,触摸时容易点偏。
- 建议方向:加 `aria-label="关闭提示"`,宽度也给到 44px。

### 【C-21】【低】【美观】大量 10px / 11px 微型字号,不受 `.text-xs` 重映射保护
- 位置:`VoiceSettings.vue` 中 `text-[10px]`/`text-[11px]` 共 15 处(例 `:51-57, 76, 322, 369-375, 412`);`RelationalConfiguration.vue:51, 116, 138, 170, 186`
- 现象与证据:`.app-shell .text-xs { font-size: .8125rem }`(`mobile-workspace.css:46`)只覆盖 `text-xs`,`text-[11px]` 不在内;「恢复默认」是 11px 下划线灰字且没有额外内边距,实际点击区只有文字大小(按钮 `min-height:44px` 会撑高,但宽度窄)。
- 对用户的影响:店主眼睛吃力,且这些恰好是「恢复默认」「显示/隐藏」等需要点击的链接。
- 建议方向:最小正文字号定为 12–13px,可点击文字至少 44px 触控区。

### 【C-22】【低】【美观】卡片内边距、阴影、标题字号不统一,并混用 emoji 与 lucide 图标
- 位置:`VoiceSettings.vue:6(p-4)`、`:45(p-4 无阴影)`、`:82/152(p-6 shadow-sm)`、`:241/293/356(p-6)`;emoji 位于 `:28, 36, 187-189, 198, 209, 236, 319, 339`
- 现象与证据:标题有 `text-base font-bold`(`:7`)、`text-sm font-black`(`:84, 154, 295`)、`font-bold`(`:242`)三种;图标一处用 lucide `Volume2`,其余用 🔒✅⚠⏳🔊▶⏹🐟🤖。
- 对用户的影响:同页内卡片「轻重」不一致;Android 各厂商 emoji 字体差异大,在老机型上可能出现方框。
- 建议方向:统一卡片组件和标题等级,图标全部用 lucide。

### 【C-23】【低】【美观/无障碍】开关「停用」态轨道与白色背景对比度不足
- 位置:`VoiceSettings.vue:803`
- 现象与证据:`.voice-switch-track { background: #cbd5e1; }`,在白色卡片上约 1.5:1,低于非文本对比 3:1。旁边有「已开启/已停用」文字,所以不致命。
- 对用户的影响:弱视用户难以一眼分辨开关位置。
- 建议方向:停用态轨道改用更深的灰(如 `#94a3b8` 以上)或加描边。

### 【C-24】【中】【操作友好性】真实交易播报失败对收银员完全静默
- 位置:`src/voice-player.js:72, 95, 222-228`;`src/relational-presentation.js:14-18`
- 现象与证据:
  - `broadcast(type, params, { onError = error => console.warn('语音播报失败:', error.message) } = {})`
  - `announceRelationalSale` 调用 `player.broadcast('consume', …)` 时没有传 `onError`。
  - 自动播放被拦截时的提示(`:224`「请在语音设置中点击试听以激活声音」)只会进 console。
- 对用户的影响:断网、合成超时、浏览器 / WebView 阻止自动播放时,顾客听不到播报,店员也不知道,以为设置已生效。
- 建议方向:失败时在收银界面给一个非阻塞的轻提示,首次被拦截时引导去语音设置点一次试听。

### 【C-25】【中】【性能】播报队列串行、无上限,每次都实时合成,弱网下会积压陈旧播报
- 位置:`src/voice-player.js:100-114, 116-161, 136`;`src/relational-native-session.js:326`
- 现象与证据:`processQueue` 一次只处理一条,每条都 `await this.api.synthesizeVoice(options, …)`,`requestStream` 超时为 `130000`;`this.queue.push` 没有上限,也没有对相同文案去重或缓存音频。结束后还有 `setTimeout(() => this.processQueue(), 300)`。
- 对用户的影响:弱网下一笔播报最长要等 130 秒,后面连续记账的播报全堵在后面,等声音出来时顾客早就离开,且播报内容里的余额已过时。
- 建议方向:队列设上限并丢弃过期项,对同一模板文案按「音色 + 文本」缓存已合成音频。

### 【C-26】【低】【性能/操作友好性】设置页的 `player.stop()` 是全局作用,会连带取消正在排队的交易播报并使配置缓存失效
- 位置:`VoiceSettings.vue:722, 765, 790, 796`;`src/voice-player.js:233-256`
- 现象与证据:`stopPreview()`、`handleSave` 里的 `handleStopPlay()`、保存成功后的 `props.player.stop()`、卸载时 `props.player.stop()`,都调用同一个 `VoicePlayer.stop()`:`this.version++; this.invalidateConfig(); … while (this.queue.length) item.reject(cancelled())`。离开语音页(`watch(() => props.active)`)同样触发。
- 对用户的影响:刚完成一笔交易就切到设置页,正在合成的那条播报会被取消。发生概率低。
- 建议方向:试听使用独立的播放实例或只停止预览条目。

### 【C-27】【中】【性能/可维护性】VoiceSettings 单文件 809 行且静态引入,进入首屏包
- 位置:`NativeCashier.vue:129-136`;`OnlineCashier.vue:79-80`;`RelationalWorkbench.vue:216, 219`(Configuration / Backup 用了 `defineAsyncComponent`)
- 现象与证据:NativeCashier 直接 `import VoiceSettings from './components/VoiceSettings.vue'`(以及 StoreSettings、NativeUpdate、RelationalNativeSync),而同一个设置区的 RelationalConfiguration、RelationalBackup 已经做了懒加载。VoiceSettings 内含服务商选择、天猫精灵、试听、模板编辑四块独立逻辑,约 340 行 script 混在一个 `<script setup>` 里。
- 对用户的影响:未启用语音功能的店也要解析这 41KB 源码;维护时一个小改动要读完整个文件。
- 建议方向:改为 `defineAsyncComponent`,并把天猫精灵和服务商参数拆成子组件。

### 【C-28】【低】【操作友好性】非店主的只读态说明到位,但仍展示整套高级项,智能音箱折叠块对非店主是空的
- 位置:`VoiceSettings.vue:28-30, 240-241, 291-451`
- 现象与证据:提示「您当前以收银员/店员身份登录,仅支持查看与播放已启用的播报。修改…需店主权限」很清楚(做得好);但 `<details class="voice-advanced"><summary>高级配置 · 智能音箱对接</summary><section v-if="isOwner" …>` 对非店主展开后是空白,「服务商与接口参数」也只展示一排禁用输入框。
- 对用户的影响:店员看到无法操作的技术字段,展开后空白,会困惑。
- 建议方向:非店主直接隐藏两个高级折叠块,只保留试听与只读状态。

### 【C-29】【低】【可维护性】遗留死代码
- 位置:`VoiceSettings.vue:45-46, 563-564`
- 现象与证据:`<section class="voice-everyday …">` 内部的 `md:col-span-2` 没有 grid 父容器,scoped 样式里也没有 `.voice-everyday`;`isTesting`、`isPlaying` 两个 computed 声明后从未使用。`src/store-profile.js:20` 的 `readLocalStoreProfile` 全仓库无调用。
- 对用户的影响:无,但容易误导后续修改。
- 建议方向:清理。

### 【C-30】【低】【美观】服务商卡片用视口断点 `sm:grid-cols-3`,在 672px 容器内每列只有约 190px
- 位置:`VoiceSettings.vue:301`
- 现象与证据:`<div class="grid grid-cols-1 sm:grid-cols-3 gap-4">`,`sm` 以视口宽 640px 为界;容器被 C-02 的规则限制后,横屏手机或小窗口下每张卡片含 emoji、名称、域名、「当前选择」徽标,空间紧张。
- 对用户的影响:横屏或平板上卡片内文字挤压换行。
- 建议方向:改用容器查询或 `grid-cols-[repeat(auto-fit,minmax(200px,1fr))]`。

### 【C-31】【中】【操作友好性】「生成新签名密钥」直接覆盖已有密钥,不确认,明文展示
- 位置:`VoiceSettings.vue:255-257, 539-544`
- 现象与证据:`generateSigningSecret()` 立即 `ali.token = generatedSecret.value`,密钥以 `<code>` 明文显示在页面上(`:256`);保存前没有「此操作会使网关现有密钥失效」的提示。文案里还有残留的星号:「* 不能放行所有设备」(`:267`)。
- 对用户的影响:误点后保存会让已配置的天猫精灵网关立即失效,而旧密钥无法找回。
- 建议方向:覆盖已有密钥前确认并说明影响,明文只在生成时展示一次。

---

## 4. RelationalConfiguration.vue(服务与价格)

### 【C-32】【高】【操作友好性】保存结果/错误显示在页面最上方,保存按钮在最下方
- 位置:`RelationalConfiguration.vue:4-11, 222-231, 365-369`
- 现象与证据:错误与成功提示是 `<div v-if="error" role="alert">` 放在 `<section>` 顶部;保存按钮在两个 `fieldset` 之后。服务项目最多 500 行、套餐最多 200 行(`:102, 213`)。
- 对用户的影响:行数多时保存失败(如价格格式、版本冲突)用户看不到,以为已保存。
- 建议方向:保存栏吸底并在其上方显示结果;失败时滚动到错误并聚焦首个无效项。

### 【C-33】【中】【操作友好性】非店主或离线的店主进入页面只见禁用表单,没有任何说明
- 位置:`RelationalConfiguration.vue:45, 111, 224`;`RelationalWorkbench.vue:111`
- 现象与证据:`:owner="owner && profileWritable"`,离线或收银员时 `owner=false`,fieldset 全部 `disabled`,保存按钮 `v-if="owner"` 直接消失。对比 StoreSettings 有 `readonlyReason`(`StoreSettings.vue:4`)。
- 对用户的影响:用户不知道是没权限还是没网,也不知道怎么解决。
- 建议方向:顶部增加与 StoreSettings 同口径的只读原因行。

### 【C-34】【中】【操作友好性】删除服务项/套餐一步到位,没有确认也没有撤销
- 位置:`RelationalConfiguration.vue:91, 202`
- 现象与证据:`@click="form.services.splice(index, 1)"`;按钮是粉红色小 `✕`,与相邻输入框同一行。
- 对用户的影响:误触会直接丢整行,保存前找不回来(只能「重读配置」,而它会丢掉所有其它修改)。
- 建议方向:删除后给出可撤销的提示条,或按钮改为「移除」并二次点击确认。

### 【C-35】【低】【操作友好性】保存按钮禁用没有原因;重读配置无条件弹原生确认
- 位置:`RelationalConfiguration.vue:226, 254, 310-312`
- 现象与证据:`blocked` 汇总了 `busy / !book / state.busy / pending / pendingError`,按钮只是变灰;`reload()` 不看 `dirty`,没有修改时也弹 `confirm('…当前未保存的编辑将清除。')`。
- 对用户的影响:同步未完成时点保存没反应,又不说为什么;没改任何东西也被警告会清除编辑。
- 建议方向:disabled 时显示原因;`dirty` 为假时直接重读。

### 【C-36】【低】【美观】小屏下服务名称输入框只剩约 110px,且表单标签字号 10px
- 位置:`RelationalConfiguration.vue:59-97, 170, 186`
- 现象与证据:行内由名称 `flex-1`、价格 `w-28 sm:w-32`、删除 `w-11` 加 `gap-2`、`p-2.5` 组成;在 360px 宽下(扣除外层 `p-4`、`px-3`)名称输入框约 110px,placeholder「项目名称（如剪发、染发）」会被截断(静态估算,待实机验证)。套餐页标签 `text-[10px]`。
- 对用户的影响:窄屏看不全项目名称,输入长名称时只能看到一小段。
- 建议方向:窄屏改为两行(名称一行,价格与删除一行)。

### 【C-37】【低】【文案】面向店主使用「数据库」等技术词
- 位置:`RelationalConfiguration.vue:16, 229, 365`
- 现象与证据:「正在从数据库加载店内配置…」「正在保存到数据库…」「配置已保存成功,已同步存入数据库。」
- 对用户的影响:店主不关心存储位置,「同步存入数据库」也不是对「是否已生效」的回答。
- 建议方向:改成「正在加载 / 保存…」「已保存,新开单立即生效」。

---

## 5. StoreSettings.vue 与 store-profile.js

### 【C-38】【中】【操作友好性/美观】只读态没有视觉区分
- 位置:`StoreSettings.vue:4, 9-13`;`src/store-profile.js`
- 现象与证据:
  - 原因提示 `<p v-if="!canEdit" class="text-slate-600">` 是无底色的普通文字。
  - 输入框 `class="block border rounded-xl p-3 w-full mt-2"`,没有 `disabled:` 样式;全局 `.app-shell` 也没有统一的禁用外观。
- 对用户的影响:禁用的输入框与可编辑输入框看起来一样,用户会反复点击输入。
- 建议方向:加 `disabled:bg-slate-50 disabled:text-slate-500`,原因提示改为带图标的提示条。

### 【C-39】【低】【美观】StoreSettings 自成一套样式,并与返回条标题重复
- 位置:`StoreSettings.vue:2-3, 15-16`
- 现象与证据:`rounded-3xl`、`text-xl font-black` 标题、`bg-indigo-700` 保存按钮、`rounded-xl p-4` 按钮;应用主色是翠绿(`#167c68`)。`RelationalWorkbench.vue:105` 的返回条已经显示 `门店设置`。
- 对用户的影响:保存按钮是唯一一个靛蓝色,像另一个应用;标题重复浪费一屏首位空间。
- 建议方向:跟随设置页统一卡片组件和主按钮色,去掉页内重复标题。

### 【C-40】【低】【文案】保存失败把内部字段名直接露给用户
- 位置:`src/store-profile.js:13`;`StoreSettings.vue:32-33`
- 现象与证据:`throw new Error('门店设置字段无效：' + key)`,例如「门店设置字段无效:phone」;`catch (e) { error.value = e.message; }`。
- 对用户的影响:提示出现英文字段名,不知道要改哪项。
- 建议方向:把 key 映射成中文字段名,并在对应输入框下方显示错误。

### 【C-41】【低】【操作友好性】保存错误与成功提示在表单上方,「语音欢迎词」类长表单需滚动才见
- 位置:`StoreSettings.vue:5-7` 与 `:15`
- 现象与证据:提示在 `<form>` 之前,保存按钮在底部。该表单只有 5 个字段,问题远小于 C-12 / C-32,仅在手机键盘弹出时才会错过。
- 对用户的影响:低。
- 建议方向:与 C-12 / C-32 一并改成吸底保存栏。

---

## 6. RelationalBackup.vue(备份与恢复)

### 【C-42】【高】【操作友好性】导出、核验、恢复期间没有进度,只有按钮变灰
- 位置:`RelationalBackup.vue:6-13, 43-49`
- 现象与证据:`doFile` 设置 `job.value = controller` 后,界面只表现为按钮 `:disabled="Boolean(job)"` 并出现「停止等待」;没有「正在导出…/正在读回核验…/已处理 N%」,也没有 `message` 的过程态。「停止等待」只是 `job.abort()`,不说明是否会留下半成品。
- 对用户的影响:大账本导出或恢复要等一阵时,用户不知道是卡住了还是正在做,容易重复点击或强退应用;恢复是高风险操作,更需要进度。
- 建议方向:过程态显示阶段与耗时,并说明「停止等待」是否影响已写出的文件。

### 【C-43】【高】【操作友好性/可恢复性】没有「上次备份时间」,也没有定期备份提醒
- 位置:`RelationalBackup.vue:1-26`;`src/notices.js:32-63`;`RelationalWorkbench.vue:145,149`(仅帮助文字)
- 现象与证据:全仓库检索 `lastBackup|backupAt|上次备份` 无命中;系统提醒只有存储错误、同步、欠款、更新,没有「N 天未备份」。帮助页只有「请定期保存并核验外部备份」一句话。
- 对用户的影响:独立离线账本的唯一保障就是外部备份;手机丢失或损坏时没有最近一次备份,店里全部会员余额就丢了。
- 建议方向:记录并展示最近一次成功备份时间,超过阈值时用系统提醒触达。

### 【C-44】【中】【美观/无障碍】错误与状态文字没有任何样式
- 位置:`RelationalBackup.vue:14-15`
- 现象与证据:`<p v-if="message" role="status">…</p><p v-if="error" role="alert">…</p>`;仓库 CSS 中没有按 `[role=alert]` 的样式(检索 `\[role=` 无命中),只有 `.book-alert` 类有颜色。
- 对用户的影响:失败信息与普通说明同色同字号,混在按钮之间很容易被忽略。
- 建议方向:给错误加 `book-alert`(或红色提示条)与图标。

### 【C-45】【中】【文案/操作友好性】向店主暴露哈希、任务号等内部标识,「停止等待」含义含糊
- 位置:`RelationalBackup.vue:12, 18-19, 23`
- 现象与证据:「摘要 {{ review.sourceDigest }}」「原恢复任务 {{ pending.taskId }}。失败或中断后请按原任务号查询。」按钮「停止等待」「核对原恢复任务」。
- 对用户的影响:店主看不懂哪一串需要抄下来,也不知道「停止等待」后任务是否还会继续。
- 建议方向:内部 ID 折叠到「详细信息」,按钮改为「取消并保留任务」之类的明确动作。

### 【C-46】【低】【操作友好性】电脑端只有 Chrome / Edge 能导出
- 位置:`RelationalBackup.vue:7`
- 现象与证据:`<p v-else class="book-muted">请用支持文件保存选择器的 Chrome 或 Edge 导出。</p>`
- 对用户的影响:Firefox、Safari 的电脑用户看到的是一句话,没有可用的备选(如普通下载)。
- 建议方向:提供「下载文件」降级方案(再用读回核验)。

---

## 7. RelationalNativeSync.vue(本机同步)

### 【C-47】【中】【操作友好性】常态下没有同步状态卡片,也没有手动「立即同步」入口
- 位置:`RelationalNativeSync.vue:2, 5, 63-67, 71-79`
- 现象与证据:`<section v-if="showSyncCard">`,`showSyncCard` 只在 `blockedEpoch / syncStatus === 'conflict' / pendingRows.length` 时为真;`label`(「云端已确认/正在同步/当前离线…」)和「检查连接并同步」按钮都在这张卡里。常态下用户只能等 `NativeCashier.vue:275` 的 30 秒轮询。
- 对用户的影响:店员想确认「刚才那笔是不是已经上传」时没有地方看,也不能手动触发。设置页「账号与连接」里同样没有同步状态。
- 建议方向:在账号与连接页常驻一行同步状态与「立即同步」按钮,问题态再展开大卡片。

### 【C-48】【中】【文案/操作友好性】卡片术语偏技术,非店主也能看到完整提示
- 位置:`RelationalNativeSync.vue:7, 11-12, 14, 91-94`
- 现象与证据:「云端账本代际」「本机水位高于同代际云端水位,不能重建。请运维核对数据库目标和恢复记录」「同意用云端账本重建此手机副本」「原账户版本 … 原代际 …」。重建动作只对店主开放(`:61` `canRebuild = props.owner && …`),但提示文字对所有登录用户展示。
- 对用户的影响:店员、店主都难以判断自己该做什么;非店主只能看到一堆无法操作的术语。
- 建议方向:对非店主只展示「请联系店主处理」,店主端给出分步引导,原始字段折叠。

### 【C-49】【中】【操作友好性/性能】重建副本期间进度只有一句话,且全局导航被禁用
- 位置:`RelationalNativeSync.vue:16-19, 120-129`;`RelationalWorkbench.vue:99, 168, 182, 195`
- 现象与证据:`<p v-if="rebuilding" role="status">正在读取并核对云端流水…</p>`;重建期间 `workspace.state.busy` 为真时返回键与三个底部导航按钮同时被 `:disabled` 掉。取消按钮存在(`:17 取消重建`,做得好),但没有已读取多少笔的进度。
- 对用户的影响:大账本重建时界面看上去「卡住」,又无法离开页面。
- 建议方向:显示已读取流水数或估算进度,并说明可安全取消。

### 【C-50】【低】【文案】选项文案有错字
- 位置:`RelationalNativeSync.vue:39`
- 现象与证据:`<option value="manual">已登记，由店主人工作后续处理</option>`,「人工作后续处理」应为「人工后续处理」。
- 对用户的影响:低,但出现在对账关键决策的下拉里。
- 建议方向:修正文案。

---

## 8. NativeUpdate.vue、native-update.js、notices.js(更新)

### 【C-51】【高】【操作友好性】下载更新不能取消、不能断点续传,也没有流量提示和包大小
- 位置:`NativeUpdate.vue:4-10, 93-106`;`src/native-update.js:30-43`;`android/app/src/main/java/.../CloudDevicePlugin.java:227-244`
- 现象与证据:
  - 下载阶段 UI 只有 `<p v-if="job === 'download'" role="status">下载中 {{ progress }}%</p>`,没有取消按钮。
  - 插件端只有 `connection.getResponseCode() != 200` 才继续,未使用 `Range`;临时文件是 `new File(…, UUID.randomUUID() + ".part")`,中断时只在 catch 中删除,进程被杀则残留。
  - 包大小上限 `250 * 1024 * 1024`(`native-update.js:10`),UI 不展示 `manifest.size`,也不检测是否在移动数据网络。
- 对用户的影响:弱网下下载到 90% 中断要从头来;店员在 4G 下一键下载 200MB 可能不知情;想停也停不了。
- 建议方向:增加「取消下载」「显示大小并在移动网络下提示」,插件端支持 `Range` 续传并清理旧 `.part`。

### 【C-52】【高】【操作友好性/性能】离开更新页会丢弃下载结果,回来可能重复下载
- 位置:`RelationalWorkbench.vue:134-140`;`NativeUpdate.vue:24-25, 96, 101-104, 108-113`
- 现象与证据:
  - 更新页使用 `v-else-if="settingsSubTab === 'update'"`,切走即卸载(语音、门店等页用 `v-show` 保留);卸载触发 `onScopeDispose(() => { live = false; })`。
  - 下载完成后 `if (!stillSelected()) return;`(`stillSelected` 含 `live`),不会执行 `file.value = downloaded; save();`。原生下载并未被取消,只是结果被丢弃。
  - 硬件返回键(`NativeCashier.vue:257-263` → `workbench.goHome()` → 回到设置概览)一次就会触发这个卸载。
- 对用户的影响:用户在下载时按一下返回键,下载后台继续跑但应用不记录结果;回来再点「下载并安装更新」会启动第二次下载,两份 `.part` 同时写入,流量与存储双倍消耗。
- 建议方向:把下载状态上移到应用级(或改 `v-show` 保留组件),并在原生层支持取消 / 复用进行中的下载。

### 【C-53】【高】【操作友好性】点「前往更新」或提醒里的按钮会立即开始下载,与文案不符
- 位置:`src/NativeCashier.vue:187, 194`;`NativeUpdate.vue:108-113`;`src/composables/useAppUpdate.js:23-26`;`src/notices.js:59-61`
- 现象与证据:
  - 对话框文字:「是否前往更新？更新无需卸载，现有账本会保留。」按钮「前往更新」。
  - 提醒文字:「可在应用更新页面下载并安装」,按钮「前往更新」。
  - 实际:`function openUpdate() { workbench.value?.openUpdate(); autoStartDownload.value = true; }`,NativeUpdate 在 `watch(…autoStartDownload…)` 里直接 `download()`。`noticeAction('update')` 同样调用 `openUpdate()`(`NativeCashier.vue:187`)。
- 对用户的影响:用户以为是「打开更新页看看」,实际立刻消耗流量并开始下载,且 `beforeInstall` 还会触发一次完整同步(见 C-55)。
- 建议方向:对话框和提醒改写为「立即下载并安装」,或只跳转页面、由用户再点下载。

### 【C-54】【中】【操作友好性】离线时「检查更新 / 下载」按钮禁用却不说明原因,也不显示当前版本与上次检查时间
- 位置:`NativeUpdate.vue:4, 9`
- 现象与证据:`<button type="button" :disabled="busy || !canCheck" …>检查更新</button>`,`canCheck` 来自 `state.online`(`NativeCashier.vue:98`);页面没有「当前版本 x.y.z」「上次检查于…」「已是最新版本」的常驻状态,只有点击后才出现一次性消息。
- 对用户的影响:店员在离线时只看到灰色按钮;即使在线,点完看到「当前没有可用的新版本」后再进来页面又是空白。
- 建议方向:页面常驻显示当前版本、检查结果与时间,离线时说明「联网后才能检查」。

### 【C-55】【中】【操作友好性/无障碍】进度只有文字,每 1% 触发一次读屏;下载前的同步等待没有任何提示
- 位置:`NativeUpdate.vue:8, 98-101`;`CloudDevicePlugin.java:239-240`
- 现象与证据:
  - `<p v-if="job === 'download'" role="status">下载中 {{ progress }}%</p>`,没有进度条;插件每变化 1% 发送一次事件,最多 100 次读屏播报。
  - `download()` 先 `progress.value = 0; await props.beforeInstall();`。`beforeInstall`(`NativeCashier.vue:198-204`)会 `await workspace.sync()`,期间 UI 显示「下载中 0%」,实际还没开始下载。
- 对用户的影响:同步较慢时用户看到 0% 停很久,以为下载坏了;读屏用户被反复打断。
- 建议方向:增加 `<progress>` 条,区分「正在同步待办 / 正在下载」阶段,读屏只播报阶段切换和每 10%。

### 【C-56】【低】【文案】更新说明与存储错误提醒直接拼接原始内容
- 位置:`NativeUpdate.vue:7`;`src/notices.js:38-39, 59-61`
- 现象与证据:`<p v-if="update.notes" class="whitespace-pre-wrap">{{ update.notes }}</p>`,没有长度限制或折叠;存储错误提醒是 `'当前账本无法读取：' + storageError + '。请从有效备份恢复…'`,`storageError` 是底层异常信息。
- 对用户的影响:发版说明过长时撑满屏幕;异常信息可能是英文或技术性文字。
- 建议方向:更新说明限高可展开;存储错误按错误码映射成中文说明。

---

## 9. 账号与设备页(NativeCashier / OnlineCashier 的 `#account` 等插槽)

### 【C-57】【高】【操作友好性/美观】复制设备标识的反馈走页面顶部的常驻「告警」条,且不会自动消失
- 位置:`src/NativeCashier.vue:27, 214, 262, 207-209`
- 现象与证据:
  - 顶部 `<p v-if="message || state.error" class="book-panel book-alert" role="alert">{{ message || state.error }}</p>`(`book-alert` 是琥珀色警示样式)。
  - `copyDevice()` 成功后 `message.value = '设备标识已复制'`;双击返回键的提示也写入同一个 `message`(`:262`)。`message` 只在 `account()` 开始时被清空(`:207`),没有定时清除。
- 对用户的影响:点「复制」后的成功反馈出现在屏幕上方(设置页通常已滚动),且是黄色告警样式;按一次返回键后「再按两次返回键退出应用」会一直显示,直到下次登录/退出操作。读屏用户每次都收到 `alert`。
- 建议方向:反馈改用短时 toast(自动消失、`role="status"`),复制按钮就地显示「已复制」。

### 【C-58】【中】【操作友好性】「退出登录」与「退出所有设备」用同款红色按钮上下相邻,仅后者有(原生)确认
- 位置:`NativeCashier.vue:78-81, 212-213`;`OnlineCashier.vue:53-55, 146-148`;`mobile-workspace.css:146-148`
- 现象与证据:两个按钮都是 `class="account-signout"`(`#b91c1c` 红字、粉红底、48px 高),上下间隔只有一行 12px 灰色说明文字;「退出所有设备」直接 `confirm(...)`。
- 对用户的影响:误点「退出所有设备」的代价是所有手机/电脑被迫重新登录,但视觉上与普通退出无任何层级区分,且确认框是系统小弹窗(C-05)。
- 建议方向:普通退出做次要按钮,「退出所有设备」放入单独的危险区并用 `ConfirmModal` 的 danger 变体确认。

### 【C-59】【中】【一致性】原生与网页的「账号」页是两份手写模板,内容和语义不同
- 位置:`NativeCashier.vue:61-88`;`OnlineCashier.vue:44-62`
- 现象与证据:
  - 原生:`<section>`+`<h3>账号与设备</h3>`,有在线状态徽标、设备标识加复制、授权有效期、仅在线才显示「退出所有设备」(`v-if="!standalone && state.online"`)。
  - 网页:`<div>`+`<h2>账号与连接</h2>`,没有设备标识、授权期、在线状态,「退出所有设备」不判断网络,管理后台链接缺 `rel="noopener noreferrer"`(原生端有,`OnlineCashier.vue:57` vs `NativeCashier.vue:83`)。
  - 设置概览入口的标题是「账号与连接」(`RelationalWorkbench.vue:287`),原生页内标题却是「账号与设备」。
- 对用户的影响:同一个入口两端展示不同,原生端入口名与页内标题不一致。
- 建议方向:抽成共享的 `AccountPanel` 组件,两端只传差异化 props。

### 【C-60】【低】【操作友好性】账号页缺少版本号、服务器地址、最近同步时间,授权到期没有倒计时
- 位置:`NativeCashier.vue:62-87`
- 现象与证据:仅有账号 / 角色 / 设备标识 / 授权有效期(`toLocaleString()`);没有应用版本号、绑定服务器、店名、最近成功同步时间;到期日只是一个日期,没有「N 天后到期」提示。
- 对用户的影响:联系客服排错时店主说不清版本和连接对象;授权将到期没有提前感知。
- 建议方向:增加「关于与诊断」一栏,到期前 7 天用系统提醒或徽标提示。

### 【C-61】【低】【操作友好性】设备标识输入框与外链的可用性待验证
- 位置:`NativeCashier.vue:2, 73, 83`;`OnlineCashier.vue:2`;`mobile-workspace.css:60`
- 现象与证据:根节点带 `select-none`,只有 `code` 与 `.selectable` 被重新允许选中(`mobile-workspace.css:60`);设备标识 `<input … readonly>` 未加 `.selectable`;「打开电脑端商家后台」是 `target="_blank"`,原生 WebView 里是否打开系统浏览器依赖 Capacitor 配置。
- 对用户的影响:若 `select-none` 在该 WebView 中阻止了长按选择,则复制按钮失效时无法手动复制;外链可能无反应。
- 建议方向:对设备标识加 `.selectable`;外链改用 Capacitor `Browser`/`App` 的系统浏览器打开(均待验证)。

### 【C-62】【低】【性能】设置 / 更新期间仍有 30 秒轮询
- 位置:`NativeCashier.vue:275, 218-232`
- 现象与证据:`timer = setInterval(() => { if (document.visibilityState !== 'hidden') void resume(); }, 30000);`,`resume` 每次执行 `heartbeat()`、`workspace.sync()`、`workspace.financial.refresh()`。
- 对用户的影响:前台期间(包括下载 200MB 更新时)每 30 秒三个请求,耗电耗流量;对店面常驻前台的设备尤为明显。
- 建议方向:退避(失败时加长间隔)或在设置 / 下载期间降低频率,优先依赖 `online` 事件与前台事件。

---

## 9A. admin 构建里共享组件的样式缺失核对(对照 `admin/dist/assets/main-BRyNN_Dq.css`)

方法:`admin/dist` 构建于 2026-12-17 09:26,晚于这些组件最后修改(2026-11-26),所以可以代表当前源码。我从组件模板的 `class="…"` 提取全部类名,逐个检查构建产物里是否存在对应的 `.类名{` 选择器(含转义,如 `.gap-1\.5`)。结果:

| 组件 | 模板静态类名数 | 构建产物缺失 | 结论 |
|---|---|---|---|
| VoiceSettings | 约 109(含条件类) | 0 | 完整。原因是 `admin/src/style.css:2` 写了 `@source "../../src/components/VoiceSettings.vue";` |
| StoreSettings | 26 | 2:`bg-indigo-700`、`font-normal` | 保存按钮无背景(C-63) |
| RelationalConfiguration | 139 | 约 50 个 Tailwind 工具类缺失(自定义类与脚本片段已排除) | 布局错乱(C-64) |
| RelationalBackup | 仅用 `book-*` 自定义类 | 0 | 完整,类名来自 admin 已引入的 `relational-workspace.css` |
| RelationalMembers / Ledger / Reports | 不属于 C 区,仅供参考 | Members 缺 `sr-only`、`w-11`、`w-12`、`p-3.5`、`z-40` 等;Ledger 缺 `p-3.5`、`shadow-xs`、`space-y-2.5` 等;Reports 缺 `h-5 w-5`、`py-4`、`rounded-md` 等 | 同类风险,建议 A/B 区审查者复核 |

### 【C-63】【严重】【美观/操作友好性】admin 后台「门店设置」的保存按钮没有背景色,白字落在浅灰底上几乎看不见
- 位置:`src/components/StoreSettings.vue:15`;`admin/src/style.css:2`;`admin/src/App.vue:119`(挂载 `StoreSettingsView`)
- 现象与证据:
  - `<button … type="submit" class="rounded-xl p-4 bg-indigo-700 text-white font-bold disabled:opacity-50">`
  - 构建产物中 `.bg-indigo-700` 匹配数为 0(`admin/src/style.css` 的 `@source` 只列了 VoiceSettings.vue,Tailwind 没有扫描 StoreSettings.vue,而 `bg-indigo-700` 又不在 admin 自己的任何文件里使用)。
  - 页面底色是 `body { background-color: #f8fafc }`(`admin/src/style.css:14`)。
- 对用户的影响:电脑后台店主改完门店名称、电话、地址后,看不到「保存门店设置」按钮(只有 `text-white` 的白字),很可能以为无法保存。这是后台唯一的保存入口。
- 建议方向:把共享组件目录整体加入 `@source`(例如 `@source "../../src/components"`),并在构建后做一次「共享组件类名是否都生成」的检查。

### 【C-64】【高】【美观】admin 后台「服务与价格」页面丢失约 50 个工具类,行布局、隐藏标签、主按钮渐变都不对
- 位置:`src/components/RelationalConfiguration.vue:2, 62-92, 85, 147, 179, 195, 227`;`admin/src/App.vue:105`
- 现象与证据(构建产物中 `.类名{` 匹配数均为 0):
  - `sr-only`(`:65, :76`):本应隐藏的「服务项目名称」「单价（元）」标签会以普通文字显示在每一行输入框前,行内布局被撑乱。
  - `w-28 sm:w-32`(`:75`)、`w-11`(`:92, 203`)、`p-2.5`(`:62, 167`):价格列和删除按钮失去固定宽度,价格框会被名称框挤压或反过来撑宽。
  - `tabular-nums`(`:85, 147, 179, 195`)、`space-y-3.5`(`:45, 111`)、`shadow-xs`、`rounded-md`:金额数字不等宽、区块间距变成 0。
  - `:227` 保存按钮 `bg-gradient-to-r from-emerald-600 to-teal-600 … text-white`:`from-emerald-600` 存在而 `to-teal-600` 不存在,渐变终点变成透明,右半截按钮变成白字落在浅色底上。
  - `max-w-2xl`(`:2`)缺失:admin 里内容不再被限制在 672px,反而更适合宽屏,属于「碰巧变好」,但行为与 OnlineCashier 不同。
- 对用户的影响:电脑后台改价格、套餐的页面看起来是坏的:多出两个孤立的灰字标签,输入框宽度不稳,保存按钮右半不可读。而同一份组件在 App 内(Tailwind 在根项目扫描全部 `src/`)显示正常,所以开发者在手机上看不出问题。
- 建议方向:同 C-63,扫描全部共享组件;另外把 `animate-fade-in`(只定义在 `src/style.css:942`,admin 未引入)与 `sr-only` 这类依赖全局样式的类名收进组件自带的样式。

### 【C-65】【中】【可维护性/美观】admin 的 `@source` 只写死单个文件,新增或改动共享组件会再次静默丢样式
- 位置:`admin/src/style.css:2`;`admin/vite.config.js:5-8`;`admin/src/App.vue:177-183`
- 现象与证据:admin 同时引入 `RelationalMembers/Ledger/Reports/Configuration/Pending/Batches/Backup`(`App.vue:177-183`)与 `StoreSettings`、`VoiceSettings`,但 `@source` 只有 `VoiceSettings.vue` 一行。Tailwind 4 的自动扫描以 `admin/` 为根,不会读取 `../src/components/`。
- 对用户的影响:每次在共享组件里新增一个 admin 没用过的工具类,后台都会静默缺样式;构建和运行都不报错。
- 建议方向:改为目录级 `@source`,并在 CI 里对比「模板用到的类名」与「产物中生成的类名」。

---

## 10. 各页面手机 / 电脑端体验评分(1-5)

| 页面 | 手机 | 电脑宽屏 | 理由 |
|---|---|---|---|
| SettingsOverview + 设置壳 | 4 | 2 | 手机下钻清晰,触控行高 ≥60px;电脑仍是单栏下钻,内容被限 672px(C-01、C-02)。 |
| VoiceSettings(语音播报) | 2 | 2 | 日常/高级分层是对的,但开关语义、保存反馈、过载、卡片键盘不可用(C-12–C-16);电脑端无分栏,表单太窄。 |
| RelationalConfiguration | 3 | 3 | 行内编辑清晰、48px 保存按钮好用;保存反馈在顶部、只读无说明(C-32、C-33);电脑端更适合表格式编辑。 |
| StoreSettings | 4 | 3 | 表单简单、输入框大;样式独立,只读态无区分(C-38、C-39)。电脑端 5 个字段单列尚可。 |
| RelationalBackup | 3 | 3 | 流程严谨(导出读回核验、恢复预览);无进度、无上次备份时间(C-42、C-43),电脑端仅 Chrome/Edge 可导出(C-46)。 |
| RelationalNativeSync | 3 | 不适用(仅原生) | 冲突流程完整,取消重建与复选确认设计谨慎;常态无入口、术语过重(C-47、C-48)。 |
| NativeUpdate | 2 | 不适用(仅原生) | 可校验、可恢复安装,但无取消、无断点、点即下载、离页丢结果(C-51–C-53)。 |
| 账号与设备(原生) | 3 | 不适用 | 信息够用、退出说明清楚;反馈走告警条、危险按钮无层级(C-57、C-58)。 |
| admin 后台复用页(门店设置 / 服务与价格,电脑) | 不适用 | 1–2 | 保存按钮不可见、行布局错乱(C-63、C-64);语音页因 `@source` 单列而完整。 |
| 账号与连接(网页 / OnlineCashier) | 3 | 3 | 精简够用,但缺少设备信息,与原生页不一致(C-59);电脑端同样被限 672px。 |

---

## 11. 做得好的地方

- 语音配置带乐观并发:`saveVoiceConfig(payload, configVersion)`,冲突时提示「配置已被其他页面修改，请重新加载后核对再保存」(`VoiceSettings.vue:751, 770-771`)。
- 语音页离线时整体替换为「联网后可设置语音播报」并提供「重新连接」(`:3`),`v-show` 保留已编辑内容;所有异步加载用 `loadSequence / previewSequence / deviceLoadSequence` 防止过期结果覆盖,卸载时清理计时器并停止播放(`:794-797`)。
- 试听流程细致:合成中、播放中、被浏览器拦截后「播放已合成音频」重试(`:187-191, 709-711`);`VoicePlayer.stop()` 会中止请求、释放 `objectURL`、清空 `audio.src`(`voice-player.js:152-154, 179, 249`)。
- 总开关是规范的 `role="switch"` + `aria-checked` + `aria-label`,触控区 44px(`VoiceSettings.vue:11-16, 802`)。
- 非店主有明确只读说明(`:28-30`);天猫精灵、接口参数折叠为「高级配置」,日常项与高级项分层。
- 备份恢复:导出后读回核验、恢复前预览会员/流水数、已有回执可按原任务号核对、组件卸载时 `abort` 并 `forgetPreview`(`RelationalBackup.vue:6, 16-25, 37`)。
- 同步重建:要求勾选「已核对原待办」才可重建,保留「取消重建」,原单可保存到外部文件并读回核验(`RelationalNativeSync.vue:14-17, 105-111`)。
- 更新安全:清单校验(渠道、包名、版本号、sha256、证书、大小上限、同源 URL、路径格式,`native-update.js:5-14`)、安装前比对已安装版本、`beforeInstall` 先同步并校验待办、`localStorage` 记录已验证安装包以便恢复(`NativeUpdate.vue:27-53, 70-92`)。
- 自动更新提示用 `ConfirmModal`,且只在 `canPrompt` 为真(无进行中的操作)时弹出(`useAppUpdate.js:15-28`,`NativeCashier.vue:162-165`)。
- 退出登录提示「本机账本与待同步记录会保留」,「退出所有设备」说明使用场景(`NativeCashier.vue:79, 81`)。
- 全局触控规范:按钮与输入框 ≥44px、输入框 16px 防缩放、焦点环 3px、`prefers-reduced-motion` 支持(`mobile-workspace.css:49-59, 269-276`)。
- StoreSettings 区分了「只读原因」(离线 / 非店主两种文案),`dirty` 才允许保存(`StoreSettings.vue:4, 15`,`NativeCashier.vue:90`)。

---

## 12. 待验证事项

1. C-02:在浏览器实测 ≥768px 下 `.cashier-content` 的 computed `max-width`(静态推断为 672px)。
2. C-03:服务端对未开通 `staff` 功能的账号调用 `GET /api/v1/users` 的响应,以确认 VoiceSettings 在网页端是否整体加载失败。
3. C-24:Android WebView 是否启用了「媒体播放需手势」,决定交易播报被拦截的实际概率。
4. C-36:360px 宽实机下服务名称输入框实际宽度。
5. C-61:Android WebView 中 `select-none` 对只读 `input` 的选择行为,以及 `target="_blank"` 是否打开系统浏览器。
6. C-51:下载中断后临时 `.part` 文件的清理(进程被杀时)是否由其它逻辑处理。
7. C-63 / C-64:对照的是 `admin/dist` 现成产物的静态检索,尚未在浏览器里截图确认视觉效果;Tailwind 4 对根目录之外的目录是否自动扫描,以产物检索结果为准。

---

## 13. 发现统计

共 65 条:严重 2、高 13、中 29、低 21。

| 严重度 | 编号 |
|---|---|
| 严重 | C-01、C-63 |
| 高 | C-02、C-03、C-12、C-13、C-15、C-32、C-42、C-43、C-51、C-52、C-53、C-57、C-64 |

### 最重要的 10 条
1. C-63 admin「门店设置」保存按钮无背景(`StoreSettings.vue:15`;`admin/src/style.css:2`)
2. C-01 设置页电脑端仍是列表下钻,无左侧分类 + 右侧内容(`RelationalWorkbench.vue:84-157`;`SettingsOverview.vue:4-24`)
3. C-64 admin「服务与价格」缺约 50 个工具类,布局与保存按钮错乱(`RelationalConfiguration.vue:2, 62-92, 227`)
4. C-52 离开更新页丢弃下载结果,回来重复下载(`NativeUpdate.vue:96-104`;`RelationalWorkbench.vue:138`)
5. C-53 「前往更新」会直接开始下载(`NativeCashier.vue:187, 194`;`NativeUpdate.vue:108-113`)
6. C-51 更新下载不能取消、不能断点、不提示流量(`NativeUpdate.vue:4-10, 93-106`)
7. C-43 没有上次备份时间与备份提醒(`RelationalBackup.vue:1-26`;`notices.js:32-63`)
8. C-42 备份导出 / 核验 / 恢复无进度(`RelationalBackup.vue:6-13, 43-49`)
9. C-13 语音总开关看似即时生效,实为草稿(`VoiceSettings.vue:11-22, 26, 232`)
10. C-12 / C-32 保存结果显示在页面顶部且 5 秒消失(`VoiceSettings.vue:33-40, 579-587`;`RelationalConfiguration.vue:4-11, 365-369`)

未进前十但同级:C-03(OnlineCashier 复用 admin 视图缺关键 props)、C-02(桌面端被压到 672px)、C-15(服务商卡片键盘不可用)、C-57(复制反馈走常驻告警条)。

