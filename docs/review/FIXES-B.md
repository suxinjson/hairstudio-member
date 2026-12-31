# B 路修复记录：核心业务页面

范围：`RelationalSale / RelationalMembers / RelationalLedger / RelationalReports / TransactionCard / DashboardSummary / CustomerFilter / RelationalOpenings / RelationalPending / RelationalBatches / FinancialOverview / Keypad`、`relational-presentation.js`，另负责 A-shell 的 A-02。
依据：`docs/review/_parts/B-business.md`。遵循 `docs/review/DESKTOP_CONVENTIONS.md`（断点 ≥1024px、`useDesktop()`、`.selectable`、`/` 聚焦搜索由外壳统一处理）。

## 0. 结论

| 类别 | 条数 | 说明 |
|---|---|---|
| 已修复 | 42 条 + A-02 | 见第 1 节 |
| 部分修复 | 10 条 | 能用现有数据完成的部分已做，其余原因见第 2 节 |
| 未修复 | 8 条 | 移交他路 / 待决策 / 误报式取舍，见第 3 节 |

没有改动金额计算公式：`money.js` 未改；所有新增金额逻辑都在分（字符串 / BigInt）口径上。`displayCents`（语音播报和表单回填用）保持原样，新增 `formatYuan` 系列只用于界面展示。

## 1. 已修复

| ID | 修复内容 | 文件 |
|---|---|---|
| B-02 / A-02 | 桌面（鼠标键盘环境，`hover:hover + pointer:fine`）显示并自动聚焦金额输入框，Enter 核对；`Keypad` 新增物理键盘：数字 / 小数点 / Backspace / Delete 清空 / Enter 核对。焦点在输入框里的按键归输入框；核对弹窗打开、提交中时 `keyboard=false`，按键不会改动弹窗背后的金额。粘贴内容经 `sanitizeAmountInput` 清洗（两位小数、去前导零、去千分位） | `Keypad.vue`、`RelationalSale.vue`、`business-amount.js`、`relational-workspace.css`（B 区块） |
| B-05 | 重复请求治理：①隐藏的页面（`v-show`）只标记过期，重新显示时补刷新一次（`useElementVisible` + `useStaleRefresh`）；②流水刷新改为原地刷新当前页（不再回第一页清空）；③概览与报表的读取经 `sharedRead` 合并（同一 revision、3 秒内相同参数共用一次请求，失败不缓存，用户点「查询」始终重读）；④报表窗口 focus / visibilitychange 仅在营业日变化或距上次加载超过 60 秒时才重算；⑤会员详情刷新保留旧内容 | `RelationalMembers/Ledger/Reports/FinancialOverview.vue`、`business-view.js`、`business-report-cache.js` |
| B-07 | 语义色统一：充值 = 绿（emerald-700/800）、消费 = 琥珀（amber-700/800，按钮用 #b45309→#92400e，白字 ≥4.5:1）、冲正 = 紫、红色只留给欠款 / 负余额。覆盖：流水卡片与表格、报表趋势线 / 排行 / 结构、收银抽屉与核对弹窗、会员行按钮与详情底部按钮、概览与小结。详情底部按钮被外壳 `style.css:752-753` 统一改绿，已在 Members 的 scoped 样式里用更高特异性恢复（见移交清单） | 全部相关 `.vue` |
| B-08 | 新增 `formatYuan / formatYuanAbs / formatSignedYuan`（千分位、负号统一为 `-¥12.00`、非法输入 `—`），本区组件全部改用；`¥-12.00` 与 `−¥12.00` 两种写法消失。SVG `<title>` 仍用 `displayCents`（测试 R11 依赖） | `relational-presentation.js` 及各组件 |
| B-09 | 小字对比度：时间 #94a3b8→#64748b；待确认徽章→#92400e；技术信息 mono 10px→11px；图例 11px→12px；会员行按钮渐变加深；详情近期记录充值额 emerald-600→700，次要文字 slate-400→500。按色值估算，未经浏览器实测 | `TransactionCard.vue`、`FinancialOverview.vue`、`RelationalMembers.vue` |
| B-10 | 按钮置灰给原因：消费 / 充值底部提示（未输入金额、账本有待办、读取待办失败）；期初页校验码状态提示；批次页「确认捕获」说明原因；待办「保存原单」提示先勾选 | `RelationalSale.vue`、`RelationalOpenings.vue`、`RelationalBatches.vue`、`RelationalPending.vue` |
| B-13 | 充值聚焦「实收」、消费聚焦金额输入框（仅桌面鼠标环境；手机不主动弹软键盘）；冲正聚焦原因输入框 | `RelationalSale.vue` |
| B-14 | 点备注后金额面板出现「改金额」按钮回到数字键盘（没有用 blur 自动切换，否则点「核对」时按钮会被换掉导致点击丢失） | `RelationalSale.vue` |
| B-16 | 已填写内容时点背景只提示「还没有提交，点 ✕ 关闭」，不再丢弃；没有内容时仍直接关闭。Esc / 返回键保持逐层关闭（见 3 节说明） | `RelationalSale.vue` |
| B-17 | 提交超过 12 秒无结果，核对弹窗出现「先离开，稍后核对」：只关闭界面，不撤销请求，不重复提交，结果以顶部待办 / 流水为准 | `RelationalSale.vue` |
| B-18 | 冲正面板补 `role=dialog / aria-modal / aria-labelledby`，输入框 44px；变动金额用统一格式 | `RelationalSale.vue` |
| B-19 | 冲正原因必填（原先默认「店主手工冲正」），并给 4 个常用原因快捷按钮 | `RelationalSale.vue` |
| B-20 | 常用项目与充值方案加 `aria-pressed`，收款方式改为 `radiogroup / radio + aria-checked` | `RelationalSale.vue` |
| B-21 | 屏幕小键盘：空值或 `0` 上的「00」忽略；规则抽成 `appendAmountChar` 并有单测 | `Keypad.vue`、`business-amount.js` |
| B-23 | 去掉 watch 源里的 `JSON.stringify(selectedItems)`，改独立 deep watch | `RelationalSale.vue` |
| B-24 | 桌面（≥1024px）会员改为数据表格：表头排序（姓名 / 最近消费 / 余额，`aria-sort`，仅对当前页）、固定表头、列宽、上一页 / 下一页 / 页码、每页 50 人；↑↓ 在行间移动、Enter 打开；手机保持卡片列表 | `RelationalMembers.vue`、`business-view.js` |
| B-25 | 归档改用应用内 `ConfirmModal`，标题带会员名，正文写明「归档不可恢复，再次登记只会创建全新档案」，按钮「确认归档（不可恢复）/ 先不归档」；归档入口与会员页提示同步写明不可恢复；Esc 先关确认框 | `RelationalMembers.vue`、`business-confirm.js` |
| B-26 | 收银规则同一账本版本内 60 秒复用，不再每次点充值 / 扣款都先读；读取提示改为屏幕底部浮层，滚到列表下方也能看到 | `RelationalMembers.vue` |
| B-27 | 回执改为屏幕底部浮层，9 秒自动消失、可手动关闭；入账回执附「查看流水」入口 | `RelationalMembers.vue` |
| B-29 | 登记 / 编辑会员有未保存修改时，点背景、✕、取消、Esc 都先应用内确认「放弃未保存的修改？」 | `RelationalMembers.vue` |
| B-30 | ≤360px 时会员行改为两行：姓名电话占满第一行，余额与按钮第二行（CSS 推算，待真机） | `RelationalMembers.vue` |
| B-32 | 详情底部两个主按钮改用 lucide `Wallet` / `ReceiptText` | `RelationalMembers.vue` |
| B-33 | 会员行按钮保持 `aria-label=姓名`，用 `aria-describedby` 把电话 / 备注 / 最近消费作为描述一并播报（既不屏蔽内容，也保持名称与可见文字一致） | `RelationalMembers.vue` |
| B-36 | 流水改用 bounded 分页：上一页 / 下一页 / 首页 + 页码；翻页期间保留旧页并显示「更新中…」；筛选条件变化才清空 | `RelationalLedger.vue` |
| B-37 | 卡片头改为 `role=button tabindex=0 aria-expanded aria-controls`，Enter / 空格展开，焦点环；展开图标 `aria-hidden`；类型徽章补 sr-only 文字 | `TransactionCard.vue` |
| B-38 | 卡片时间改用营业日 UTC+8（`formatBusinessTime`：今天 / 昨天 / M月D日），与设备时区无关 | `TransactionCard.vue`、`relational-presentation.js` |
| B-40 | 展开区加「复制单号」；删除未使用的 `cardRef`、`scrollIntoView`、Ledger 里未使用的 `labels / timestamp / displayAbsoluteCents` | `TransactionCard.vue`、`RelationalLedger.vue` |
| B-41 | 流水空态加「清除筛选，查看全部流水」 | `RelationalLedger.vue` |
| B-42 | 趋势图：消费线改虚线 + 方块标记（与充值实线 + 圆点区分，不只靠颜色）；图例同步；点（或键盘聚焦）数据点热区显示当天充值 / 消费；加「最高」刻度文字 | `RelationalReports.vue` |
| B-43 | 报表表格金额列右对齐 + `tabular-nums`；流水卡片、概览、小结金额同样等宽数字 | `RelationalReports.vue`、`TransactionCard.vue`、`FinancialOverview.vue`、`DashboardSummary.vue` |
| B-44 | 报表刷新保留旧结果，只在顶部提示「正在更新报表…」；仅换区间才清空；前台重算做节流（见 B-05）；结构汇总改 bounded 分页，翻页和刷新不再闪空 | `RelationalReports.vue` |
| B-45 | 统一术语：「实收充值」「消费扣款」（均为扣除冲正后的净额，并在卡片注明）；报表核对看板标签同步（如「到账充值（净，含赠送）」「消费扣款（净）」） | `DashboardSummary.vue`、`RelationalReports.vue`、`FinancialOverview.vue` |
| B-46 | 报表排行行改为按钮并发出 `view-member`；需 P 路在 Workbench 接线（见移交清单） | `RelationalReports.vue` |
| B-47 | **只改标签、不改公式**：「净收益」→「实收充值 + 消费扣款」，附注「两项相加，不代表利润或现金流」；月度项取消强制绿色；今日指示器改中性色。口径是否正确见待决策 | `FinancialOverview.vue` |
| B-48 | 趋势 / 热门项目 / 活跃会员各自有加载态与错误态（显示「读取失败：原因」），失败不再显示「暂无数据」；今日 / 本月刷新失败时保留上次数据并提示 | `FinancialOverview.vue` |
| B-49 | 概览四个读取各带请求序号，旧响应不覆盖新数据；刷新时保留旧值，不再把卡片换成转圈 | `FinancialOverview.vue` |
| B-50 | 活跃会员排行改为 `<button>`；热门项目卡片补键盘可达的入口按钮；加载块 `role=status`；`⏳` 旋转 emoji 换成 CSS 圆环（Members / Ledger / Reports / Overview 全部替换） | `FinancialOverview.vue`、`RelationalMembers/Ledger/Reports.vue` |
| B-51 | 本区组件里的 emoji（💰⚠✅👥🥇🥈🥉👤💳）换成 lucide 图标 | `FinancialOverview.vue`、`RelationalLedger.vue`、`RelationalSale.vue`、`RelationalMembers.vue` |
| B-52 | 概览布局改用容器查询（按卡片所在容器宽度排版），不再依赖视口 768px 断点 | `FinancialOverview.vue` |
| B-53 | 期初校验码输入自动转小写，格式不对给出具体原因（还差几位 / 含非法字符） | `RelationalOpenings.vue` |
| B-54 | 期初核对名单每页 100 人，可按姓名 / 电话 / 编号查找、只看欠款 | `RelationalOpenings.vue` |
| B-57 | 待办「结束」、批次「捕获」「取消剩余行」三处原生 `confirm` 改为应用内 `ConfirmModal`，按钮写动词 | `RelationalPending.vue`、`RelationalBatches.vue` |

## 2. 部分修复（做了什么 / 剩什么）

| ID | 已做 | 未做及原因 |
|---|---|---|
| B-03 | 会员名单 / 流水 / 报表在桌面提供 CSV 导出（含 BOM、CSV 公式注入防护、金额保留负号）与打印（`@media print` 区块：隐藏导航 / 筛选，表格展开全部行）。流水导出按当前类型 / 时间 / 搜索条件分页读取，最多 5000 条；会员导出最多 5000 人；报表导出每日明细 + 排行 + 核对看板 | 多选与批量动作（批量充值 / 归档 / 打标签）需要新的批量任务接口；Excel（xlsx）导出未做。安卓壳无浏览器下载能力，导出入口只在浏览器端出现 → 待决策 |
| B-04 | 会员页 `N` 新建、↑↓ 选行、Enter 打开、编辑表单 Ctrl/⌘+Enter 保存、表格行内按钮；`/` 搜索由外壳 `useGlobalShortcuts` 处理（已确认存在，本区不重复实现） | 流水页没有行级快捷键（卡片 / 表格行的展开与冲正可用 Tab + Enter）；F2 扣款等需产品定义 |
| B-06 | 表格、报表金额、流水单号、备注加 `selectable`，桌面可拖选复制；外壳已按约定在鼠标环境放开文字选择 | 手机端卡片不放开选择（长按会与点击展开冲突） |
| B-11 | 触屏下输入框获得焦点后延迟滚到可见（`centerOnFocus`）；外壳新增了 `useKeyboardInset` | `windowSoftInputMode=adjustResize` 在 AndroidManifest，不属于本路 → 移交；效果待真机 |
| B-28 | 姓名 / 手机号字段级就地校验（`aria-invalid` + 提示）；服务端错误固定在按钮上方；标签实时预览 chips；Ctrl+Enter 保存；`novalidate` 避免浏览器气泡与自定义提示重复 | 标签输入框本身未做成 chip 输入控件（仍以 `|` 分隔）；手机号规则偏宽松（见待决策） |
| B-31 | 详情抽屉里会员资料、近期流水、累计合计三个读取改为同时发出，先显示资料再补内容；刷新时保留旧内容 | 流水 `limit` 仍是 15：测试 R06 专门构造「最近 15 条里有 7 条已冲正」来证明累计额不是从历史相加，改成 5 会让该测试失去意义；多取 10 条影响很小 |
| B-39 | 「本页」充值 / 消费 / 冲正合计；空态清除筛选；导出 CSV 可带全范围对账 | 付款方式 / 金额 / 会员筛选和「整个筛选范围」合计需要 `listLedger` 新条件或服务端汇总 → 待决策 |
| B-55 | 待办、期初、批次页文案改为「发生了什么 / 你该做什么」，术语（原代际→账本版本、校验码）放进说明；批次列表以创建时间为主、UUID 为次 | `RelationalWorkbench.vue:145-149` 的设置页说明文案归 P 路 |
| B-56 | 「新增 / 修改」模板下载、预检行级预览（前 20 行）、进度条、校验失败时「下载问题清单（CSV）」、表头约定改成更直白的说明 | 执行阶段失败行没有失败原因数据，无法导出；拖拽上传未做 |
| B-58 | 说明文字 `<p>` 设为 `aria-hidden`，不再混进 `role=menu` | 极端高度下菜单最小 44px 的行为被测试「菜单贴合可视视口」固定，未改；翻转到上方需要定位样式，待真机确认是否值得做 |

## 3. 未修复

| ID | 原因 |
|---|---|
| B-01 | 桌面整体布局归 P 路（已由 P 实现，见 DESKTOP_CONVENTIONS.md）。本区页面内部的桌面表现（表格 / 多栏 / 快捷键）已在上面各条完成 |
| B-12 | `index.html` 视口设置不在本路范围（报告自己也标注范围外）→ 移交 P 路 |
| B-15 | 待决策：选了常用项目后允许改价 / 抹零，需要「调整项 / 折扣」的数据模型，且 `prepareSale` 校验明细合计 = 金额 |
| B-22 | 待决策：收款方式默认「微信」是否改为不预选或记住上次；会多一步点击 |
| B-34 | 待决策：筛选阈值可配、排序、「30 天未消费」需要 `listMembers` 新条件（服务端 + SQLite 两端） |
| B-35 | 待决策：会员页内的搜索表单（`showSearch`）确实不在生产使用，但测试 `mobile-product-ui`（成员查询、范围切换）用它做入口；删除需要重写 2 个测试。风险大于收益，暂留 |
| B-59 | 待决策：`DemoFinancial.vue` 未被引用，但本次任务禁止删除文件。已再次确认无引用，确认后可直接删除 |
| B-60 | 按报告结论不处理：强制浅色是有意取舍 |

Esc / Android 返回键仍直接关闭收银抽屉（只有「点背景」被保护）：`useModalLayers` 的「Esc 逐层关闭」是外壳契约，现有测试 `nested modal Escape closes one layer…` 固定了这个行为。若产品希望 Esc 也二次确认，需要和 P 路一起改。

## 4. 移交清单

**P 路（外壳与全局）**
1. `RelationalWorkbench.vue`：给 `<RelationalReports>` 加 `@view-member="openHistory"`，B-46 的排行点击才会跳到会员流水。
2. `RelationalWorkbench.vue`：给 `RelationalLedger` 的 `owner` 单独传「是否店主」（目前是 `owner && writable`，只读店主看不到导出）；账务页签图标 📊📝📈（B-51）；设置页说明文案 145-149 行（B-55）。
3. `style.css:752-753`：`.member-detail-actions button:first-child/:last-child` 把详情底部两个按钮统一改绿。我在 Members 的 scoped 样式里恢复了语义色（充值绿 / 消费琥珀），建议 P 路删除这两行以免日后互相覆盖。`style.css:604` `.customer-consume` 同理（会员行按钮 scoped 样式已覆盖）。
4. Esc 与 `RelationalPending` / `RelationalBatches` 里的应用内确认框：这两个页面不在 Workbench 的 `goBack` 链里，Esc 会触发 `closeTop()` 但不会关掉确认框（点「取消」/ 背景可以关）。建议 `closeTop()` 在最前面检查 `.confirm-dialog` 可见时先点取消，或让 Workbench 调用这两个组件的 `goBack`。
5. `index.html` 视口 `user-scalable=no`（B-12）；`AndroidManifest.xml` 的 `windowSoftInputMode`（B-11，若归 P/C 以外的人请转交）。

**D 路（导入导出）**
- `RelationalBatches.vue` 依赖 `relational-profile-batches.js` 新增的导出：`profileBatchTemplate`、`profilePreviewRows`、`profileIssuesCsv`，以及校验失败错误对象上的 `issues` 数组。请不要改名或删除。

**C 路**：无。

## 5. 待决策

1. **B-47 净收益口径（最重要）**。现状：`今日/本月 = netActualPayCents + netConsumptionCents`（`relational-reports.js:94,97`：实收充值净额 + 消费扣款净额）。分析：预付卡充值是现金流入，消费是同一笔储值的核销，两者相加把同一笔钱算了两次；赠送金额不是现金，也未进入该式；又没有扣除成本，所以既不是现金流，也不是利润。会员余额是门店的预收负债，充值 − 消费 = 余额变化（`netChangeCents`），不是收入。
   建议：不再显示单一「净收益」。分别展示：
   - **现金流入** = `netActualPayCents`（实收充值净额）；
   - **已确认收入（核销口径）** = `netConsumptionCents`（消费扣款净额；欠款消费另列「新增欠款」）；
   - **预收余额变化** = `netChangeCents`（= 净到账充值 − 净消费，含赠送）。
   若老板确实要一个数，应明确是「当日现金流入」还是「当日确认收入」，不要相加。界面现已把标签改为如实描述（「实收充值 + 消费扣款」，注明不代表利润或现金流），公式未动。
2. B-15（项目 + 改价 / 抹零的数据模型）、B-22（收款方式默认值）。
3. B-34 / B-24 / B-39：需要 `listMembers`、`listLedger` 新增条件（排序、余额区间、最近消费天数、付款方式、范围合计）。目前表头排序、本页合计只对已加载的一页生效，界面已标注。
4. B-03：批量动作（多选充值 / 归档 / 打标签）与 xlsx 导出是否要做；导出权限（会员导出现限店主，含手机号；流水导出按页面传入的 `owner`；报表导出跟随报表可见性）。
5. B-35、B-59：是否删除死代码（搜索表单需改 2 个测试；`DemoFinancial.vue` 需确认后删除）。
6. 手机号校验规则（现为：只允许数字 / 空格 / `+` `-` `(` `)`，不少于 5 位数字；编辑时若没改动原号码不校验）。是否改成「11 位大陆手机号」由业务决定。
7. 冲正常用原因按钮的文案（录入金额错误 / 选错会员 / 重复录入 / 客户退款）与消费琥珀色配色是否符合品牌。
8. 提交超时：`workspace.submit` 是否有网络超时、「先离开」后的结果核对路径是否满足产品预期（B-17）。

## 6. 新增 / 修改的测试

新增：
- `tests/business-helpers.test.js`（8 个）：金额清洗与键盘动作映射、小键盘追加规则（含 00）、`formatYuan` 系列与 `displayCents` 不变、营业日时间格式、CSV 转义与公式注入、排序、`sharedRead` 去重。
- `tests/business-core-ui.test.js`（23 个，挂载真实组件）：B-02 键盘录入 / Enter / 弹窗期间按键无效 / 输入框不被截走 / 粘贴清洗 / 鼠标环境显示输入框；B-16 背景保护；B-14 / B-10；B-17 超时离开；B-19 / B-20；B-36 上一页 + 保留旧页 + 原地刷新；B-05 隐藏页延迟刷新（ledger、report）；B-39 / B-41；B-37 / B-38；B-25 归档确认；B-28 / B-29；B-33；B-24 / B-04 桌面表格、排序、↑↓、N；B-26；B-27；B-44；B-46 / B-42；B-48 / B-49；B-50；B-57；B-53 / B-10。

修改（均为「测试过时」，行为变化是有意的）：
- `tests/review-regressions.test.js`：
  - R02：冲正现在必须填原因（B-19），先断言空原因不会进核对页，再填写后继续；负数金额断言由 `-10.00` 改为统一格式 `-¥10.00`（B-08）；并断言 `reason` 被提交。
  - R05：会员资料与流水现在并行读取（B-31），等「历史请求已发出」时详情抽屉可能尚未渲染，改为同时等待详情出现。
- `tests/relational-online-ui.test.js`：批次「捕获」改为应用内确认，补点「捕获批次」（3 处）；批次列表按钮名称改为「打开批次 <id>」（B-55，仍保留完整 ID 文本）。

未改动但曾核对：`mobile-product-ui` 中「菜单贴合可视视口」固定了 `CustomerFilter` 最小高度 44px，所以放弃了 B-58 的高度调整。

## 7. 待真机验证

- 触屏手机：金额输入框不显示、不自动聚焦（`hover:hover + pointer:fine` 判定）；小键盘行为不变。
- 软键盘遮挡（B-11）：充值（实收 / 赠送 / 备注）与会员编辑表单，输入时底部按钮是否被顶出；`centerOnFocus` 的 300ms 延迟是否合适。
- 320px 宽度会员行两行布局（B-30）。
- B-17「先离开」：真实弱网下 `workspace.submit` 挂起时，离开后顶部待办 / 流水是否能核对到原单；Android 返回键行为。
- 颜色对比度（B-09）：强光下琥珀按钮与 12px 灰字实际观感；`ResizeObserver` 在目标 Android WebView 版本上可用（缺失时按「始终可见」降级，行为同旧版）。
- 桌面 Chrome / Edge：①≥1024px 会员 / 流水表格（固定表头、列宽、50 行/页滚动）；②CSV 在 Excel 中的中文 / 负号 / 手机号显示；③打印预览（隐藏侧栏与头部、表格全行展开）；④概览 `@container` 三列排版；⑤`@3xl` 双栏报表。
- 安卓壳内导出 / 模板下载入口应不出现（`Capacitor.isNativePlatform()` 判定）。

## 8. 跑过的命令与结果

| 命令 | 结果 |
|---|---|
| `node --test tests/business-helpers.test.js` | 8 通过 / 0 失败 |
| `node --test tests/business-core-ui.test.js` | 23 通过 / 0 失败 |
| `node --test tests/review-regressions.test.js` | 23 通过 / 0 失败 |
| `node --test tests/mobile-product-ui.test.js` | 25 通过 / 0 失败 |
| `node --test tests/native-cashier-ui.test.js` | 2 通过 / 0 失败 |
| `node --test tests/relational-online-ui.test.js` | 19 通过 / 0 失败（机器上多路并行时曾偶发 2 个超时型失败：单独重跑均通过，全文件重跑通过，判断为并行负载下的 `waitFor` 超时，与本路改动无关） |
| `node --test tests/relational-configuration-persistence.test.js`、`relational-reports`、`relational-sales`、`relational-batches`、`native-update-v2-ui`、`voice-settings-ui`、`dockerfile-src` | 全部 0 失败 |
| `npx vite build --outDir $env:TEMP\b-build --emptyOutDir` | 成功（约 56 秒）；产物 CSS 中确认包含 `@3xl:grid-cols-2`、`container-type:inline-size`、`print-only`、`consume-amount-input-visible` |

没有运行 `npm test` 全量，没有 git commit / reset / stash / checkout，没有删除文件，没有覆盖 `dist`。

## 9. 新增文件（本路拥有）

`src/components/business-amount.js`（金额键盘纯函数）、`business-confirm.js`（应用内确认，配合 `ConfirmModal`）、`business-export.js`（CSV / 下载 / 打印）、`business-report-cache.js`（报表读取去重）、`business-view.js`（可见性、过期刷新、表头排序、精细指针判定）。CSS 只在 `src/relational-workspace.css` 末尾追加了 `/* ===== B: 桌面金额键盘输入 / 打印（会员名单、流水、报表） ===== */` 一个区块。
