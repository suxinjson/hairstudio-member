# B 区审查报告：核心业务页面（只读审查）

审查范围：`src/components/` 下 RelationalSale / RelationalMembers / RelationalLedger / RelationalReports / TransactionCard / DashboardSummary / CustomerFilter / RelationalOpenings / RelationalPending / RelationalBatches / FinancialOverview，以及 `src/DemoFinancial.vue`、`src/relational-presentation.js`、`src/member-filters.js`、`src/money.js`。
为定位根因另外读取了：`Keypad.vue`、`composables/useRelationalPage.js`、`composables/useModalLayers.js`、`RelationalWorkbench.vue`、`OnlineCashier.vue`、`NativeCashier.vue`、`AppHeader.vue`（仅查入口与搜索）、`src/mobile-workspace.css`、`src/style.css`、`src/relational-workspace.css`。
未修改任何源码；仅新增本报告文件。所有行号均为本次实际打开文件所见。无法仅凭读代码确认的计算样式 / 真机行为标注「待验证」。

## 0. 先决事实（影响多条发现）

- 电脑端宽度被硬限制：`OnlineCashier.vue:25`、`NativeCashier.vue:26` 的 `<main class="cashier-content … max-w-4xl">`，再被 `mobile-workspace.css:301-303` 的 `@media (min-width:768px){ .app-shell .cashier-content { max-width: 672px } }` 压到 672px（该规则为非 layer、特异性更高，计算值待浏览器验证）。底部导航还有 `RelationalWorkbench.vue:163` 的 `max-w-lg`（512px）。
- 全局触控与字号补丁集中在 `mobile-workspace.css:46-57`：`.app-shell button{min-height:44px}`、输入框 16px、`text-xs` 抬到 13px、`text-slate-400` 重映射为 #64748b。所以多数「<44px / 字太小」问题已被全局规则兜住，下文只报仍有缺口的地方。
- 弹层的 Esc、焦点陷阱、背景 inert、返回焦点由 `useModalLayers.js`（以 `.app-modal-backdrop` 为层）统一提供，`OnlineCashier.vue:104` / `NativeCashier.vue:158` 挂载。
- 搜索框在 `AppHeader.vue:53-92`，不在 RelationalMembers 内；RelationalMembers 通过 `searchQuery` prop 做 150ms 防抖查询（`RelationalMembers.vue:419-426`）。

---

## 1. 跨页面 / 电脑端能力

【B-01】【高】【桌面端 / 美观】电脑宽屏仍是 672px 单栏，没有多栏 / 表格布局
- 位置：`src/mobile-workspace.css:301-303`；`src/OnlineCashier.vue:25`；`src/NativeCashier.vue:26`；`src/components/RelationalWorkbench.vue:163`
- 现象与证据：`@media (min-width: 768px) { .app-shell .cashier-content { max-width: 672px; } }`；`<main class="cashier-content w-full max-w-4xl mx-auto …">`。会员、流水、报表都在这条 672px 列里竖向堆叠。FinancialOverview 的 3 列断点（`FinancialOverview.vue:894-905`）也只能在 ~624px 内排 3 列。
- 影响：1920px 屏幕约 65% 空白；对账、翻会员、看报表都要不停滚动；没有「左列表 + 右详情」。
- 建议方向：≥1024px 引入桌面壳（侧边栏 + 多栏 + 数据表格），手机壳保持不变。

【B-02】【高】【桌面端 / 操作】消费金额输入框在常规屏幕上被隐藏，键盘无法录入金额，屏幕小键盘只能用鼠标点
- 位置：`src/mobile-workspace.css:207`、`:235-236`；`src/components/RelationalSale.vue:43-45`；`src/components/Keypad.vue`（全文无 keydown）
- 现象与证据：`.consume-amount-input { display: none; … }`；仅在 `@media (max-height: 480px)`（`mobile-workspace.css:232-240`）才 `display:block`。Sale 模板 `:45` 有 `<input class="consume-amount-input" inputmode="decimal">`，但在桌面/竖屏手机上不可见，也不可聚焦；Keypad 的 1-9 / `.` / `00` / 退格 / 清空只有 `@click`。
- 影响：电脑收银员不能用数字键盘输入金额，也不能按 Enter 提交，只能鼠标逐键点 `consume-sheet` 里的屏幕小键盘（每笔金额 4~7 次点击 + 核对 + 确认）。
- 建议方向：桌面（`pointer:fine` 或 ≥1024px）显示并自动聚焦金额输入框，Keypad 同时监听物理数字键 / Enter / Backspace。

【B-03】【高】【桌面端】导出 / 打印 / 批量操作 / 数据表格全部缺失
- 位置：RelationalLedger.vue、RelationalReports.vue、RelationalMembers.vue（整体）；`src/*.css` 无 `@media print`
- 现象与证据：对本区组件 grep `导出|export|print|\.csv|下载`，只在 RelationalBatches（导入）和 RelationalBackup（备份）出现。流水、报表、会员名单都没有导出 CSV / 打印按钮；没有多选、批量充值/归档/打标签；没有 `@media print` 样式。
- 影响：店主月底对账、给会计出报表、导出会员名单、打印小票 / 对账单都做不了，这是电脑端最常见的诉求。
- 建议方向：为流水与报表增加 CSV/Excel 导出与打印样式，会员列表增加多选与批量动作（至少导出）。

【B-04】【中】【桌面端 / 操作】无键盘快捷键，Tab / Enter 流程依赖默认顺序
- 位置：全部本区组件；对 `src/**/*.vue,*.js` grep `keydown|Escape` 仅命中 `useModalLayers.js:68`、`CustomerFilter.vue:2,5,10`、`NativeCashier.vue:254`、`RelationalMembers.vue:287,610`
- 现象与证据：没有「/ 聚焦搜索」「N 新建会员」「F2 扣款」「Ctrl+Enter 确认」「↑↓ 选行 / Enter 打开」。会员行是 `<article>` 里一个 `<button>`（`RelationalMembers.vue:41-62`），只能靠 Tab 逐行走过 30 行。
- 影响：电脑端无法凭键盘高速操作；Tab 要经过 30 行 × 3 个按钮才到分页。
- 建议方向：补一层桌面快捷键（搜索、新建、选行、确认）与行级 roving tabindex。

【B-05】【高】【性能 / 操作】每次账本 `revision` 变化会扇出 7~9 个读请求，且包含 `v-show` 隐藏的页面，同时把页面内容替换成加载中
- 位置：`RelationalMembers.vue:428-436`；`RelationalLedger.vue:205-207`；`FinancialOverview.vue:364-374`；`RelationalReports.vue:390-394`、`:355`；`RelationalWorkbench.vue:56,64,68`（`v-if + v-show` 保活）
- 现象与证据：`watch(() => props.workspace.state.revision, …)` 在四个组件里都存在。一次入账后：Members `page.refresh()`（详情开着再多 3 个读）；Ledger `page.load()`（回到第一页并清空 rows）；Overview `loadAll()` 4 次读（`reportBusiness`×3 + `reportBreakdown`）；Reports `reportBusiness` + `reportBreakdown`。隐藏的页面照样请求。Overview 与 Reports 还重复请求同一区间（7 日 / 本月）。Reports 另外在 `window focus` 与 `visibilitychange`（`:408-411`）都会 `refresh()`，`load()` 开头 `result.value = null`（`:355`）整页闪成转圈。
- 影响：云账本 / 4G 下每笔交易后一串请求；电脑端切换窗口就整页重算并闪烁；翻到第 3 页的流水被拉回第 1 页。
- 建议方向：只刷新当前可见页，其他页标记 stale 后在显示时再拉；刷新时保留旧数据（stale-while-revalidate）；Overview 与 Reports 共享一次请求。

【B-06】【中】【桌面端 / 操作】应用壳 `select-none` 使金额 / 电话 / 备注在电脑上无法拖选复制
- 位置：`src/OnlineCashier.vue:2`、`src/NativeCashier.vue:2`；`mobile-workspace.css:60-61`（仅 `.selectable` 与 `code` 例外）
- 现象与证据：`class="app-shell … select-none …"`；本区只有 `RelationalMembers.vue:110`（电话）、`TransactionCard.vue:97-104`（单号）、`RelationalPending.vue:5` 加了 `selectable`。流水金额、备注、会员姓名、报表数字都选不中。
- 影响：电脑用户想复制金额或备注到微信 / Excel 只能手敲。
- 建议方向：桌面（`pointer:fine`）恢复文字选择，仅对按钮 / 导航保留 `select-none`。

【B-07】【中】【美观】同一概念「消费」在不同页面是三种颜色，扣款按钮颜色也不统一
- 位置：见下
- 现象与证据：
  - 琥珀：`FinancialOverview.vue:474-476`（消费数字 #d97706）、`:128-134`（趋势线 #f59e0b）、`DashboardSummary.vue:14-16`、会员列表扣款按钮 `RelationalMembers.vue:784-786`（#f59e0b→#d97706）。
  - 红 / 玫红：`TransactionCard.vue:375-377`（`#dc2626`）、`RelationalReports.vue:46-48,73-80`、`RelationalSale.vue:339,375`。
  - 绿：`RelationalReports.vue:160,216`（排行 / 结构的消费额 emerald-800）、`RelationalMembers.vue:214`（会员详情里消费 `text-slate-900`，充值 emerald-600）。
  - 会员详情底部两个大按钮在模板里是充值 emerald / 消费 rose（`RelationalMembers.vue:246,258`），但 `style.css:770-771` 把两个按钮改成浅绿 / 实心绿（计算后实际颜色待验证）。
- 影响：店员要重新学「红 = 消费？橙 = 消费？绿 = 消费？」，金额正负颜色失去意义。
- 建议方向：统一一套语义色（充值入账 / 消费扣款 / 欠款 / 冲正）并在所有页面复用。

【B-08】【中】【美观 / 数字】金额格式不统一：无千分位，负数写成 `¥-12.00`，也有 `−¥12.00`
- 位置：`src/relational-presentation.js:3-7`；`RelationalSale.vue:335`；`RelationalMembers.vue:152,156`；`RelationalReports.vue:127,125,126`；`TransactionCard.vue:175-176`
- 现象与证据：`displayCents` 返回 `'-' + whole + '.' + frac`，无千分位；模板统一写 `¥{{ displayCents(x) }}`，负数就渲染成 `¥-12.00`（核对弹窗「当前余额」、报表「余额变化」）。TransactionCard 却是 `−¥12.00`（`:175`）。
- 影响：五位数以上金额（常见于储值 5000~20000 元的会员）难以一眼读出；同一笔欠款有两种写法。
- 建议方向：集中一个格式化函数（千分位 + 统一负号位置），各页面只调用它。

【B-09】【中】【美观 / 无障碍】若干小号文字对比度不足
- 位置：`RelationalMembers.vue:784-791`；`TransactionCard.vue:344-348,401-404,307-310,574-577`；`FinancialOverview.vue:474-476,695-697`
- 现象与证据：会员行「扣款」按钮白字 13px on `#f59e0b→#d97706` 渐变，对比度约 2.1–3.2:1（按色值估算）；`.transaction-time { color:#94a3b8 }` 在白底约 2.6:1，且 scoped 样式绕开了 `mobile-workspace.css:48` 的全局提亮；`.badge.pending`（#d97706 on 浅琥珀，11px）约 3:1；类型徽章「消」同理；`.tech-list dd.mono` 10px；`.legend-item.warning` 11px #d97706。会员详情近期记录里充值金额 emerald-600 on slate-50（`RelationalMembers.vue:214`）约 3.6:1。
- 影响：强光下（门店灯光 / 户外）看不清时间与状态；低视力用户读不到。
- 建议方向：小字最低 4.5:1，按钮渐变改深色或换文字色。

【B-10】【中】【操作】按钮禁用时不告诉用户原因
- 位置：`RelationalSale.vue:120,257`；`Keypad.vue:63`；`RelationalOpenings.vue:10,43`；`RelationalBatches.vue:14`
- 现象与证据：`:disabled="busy || blocked || !form.pay"`、`:disabled="disabled || !isValidAmount"`；Openings 的「选择并核对期初文件」在两个摘要不是 64 位小写十六进制时直接置灰，页面没有任何提示；充值金额格式错误提示仅在 `form.pay` 非空时出现（`RelationalSale.vue:223`），且用 `role="status"`。
- 影响：用户不知道是金额没填、格式错、还是账本待办 (`blocked`) 导致按钮灰了。
- 建议方向：禁用旁给一句原因，或改成可点击并就地报错。

【B-11】【中】【操作】软键盘遮挡：未发现 `visualViewport` / `interactive-widget` / Manifest 的 `windowSoftInputMode` 设置，待真机验证
- 位置：`index.html:5`；`android/app/src/main/AndroidManifest.xml`（无 `windowSoftInputMode`）；`RelationalSale.vue:127-264`；`RelationalMembers.vue:287-334`
- 现象与证据：充值抽屉 `max-h-[92vh]`（`mobile-workspace.css:198` 改为 100dvh 计算）、内容区 `overflow-y-auto`、底部「核对金额」固定。输入备注 / 实收时键盘是否把底部按钮或输入框顶出屏幕，取决于 WebView 的 resize 行为，代码里没有显式处理（仅 `CustomerFilter.vue:33` 用了 visualViewport）。
- 影响：Android 上可能出现输入框被键盘盖住、需要先收键盘才能点「核对金额」。
- 建议方向：设 `adjustResize` 并在真机验证充值 / 编辑会员两个表单。

【B-12】【低】【无障碍】视口禁止缩放（范围外，仅提示）
- 位置：`index.html:5`
- 现象与证据：`maximum-scale=1.0, user-scalable=no`
- 影响：低视力用户无法双指放大金额。
- 建议方向：去掉 `user-scalable=no`，页面已用 16px 输入，不会触发 iOS 缩放。

---

## 2. RelationalSale.vue（收银：消费 / 充值 / 冲正）

主流程点击数（从会员列表出发）：
- 消费，用常用项目：扣款(1) → 选项目(1) → 核对扣款(1) → 确认扣款(1) = 4 次；
- 消费，手输金额：扣款(1) → 数字键(n，含小数点) → 核对(1) → 确认(1) = n+3 次；
- 充值，用套餐：充值(1) → 点套餐(1) → 核对金额(1) → 确认充值(1) = 4 次，再加可选「收款方式」；
- 欠款交易：额外 1 次勾选同意（`:355-360`）。
步数合理，核对页面清晰。问题集中在输入细节和桌面端。

【B-13】【中】【操作 / 无障碍】收银抽屉打开后没有初始聚焦的输入控件
- 位置：`RelationalSale.vue:6-122`（消费）、`:127-264`（充值）；对比 `RelationalMembers.vue:298` 的 `data-initial-focus`
- 现象与证据：Sale 模板里没有 `data-initial-focus`，`useModalLayers.js:63` 回退为聚焦弹层 surface（`tabindex=-1`）。
- 影响：桌面键盘用户要多次 Tab 才到金额 / 实收输入；读屏用户听到的是整个对话框而不是首个字段。
- 建议方向：充值聚焦「实收」，消费（桌面）聚焦金额输入。

【B-14】【中】【操作】点备注输入框后小键盘消失，且没有自动恢复
- 位置：`RelationalSale.vue:103`、`:112`、`:44`
- 现象与证据：备注 `@focus="textEditing = true"`，Keypad `v-if="!selectedItems.length && !textEditing"`；`textEditing` 只在点金额文字按钮 `@click="textEditing = false"`（`:44`）时复位，备注 blur 不复位。此时底部变成 `book-primary` 提交按钮（`:120`，由 `consume-review-active` 控制显示）。
- 影响：店员写完备注想再改金额时，小键盘不见了，必须猜到点上方大金额才能恢复。
- 建议方向：备注 blur 时复位，或给键盘区一个「改金额」入口。

【B-15】【中】【操作】选了常用项目后金额变只读，无法改价 / 抹零，只能「手输金额」清空全部项目
- 位置：`RelationalSale.vue:39`、`:45`、`:477`
- 现象与证据：`:readonly="selectedItems.length > 0"`；`useManualAmount()` 执行 `selectedItems.value = []; form.pay = ''`。
- 影响：理发 / 美容常见的「抹零、熟客折扣、加价」都要放弃项目明细，导致流水里只剩「自定义消费」，项目统计（报表「服务项目」）失真。
- 建议方向：允许项目明细 + 手工调整金额（记录折扣 / 调整项）。

【B-16】【中】【操作 / 危险操作】点背景或按 Esc 会直接丢弃已输入金额，无确认
- 位置：`RelationalSale.vue:2`、`:507-514`；`useModalLayers.js:68-72`
- 现象与证据：`@click.self="onBackdropClick"` → 无预览时直接 `emit('close')`。桌面上 560px 的抽屉两侧整片都是背景，误点概率高。
- 影响：电脑端输入一半的金额 / 备注被一次误点清空。
- 建议方向：表单有内容时点背景只闪动提示，或关闭前确认。

【B-17】【中】【操作】提交中无法退出，也无超时 / 取消入口
- 位置：`RelationalSale.vue:30,150,275,286`（关闭按钮 `:disabled="busy"`）、`:507-509,515-526`（背景 / goBack 在 busy 时直接 return）
- 现象与证据：`commit()` 里 `busy.value = true` 后若网络挂起，按钮、背景、Esc、Android 返回键都被拦（`RelationalWorkbench.vue:408` 也在 busy 时返回 true）。`workspace.submit` 是否有超时在 B 区外，待验证。
- 影响：网络卡住时店员被锁在「提交中…」界面。
- 建议方向：超过若干秒后提供「稍后按原单核对」的退出路径。

【B-18】【中】【无障碍】冲正面板没有对话框语义，输入框高度也低于其他表单
- 位置：`RelationalSale.vue:269-289`
- 现象与证据：`<section class="app-modal-surface …">` 无 `role="dialog"` / `aria-modal` / `aria-labelledby`，对比消费 / 充值（`:10-12`、`:131-133`）和核对弹窗（`:302-304`）都有；标题是 `<h3>` 而非带 id 的标题；原因输入 `h-10`（`:282`，被全局 `min-height:44px` 兜住）。冲正说明里 `变动 ¥{{ displayCents(entry?.deltaCents) }}`（`:279`）对消费单会显示 `¥-35.00`。
- 影响：读屏不会把它当对话框；`useModalLayers.js:55` 退化为聚焦背景层。
- 建议方向：补全对话框语义，与另外两种抽屉保持一致。

【B-19】【低】【操作】冲正原因非必填，默认写「店主手工冲正」
- 位置：`RelationalSale.vue:571`、`:282`
- 现象与证据：`reason: form.note || '店主手工冲正'`，输入框 `placeholder="填写冲正原因"` 但不是 `required`。
- 影响：审计时多笔冲正原因都一样，无法追溯。
- 建议方向：要求填写（可提供常用原因快捷选项）。

【B-20】【中】【无障碍】开关式选择按钮缺少选中状态语义
- 位置：`RelationalSale.vue:72-82`（常用项目）、`:170-185`（充值套餐）、`:228-237`（收款方式）
- 现象与证据：选中仅靠 `bg-emerald-700 text-white` 的 class 变化，没有 `aria-pressed` / `role="radio"`。
- 影响：读屏用户听不到哪个套餐 / 收款方式已选；单靠颜色区分。
- 建议方向：加 `aria-pressed`，收款方式用 radiogroup。

【B-21】【低】【操作】Keypad 空值按「00」产生 `00`，随后输入会得到 `005`
- 位置：`Keypad.vue:143-161`、`:88-95`
- 现象与证据：`val=''` 且 `char='00'` → 不含 `.`、`val !== '0'` → `val += '00'`；之后按 5 变成 `005`（`val === '0'` 的前导零处理只对单个 `0` 生效）。金额解析 `yuanCents` 能接受，但顶部大字显示 `005`。静态推演，待验证。
- 影响：显示不规范，易让人怀疑金额。
- 建议方向：空值或 0 时忽略「00」。

【B-22】【低】【操作】充值收款方式默认「微信」
- 位置：`RelationalSale.vue:419`、`:226`
- 现象与证据：`payment: '微信'`，文案提示「默认微信，请按实收渠道核对」。
- 影响：现金 / 银行卡收款漏改时会按微信入账，影响付款方式报表。
- 建议方向：不预选，或记住上一次选择。

【B-23】【低】【性能】watch 源里每次都 `JSON.stringify(selectedItems)`
- 位置：`RelationalSale.vue:444`
- 现象与证据：`watch(() => [form.planId, …, JSON.stringify(selectedItems.value), …], …, { flush:'sync' })`；项目最多 100 行（`:489`），实际影响很小。
- 影响：可忽略，仅代码味道。
- 建议方向：改为 deep watch 或比较版本号。

**手机端体验评分：4 / 5**。核对页、欠款二次确认、版本冲突重读（`:601-619`）、防重复提交都到位，键盘 + 项目快选步数少。
**电脑端体验评分：2 / 5**。金额输入框被隐藏、Keypad 只认鼠标、无初始聚焦、点背景即丢数据（B-02、B-13、B-16）。

---

## 3. RelationalMembers.vue（会员）

【B-24】【高】【桌面端 / 长列表】电脑端会员仍是单列卡片，每页 30 条，只有上一页 / 下一页
- 位置：`RelationalMembers.vue:40-96`、`:398-402`、`:92-96`；`useRelationalPage.js:3-5`
- 现象与证据：`limit: 30`；分页只有 `navigateMembers('previous'|'next')`；无页码跳转、无排序（按余额 / 最近消费 / 欠款额）、无列选择；每行 `min-height: 100px`（`:744`、`mobile-workspace.css:87`），一页约 3000px。会员数上千时，找人只能靠搜索。
- 影响：电脑端无法扫一眼看到 20+ 会员的姓名 / 电话 / 余额 / 最近消费；hover、键盘选行、多选都没有。
- 建议方向：桌面用表格 + 固定表头 + 排序 + 行 hover 操作，手机保持卡片。

【B-25】【高】【操作 / 危险操作】归档会员不可恢复，却只用原生 `window.confirm`
- 位置：`RelationalMembers.vue:233-235`、`:685-697`、`:14`
- 现象与证据：`globalThis.confirm('归档账户为零的会员“…”？历史流水将保留。')`；页面提示「当前暂不支持恢复原档案；再次登记将创建独立的新档案」。
- 影响：归档后无法找回；原生 confirm 样式与 App 其他二次核对不一致，Android WebView 是否显示 / 被抑制待验证；确认文案没提「不可恢复」。
- 建议方向：改用 App 内核对弹层，明确写出「不可恢复」，或提供恢复入口。

【B-26】【中】【操作】每次点充值 / 扣款都先串行读取收银规则，期间所有按钮被禁用，等待提示在列表顶部
- 位置：`RelationalMembers.vue:555-577`、`:391`、`:24`
- 现象与证据：`openSale` 先 `await props.workspace.read('getConfiguration')`；`blocked` 含 `saleLoading`，列表里每一行的充值 / 扣款按钮都被 `:disabled="blocked"`（`:72,81`）；提示文案「正在读取收银规则…」在页面顶部（`:24`），滚到下面的用户看不到。
- 影响：网络慢时点了没反应也没提示；配置每次重复读取。
- 建议方向：缓存配置（revision 变化再失效），按钮自身显示 loading。

【B-27】【中】【操作】成功回执只显示在列表顶部，且永不消失
- 位置：`RelationalMembers.vue:17`、`:590-607`、`:674,692`
- 现象与证据：`receipt` 由 `settled` / `saveProfile` / `archive` 赋值，全文件没有 `receipt.value = ''`；条件 `v-if="receipt && !detail"`，渲染在列表上方。
- 影响：滚动到列表下方完成快捷扣款后，看不到成功提示（只有抽屉关闭）；旧回执一直挂在页面上，容易被误认为是最新一笔。
- 建议方向：用固定位置的 toast（几秒后消失），保留「查看单据」入口。

【B-28】【中】【操作】会员登记表单校验薄弱，错误统一显示在表单顶部
- 位置：`RelationalMembers.vue:294-312`、`:302`、`:610-615`
- 现象与证据：仅姓名 `required`；手机号 `type="tel" maxlength="64"` 无格式 / 长度校验；服务端错误以 `profileError` 渲染在表单最上面（`:294`）而不是字段旁；标签靠 `|` 分隔（`:305`）；`@keydown.enter="nextEditorField"` 让 Enter 跳下一格，最后一格（标签）会跳进 textarea，没有「Enter 保存 / Ctrl+Enter 保存」。
- 影响：输错手机号要到保存后才知道；标签输入不直观；桌面用户无法 Enter 保存。
- 建议方向：字段级校验与就地提示，标签改 chip，桌面加 Ctrl+Enter。

【B-29】【中】【操作】编辑 / 新增会员抽屉：点背景直接关闭并丢失已填内容
- 位置：`RelationalMembers.vue:286`、`:609`
- 现象与证据：`@click.self="closeEditor"`；`closeEditor` 仅判断 `profileBusy`。
- 影响：登记新会员填了姓名 / 电话 / 备注后误点背景，全部丢失。
- 建议方向：有改动时关闭前确认。

【B-30】【中】【小屏】320px 宽度下会员行被「充值 + 扣款」挤压，姓名 / 电话被截断（按 CSS 估算，待真机验证）
- 位置：`mobile-workspace.css:87`（`grid-template-columns: minmax(0,1fr) auto`）、`:96`（`.customer-consume min-width:76px`）；`RelationalMembers.vue:757-777`、`:64-88`
- 现象与证据：右列 `auto` 宽度 = 余额与「充值(≥44px) + 6px + 扣款(≥76px)」两者较大者 ≈ 130px+；320px 屏减去内容边距 20px、行内边距 20px、间距 10px、头像 34px + 12px 后，姓名 + 电话只剩约 90px，`customer-identity` 全部 `nowrap + ellipsis`（`:749`），电话会被截。
- 影响：窄屏上看不全电话，两个紧挨的按钮易误触。
- 建议方向：≤360px 时把按钮放到第二行，或将扣款 / 充值合并为一个主按钮 + 更多。

【B-31】【低】【性能】会员详情读取串行，并多取了数据
- 位置：`RelationalMembers.vue:521-528`、`:191`
- 现象与证据：先 `await getMember`，再并行 `listLedger({limit:15})` 与 `getMemberTotals`；界面只展示前 5 条（`detailLedgers.slice(0,5)`）。
- 影响：详情抽屉先出空白再出内容；多取 10 条。
- 建议方向：三个读请求并行，`limit` 改为 5。

【B-32】【低】【美观】充值与消费两个主按钮用同一个图标 💳
- 位置：`RelationalMembers.vue:249`、`:261`
- 现象与证据：两个按钮都是 `<span class="detail-action-icon">💳</span>`。
- 影响：图标不区分动作；与页面其他位置用 lucide 图标不一致（`:32` 的 `UsersRound`）。
- 建议方向：使用语义不同的 lucide 图标。

【B-33】【低】【无障碍】会员行主按钮的 `aria-label` 覆盖了可见内容
- 位置：`RelationalMembers.vue:47-62`
- 现象与证据：`<button :aria-label="member.name">` 内含电话、备注、最近消费；读屏只读姓名，电话 / 最近消费被屏蔽。
- 影响：读屏用户听不到电话和最近消费。
- 建议方向：去掉 `aria-label`，让可见文本构成可访问名称。

【B-34】【低】【操作】筛选能力偏弱
- 位置：`src/member-filters.js:2-8`；`RelationalMembers.vue:13-15`
- 现象与证据：「最近消费」固定 12 人且无「查看更多」；「低余额」阈值写死 0–50 元；无排序 / 标签筛选 / 余额区间；筛选与搜索保留在 Workbench 的 `memberFilter` / `searchQuery`（切页保留，这点好）。
- 影响：店主想看「余额 < 100」或「30 天未消费」做回访做不到。
- 建议方向：增加可配阈值与排序。

【B-35】【低】【代码】会员页内的搜索表单是死代码
- 位置：`RelationalMembers.vue:7-12`、`:359`、`:408`、`:736-741`
- 现象与证据：`showSearch: Boolean` 默认 false，`RelationalWorkbench.vue:15-32` 没有传；真正的搜索在 AppHeader。`searchLocal`、`.member-range`、`.member-search` 样式均无人用。
- 影响：维护者容易误以为页内有搜索。
- 建议方向：清理。

**手机端体验评分：4 / 5**。列表信息密度合理，欠款有红色标识，有空态 / 错误态 / 重试 / 分页，防抖搜索加序号防乱序；扣分点是回执位置和 320px 挤压。
**电脑端体验评分：2 / 5**。单列卡片 + 30 条翻页，无表格 / 排序 / 快捷键 / 批量。

---

## 4. RelationalLedger.vue + TransactionCard.vue（流水）

【B-36】【高】【长列表 / 操作】流水分页只有「首页」与「下一页」，没有上一页；每次翻页整表被加载中替换
- 位置：`RelationalLedger.vue:46-50`、`:72-82`、`:140-143`；`useRelationalPage.js:29-39`
- 现象与证据：Ledger 用的是非 bounded 的 `useRelationalPage`，`load()` 先 `rows.value = []`；模板 `v-else-if="page.busy.value"` 用整块转圈替换列表；按钮只有 `回到第一页` 和 `下一页`（`:74-79`）。Members 用 `bounded: true` 才有上一页。
- 影响：翻过头只能回到第一页重翻；对账时在第 4 页核对一半，误点一次就要重翻 3 页；每页每次闪烁、滚动位置丢失。
- 建议方向：沿用 Members 的 bounded 分页（上 / 下页 + 页码），翻页期间保留旧列表。

【B-37】【高】【无障碍 / 桌面端】流水卡片是可点击的 `div`，键盘与读屏无法展开，冲正按钮藏在展开区内
- 位置：`TransactionCard.vue:2-6`、`:33-35`、`:110-120`
- 现象与证据：`<div class="transaction-card" @click="toggleDetail">`，没有 `role="button"` / `tabindex` / `aria-expanded` / 键盘事件；展开图标 `<ChevronDown>` 没有 `aria-hidden`；「账务冲正」仅在展开后出现。
- 影响：键盘 / 读屏用户无法查看明细也无法冲正；Tab 顺序跳过整张卡片。
- 建议方向：用 `<button aria-expanded>` 包住卡片头部，或给 div 补齐 role / tabindex / Enter / Space。

【B-38】【中】【美观 / 正确性】卡片时间用设备本地时区，而页面其他地方按营业日 UTC+8
- 位置：`TransactionCard.vue:199-225`；对比 `RelationalLedger.vue:135`、`relational-presentation.js:29-30`
- 现象与证据：`new Date(now.getFullYear(), …)`、`toLocaleTimeString('zh-CN', …)` 都取设备时区；Ledger 的筛选、会员页 `formatTime`（`RelationalMembers.vue:487-494`）都用 `BUSINESS_OFFSET = 480`。
- 影响：设备时区不是 UTC+8（电脑时区被改、出差）时，「今天 / 昨天」与营业日对不上，凌晨交易归属错。
- 建议方向：统一用营业日时区格式化。

【B-39】【中】【操作】流水页对账能力薄弱：无合计、无金额 / 付款方式 / 会员筛选
- 位置：`RelationalLedger.vue:20-37`、`:72-82`
- 现象与证据：筛选只有「类型」「时间」两个下拉 + 头部关键字；底部只有「本页 N 条 · 营业日 UTC+8」，没有当前筛选范围的充值 / 消费合计。冲正流程：展开(1) → 账务冲正(1) → 填原因 → 核对冲正(1) → 确认冲正(1)，共 4 次点击 + 等待读取会员（`:209-224`）。
- 影响：对账要靠另外切到「完整报表」；不能按付款方式（微信 / 现金）对账。
- 建议方向：加筛选范围合计与付款方式筛选。

【B-40】【低】【代码 / 操作】TransactionCard 有未使用的复制逻辑，单号没有复制按钮
- 位置：`TransactionCard.vue:143`、`:232`、`:238-246`、`:593-626`；`RelationalLedger.vue:65`
- 现象与证据：`cardRef` 从未绑定到元素，`scrollIntoView` 永远不执行；`handleCopy` 与 `.btn-copy` 样式未使用；`copyText` prop 传进来却没用。Ledger 里还有未使用的 `labels`、`timestamp`、`displayAbsoluteCents`（`:134-135`、`:91`）。
- 影响：客服核对时需要长按单号；多余代码。
- 建议方向：加复制按钮，删除死代码。

【B-41】【低】【操作】空态没有「清除筛选」入口
- 位置：`RelationalLedger.vue:52-54`
- 现象与证据：`没有符合条件的交易流水记录` 只有一行 `text-xs` 灰字。
- 影响：筛选到空后需要手动把两个下拉改回。
- 建议方向：空态加「清除筛选」按钮。

**手机端体验评分：3 / 5**。卡片视觉清晰、金额大、正负色明确，展开明细好用；扣分在分页无上一页、整表闪烁、小字对比度。
**电脑端体验评分：2 / 5**。卡片列表不适合对账，没有表格 / 合计 / 导出 / 键盘展开。

---

## 5. RelationalReports.vue + DashboardSummary.vue（报表）

【B-42】【中】【美观 / 无障碍】趋势图在手机上看不到具体金额，且只靠颜色区分两条线
- 位置：`RelationalReports.vue:55-103`
- 现象与证据：数据点 `<circle r="3">` 里只有 `<title>`（`:85-88`），触屏没有悬停；y 轴无刻度，只有零基线的「0 元」文字；两条线靠 #15803d / #e11d48 区分（`:67,76`），同一图例用 11px 字。
- 影响：手机上无法读出某天金额；红绿色弱用户难区分。
- 建议方向：点击数据点弹出提示，线型 / 标记点也做区分。

【B-43】【中】【美观 / 数字对齐】报表表格金额左对齐、无等宽数字；卡片金额也没有 `tabular-nums`
- 位置：`RelationalReports.vue:116-127`（每日明细）、`:209-216`（结构，仅净额右对齐）；`TransactionCard.vue:365-369`；`FinancialOverview.vue:463-468`；`DashboardSummary.vue:11,16,24,28`
- 现象与证据：`<td class="py-1.5 px-2 text-emerald-700">¥{{ … }}</td>`，无 `text-right` / `tabular-nums`；`.amount` / `.metric-value` 的 scoped 样式无 `font-variant-numeric`（`mobile-workspace.css:92,95,163,165,188` 只覆盖了部分选择器）。
- 影响：金额位数不同时小数点不对齐，竖向比较困难。
- 建议方向：金额列右对齐并统一 `tabular-nums`。

【B-44】【中】【性能 / 操作】报表每次重新计算都清空结果并转圈，窗口获得焦点也会重算
- 位置：`RelationalReports.vue:349-369`（`result.value = null`）、`:404-412`
- 现象与证据：`load()` 先清空 `result`，页面整体变成加载占位，滚动位置丢失；`window focus` 与 `visibilitychange` 都会触发 `refresh()`；`watch(revision)` 同样触发（详见 B-05）。
- 影响：电脑端在报表与其他窗口间切换时反复闪屏；手机端回前台也会闪。
- 建议方向：保留旧数据，仅在日期变化时才清空；focus 重算做节流。

【B-45】【低】【文案】同一指标有四种叫法
- 位置：`FinancialOverview.vue:21,56`；`DashboardSummary.vue:10,15`；`RelationalReports.vue:273-281`
- 现象与证据：实收充值 / 净实收充值 / 充值实收 / 累计实收；消费扣款 / 净消费扣款 / 净消费额 / 累计消费。
- 影响：店主不确定它们是不是同一个口径。
- 建议方向：统一术语表。

【B-46】【低】【操作】排行榜不能点进会员 / 流水
- 位置：`RelationalReports.vue:145-162`；对比 `FinancialOverview.vue:166`
- 现象与证据：Reports 的排行是纯展示 `<li>`；Overview 的「本周活跃会员」可点击跳转。
- 影响：看到排名后想看某会员流水要另外去搜。
- 建议方向：排行行可点击。

**手机端体验评分：3 / 5**。信息完整，有自定义区间与「日期已修改，点查询」提示；但图表可读性、表格对齐、重复刷新闪屏拉低体验。
**电脑端体验评分：2 / 5**。表格折叠在 `<details>` 里、无导出 / 打印，672px 宽度放不下图表 + 表格并排。

---

## 6. FinancialOverview.vue（经营概览）

【B-47】【严重】【数据口径 / 正确性】「净收益」把「实收充值」与「消费扣款」相加，会重复计入收入，且未扣成本（口径待业务确认）
- 位置：`FinancialOverview.vue:228-240`、`:35-38`、`:62-65`
- 现象与证据：`const recharge = BigInt(todayData.value.netActualPayCents || '0'); const consume = BigInt(todayData.value.netConsumptionCents || '0'); return String(recharge + consume);`。`netConsumptionCents` 在数据层是正数的净消费额（`relational-reports.js:97`：`consumptionCents - reversedConsumptionCents`；排行榜 `FinancialOverview.vue:170` 也按正数展示）。预付卡充值是现金流入，消费是同一笔储值的核销，相加等于同一钱算两次。模板标签是「净收益」「本月净收益」，月度那一项始终套 `positive` 绿色（`:64`）。
- 影响：店主看到的「净收益」可能是真实当日现金流或消费的两倍左右，直接用来判断经营好坏。
- 建议方向：与业务确认口径后改名（如「当日现金收入」）或只展示其中一个，并给出说明文案。

【B-48】【中】【操作 / 错误态】子区块加载失败只写 console，界面显示「暂无数据」
- 位置：`FinancialOverview.vue:334-362`、`:141,155,173`
- 现象与证据：`loadWeekTrend` / `loadTopServices` 的 catch 里只有 `console.error(...)`；这三块没有 loading 态也没有错误态，失败与「真的没数据」显示相同。
- 影响：网络失败时店主以为本周没有生意。
- 建议方向：给趋势 / 热门区块加加载与错误提示。

【B-49】【中】【性能 / 稳定性】刷新无请求序号保护，且刷新时卡片被转圈替换
- 位置：`FinancialOverview.vue:301-314`、`:364-374`、`:12-17`、`:48-50`
- 现象与证据：`loadAll()` 并发调用 4 个异步函数，响应直接写入 `todayData` 等，没有 `sequence` 比较（对比 Members / Ledger / Reports 都有）；连续两笔交易触发两次 `loadAll` 时旧响应可能覆盖新数据。`todayLoading` 为 true 时整张卡片换成「加载中…」。
- 影响：数据偶发回退到旧值；每笔交易后卡片闪一下。
- 建议方向：加请求序号，刷新时保留旧值。

【B-50】【中】【无障碍】多处可点击的 `div` / `li` 不可键盘访问；加载动画 emoji 无语义
- 位置：`FinancialOverview.vue:110`、`:146`、`:162-171`、`:12-15`、`:49`；`RelationalMembers.vue:27-30`；`RelationalLedger.vue:48`、`RelationalReports.vue:29`
- 现象与证据：`<div class="insight-card … " @click="$emit('view-reports')">`、`<li class="ranking-item clickable" @click=…>` 无 role / tabindex；`<div class="text-2xl animate-spin">⏳</div>` 会让沙漏 emoji 原地旋转，Overview 的加载块没有 `role="status"`（Members / Ledger / Reports 有）。
- 影响：键盘用户到不了「本周活跃会员」；旋转的沙漏图标不专业。
- 建议方向：改用 `<button>` / `<a>`，用统一的 spinner 组件。

【B-51】【低】【美观】emoji 与 lucide 图标混用
- 位置：`FinancialOverview.vue:79,87,95,168`（💰 ⚠ ✅ 👥 🥇）；`RelationalLedger.vue:8`（👤）；`RelationalSale.vue:308`（💳 / ⚠）；`RelationalWorkbench.vue:267-269`（📊📝📈）；同时文件内又在用 `Receipt`、`BarChart3`（`FinancialOverview.vue:181,185`）
- 现象与证据：emoji 渲染依赖设备字体，Android 各品牌样式不同，且与 lucide 线性图标风格混杂。
- 影响：视觉不统一，部分机型可能出现方框。
- 建议方向：统一为 lucide 图标。

【B-52】【低】【美观】概览在 ≥768px 切成 3 列，但容器只有 672px（待验证）
- 位置：`FinancialOverview.vue:894-905`；`mobile-workspace.css:301-303`
- 现象与证据：`.insights-grid { grid-template-columns: repeat(3, 1fr) }`，实际可用宽度约 624px，每列约 200px，含「趋势图 + 排行（名称 + 金额）」。
- 影响：电脑窄列里排名行容易被挤成省略号。
- 建议方向：随 B-01 调整桌面布局后重新排版。

**手机端体验评分：3 / 5**。卡片层次清楚，有今日 / 本月 / 健康度 / 洞察和快捷入口；扣分在净收益口径、失败静默。
**电脑端体验评分：2 / 5**。同样被限制在 672px，无可对比的多卡片并排视图。

---

## 7. RelationalOpenings / RelationalPending / RelationalBatches / CustomerFilter / DemoFinancial

【B-53】【中】【操作】期初摘要只接受小写十六进制，粘贴大写会静默失败
- 位置：`RelationalOpenings.vue:43`、`:7-8`、`:10-11`
- 现象与证据：`/^[a-f0-9]{64}$/.test(sourceDigest.value)`；输入框只做 `.trim`。Windows PowerShell 的 `Get-FileHash` 输出为大写十六进制。
- 影响：在电脑上算出摘要后粘贴，选文件按钮一直灰，没有任何提示。
- 建议方向：自动转小写，并在格式不对时给就地提示。

【B-54】【中】【性能】期初核对结果一次渲染全部成员
- 位置：`RelationalOpenings.vue:17-23`；`src/relational-openings.js:7`
- 现象与证据：`<ol><li v-for="row in review.members" …>` 无分页 / 虚拟滚动，每行 3 个 `<p>`；文件上限是 4 MiB（`OPENING_FILE_LIMIT`），成员数上限未发现（待验证）。
- 影响：会员数上千时手机上滚动卡顿，复核困难。
- 建议方向：分页或虚拟列表，并提供搜索 / 只看负余额。

【B-55】【中】【文案】账本专业术语对店员不友好
- 位置：`RelationalPending.vue:5,8-11`；`RelationalOpenings.vue:3-5,15`；`RelationalBatches.vue:22,29`；`RelationalWorkbench.vue:145-149`
- 现象与证据：「原代际」「账本代际」「原批次」「按原号核对」「保存原单并结束待办」「停写后核对的候选文件和两份 SHA-256 摘要」；批次列表直接以 UUID 作链接文字。
- 影响：普通店员读不懂待办提示，出现「有一笔操作待确认」时不知道该点哪个。
- 建议方向：用一句话说清「发生了什么 / 你该做什么」，术语放二级说明。

【B-56】【中】【桌面端 / 操作】资料批次导入缺少模板、行级预览与进度
- 位置：`RelationalBatches.vue:5,7-12,22,30,37`
- 现象与证据：表头约定只有一段文字（「姓名、电话、备注、标签；编辑已有档案时须同时提供会员编号和原档案版本」），无模板下载；预检通过仅显示「N 行（新增 x，编辑 y）」，没有行级预览 / 错误列表；执行进度只有「已确认 x / y」文字；无拖拽上传。
- 影响：电脑端批量导入是最需要的场景，但用户不知道文件格式对不对，导入完也无法下载失败行。
- 建议方向：提供模板、预览表格、进度条与失败行导出。

【B-57】【低】【操作】多处使用原生 `confirm` 作为二次确认
- 位置：`RelationalPending.vue:59`；`RelationalBatches.vue:89,113`
- 现象与证据：`globalThis.confirm('确认结束这笔已拒绝的原操作？')`、`'捕获这批资料？…'`、`'已确认行会保留。取消后，剩余行不可继续。确定取消？'`
- 影响：样式与 App 内核对页不一致，无法自定义按钮文案。
- 建议方向：统一为 App 内确认弹层（与 B-25 同一方案）。

【B-58】【低】【无障碍】CustomerFilter 菜单语义小瑕疵
- 位置：`CustomerFilter.vue:10-15`、`:37`
- 现象与证据：`role="menu"` 里直接放了一个 `<p>` 说明；`menuHeight = Math.max(44, …)` 在软键盘弹起、可用高度很小时菜单可能只有 44px 高。其余键盘 / ARIA 做得很好（`:5,10,12,48-57`）。
- 影响：读屏会把 `<p>` 当作无效菜单内容；极端高度下菜单几乎不可用。
- 建议方向：说明文字移出 `role="menu"`，高度不足时翻转到上方。

【B-59】【低】【代码】DemoFinancial.vue 未被引用
- 位置：`src/DemoFinancial.vue`（304 行）
- 现象与证据：对 `src/*.vue,*.js`、`index.html`、`vite.config.js`、`package.json` grep `DemoFinancial`，只有它自己的文件；`src/main.js:17` 只加载 Native / Online Cashier。
- 影响：维护噪音，且包含 `position: fixed` 的 `.demo-nav` 样式（`:261`）。
- 建议方向：确认后删除或移到 docs / examples。

【B-60】【低】【美观】没有深色模式
- 位置：`src/mobile-workspace.css:279-283`
- 现象与证据：`@media (prefers-color-scheme: dark) { :root { color-scheme: light; } }`，有意强制浅色；本区组件的颜色多为硬编码（如 `TransactionCard.vue` 的 `white` / `#0f172a`）。
- 影响：夜间使用大面积白底刺眼；这是有意取舍，仅作记录。
- 建议方向：暂不处理，若要做需先把颜色收敛到变量。

---

## 8. 各页面评分汇总

| 页面 | 手机端 | 电脑端 | 一句话 |
|---|---|---|---|
| RelationalSale | 4 | 2 | 手机步数少、核对完整；电脑金额输入框被隐藏、Keypad 只认鼠标 |
| RelationalMembers | 4 | 2 | 手机卡片清晰；电脑无表格 / 排序 / 快捷键 / 批量 |
| RelationalLedger | 3 | 2 | 手机卡片好读；分页无上一页、整表闪烁，电脑无表格 / 导出 |
| TransactionCard | 3 | 2 | 展开明细清楚；无键盘 / aria，小字对比度差，时区不一致 |
| RelationalReports | 3 | 2 | 内容齐全；图表触屏不可读、表格对齐差、频繁整页重算 |
| DashboardSummary | 4 | 3 | 简洁清楚，三列在 320px 有 `-large` 兜底 |
| FinancialOverview | 3 | 2 | 排版清晰；「净收益」口径存疑，失败静默、可点击 div |
| CustomerFilter | 4 | 4 | 键盘、ARIA、菜单高度测量都到位 |
| RelationalOpenings | 2 | 3 | 摘要仅接受小写且无提示，术语生硬，全量渲染 |
| RelationalPending | 3 | 3 | 状态说明完整，但术语难懂、用原生 confirm |
| RelationalBatches | 2 | 3 | 功能完整，缺模板 / 行级预览 / 进度，适合桌面但没做桌面体验 |
| DemoFinancial | - | - | 未被引用的演示页 |

---

## 9. 做得好的地方

- 金额处理严谨：`money.js:11-20`、`relational-presentation.js:21-27` 用 BigInt 做元转分，限制两位小数并检查 `MAX_SAFE_INTEGER`，`displayCents` 对非法输入返回 `—`，避免浮点误差。
- 收银防误操作：消费 / 充值 / 冲正都有二次核对页；欠款需要显式勾选同意（`RelationalSale.vue:355-360`），欠款标红并改文案；提交时 `busy` 禁用所有按钮、`commit` 首行再次校验；版本冲突（会员 / 配置变化）会重读最新数据并提示（`:601-619`）。
- 防竞态与清理：Members / Ledger / Reports / `useRelationalPage` 都用序号丢弃过期响应；`onUnmounted` / `onScopeDispose` 清理了定时器与监听（`RelationalMembers.vue:699-704`、`RelationalReports.vue:261-266`、`FinancialOverview.vue:385-387`、`CustomerFilter.vue:65-70`）。
- 长列表按游标分页，Members 的 `bounded` 模式只保留当前页（`useRelationalPage.js:3`），搜索 150ms 防抖。本区所有 `v-for` 都带 key。
- 状态覆盖较全：Members 的加载 / 错误 + 重试 / 空态按筛选给不同文案（`:19-39`），错误用 `role="alert"`，进度用 `role="status"`。
- 弹层无障碍：`role="dialog" aria-modal aria-labelledby`（消费 / 充值 / 核对 / 会员详情 / 编辑）；Esc、焦点陷阱、背景 inert、返回焦点由 `useModalLayers.js` 统一提供；Members 编辑表单有 `data-initial-focus` 与 IME 感知的 Enter 跳转（`:610-615`）。
- 移动端细节：全局 44px 触控、16px 输入防缩放、安全区、`prefers-reduced-motion`、大额余额布局回退（`.customer-row-large-balance`）、长姓名 / 备注 ellipsis、小字颜色全局提亮（`mobile-workspace.css:46-57,127-129,193-198,269-276`）；Keypad 键高随屏高自适应 `clamp(44px, 7.5dvh, 56px)`。
- CustomerFilter 的菜单键盘导航、`aria-checked`、Esc 回焦做得完整。
