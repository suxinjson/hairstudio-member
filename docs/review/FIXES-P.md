# P 路修复记录（外壳与全局）

范围：A-shell 全部（A-02 除外）、B-01、C-01、C-02、C-03、C-63、D-01。桌面约定见 `DESKTOP_CONVENTIONS.md`。

## 1. 已修复

### 桌面布局（核心诉求）
| ID | 做法 | 文件 |
|---|---|---|
| A-01 / B-01 / C-02 | ≥1024px 启用桌面壳：左侧固定侧栏（替代底部导航，同一个 `nav`）+ 右侧内容区最大 1200px；头部变成一行（品牌 \| 加宽搜索框 \| 提醒与新增会员）；<1024px 不变。平板 768–1023px 的 672px 限制保留，只限定在该区间 | `src/desktop-workspace.css`（新）、`src/mobile-workspace.css`、`src/components/RelationalWorkbench.vue` |
| C-01 | 设置页桌面左侧分类 + 右侧详情，进入设置默认选中第一项；手机保持下钻。`SettingsOverview` 常驻，加 `aria-current` 与高亮；`goHome`/`hasOpenAction` 在桌面不再把子页当“下钻层” | `RelationalWorkbench.vue`、`SettingsOverview.vue`、`src/composables/useDesktop.js`（新） |
| A-06 | 弹窗/抽屉桌面居中为对话框（通用类 `.app-modal-backdrop` / `.app-modal-surface`，B/C 路组件无需改动）；遮罩去掉全屏模糊；动画改为淡入缩放 | `src/desktop-common.css`（新）、`src/style.css` |
| A-05 | 桌面鼠标：`cursor:pointer`/`not-allowed`、导航 hover、全局统一 `:focus-visible` 焦点环、图标按钮加 `title`、`/` 聚焦搜索、Esc 在浏览器版与原生版一致（`closeTop()`）、`.skip-link` 跳到主要内容 | `desktop-common.css`、`desktop-workspace.css`、`useGlobalShortcuts.js`（新）、`OnlineCashier.vue`、`AppHeader.vue` |
| A-03 | 桌面鼠标环境文字可选可复制（按钮、导航、键盘键仍不可选）；去掉 `OnlineCashier` 根节点的 `select-none` | `desktop-workspace.css`、`OnlineCashier.vue`、`NativeCashier.vue` |

### 其余 A 条目
| ID | 做法 | 文件 |
|---|---|---|
| A-04 | 浏览器版用 `location.hash`（`#/members`、`#/ledger/<视图>`、`#/settings/<子页>`）：后退/前进/刷新/收藏可用，标题随页面变化。刷新只在页面加载时恢复一次。`RelationalWorkbench` 新增 `navigate()` 与 `settingsSubTab` 暴露 | `src/composables/useBrowserHistory.js`（新）、`OnlineCashier.vue`、`RelationalWorkbench.vue` |
| A-08 | 资金核对弹窗按钮在组件内自带样式（主按钮绿底，其余描边），文案“稍后到提醒中心处理” | `FinancialConfirmation.vue` |
| A-09 | 新增自动消失的 toast（常驻 `aria-live` 区域）；“再按返回键”“设备标识已复制”“提醒状态保存失败”改用 toast；返回键退出改为两次 | `AppToast.vue`、`useToast.js`（新）、`NativeCashier.vue` |
| A-10（外壳部分） | 退出所有设备改用 `ConfirmModal` + `useConfirm()`，按钮写“退出所有设备”；`ConfirmModal` 增加 `aria-describedby`、改用图标 | `useConfirm.js`（新）、`NativeCashier.vue`、`OnlineCashier.vue`、`ConfirmModal.vue` |
| A-11 | 手机软键盘弹起时给 `<html>` 加 `keyboard-open`，隐藏底部导航（待真机验证） | `useKeyboardInset.js`（新）、`desktop-workspace.css` |
| A-13 | 登录按钮忙碌文案“正在登录… / 正在解锁…”，账号框加 `autocorrect=off`、`spellcheck=false`。`LoginForm.vue` 仍无人引用，未删（见未修复） | `NativeCashier.vue`、`OnlineCashier.vue` |
| A-14 | `main.js` 加载失败兜底改为带“重新加载”按钮的内联样式页；启动 spinner 加 `role="status"` 与 reduced-motion | `src/main.js`、`index.html` |
| A-16 | 写入期间在顶部显示延迟 0.6s 才出现的“正在处理，请稍候…”，导航被禁用时不再无反馈 | `RelationalWorkbench.vue`、`desktop-workspace.css` |
| A-17（部分） | 删除从未生效的重复规则：`style.css` 中 `.app-shell .text-xs/.text-sm` 的 14/16、15/17px 两组值、导航 15px 字号、`:root` 里与 `relational-workspace.css` 冲突的 `--app-ink/--app-canvas/--app-border/--app-accent`；修正“≥16px”的误导注释。实际生效字号不变 | `src/style.css` |
| A-18 | 次要文字提到 ≥4.5:1：`#5b6b65`（白底 5.62、`#f1f5f4` 底 5.11）；占位符不再叠加透明度；`settings-chevron` 改 `#64748b`（4.76） | `style.css` |
| A-19 | `theme-color` 改白色，`body` 的 `bg-slate-900` 改 `bg-slate-100`，删除死规则 `.app-header input` | `index.html`、`style.css` |
| A-20（部分） | `ConfirmModal` 确认按钮从 indigo 改为主色绿，⚠/❓ emoji 改 lucide 图标；账务子 Tab 的 📊📝📈 改 lucide 图标。圆角映射、阴影种类未统一 | `ConfirmModal.vue`、`RelationalWorkbench.vue` |
| A-21 | 导航可见文字与无障碍名称统一为“会员收银 / 财务流水 / 账号与设置”，头部按钮可见文字改为“新增会员”，“铃铛”改为“提醒中心（顶部铃铛）”；时间统一走 `formatDateTime`（东八区、24 小时制） | `RelationalWorkbench.vue`、`AppHeader.vue`、`FinancialConfirmation.vue`、`src/utils/datetime.js`（新）、`NativeCashier.vue`、`OfflineActivation.vue` |
| A-22 | 去掉头部在线点 `animate-pulse`；`.btn-press` 不再 `transition: all`；reduced-motion 提升到全局（含 Teleport 弹窗） | `AppHeader.vue`、`style.css`、`mobile-workspace.css` |
| A-23（浏览器部分） | 浏览器版允许缩放（去掉 `maximum-scale`、`user-scalable=no`）；原生壳由 `main.js` 显式保持原行为；通知徽标 10px→11px | `index.html`、`main.js`、`style.css` |
| A-25 | 去掉导航与账务 Tab 的 `backdrop-blur`；遮罩去掉 `backdrop-filter`（对 B/C 路组件上的 `backdrop-blur-xs` 同样无效） | `RelationalWorkbench.vue`、`style.css`、`desktop-common.css` |
| A-26 | `MutationObserver` 只在弹层增删或弹层外节点增删时重算；纯文字更新、弹层内部刷新不再触发 | `useModalLayers.js` |
| A-28（部分） | `NativeCashier` 的 `NativeUpdate`、`StoreSettings`、`VoiceSettings` 改异步加载。`RelationalLedger`、`FinancialOverview` 未改（会破坏现有测试的同步断言，且是首屏之后的页面） | `NativeCashier.vue` |
| A-30（部分） | 修两处逻辑错误：`getBattery().then` 在清理后仍注册监听（泄漏）；低电量状态被 `updateConfig` 覆盖。五个无人引用的文件按约束未删除 | `DevicePerformance.js`、`usePerformanceOptimization.js` |
| A-33 | 可见文字与 `aria-label` 一致 | 同 A-21 |
| A-34 | 账务切换器去掉不完整的 `tablist/tab`，改 `role="group"` + `aria-pressed`；`NoticeCenter` 的无语义 `div` 加 `role="group"`；`PasswordField` 固定 `aria-label="显示密码"` + `aria-pressed`；`ConfirmModal` 加 `aria-describedby` | `RelationalWorkbench.vue`、`style.css`、`NoticeCenter.vue`、`PasswordField.vue`、`ConfirmModal.vue` |
| A-35 | `OfflineActivation`、`FinancialPendingList` 的消息改为常驻 `aria-live` 容器；toast 区域常驻 | `OfflineActivation.vue`、`FinancialPendingList.vue`、`AppToast.vue` |

### 其他报告条目
| ID | 做法 | 文件 |
|---|---|---|
| C-03 | `OnlineCashier` 不再套 admin 的 `VoiceSettingsView` / `StoreSettingsView`，直接使用 `VoiceSettings` / `StoreSettings` 并补齐 `online`、`can-read-users`（`feature('staff')`）、`copy-text`、`readonly-reason`、`can-edit`（店主且在线）、`@reconnect`；`online` 跟随浏览器 `online/offline` 事件，同时用于头部状态 | `src/OnlineCashier.vue` |
| C-63 / D-01 | `admin/src/style.css` 的 `@source` 改为 `../../src/components/**/*.vue`、`../../src/**/*.js`、`../../src/*.vue`，并导入 `desktop-common.css`。验证见第 6 节：`z-40`、`bg-black/60`、`rounded-t-[32px]`、`max-w-lg`、`.sr-only`、`animate-slide-up` 均出现，临时探针文件证明 `bg-indigo-700` 也会生成（探针已删除）。当前 `src` 里已没有 `bg-indigo-700`：C 路已把保存按钮换成 `SettingsSaveBar` | `admin/src/style.css`、`src/desktop-common.css` |

## 2. 未修复

| ID | 原因 |
|---|---|
| A-02 | 题面排除（B 路） |
| A-07 | 判断为部分已解决：新增了统一的 1024px 桌面断点，但 14 种旧宽度断点的合并要回归全部页面，需真机对照，不在本轮盲改 |
| A-12 | 移交 B 路（`Keypad.vue`） |
| A-15 | 待决策：把“新增会员”挪到拇指区是产品交互调整 |
| A-17（剩余） | 待决策：`.customer-avatar` 5 处定义、`!important` 圆角映射等需逐页视觉对照后合并；字号“大字版 vs 紧凑版”以哪套为准需要产品拍板 |
| A-20（剩余） | 待决策：圆角、阴影令牌统一 |
| A-23（原生部分） | 待决策：`MainActivity.java` 把系统字号锁为 1.0、`setTextZoom(100)`，是否放开涉及整个界面验证，且文件不在我的范围 |
| A-24 | 待验证：449 个类名的“无引用”统计含 Tailwind 工具类与动态拼接，需用覆盖率工具（Chrome Coverage）确认后再删。已确认不能删的：`.book-nav-bar` 等看似死代码的块也可能被其他路的追加区块使用 |
| A-27 | 移交 B 路（`FinancialOverview.vue` 隐藏时不应响应 `revision`） |
| A-29 | 判断为低优先：未发现重复轮询，只是三个请求合并的优化，改动涉及服务端接口 |
| A-30（剩余） | `LoginForm.vue`、`useTouchGestures.js`、`usePerformanceOptimization.js`、`DevicePerformance.js`、`utils/performance.js` 仍无人引用，按约束不删除，待决策是否删除 |
| A-31 | 待验证：需 DevTools 的 Recalculate Style 数据 |
| A-32 | 移交：`vite.config.js` 的 `build.target` 与 `minSdk`/WebView 版本不在我的文件范围 |
| A-10（其余 6 处） | 移交 B/C 路，见移交清单 |

## 3. 移交清单

**B 路**
1. `src/components/CustomerFilter.vue:35-38`：`navigation.top` 作为菜单下边界。桌面侧栏的 `top` 为 0，菜单高度会被钳到最小值 160。修法：`window.matchMedia('(min-width: 1024px)').matches` 时忽略 `.app-nav`（或仅在 `navigation.width` ≥ 视口宽度 90% 时使用）。
2. 同文件的最小高度 160 与 `tests/mobile-product-ui.test.js:191` 的断言（154px）不一致，用例“scope menu fits the visual viewport…”当前失败。这是 B 路改动造成的，我没有改该用例。
3. `RelationalMembers.vue:687`、`RelationalPending.vue:59`、`RelationalBatches.vue:89,113` 的 `confirm()` 改用 `useConfirm()` + `ConfirmModal`。
4. `Keypad.vue`：补物理键盘映射、`.` 键 `aria-label`、前导零、`aria-live` 播报当前金额（A-12、A-02）。
5. `FinancialOverview.vue`：隐藏（`v-show`）时不要响应 `workspace.state.revision`（A-27）。
6. 桌面多栏：会员列表可用 `.desktop-grid-2`，会员 + 详情可用 `.desktop-split`；组件内去掉 `max-w-2xl` / `max-w-4xl` 等无效宽度限制（C-02）。
7. `src/financial-writes.js:163` 的文案“请到铃铛查询”建议改为“提醒中心（顶部铃铛）”，与界面一致；如有断言需同步改。

**C 路**
1. `RelationalBackup.vue:71`、`RelationalConfiguration.vue:311` 的 `confirm()` 改 `useConfirm()`。
2. `VoiceSettings.vue` 根节点 `max-w-4xl`、`RelationalConfiguration.vue` 根节点 `max-w-2xl` 在桌面右侧详情区里会让内容偏窄，建议去掉。
3. `StoreSettings` 在 `OnlineCashier` 里现在传入 `:can-edit="owner && online"`，如需调整口径请告知。

**D 路**
1. `admin/src/views/VoiceSettingsView.vue`、`StoreSettingsView.vue` 已不被 `OnlineCashier` 使用，仅后台用，不删。
2. `admin/src/main.js` 可选：无需改动，`desktop-common.css` 已通过 `admin/src/style.css` 导入。
3. `tests/relational-online-ui.test.js` 的“merchant batch with no phone column…”在整文件运行时偶发失败（`input` 为 null，用例里还有 `DBG` 调试输出），单独运行通过。该用例与后台批量页相关，不是我改动的范围，请 D 路收尾时清理并确认稳定。
4. 后台若有自己的弹窗，也可以加 `.app-modal-backdrop` / `.app-modal-surface` 获得桌面居中效果。

**其他（不在三路内）**
- `android/.../MainActivity.java`：字号锁定（A-23）。
- `vite.config.js`：`build.target` 与旧 WebView（A-32）。

## 4. 待决策
1. 原生壳是否放开系统字号缩放与双指缩放（A-23）。
2. 字号以“大字版（style.css 旧意图）”还是“紧凑版（mobile-workspace.css 实际生效）”为准（A-17）。
3. “新增会员”是否挪到拇指可达区（A-15）。
4. 五个无人引用的文件是否删除（A-30）。
5. 退出应用是两次返回键（已按行业习惯改为两次）。如果你们的老用户已习惯三次，需要改回。
6. 头部可见文字“新增会员”与旧文案“登记会员”二选一，已选“新增会员”（与可访问名称、全部测试一致）。

## 5. 改过的测试
| 文件 | 改动 | 判断 |
|---|---|---|
| `tests/native-cashier-ui.test.js` | 返回键断言：第一次提示“再按一次返回键退出应用”，超过 2 秒重新计数，第二次连续返回才退出 | 测试过时（A-09 行为变更） |
| `tests/mobile-product-ui.test.js:175` | 负向断言文字从“再按两次返回键”改为“再按一次返回键” | 测试过时（旧文案已不存在，原断言会空转） |
| `tests/relational-online-ui.test.js`（第 1 个用例） | `has('新增会员') === false` 改为 `ui.button('新增会员').disabled === true` | 测试过时：该按钮一直存在但在账本未读到时禁用，原断言靠“可见文字‘登记会员’≠无障碍名称‘新增会员’”才成立 |

## 6. 待真机 / 浏览器验证
- 桌面 ≥1024px：侧栏、一行头部、设置左右分栏、居中弹窗。我用无头 Edge 对静态夹具（真实构建 CSS + 同结构标记）截图确认了侧栏、头部、设置分栏、弹窗居中（弹窗截图停在淡入动画中），没有在带数据的真实页面里逐页看过。
- 浏览器版 `#/…` 路由：后退/刷新的真实行为；多标签。
- A-11 软键盘弹起隐藏导航（`visualViewport` 判据，需真机）。
- A-08 资金核对弹窗按钮渲染。
- A-18 对比度改动后的视觉。
- 手机宽度（<1024px）回归：未改动手机规则，仅限定了平板的 672px 与去掉模糊/颜色修正，建议真机过一遍。
- 桌面“文字可选”：个别区域是否仍被 `.app-shell` 子规则禁选。
- `OnlineCashier` 的语音/门店设置在断网、未开通员工功能时的提示。

## 7. 跑过的命令与结果
- `npx vite build --outDir $env:TEMP\p-build-main --emptyOutDir`（根）：通过。
- admin：`npm --workspace=admin exec -- vite build --outDir …` 在 Windows 下报 “Could not resolve entry module”（输出目录与根不在同一解析路径），改为 `cd admin; npx vite build --outDir D:\UGit\member\output\p-build-admin --emptyOutDir`：通过。产物 CSS 检查：`.z-40`、`bg-black/60`、`rounded-t-[32px]`、`.max-w-lg`、`.sr-only`、`animate-slide-up`、`.dialog-sheet`、`to-teal-600`、`.w-11`、`.tabular-nums` 均存在；`bg-indigo-700` 用临时探针文件验证后生成 1 条，探针已删除。
- `node --test tests/<文件>`（只跑相关）：`native-cashier-ui` 2/2；`review-regressions` 23/23；`admin-management-ui` 7/7；`voice-settings-ui` 4/4；`notices` 20/20；`native-update-v2-ui` 14/14；`mobile-product-ui` 24/25（失败项为 B 路 `CustomerFilter` 造成，见移交 B-2）；`relational-online-ui` 18/19（失败项为 D 路用例偶发，单独运行通过，见移交 D-3）。
- 修改前基线：`relational-online-ui` 19/19、`native-cashier-ui` 2/2、`mobile-product-ui` 25/25、`review-regressions` 23/23。
- 未运行 `npm test` 全量。

## 8. 新增文件
`src/desktop-common.css`、`src/desktop-workspace.css`、`src/components/AppToast.vue`、`src/composables/{useDesktop,useConfirm,useToast,useBrowserHistory,useKeyboardInset,useGlobalShortcuts}.js`、`src/utils/datetime.js`、`docs/review/DESKTOP_CONVENTIONS.md`、`docs/review/FIXES-P.md`。
构建产物目录 `output/p-build-admin`、`output/p-build-admin2`（已被 `.gitignore` 忽略）与 `%TEMP%\p-build-main` 为验证产物。
