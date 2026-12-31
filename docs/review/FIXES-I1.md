# FIXES-I1：整合轮 I1 路（移交项接线）

范围：`NativeCashier.vue`、`OnlineCashier.vue`、`RelationalWorkbench.vue`、`SettingsOverview.vue`、`ConfirmModal.vue`、`CustomerFilter.vue`、`style.css`、`desktop-workspace.css`、`composables/useModalLayers.js`、`financial-writes.js`（仅文案）。
没有改 I2 的文件，没有 git commit / reset / stash / checkout，没有删除文件，没有新增依赖。

## 1. 结果总览

| # | 项 | 状态 |
|---|---|---|
| 1 | 备份提醒（C-43） | 完成 |
| 2 | 同步状态行（C-47） | 完成 |
| 3 | 语音播报失败提示（C-24） | 完成（原生端与网页端都做） |
| 4 | 未保存草稿（C-06） | **部分完成**：做了“未保存”标记和退出登录前确认；返回 / 切页签 / Esc / Android 返回键**没有**加拦截，见第 3 节待决策 |
| 5 | ConfirmModal 与 Esc | 完成 |
| 6 | CustomerFilter 桌面菜单高度 | 完成 |
| 7a | 流水页 `:owner` | **保持不变并记录**（语义耦合） |
| 7b | 账务页签图标 | 核对后发现已是 lucide 图标，无需再改 |
| 7c | 设置页帮助文案 | 完成 |
| 8 | style.css 752-753 | 完成（删除两行） |
| 9 | 「铃铛」→「提醒中心」 | 完成 |
| 10 | 桌面窄详情区 | 完成（CSS 覆盖） |
| 11 | admin `provide('holdIdle')` | 已确认存在，未改 |

## 2. 各项说明

### 1. 备份提醒（C-43）
- `RelationalWorkbench.vue`：新增 `backed-up` 事件，转发 `<RelationalBackup @backed-up>`。
- `NativeCashier.vue`：
  - 读取最近备份时间：`readLastBackup(backupScopeKey(workspace.getScope()))`。`RelationalBackup.vue:72` 的 `scopeKey()` 用的也是 `backupScopeKey(props.workspace.getScope?.())`，写法一致。`getScope()` 取不到（未解锁）时记为 `null`。
  - 时机：身份 / 解锁状态 / `workspace.state.revision` 变化时重读，收到 `backed-up` 时直接用事件里的 `at`。
  - 传给 `systemNotices({ backup })`。**只在“独立离线 + 店主 + 已解锁”时传**，其余传 `null`。依据：“数据备份与恢复”页只在 `standalone && owner && feature('backup')` 时存在（`:backup="standalone ? archive : null"`），云账本的备份在服务器，不满足这个条件时“去备份”按钮没有地方可去。浏览器端 `notices.js` 本来就用 `isWeb` 跳过，`OnlineCashier` 没有传。
  - `hasLedgerData` 的依据：`Number(balances.memberCount) > 0`。`balances` 是 NativeCashier 里已有的经营报表余额分布，`memberCount` 来自 `relational-sqlite-business-reports.js:23`（账户总数）。没有会员就不提醒；有会员即使没有流水也提醒（会员资料本身需要备份）。
  - 限制：`balances` 靠 `reportBusiness` 读取，授权里没有 `reports` 功能时读不到，此时不提醒（宁可漏提醒也不对空账本反复提醒）。
- 「去备份」沿用已有 `noticeAction('backup-files')` 分支，没有改。

### 2. 同步状态行（C-47）
`NativeCashier.vue` 的 `#account` 槽里，账号卡片**之前**放 `<SettingsSyncStatus :workspace :online @sync="syncNow">`，`v-if="!standalone"`。`syncNow` 调 `workspace.sync()`（按任务要求，没有用 `resume`；`resume` 还会做心跳和财务刷新，30 秒定时器与前台切回已经在做）。

### 3. 语音播报失败提示（C-24）
- 原生端：`voice.onFailure(...)` 在 `detail.blocked` 为真时用 `useToast` 提示「语音被系统拦截，请到语音设置试听一次」（5 秒）；卸载时调用返回的取消函数。
- 网页端：`admin/src/utils/voice-player.js` 的 `voicePlayer` 就是同一个 `VoicePlayer` 类的实例，有 `onFailure`，所以也做了。`OnlineCashier.vue` 原来没有 toast，新增了 `useToast` 与 `<AppToast>`，文案为「语音被浏览器拦截，请到语音设置试听一次」，卸载时取消订阅。

### 4. 未保存草稿（C-06）：部分完成
已做：
- `RelationalWorkbench.vue` 记录哪些设置页有未保存修改：配置页直接监听 `@dirty-change`；门店设置、语音设置在 NativeCashier / OnlineCashier 的槽里，通过新增的槽参数 `setDirty` 转给 Workbench（三个组件零改动）。
- `SettingsOverview.vue` 新增 `dirtyPages` 属性，入口显示“未保存”徽标，并用 `aria-describedby` 补充给读屏软件。**没有**改入口的 `aria-label`（现有用例和读屏都按名称找入口，改了会让 `服务与价格` 找不到）。
- 退出登录 / 退出所有设备 / 切换账号前，如果有设置页未保存，用应用内 `ConfirmModal` 确认：标题「有未保存的修改」，正文「「门店设置」里有未保存的修改，退出登录将丢弃。」，按钮「继续编辑」（默认焦点）与「退出并丢弃」。NativeCashier 与 OnlineCashier 都接了。Workbench 暴露 `confirmDiscardAll()` / `hasUnsaved()`。

**没做**：返回、切页签、Esc、Android 返回键前的拦截。原因：
- 设置子页用 `v-if + v-show` 保活（`visitedSettings`），离开页面时组件不卸载，草稿仍在。`tests/mobile-product-ui.test.js` 的用例「settings drafts survive secondary, main and Android back navigation」专门固定了这一行为（改草稿 → 返回设置 → 换页 → 回来，草稿还在）。
- 在这些操作上弹「离开将丢弃」与事实不符，而且会让上面的用例失败（我一度实现了拦截，该用例报 `Missing button: 服务与价格`，随后撤回）。
- 真正会丢草稿的路径是退出登录 / 切账号（工作区随之卸载或重建），已经拦截。
- 若产品仍要求导航时提示，需要先决定文案（例如「草稿会保留，但未保存」）和是否要改上述用例，见待决策 1。

### 5. ConfirmModal 与 Esc
根因：`useModalLayers` 的 Esc 只调用外壳的 `closeTop()`，而 `closeTop()` 只认外壳自己的 `confirmation`；`RelationalPending / Batches / Backup / Configuration / Members / Voice / Store / NativeUpdate` 各自带一个 `ConfirmModal` 和自己的 `useConfirm`，外壳不知道。
修法（没有改上述组件）：
- `useModalLayers.js`：新增并返回 `dismissTop()`。它给当前最上层 `.app-modal-backdrop` 派发可取消的 `app-modal-escape` 事件，被 `preventDefault` 就算已关闭；Esc 先走它，没人处理才走外壳的 `onEscape`。
- `ConfirmModal.vue`：在遮罩上监听 `@app-modal-escape.prevent="emit('cancel')"`。
- `NativeCashier.vue` / `OnlineCashier.vue` 的 `closeTop()` 开头先调 `dismissTop()`，所以 Android 返回键也先关最上层确认框。
- 没有改动：默认焦点仍在「取消」（`data-initial-focus`）、焦点陷阱、关闭后焦点归还仍由 `useModalLayers` 负责；外壳自己的 `confirmation` 走同一条路径（也是 ConfirmModal），行为等价。`native-cashier-ui`、`relational-online-ui`、`review-regressions` 全部通过。

### 6. CustomerFilter
`measureMenu()` 在 `matchMedia('(min-width: 1024px)')`（沿用 `useDesktop.js` 的 `DESKTOP_QUERY`）命中时不再用 `.app-nav` 的 `top` 做下边界；手机端不变。

### 7. RelationalWorkbench 其它
- (a) `RelationalLedger` 的 `:owner`：**保持 `owner && writable`**。`RelationalLedger.vue` 里这一个 `owner` 属性同时控制「导出」（`exportable = canExportFiles() && props.owner`，第 198 行）和每行「账务冲正」按钮（第 105 行），没有单独的写入属性。改成只传 `owner` 会让只读店主（离线云账本）看到冲正按钮。要拆开需要 I2 在 `RelationalLedger.vue` 里新增 `can-export`（或类似）属性，再由 Workbench 传 `owner`。已列入移交。
- (b) 账务页签图标：`ledgerViews` 现在使用 `LayoutDashboard` / `Receipt` / `BarChart3`（lucide），源码里已无 📊📝📈，无需再改。
- (c) 帮助页文案（原 145-149 行，现 `settingsSubTab === 'help'` 区块）：去掉「顶部铃铛」「按原单核对」这类说法，改成「点顶部的「提醒中心」（铃铛图标）查看这笔有没有记上，再决定要不要重记」，欠款与冲正改成「发生了什么 / 怎么处理」的句式。独立离线与备份两段原文已够清楚，未改。

### 8. style.css
读 `RelationalMembers.vue` 的 scoped 样式（1097-1102 行）：`.member-detail-actions .detail-recharge / .detail-consume` 是 B 路为抵消外壳 `.member-detail-actions button:first-child / :last-child` 而写的。已删除 `style.css` 的这两行（原 752-753），前一行 `.member-detail-header-copy` 规则未动。同文件里其它 `.member-detail-actions button` 规则（561-567、1297）只管尺寸，不涉及颜色。

### 9. financial-writes.js
`financial-writes.js:163`「请到铃铛查询、继续或取消原单」→「请到提醒中心查询、继续或取消原单」。`tests/` 里没有任何断言引用这句文案（`financial-writes.test.js` 只断言错误码 `MEMBER_FINANCIAL_PENDING`），所以无需改测试。`FinancialConfirmation.vue:61` 还有「顶部铃铛」，不在我的文件范围，已列入移交。

### 10. 桌面窄详情区
读当前代码：`VoiceSettings` 根节点是 `div.voice-settings space-y-4`，`RelationalConfiguration` 根节点是 `section.space-y-4.pb-10`，已经没有 `max-w-4xl / max-w-2xl`（I2 或之前的改动已去掉）。为防止以后回退，仍在 `desktop-workspace.css` 的桌面媒体查询里加了：

```css
.settings-layout .settings-detail > *,
.settings-layout .settings-detail > * > * { max-width: none; }
```

只覆盖详情区的子级与孙级（孙级是被 `v-show` 的 `div` 包裹的子页根节点），特异性高于 Tailwind 的单类工具类。

### 11. admin/src/App.vue
确认存在：第 262 行 `provide('holdIdle', (label, options) => adminApi.holdIdle(label, options));`，第 266 行 `workspace.state.busy` 自动登记。未改动。D-21（锁屏保留页面状态）按要求不做。

## 3. 待决策与移交

1. **导航时是否提示未保存草稿**：见第 2 节第 4 项。草稿在应用内导航时保留，现有用例要求如此。如果产品希望提示，需要给出文案，并同意更新 `mobile-product-ui` 里该用例。
2. **`RelationalLedger` 拆分导出权限（给 I2）**：新增 `can-export` 属性后，Workbench 把 `:owner` 改为 `owner`、`:can-export="owner"`（或类似）；否则只读店主看不到流水导出。
3. **`FinancialConfirmation.vue:61`「顶部铃铛」**：建议与第 9 项统一为「提醒中心」，不在 I1 文件范围。
4. **浏览器历史（后退 / 前进）**：`navigate()` 没有加任何确认（浏览器后退无法可靠拦截，且草稿保留）。
5. **锁屏卸载工作区会丢设置草稿**：属 D-21 待决策，未处理。

## 4. 改动的测试

| 文件 | 改动 | 判断 |
|---|---|---|
| `tests/helpers/native-cashier-bridge.mjs` | 新增 `createNativeArchiveController`（读 fixture 的 `archive`，默认 `null`） | 只在测试里映射了 `./relational-native-files.js` 时生效，`native-cashier-ui` 不受影响 |
| `tests/mobile-product-ui.test.js` | `before()` 增加 `./relational-native-files.js` 映射与 `CustomerFilter` 组件；新增 7 个用例 | 新行为补测试；没有改动任何已有断言 |

没有任何已有测试因为我的改动而被改写。过程中 `settings drafts survive…` 曾失败，根因是我的两处实现（给入口加 `aria-label` 后缀；导航拦截）与既有设计冲突，是代码问题，已改代码而不是改测试。

新增用例：
1. 独立离线店主未备份时出现提醒，备份页核验成功后提醒消失（覆盖 `backed-up` 经 Workbench 转发）。
2. 备份过期显示「已 8 天没有备份账本」；近期已备份、没有会员、收银员、云账本均不提醒。
3. 云账本账号页有同步状态行，「立即同步」调用 `workspace.sync`；独立离线不显示。
4. 播报被拦截时提示一次；其它失败不提示；卸载后取消订阅。
5. 设置概览显示“未保存”徽标；退出登录弹确认，默认焦点在「继续编辑」，Esc 与 Android 返回键先关确认框且不退出，点「退出并丢弃」才退出。
6. 没有未保存修改时退出登录不弹确认。
7. CustomerFilter：桌面忽略 `.app-nav`（380px），手机仍以 `.app-nav` 为下边界（44px 下限）。

## 5. 待真机 / 浏览器验证

- Android 真机：未保存的门店设置 → 账号页「退出登录」→ 确认框 → 物理返回键关闭确认框（不应退出应用）。
- 独立离线账本：从未备份时顶部提醒；点「去备份」跳到备份页；备份并核验成功后提醒消失；改系统时间 8 天后出现「已 8 天没有备份账本」。
- 语音被系统拦截时（例如冷启动后第一笔交易、未试听过）出现提示条；网页端同理。
- 桌面 ≥1024px：会员筛选菜单高度应为内容高度（最多 380px），不再压成 160px；设置右侧详情铺满。
- 桌面 Esc：在批量资料 / 待办等页面打开应用内确认框后按 Esc 应关闭确认框，焦点回到触发按钮。
- 会员详情底部「充值」绿色、「消费」琥珀色（删除外壳规则后）。

## 6. 跑过的命令

- `node --test tests/<文件>`（只跑相关，未跑全量）：`native-cashier-ui` 2/2、`mobile-product-ui` 32/32、`relational-online-ui` 19/19、`review-regressions` 23/23、`settings-ui` 18/18、`settings-lib` 7/7、`voice-settings-ui` 4/4、`notices` 20/20、`financial-writes` 15/15、`native-update-v2-ui` 14/14、`admin-management-ui` 7/7。
- `npx vite build --outDir $env:TEMP\i1-build --emptyOutDir`：成功（57 秒）。
- `cd admin; npx vite build --outDir $env:TEMP\i1-admin --emptyOutDir`：成功（11 秒）。
