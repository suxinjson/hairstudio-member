# C 路修复记录:设置 / 同步 / 更新 / 备份

范围:`VoiceSettings`(拆分为 `voice/*`)、`RelationalConfiguration`、`RelationalBackup`、`RelationalNativeSync`、`NativeUpdate`、`StoreSettings`、`voice-player.js`、`notices.js`、`store-profile.js`、`admin/src/views/{VoiceSettings,StoreSettings}View.vue`,以及新增文件。
依据:`docs/review/_parts/C-settings.md`(65 条)、`docs/review/DESKTOP_CONVENTIONS.md`(已存在并遵循)。

## 统计

| 类别 | 条数 | 说明 |
|---|---|---|
| 已修复 | 37 | 本路文件内闭环 |
| 部分修复 | 13 | 本路部分已做,剩余依赖他路文件或原生/服务端 |
| 由 P 路修复(已验证) | 3 | C-63、C-64、C-65 |
| 未修复(不属于本路文件) | 12 | C-01、C-02(页面内桌面表现已做)、C-08、C-09、C-10、C-11、C-57–C-62 |

合计 65。

## 一、已修复(37)

| ID | 做法 | 文件 |
|---|---|---|
| C-03 | 后台包装层补 `online`(监听 online/offline)、`can-read-users`(按 staff 授权)、`copy-text` 默认带中文降级;StoreSettingsView 补 `readonly-reason` 与在线判断。P 路的 `OnlineCashier` 现已直接传这些 props | `admin/src/views/VoiceSettingsView.vue`、`StoreSettingsView.vue`、`VoiceSettings.vue` |
| C-05 | 本路 4 处 `confirm()` / 无确认改为应用内 `ConfirmModal`(danger):恢复备份、重读配置、语音重载、更换签名密钥、门店重载。按钮写具体动作 | `RelationalBackup.vue`、`RelationalConfiguration.vue`、`VoiceSettings.vue`、`StoreSettings.vue`、`settings-confirm.js` |
| C-12 | 保存结果放进吸底保存栏(紧贴保存按钮),不再 5 秒消失,保留到用户点关闭;失败用 `role="alert"` | `SettingsSaveBar.vue`、`VoiceSettings.vue` |
| C-13 | 总开关旁显示“未保存”徽标,并写明“已保存的状态是…,点保存后才生效”;保存栏显示 dirty,保存按钮颜色随 dirty 变化 | `VoiceSettings.vue` |
| C-14 | 保存栏改为 `sticky` 吸底,并在高级折叠块之后;日常项 / 试听 / 高级项分到 4 个子组件;非店主不渲染高级块。未做独立子页(见待决策) | `VoiceSettings.vue`、`voice/*` |
| C-15 | 三家服务商卡片统一为 `radiogroup` 内的 `button[role=radio]`,带 `aria-checked`、`aria-describedby`、禁用态和方向键切换(roving tabindex) | `voice/VoiceProviderSettings.vue` |
| C-16 | 切换服务商时按服务商缓存草稿,切回可恢复密钥 / URL / Model,保存或重载后清空缓存 | `VoiceSettings.vue` |
| C-17 | 有改动时“放弃修改 / 重新加载配置”先弹确认;重载时保留表单只禁用,不再整块卸载 | `VoiceSettings.vue`、`StoreSettings.vue` |
| C-18 | 音量滑块独占一行、占满宽度,加 −/+ 步进按钮和 `aria-valuetext` | `voice/VoiceBasicSettings.vue` |
| C-19 | 所有输入框用 `for/id` 关联标签 | `voice/*` |
| C-20 | 关闭按钮加 `aria-label`,尺寸 44px | `SettingsSaveBar.vue`、`voice/*` |
| C-21 | 本路文件不再使用 `text-[10px]/[11px]`,最小 `text-xs`;“恢复默认”类链接按钮最小 44px 高 | `voice/*`、`RelationalConfiguration.vue` |
| C-22 | 语音与服务页的 emoji 全部换成 lucide 图标;卡片内边距、标题等级统一 | `voice/*`、`RelationalConfiguration.vue` |
| C-23 | 开关停用态轨道改为 `#94a3b8` | `VoiceSettings.vue` |
| C-26 | 新增 `VoicePlayer.stopPreview()`,设置页只停试听,不取消排队中的交易播报;旧播放器无该方法时退回 `stop()` | `voice-player.js`、`VoiceSettings.vue` |
| C-28 | 非店主不渲染两个高级折叠块,只保留只读提示、试听 | `VoiceSettings.vue` |
| C-29 | 删除 `voice-everyday` 死 class、`isTesting`/`isPlaying`、`readLocalStoreProfile` | `VoiceSettings.vue`、`store-profile.js` |
| C-30 | 服务商网格改为 `repeat(auto-fit, minmax(200px, 1fr))` | `voice/VoiceProviderSettings.vue` |
| C-31 | 覆盖已有签名密钥前确认并说明后果;密钥明文只在生成后到保存 / 重载前显示;去掉残留星号 | `VoiceSettings.vue`、`voice/VoiceAligenieSettings.vue` |
| C-32 | 服务与价格也用吸底保存栏,结果就近显示,失败保留 | `RelationalConfiguration.vue` |
| C-33 | 非店主 / 离线时顶部显示只读原因;新增可选 `readonlyReason` prop,P 路可传精确原因 | `RelationalConfiguration.vue` |
| C-34 | 删除服务项 / 套餐后出现“撤销”提示条;删除按钮改垃圾桶图标并带名称的 `aria-label` | `RelationalConfiguration.vue` |
| C-35 | 保存栏在被阻止时写明原因(账本未就绪 / 正在同步 / 有未确认原单);无改动时重读不再弹确认 | `RelationalConfiguration.vue` |
| C-36 | 窄屏服务项名称独占一行;桌面两栏并排 | `RelationalConfiguration.vue` |
| C-37 | 去掉“数据库”等技术词:“正在加载店内配置…”“已保存,新开单立即生效。” | `RelationalConfiguration.vue`、`voice/VoiceAligenieSettings.vue` |
| C-38 | 禁用输入框加 `disabled:bg-slate-50 disabled:text-slate-500`;只读原因改为带锁图标的琥珀提示条 | `StoreSettings.vue` |
| C-39 | 保存按钮改翠绿主色,与设置页统一;页内重复标题改为 `sr-only` | `StoreSettings.vue`、`SettingsSaveBar.vue` |
| C-41 | 保存反馈进吸底保存栏 | `StoreSettings.vue` |
| C-44 | 备份页状态 / 错误加图标和底色,`role=status/alert` | `RelationalBackup.vue` |
| C-45 | 摘要、任务号折叠到“查看详细信息”;“停止等待”改为“取消并停止等待”,取消后按场景说明后果 | `RelationalBackup.vue` |
| C-48 | 非店主只看到“请联系店主处理”;店主端文案去术语(同步进度、重建副本),代际号降级为括号内说明 | `RelationalNativeSync.vue` |
| C-50 | “人工作后续处理”改为“人工后续处理” | `RelationalNativeSync.vue` |
| C-52 | 下载任务独立于页面存活(`native-update-task.js`):离开更新页不丢结果;回来接回同一任务,不重复下载;离开期间完成的安装包自动记为“继续安装更新” | `native-update-task.js`、`NativeUpdate.vue` |
| C-53 | “前往更新”只打开更新页,不再自动下载,由用户点“下载并安装更新”。提醒文案同步改写 | `NativeUpdate.vue`、`notices.js` |
| C-54 | 页面常驻显示当前版本、上次检查时间和结果;离线时说明原因 | `NativeUpdate.vue`、`native-update-task.js` |
| C-55 | 加 `<progress>` 条;区分“正在同步待办”与“正在下载 N%”;读屏只在阶段切换和每 10% 播报 | `NativeUpdate.vue` |
| C-56 | 提醒里的发版说明限 120 字,更新页内说明限高滚动;存储错误只展示中文说明,英文 / 技术异常不再外露 | `notices.js`、`NativeUpdate.vue` |

## 二、部分修复(13)

| ID | 已做 | 剩余 / 原因 |
|---|---|---|
| C-04 | 本路 Voice / Config / Store 组件自带 `min-h-11`、字号和禁用样式,不再依赖 `.app-shell` 覆盖 | Backup / Update / Sync 仍用 `book-*`,依赖全局样式(见 C-07) |
| C-06 | 三个表单加 `beforeunload` 保护、`dirty-change` 事件和 `defineExpose({ dirty })` | 设置概览打标记、应用内返回拦截在 `RelationalWorkbench` / `SettingsOverview`(P 路),见移交 |
| C-07 | Voice / Config / Store 统一为同一套卡片、保存栏、主按钮色 | Backup / Update / Sync 仍是 `book-panel` 体系,改动会碰 `relational-workspace.css` 主体 |
| C-24 | `VoicePlayer.onFailure(listener)` 订阅真实交易播报失败(含 `blocked` 标记);默认仍写 console | 收银界面订阅并弹提示在 `NativeCashier` / `OnlineCashier`(P 路) |
| C-25 | 队列上限 5(丢最旧)、超过 60 秒的旧播报丢弃 | 未做按“音色+文本”缓存音频:文案含金额,命中率低且要管理 objectURL 生命周期(待决策) |
| C-27 | VoiceSettings 拆为 5 个文件(主文件约 430 行) | 静态引入在 `NativeCashier` / `OnlineCashier`,改异步需 P 路 |
| C-40 | 保存失败显示中文字段名和上限 | 未做输入框下方的逐字段错误 |
| C-42 | 导出 / 核验 / 恢复显示阶段说明、已用秒数、不确定进度条 | 控制器无进度回调,拿不到真实百分比;需改 `relational-backup-files.js` 等(D 路) |
| C-43 | 备份页显示上次备份时间并在超 7 天 / 从未备份时变色提醒;`notices.js` 新增 `backup` 提醒;备份成功 emit `backed-up` | 外壳向 `systemNotices` 传 `backup` 参数并转发事件(P 路),见移交 |
| C-46 | 不支持导出时说明改为可执行的指引 | 浏览器“普通下载”降级需改 `relational-server-files.js`(D 路) |
| C-47 | 新增常驻组件 `SettingsSyncStatus.vue`(状态 + 立即同步) | 需 P 路放进 `#account` 槽 |
| C-49 | 重建期间显示已用秒数,并说明可随时取消、取消后本机账本不变 | “已读取多少笔”需 `rebuildReplica` 提供进度;全局导航在 busy 时禁用在 `RelationalWorkbench`(P 路) |
| C-51 | 取消下载(JS 层停止等待并不自动安装,再次开始接回同一原生下载,不重复);显示包大小、移动数据提示与确认 | 原生下载本身无法中断,也无 `Range` 续传和 `.part` 清理,需改 `CloudDevicePlugin.java`(无归属),见待决策 |

## 三、由 P 路修复(已验证)

- **C-63 / C-64 / C-65**:P 路把 `admin/src/style.css` 改为 `@source "../../src/components/**/*.vue"` 等目录级扫描。我用 `npx vite build --outDir $env:TEMP\c-admin-build` 构建后,逐个比对本路组件模板里的全部工具类与产物 CSS:Tailwind 类无缺失(原先缺的 `bg-indigo-700`、`to-teal-600`、`sr-only`、`w-11`、`w-28` 等均已生成;`bg-indigo-700`、`to-teal-600` 同时已从模板移除)。仅 `configuration-*` 三个自定义类在 admin 里无样式(只在 `mobile-workspace.css` 的 `.app-shell` 内生效),不影响布局。

## 四、未修复(不属于本路文件)

| ID | 原因 |
|---|---|
| C-01 | 设置页左右分栏壳在 `RelationalWorkbench` / `SettingsOverview`(P 路)。本路页面内部已在 ≥1024px 做双栏(Voice:基础+试听;Config:服务|套餐;Store:两列表单) |
| C-02 | `.cashier-content` 宽度策略在 `mobile-workspace.css`(P 路);本路已移除 `max-w-2xl/4xl/3xl` 限宽,按 `DESKTOP_CONVENTIONS` 第 7 节处理 |
| C-08 / C-09 / C-10 / C-11 | `SettingsOverview`、`RelationalWorkbench`、`style.css`(P 路) |
| C-57 / C-58 / C-59 / C-60 / C-61 / C-62 | `NativeCashier` / `OnlineCashier` 账号页与轮询(P 路) |

## 五、移交清单

**P 路(`NativeCashier` / `OnlineCashier` / `RelationalWorkbench` / `SettingsOverview`)**
1. 备份提醒(C-43):`systemNotices({ …, backup: { lastBackupAt: readLastBackup(backupScopeKey(workspace.getScope?.()))?.at ?? null, hasLedgerData: <有会员或流水> } })`,从 `src/backup-status.js` 引入;在 `RelationalWorkbench` 里转发 `<RelationalBackup @backed-up>`,收到后重新读取一次。提醒动作 `backup-files` 沿用现有分支。
2. 播报失败提示(C-24):`voice.onFailure(detail => …)`(OnlineCashier 用 `voicePlayer`)。`detail.blocked` 为真时提示“请到语音播报设置点一次试听以激活声音”。
3. 常驻同步状态(C-47):`<SettingsSyncStatus :workspace="workspace" :online="state.online" @sync="resume" />` 放进 `#account` 槽。
4. 未保存草稿(C-06):`VoiceSettings`、`RelationalConfiguration`、`StoreSettings` 会发 `dirty-change(boolean)`,并 `defineExpose({ dirty })`。请在设置概览入口打“未保存”标记,并在返回 / 切换设置项 / 切账号前拦截确认。
5. 懒加载(C-27):`VoiceSettings`、`StoreSettings`、`NativeUpdate`、`RelationalNativeSync` 改 `defineAsyncComponent`。
6. 更新页(C-52/C-55):不需要改成 `v-show`,下载状态已脱离页面;重建 / 下载期间的轮询降频(C-62)请自行处理。
7. `RelationalConfiguration` 可传 `readonly-reason`,区分“离线”与“非店主”。
8. 本路新增 `settings-confirm.js` 是对 P 路 `useConfirm()` 的薄封装(不重复实现);若 `useConfirm` 改名需同步。
9. `relational-workspace.css` 末尾新增了 `/* ===== C: 设置页吸底保存栏 ===== */` 区块(`.settings-savebar`),桌面端不再预留底部导航高度。

**D 路 / 原生(无归属)**
10. 导出 / 恢复进度回调与浏览器普通下载降级(C-42、C-46):`relational-backup-files.js`、`relational-native-files.js`、`relational-server-files.js`。
11. `relational-native-workspace.js` 的 `rebuildReplica` 暴露已读取笔数(C-49)。
12. `android/.../CloudDevicePlugin.java`:`downloadUpdate` 支持 `Range` 续传、增加取消方法、启动时清理残留 `.part`(C-51)。

## 六、待决策

1. **“前往更新”语义**:我选“只打开更新页,由用户再点下载”,并据此改了 2 个测试。若产品要“一键更新”,需把 P 路 `useAppUpdate` 的确认框和 `notices.js` 的提醒改成“立即下载并安装”,同时恢复自动下载。
2. **备份提醒阈值**:当前 7 天(`BACKUP_STALE_DAYS`),且“从未备份 + 有账本数据”立即提醒。需产品确认是否过于打扰。
3. **移动数据判定**:只依赖 `navigator.connection`,Android WebView 支持有限,拿不到时仅显示通用的流量提示。若要准确判定需引入 `@capacitor/network`(新依赖,未引入)。
4. **更新下载真取消**:JS 层“取消”不能让原生停止流量,见移交 12。
5. **语音高级配置**:是否拆为仅店主可见的独立子页,而不是现在的折叠块。
6. **播报音频缓存**(C-25):是否值得做。

## 七、改过与新增的测试

| 文件 | 变更 |
|---|---|
| `tests/admin-management-ui.test.js` | 更新 2 处:重新加载有草稿时先点确认框“放弃修改并重新加载”(行为变化);服务商选择改点 `role=radio`(卡片由 `div` 变为 `button`) |
| `tests/native-update-v2-ui.test.js` | 更新 1 处:自动启动改为“打开更新页但不下载”(C-53);新增 7 个:版本与上次检查 / 包大小、离线说明、取消后接回同一下载、离开页面后接回、离开期间完成的安装包被保留、移动数据确认、同步与下载分阶段 |
| `tests/native-cashier-ui.test.js` | 更新 1 处:“前往更新”后需再点“下载并安装更新” |
| `tests/settings-lib.test.js`(新增,7 个) | 备份状态、备份提醒与更新 / 存储提醒文案、门店字段名、同步文案与包大小、`stopPreview` 保留交易播报、队列上限与失败订阅、下载任务共享 |
| `tests/settings-ui.test.js`(新增,18 个) | 语音开关未保存与保存栏反馈、失败提示、服务商 radio 与草稿保留、方向键、非店主隐藏高级项、更换密钥确认、离开时只停试听并发 dirty 事件;服务配置撤销 / 重读 / 保存栏 / 只读原因;门店设置;备份上次时间、恢复确认、进度与取消、未完成回执;同步卡片对非店主 / 店主、常驻同步行 |

## 八、待真机验证

- 360px 宽下服务与价格行在 `.app-shell` 的 `configuration-row` 网格规则(`mobile-workspace.css`)下的实际排版:我的 flex 类在 app-shell 内会被它覆盖。
- 吸底保存栏在手机上与底部导航、软键盘的叠放(使用 `--app-nav-height`、`--safe-bottom`);桌面端在内容滚动区的位置。
- Android WebView 的 `navigator.connection` 是否可用;`beforeunload` 在 Capacitor 里无效(只对网页端有效)。
- 原生下载取消后再次点击是否确实接回同一下载(JS 逻辑已有单测,原生行为未测)。
- 语音页 ≥1024px 双栏与右侧试听面板 `sticky` 的视觉效果;键盘 Tab / 方向键走查;TalkBack 读出 radio、进度和保存结果。
- 备份导出 / 恢复在真机大账本上的耗时与“已用 N 秒”提示是否合理。

## 九、跑过的命令与结果

| 命令 | 结果 |
|---|---|
| `node --test tests/voice-player.test.js tests/voice-text.test.js` | 21 通过 |
| `node --test tests/voice-settings-ui.test.js tests/admin-management-ui.test.js` | 11 通过(更新断言后) |
| `node --test tests/notices.test.js` / `store-profile.test.js` | 通过 |
| `node --test tests/native-update-v2-ui.test.js tests/native-cashier-ui.test.js tests/cloud-update.test.js` | 通过(更新断言后) |
| `node --test tests/settings-lib.test.js tests/settings-ui.test.js` | 7 + 18 通过 |
| 相关 16 个测试文件合跑(语音、后台、移动产品、原生收银、回归、在线、通知、门店、更新、备份、配置、本路新增) | **174 通过 / 0 失败** |
| `npx vite build --outDir $env:TEMP\c-build --emptyOutDir` | 成功;本路组件的 Tailwind 类全部在产物 CSS 中 |
| `cd admin; npx vite build --outDir $env:TEMP\c-admin-build --emptyOutDir` | 成功;本路组件的 Tailwind 类无缺失(见第三节) |

过程中曾出现 `mobile-product-ui` 的报表用例、`native-cashier-ui` 返回键用例、`relational-online-ui` 3 个用例失败,均在他路文件改动期间,他路修好后再跑全部通过,与本路改动无关。未运行 `npm test` 全量;未执行 `git commit/reset/stash/checkout`,未删除任何文件。
