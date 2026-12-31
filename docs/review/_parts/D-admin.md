# D 区审查报告:电脑端后台 + 构建与性能

- 审查范围:`admin/src/**`、`admin/index.html`、`admin/platform.html`、`admin/vite.config.js`、`admin/package.json`、根 `vite.config.js`、`dist/` 与 `admin/dist/` 产物体积;为验证"共享视图"问题,另读了被后台引用的 `src/components/Relational*.vue`、`src/relational-profile-batches.js`、`src/relational-workspace.css`、`src/style.css`、`deploy/Caddyfile`。
- 方式:只读。未修改任何源码,未重新构建。体积数字均来自本机 PowerShell 命令输出。
- 产物新旧:`admin/dist` 与 `dist` 的 `LastWriteTime` 均为 2026-12-17 09:26,晚于源码最后修改时间(2026-12-16 17:58),可视为与当前源码一致。
- 未做的事:没有在浏览器中实际渲染页面。凡"样式缺失/视觉效果"类结论,依据是编译后 CSS 的静态检查,已标注「渲染待验证」。

## 0. 先纠正背景假设

1. **后台并非没有桌面壳。** `admin/src/App.vue:8` 有 256px 深色固定侧栏(`w-64`),`:69` 有顶栏,`:128-167` 有锁屏层,`PlatformApp.vue` 有独立侧栏+工具栏+`table-wrap` 横向滚动。`admin/src/style.css` 只有 88 行,是因为 Tailwind 工具类直接写在模板里,行数本身不能说明问题。
2. **真正的问题在"内容区"。** 经营大盘、会员、流水、服务与卡项、批量资料、备份这 6 个业务页并不是后台自己的视图,而是 `App.vue:177-183` 直接引入的**手机收银端组件**(`src/components/Relational*.vue`)。它们是卡片列表 + 底部抽屉 + 上一页/下一页,没有表格、排序、固定表头、列宽、批量选择、快捷键(详见 D-01、D-02)。
3. **更严重的是样式没有跟过来。** 后台的 Tailwind 没有扫描 `src/components`,这些组件里的大量工具类在后台产物里根本不存在(D-01)。

## 1. 构建与体积(实测)

### 1.1 `admin/dist`(商家后台 + 平台控制台)

| 文件 | 原始字节 | gzip 字节 | 说明 |
|---|---:|---:|---|
| `assets/xlsx-D9UGuzH6.js` | 500,050 | 161,709 | SheetJS,被 `index.html` modulepreload |
| `assets/main-BYujYiJw.js` | 301,509 | 94,469 | 商家后台主包(含全部视图与共享组件) |
| `assets/import-worker-CJ44ywa4.js` | 371,991 | 125,166 | 导入 Worker,内含另一份 SheetJS |
| `assets/vue-w4wA9xrR.js` | 77,346 | 30,425 | Vue |
| `assets/platform-CdMRHCnM.js` | 30,227 | 10,049 | 平台控制台 |
| `assets/icons-D5hSfpSa.js` | 6,128 | 未测 | lucide(按需,仅 6KB) |
| `assets/import-parser-CXIfxVBO.js` | 5,289 | 未测 | 解析逻辑 |
| `assets/license-policy--woc3yCQ.js` | 985 | 未测 | |
| `assets/main-BRyNN_Dq.css` | 55,728 | 11,412 | 商家后台 CSS |
| `assets/platform-CXUyQXHE.css` | 7,621 | 未测 | 平台 CSS |

- 商家后台首屏 modulepreload 的 JS(`admin/dist/index.html:8-12`):main 301,509 + license-policy 985 + vue 77,346 + icons 6,128 + xlsx 500,050 = **886,018 字节(约 865 KiB)**,其中 xlsx 占 56%。已测的三项 gzip 合计 286,603 字节。
- 平台控制台(`platform.html`)不预加载 xlsx,首屏 JS 约 30KB + vue + icons,明显轻于商家后台。

### 1.2 `dist`(手机/网页收银端)

| 文件 | 原始字节 | gzip 字节 |
|---|---:|---:|
| `assets/import-worker-CJ44ywa4.js` | 371,991 | 未测 |
| `assets/import-parser-DekObbtn.js` | 371,046 | 124,925 |
| `assets/useModalLayers-D60Y47Ws.js` | 265,008 | 80,898 |
| `assets/NativeCashier-C4R_KtJz.js` | 201,602 | 61,538 |
| `assets/index-DBwPc6z1.css` | 138,421 | 25,830 |
| `assets/index-Dh_FkbZ3.js` | 93,899 | 37,147 |
| `assets/OnlineCashier-C3k6WuGj.js` | 32,997 | 未测 |

`dist/index.html` 只有一个入口脚本和一个样式表,没有 modulepreload。`useModalLayers` 这个 chunk 名与内容不符(内容里 `lucide` 出现 35 次),命名原因与内容构成待验证。

### 1.3 分包、懒加载与依赖
- `admin/vite.config.js:25-29` 的 `manualChunks` 把 xlsx、vue、lucide 分成独立 chunk。判断条件 `id.includes('xlsx')` 过宽,但当前没有误伤。
- **lucide 是按需的**:全部为具名导入(`PlatformApp.vue:38`、`src/components/*.vue`),`icons` chunk 仅 6,128 字节。结论:图标没有问题。
- **Tailwind 没有跨端重复加载。** 两端各自 `@import "tailwindcss"`(`admin/src/style.css:1`、`src/style.css:1`),是两个独立应用,用户只会下载自己那一端的 CSS(admin 55,728、根 138,421,各含 Tailwind 预检)。两端共有的重复只有 `relational-workspace.css`(14,359 字节源码)被两边各打一份。
- 根 `vite.config.js` 没有 `manualChunks`、没有 `base`,配置过于简单,但收银端有动态导入(`src/main.js` 里 `import('./NativeCashier.vue')` / `import('./OnlineCashier.vue')`)。
- SheetJS 来自 `admin/package.json:14` 的 `file:../vendor/xlsx-0.20.3.tgz`,这是有意的版本固定。

### 1.4 `src/style.css`(67,024 字节 / 1,600 行,手机端使用,后台不加载)
- 抽样重复选择器(按"独占一行并以 `{` 结尾"的选择器统计):`.app-content` 出现 6 次(行 164/453/477/545/1200/1465),`.member-card` 5 次(211/249/485/1206/1469),`.customer-balance` 4 次(1475/1496/1569/1597),`.modal-header` 4 次,`.modal-dialog` 3 次。
- 抽样死规则:在 `src/**/*.vue|js|html` 与 `admin/src` 里搜索(排除 style.css 自身),`modal-dialog`、`feedback-confirm`、`member-card`、`modal-header`、`app-content` 均 **0 处引用**,`dashboard-card` 仅 1 处。可能经动态拼接使用,标「待验证」。
- `!important` 31 处,`@media` 23 处。

## 2. 发现清单

> 严重度:严重 = 核心流程可能不可用或数据风险;高 = 明显阻碍主要任务;中 = 体验/可访问性/性能缺陷;低 = 打磨项。

### 2.A 桌面化与信息架构

**【D-01】【严重】【操作友好性/美观】后台 Tailwind 没有扫描共享业务组件,会员抽屉、编辑表单、收银面板的大量样式在后台产物中不存在(渲染待验证)**
- 位置:`admin/src/style.css:2`、`admin/src/main.js:3-4`、`src/components/RelationalMembers.vue:102-103,286-287`、`RelationalSale.vue`
- 证据:`admin/src/style.css:2` 只有 `@source "../../src/components/VoiceSettings.vue";`。Tailwind v4 默认只扫描 `admin/` 目录,`src/components` 里的类不会生成。对 `admin/dist/assets/main-BRyNN_Dq.css` 实测:`z-40`、`bg-black/60`、`max-h-[92vh]`、`rounded-t-[32px]`、`max-w-lg`、`animate-slide-up`、`.sr-only` 均为 **0 处**。
  按"组件模板中静态 `class` 里的 Tailwind 类 → 在后台 CSS 中是否存在"粗扫(启发式,可能有少量误报):RelationalMembers 162 个中缺 60;RelationalSale 169 个中缺 65;RelationalConfiguration 130 个中缺 48;RelationalReports 101 个中缺 31;RelationalLedger 57 个中缺 15;VoiceSettings 114 个中缺 4(因为它被 `@source` 单独补过)。
  另外 `.app-modal-backdrop`/`.app-modal-surface` 只定义在 `src/style.css:378`,而后台入口只引入 `./style.css`(88 行)和 `relational-workspace.css`,**不加载** `src/style.css` 和 `mobile-workspace.css`;后台产物中 `app-modal` 出现 0 次。
- 影响:会员详情抽屉的遮罩变暗、层级(`z-40/50`)、宽度上限与圆角丢失;`sr-only` 的"收起档案"等文字会直接显示在界面上;收银/充值面板同理。具体错位程度需要在浏览器里看,但这些是后台里最常用、涉及资金的面板。
- 建议方向:给后台 Tailwind 增加对 `../../src/**/*.vue` 的 `@source`,并明确后台应加载哪些共享样式。

**【D-02】【高】【操作友好性/美观】业务内容区是手机卡片列表与底部抽屉,没有桌面表格、排序、固定表头、批量操作**
- 位置:`App.vue:95-109`;`src/components/RelationalMembers.vue:40-96,102-103`;`RelationalLedger.vue:57,74-77`;`RelationalReports.vue:110-113`
- 证据:`customer-row` 是 `article` 卡片(`:41-44`);翻页只有"上一页/下一页"(`:92-96`);详情为 `justify-end ... max-w-lg mx-auto rounded-t-[32px]` 的底部抽屉(`:102-103`);流水是 `<ul class="space-y-2.5">`,且只有"回到第一页/下一页",没有"上一页"(`RelationalLedger.vue:74-77`);经营报表的明细表藏在 `<details>` 里(`RelationalReports.vue:110-113`),`text-xs`。
- 影响:会员或流水量大时只能一页页点,无法按余额排序、勾选多人操作、一屏看多列;在 1920px 宽的屏幕上是一条窄列加底部弹出的抽屉。
- 建议方向:为后台单独做桌面版会员/流水视图(表格+固定表头+排序+分页器+批量),复用同一套数据层。

**【D-03】【中】【操作友好性】没有 URL 路由,刷新/后退/收藏都回到首页,切换页签丢失搜索与页码**
- 位置:`App.vue:203,26,97-123`
- 证据:`const activeTab = ref('dashboard')`;`@click="activeTab = item.key"`;页面切换用 `v-if/v-else-if` 链,没有 `keep-alive`。
- 影响:在"会员档案"搜索后切到"财务流水"再回来,搜索词和页码丢失;刷新浏览器回到"经营大盘";不能把某页链接发给同事。
- 建议方向:用 hash 或 vue-router 记录当前页签与关键筛选条件,并对常用页使用 `keep-alive`。

**【D-04】【中】【美观/操作友好性】窄窗口与矮窗口的退化缺失,大屏没有栅格与最大宽度**
- 位置:`App.vue:6,8-9,95`;`admin/src/style.css:69-72`;`src/relational-workspace.css:40-47`
- 证据:侧栏固定 `w-64`、根容器 `h-screen ... overflow-hidden`,侧栏内容区没有 `overflow-y-auto`;`style.css` 唯一的 `@media` 是 `max-width:520px`,只作用于弹窗。内容区使用的 `.book-stack` 为 `width:100%`,没有 `max-width`。
- 影响:窗口拉到 900px 以下时侧栏占去约 28% 宽度且无法收起;侧栏最多 12 项菜单在矮屏上是否被裁切待验证;超宽屏上手机风格的卡片被拉成长条。
- 建议方向:侧栏可折叠(<1024px 自动收起),内容区加最大宽度与多列栅格。

### 2.B 导入 / 导出

**【D-05】【高】【操作友好性/性能】会员批量导入上限只有 500 行 / 2 MiB,与解析层的 10,000 行 / 10 MB 不一致,数万行必须手工拆文件**
- 位置:`src/relational-profile-batches.js:10,36`;`admin/src/utils/import-budget.js:1`;`import-parser.js:28`;`src/components/RelationalBatches.vue:5`
- 证据:`if (!rows.length || rows.length > 500) throw new Error('资料文件须包含 1–500 行')`;`file.size > 2 * 1024 * 1024`;而 `IMPORT_LIMITS = { bytes: 10*1024*1024, rows: 10005 ... }`,解析层报错文案是"单次导入最多支持 10,000 条记录"。
- 影响:迁移 2 万会员要拆成 40 个文件,每个都要"选择文件 → 预检 → 确认捕获 → 继续原批次",还会遇到弹出的原生确认框。用户读到的上限还取决于先撞到哪一层。
- 建议方向:统一上限并支持大批量分块自动提交;或提供服务端导入入口(仓库里已有 `tools/relational-import.mjs`,但没有界面)。

**【D-06】【高】【操作友好性】导入预检只给计数,遇错只报第一行,没有行级预览、错误明细、模板下载**
- 位置:`RelationalBatches.vue:9`;`src/relational-profile-batches.js:20-32`
- 证据:预检结果只有 `预检通过:{{ preview.rows.length }} 行(新增 …,编辑 …)`;校验在 `rows.map` 里 `catch (cause) { throw new Error('资料第 ' + … + ' 行:' + cause.message) }`,首个错误即中止。全文搜索 `RelationalBatches.vue` 没有"模板/下载"字样,列名要求只写在一段文字里(`:5`)。
- 影响:一个 500 行的文件有 30 处格式问题,要提交 30 次才能全部发现;看不到将要写入的数据长什么样。
- 建议方向:预检一次性收集全部错误并可导出,预览前若干行,提供模板文件。

**【D-07】【高】【操作友好性】文件解析与捕获阶段没有忙碌提示和取消入口**
- 位置:`RelationalBatches.vue:7,57-62,76-86`;`admin/src/utils/importer.js:51`
- 证据:`<input type="file" ... :disabled="busy">` 之外,模板中没有任何基于 `busy` 的"正在解析…"文案或进度;取消只在重新选择文件时由 `selection?.abort()` 触发(`:78`)。Worker 解析超时固定 `setTimeout(..., 10000)`。
- 影响:大文件解析的几秒内,页面像没反应;超时后才得到"文件解析超时"的提示。解析本身在 Worker 中(这点做得好),但用户感知不到。
- 建议方向:在选择文件后立即显示解析状态与取消按钮,超时文案给出行数/大小建议。

**【D-08】【中】【操作友好性】没有回滚,批次列表与明细难以辨认**
- 位置:`RelationalBatches.vue:22,37,113`
- 证据:取消确认文案为"已确认行会保留。取消后,剩余行不可继续";批次列表只显示 `row.batchId` 和 `row.itemCount`;明细行是"第 N 行 · 新增 · 已确认",不含会员姓名。
- 影响:导入错误一旦已确认写入无法撤销;批次没有时间、文件名、状态摘要,多批次时靠一串 ID 区分。
- 建议方向:批次列表补充时间/文件名/状态,明细带姓名,并评估"撤销本批新增"的流程。

**【D-09】【高】【操作友好性】会员 XLSX 导出硬上限 5,000 行,且没有任何可"缩小范围"的筛选**
- 位置:`admin/src/utils/relational-export.js:8-9,33`;`RelationalExportView.vue:6,45-48`
- 证据:`export const EXPORT_ROWS = 5000`;超出时抛 `'文件超出导出上限,请缩小范围或使用业务备份'`;界面只有一个按钮"导出会员档案 XLSX(最多 5,000 行)",没有筛选控件。
- 影响:超过 5,000 位会员的门店无法导出表格,而提示语要求的"缩小范围"无处可操作。做得好的一点:有取消按钮(`:7`)和读取进度(`已读取 N 行`),但没有总数。
- 建议方向:增加筛选条件(余额区间/建档日期/标签)或分段下载;提示语与可用操作对齐。

**【D-10】【高】【性能/操作友好性】审计日志"导出全部"无取消、无总数、限流时静默等待、表格生成阻塞主线程**
- 位置:`AuditLogView.vue:91-99`;`admin/src/api/merchant-session.js:278-297`;`admin/src/utils/exporter.js:25,38`
- 证据:`getAllActivity(onProgress)` 没有 `signal` 参数;遇 429 时 `await new Promise(resolve => setTimeout(resolve, 1000 * (error.retryAfter || 60)))` 最长 60 秒,界面仍显示"正在收集 N 条日志…";全部数据收集后同步执行 `XLSX.utils.json_to_sheet(exportData)` 与 `XLSX.writeFile`;没有 Excel 1,048,576 行上限检查。失败用 `alert()`。
- 影响:日志量大时,导出过程中不能取消;限流等待期间看起来像卡死;生成文件时页面冻结;超过行数上限时 Excel 会截断或报错。
- 建议方向:增加取消与"正在等待限流"提示,按行数上限拆分文件,生成过程放进 Worker。

**【D-11】【低】【性能】Excel 解压预算检查是逐位解码,大文件可能先撞到 10 秒超时(待验证)**
- 位置:`admin/src/utils/zip-budget.js:26-33`;`importer.js:51`
- 证据:`read(count)` 用 `for (let i = 0; i < count; i++, bit++)` 一位一位读;`symbol()` 对每个符号最多 15 次 `read(1)` 加 `Map.get`。
- 影响:该检查在 Worker 里执行,不阻塞界面,但 10MB 的 xlsx 能否在 10 秒内通过,我没有实测,标「待验证」。当前业务上限 2 MiB,实际风险较低。
- 建议方向:压测接近上限的 xlsx,必要时按字节读取。

**【D-12】【中】【操作友好性】账本备份导出依赖文件保存选择器,Firefox/Safari 无法使用**
- 位置:`src/components/RelationalBackup.vue:6-7`
- 证据:`<button v-if="controller.canSave" ...>导出并核验外部文件</button><p v-else class="book-muted">请用支持文件保存选择器的 Chrome 或 Edge 导出。</p>`
- 影响:备份是最重要的保命操作,在非 Chromium 浏览器中只能看到一行说明。做得好的一点:导出后读回核验、恢复前预览摘要并二次确认。
- 建议方向:对不支持的浏览器提供降级下载(Blob 下载 + 校验摘要)。

**【D-13】【低】【操作友好性】审计导出文件名使用 UTC 日期**
- 位置:`admin/src/utils/exporter.js:37`
- 证据:`new Date().toISOString().slice(0, 10)`
- 影响:北京时间 00:00–08:00 导出的文件,名称日期是前一天;而会员导出用的是业务日 `todayBusiness()`(`RelationalExportView.vue:48`),两处不一致。
- 建议方向:统一使用业务时区日期。

### 2.C 审计日志 / 员工 / 设备

**【D-14】【高】【操作友好性】点击"加载更早记录"时整张表被替换成 loading 文案,滚动位置丢失**
- 位置:`AuditLogView.vue:18-20,61,77-82`
- 证据:`<div v-if="loading" ...>正在拉取安全审计流...</div><div v-else-if="logs.length === 0" ...>...<div v-else class="overflow-x-auto"><table>`;`loadLogs(true)` 一开始就 `loading.value = true`。
- 影响:每次追加记录,已显示的 100/200/300 行表格先消失再重建,页面高度塌陷,用户回到页首,需要重新滚动找位置。
- 建议方向:追加加载时保留表格,只在按钮上显示加载状态。

**【D-15】【高】【操作友好性】审计日志没有筛选/搜索/排序,变更详情被截断且无法展开**
- 位置:`AuditLogView.vue:28-33,47,53-54,71-75`
- 证据:脚本里没有任何筛选状态;"事件类型"直接渲染原始 `l.event`;详情列 `class="... max-w-md truncate" :title="JSON.stringify(l.details)"`。
- 影响:想查"某员工某天的扣款冲正"只能一路点"加载更早记录"并肉眼找;JSON 快照只能靠悬浮提示读取,无法复制或展开;事件类型显示的是内部标识,不是中文。平台端的日志页(`PlatformApp.vue:27`)虽然可按来源和门店 ID 查询,但同样没有时间范围。
- 建议方向:增加按操作人/事件/日期筛选,详情改为可展开或侧边抽屉并可复制。

**【D-16】【低】【无障碍/性能】审计表缺少 `caption`/`scope`/固定表头;详情 JSON 每行每次渲染序列化两次**
- 位置:`AuditLogView.vue:25-34,53-54`
- 证据:`<th class="py-3 px-4 font-bold">编号</th>` 无 `scope`;`:title="JSON.stringify(l.details)"` 与 `{{ JSON.stringify(l.details) }}` 各执行一次。
- 影响:屏幕阅读器无法识别列头关系;追加几千行后每次重渲染的开销叠加;表头不固定,长表滚动时看不到列名。
- 建议方向:加 `caption`/`scope`,序列化结果用计算属性缓存,表头 `sticky`。

**【D-17】【中】【无障碍/操作友好性】开通员工弹窗没有对话框语义、Esc、焦点管理,回车不能提交,标签未关联控件**
- 位置:`UsersView.vue:79-143,85-91`
- 证据:`<div v-if="showAddModal" class="admin-modal-backdrop fixed inset-0 ...">`,没有 `role="dialog"`/`aria-modal`/`@keydown.esc`;输入框外没有 `<form>`,所以 Enter 不会提交;`<label class="block ...">员工姓名 (显示名) *</label>` 后接 `<input>`,无 `for`/`id`。
- 影响:键盘用户无法用 Esc 关闭、Tab 会跑到弹窗背后;读屏软件读不到输入框的名称。
- 建议方向:弹窗改用带 `role="dialog"` 的 `<form>`,打开时聚焦首个输入并陷阱焦点,Esc 关闭。

**【D-18】【中】【操作友好性】员工管理功能不完整,密码规则只在占位符里,新建"店主"没有二次确认**
- 位置:`UsersView.vue:104-109,119,137,206-212`;`merchant-session.js:272-273`
- 证据:列表操作只有"停用账号/恢复启用",`updateUser(u.id, { role: u.role, active: !u.active })`,角色原样回传;密码框 `placeholder="至少12位密码"`,"确认开通"按钮的禁用条件只检查非空;角色下拉含"店主 (全权管理…)"。
- 影响:不能改角色、重置密码;密码不足 12 位要点提交后才由服务端提示;给员工创建店主账号无二次确认。停用自己的账号是否被服务端拒绝,待验证(`toggleUserActive` 没有排除当前登录人)。
- 建议方向:补齐改角色/重置密码,前端同步校验密码规则,创建店主时增加确认。

**【D-19】【中】【操作友好性】设备页错误提示远离操作位置,保存后整页重载会丢弃其他卡片未保存的编辑,无分页/搜索**
- 位置:`DevicesView.vue:8-9,22-23,31-37,47`
- 证据:`<p v-if="error" role="alert">` 位于页面顶部;`save()` 成功后 `await load()` 重新赋值 `devices.value`;设备渲染为卡片列表 `v-for="device in devices"`。
- 影响:设备多时,第 8 张卡片上的"离线时长请填写 1–8760 小时"错误显示在页首,看不到;改了三台设备的备注,保存第一台时另外两台的改动被重置。
- 建议方向:错误就近显示,保存只更新单个设备,并加设备搜索和未保存标记。

**【D-20】【低】【美观】设备页和审计页多处使用无颜色的 `border`,Tailwind v4 下默认是 currentColor(渲染待验证)**
- 位置:`DevicesView.vue:5,12,17-20`;`AuditLogView.vue:61`
- 证据:`class="border rounded-2xl p-5"`、`class="block w-full border rounded-xl p-3 mt-1"`;产物 CSS 的预检是 `*,:after,:before,::backdrop{box-sizing:border-box;border:0 solid;...}`,没有默认边框色。
- 影响:边框可能是接近文字色的深色,与其余页面的浅灰边框不一致。
- 建议方向:在后台全局样式补默认边框色,或统一写 `border-slate-200`。

### 2.D 会话 / 锁屏 / 登录

**【D-21】【高】【操作友好性】15 分钟无预警自动锁屏,锁屏会卸载主区域,正在进行的导出和批次执行被中止**
- 位置:`App.vue:95`;`admin/src/utils/security.js:22`;`merchant-session.js:7`;`RelationalExportView.vue:39`;`RelationalBatches.vue:55`
- 证据:`<main v-if="!isLocked" ...>`;`onBeforeUnmount(cancel)`(导出)、`onScopeDispose(() => { active = false; selection?.abort(); working.value?.abort(); })`(批次);活动事件为 `['mousemove','mousedown','keydown','touchstart','scroll']`;空闲时限常量 `ADMIN_IDLE_TIMEOUT_MS = 15 * 60 * 1000`,没有到期前提示。
- 影响:点击"继续原批次"后去喝茶,15 分钟后锁屏,批次在服务端保留进度但前端执行停止;解锁后页面重新挂载,之前的筛选、搜索、翻页和未保存的表单都没了。窗口内部滚动(`main` 的 `overflow-y-auto`)触发的 `scroll` 不会冒泡到 `window` 监听,实际靠 `mousemove` 续期。
- 建议方向:到期前 1 分钟提示"继续使用",锁屏用遮罩覆盖而不是卸载,长任务期间视为活跃。

**【D-22】【中】【操作友好性/无障碍】解锁失败一律提示"密码错误",锁屏框没有焦点管理**
- 位置:`App.vue:137-145,268-270`
- 证据:`catch (err) { unlockError.value = '密码错误,请重新输入'; }`;`<input v-model="unlockPassword" type="password" ...>` 没有 `autofocus`,外层没有 `role="dialog"`,标签 `<label ...>` 无 `for`。
- 影响:网络断开、被限流(429,`merchant-session.js:141` 有 `retryAfter`)或账号被停用时,都显示"密码错误",用户反复重试甚至触发更严格的限流;锁屏后需要手动点进输入框。
- 建议方向:按错误码区分提示,锁屏出现时自动聚焦密码框并限制焦点。

**【D-23】【中】【无障碍/操作友好性】登录页:错误提示无 `role="alert"`,"显示密码"按钮被移出 Tab 序且无名称,无自动聚焦,限流无倒计时**
- 位置:`LoginView.vue:42-49,54-57`;`merchant-session.js:141`
- 证据:`<button type="button" ... tabindex="-1">{{ showPassword ? '隐藏' : '显示' }}</button>`;`<div v-if="errorMessage" class="p-3 rounded-xl bg-rose-50 ...">` 没有 `role`。
- 影响:读屏用户听不到登录失败;键盘用户到不了"显示密码";登录页打开后需要先点一下输入框;被限流时只看到文字,没有"N 秒后重试"。做得好:`label for/id`、`autocomplete="username"/"current-password"` 均正确(`:16-40`),回车可提交。
- 建议方向:错误区加 `role="alert"`,按钮加 `aria-pressed` 并保留 Tab 序,首个输入框 `autofocus`。

**【D-24】【低】【操作友好性】新增的 `logoutAll`(退出所有设备)尚未接入任何界面(待验证)**
- 位置:`admin/src/api/merchant-session.js:238-255`(工作区未提交改动,`git diff` 显示 +20 行)
- 证据:全文搜索 `logoutAll` 只命中定义处。
- 影响:能力已有但用户看不到;也可能只是还在开发中。
- 建议方向:确认是否需要在顶栏或设备页提供入口。

**【D-25】【中】【美观/操作友好性】顶栏同步状态文字颜色固定为绿色,"账本连接失败"也是绿色**
- 位置:`App.vue:80,210`
- 证据:`<div role="status" class="text-xs text-emerald-800">{{ syncLabel }}</div>`,`syncLabel` 可取"账本连接失败""有一笔操作待确认"。
- 影响:出错状态的视觉信号与正常状态相同,且 `role="status"` 对错误不够强。
- 建议方向:按状态着色,失败/待确认使用警示色。

**【D-26】【中】【操作友好性】所有危险操作和错误提示都是浏览器原生 `confirm`/`alert`**
- 位置:`App.vue:276,278`;`UsersView.vue:170,207,215`;`DevicesView.vue:39`;`AuditLogView.vue:85,97`;`RelationalBatches.vue:89,113`;`RelationalBackup.vue:71`;`RelationalConfiguration.vue:311`;`PlatformApp.vue:84,94`
- 证据:`if (!confirm('确定要退出登录吗?')) return;`;`alert('加载审计日志失败: ' + err.message)`。仓库里已有 `src/components/ConfirmModal.vue`(`NativeCashier.vue:105,128` 在用),后台没有使用。
- 影响:样式与品牌脱节;无法突出危险(红色按钮、说明影响范围);浏览器勾选"不再显示此页面的对话框"后 `confirm` 直接返回 false,操作静默失败;`alert` 会打断键盘流程,且读屏体验差。
- 建议方向:后台统一使用自定义确认/提示组件,危险操作要写清影响并默认聚焦"取消"。

### 2.E 美观 / 无障碍

**【D-27】【中】【美观】用 emoji 充当导航和按钮图标,而项目已有按需的 lucide**
- 位置:`App.vue:12,31,60,90,226-236`;`LoginView.vue:6-8,55,65,73`;`UsersView.vue:6,51`;`AuditLogView.vue:5,12`;对照 `PlatformApp.vue:38`
- 证据:`{ key: 'dashboard', label: '经营大盘', icon: '📊' }`、`🔒`、`🚪`、`⏳`;平台控制台却用 `ShieldCheck, Store, ScrollText …`(lucide)。
- 影响:不同操作系统(Windows/macOS/Linux)的 emoji 样式、大小、基线都不同,视觉不统一;`🛡`、`📤` 等在部分 Windows 字体下显示为单色或缺字;读屏会朗读"盾牌""发件箱"等无关文字(导航里已用 `aria-hidden`,但按钮内没有)。
- 建议方向:后台统一改用 lucide 图标,保持与平台控制台一致。

**【D-28】【中】【美观】品牌色与风格在三端不一致,后台没有深色模式,CSS 变量未被使用**
- 位置:`admin/src/style.css:5-9`;`App.vue:28`;`PlatformApp.vue:108`;`src/relational-workspace.css:7`;`src/mobile-workspace.css:279`
- 证据:`:root { --primary: #167c68; ... }` 在后台源码中 `var(--primary` 引用 0 处;导航高亮用 Tailwind `bg-emerald-700`(#047857),手机端强调色是 `#167c68`;平台控制台用 `#285cca`(蓝)+ `#142740`(深蓝);`prefers-color-scheme` 只出现在 `mobile-workspace.css:279`,后台没有。
- 影响:商家后台、平台控制台、手机端是三套配色和圆角体系(后台大量 `rounded-3xl`,平台为 8–12px);夜间使用的店主无法用深色。
- 建议方向:抽出共享设计变量,先统一主色与圆角,再评估深色模式。

**【D-29】【中】【无障碍】大量浅灰小字,对比度不足**
- 位置:`App.vue:15,36,50,134`;`AuditLogView.vue:6,38,50`;`UsersView.vue:7,18`;`PlatformApp.vue:108`
- 证据:后台 `text-slate-400` 共 15 处,`text-[10px]` 3 处;例如 `<p class="text-xs text-slate-400 mt-0.5">`。`text-slate-400` 为 #94a3b8,在白底上对比度约 2.5:1(按 WCAG 公式估算),低于 AA 的 4.5:1。平台页 `footer{...font-size:11px;color:#7d8fa3}` 约 3:1,`th` 的 `#6a7e96` 在 `#f5f8fc` 上约 4:1(估算,待用工具复核)。
- 影响:说明文字、表头、时间戳在普通显示器和强光下难以看清,10px 文字对中老年店主尤其吃力。
- 建议方向:说明文字至少 `text-slate-600`,最小字号 12px。

**【D-30】【中】【无障碍】焦点样式不统一,多处输入框移除了默认轮廓且只改边框色**
- 位置:`App.vue:142`;`UsersView.vue:90,99,108,115`;`LoginView.vue:25,40`;`admin/src/style.css:63-67`
- 证据:`... focus:outline-none focus:border-emerald-600`(无 ring);`style.css:63-67` 的 `:focus` 轮廓只作用于 `.admin-modal-surface` 内部;侧栏导航按钮没有 `focus-visible` 样式。平台页 `.platform :focus-visible{outline:3px solid #abc8fc}`(`PlatformApp.vue:108`)做得更好。
- 影响:键盘用户在员工弹窗、锁屏框里看不出焦点位置(边框从 `slate-300` 变 `emerald-600`,差异小);LoginView 有 `focus:ring-2`,相对较好。
- 建议方向:在后台全局加 `:focus-visible` 样式,去掉单点的 `outline-none`。

**【D-31】【低】【美观】弹窗保留了手机底部抽屉的拖拽手柄装饰**
- 位置:`admin/src/style.css:44-55,69-72`
- 证据:`.admin-modal-surface::before { ... width: 36px; height: 4px; ... }`
- 影响:桌面居中弹窗顶部有一条无功能的小横条,暗示可拖动。
- 建议方向:只在窄屏显示手柄。

**【D-32】【中】【操作友好性/性能】后台入口没有挂载失败兜底,也没有首屏占位**
- 位置:`admin/src/main.js:6`;`admin/index.html:9-12`;对照 `src/main.js` 的 `.catch(error => { ... root.textContent = '应用加载失败,请刷新页面重试。' })`
- 证据:`createApp(App).mount('#app');` 无 `app.config.errorHandler`,`<div id="app"></div>` 内无占位文字,也没有 `<noscript>`。
- 影响:首屏要先拉约 886KB JS(见 D-33),期间是一片空白;某个 chunk 加载失败(内网 CDN/缓存更新后)时,用户看到的是白屏而没有提示。
- 建议方向:加载占位与 `errorHandler`/动态导入失败提示。

### 2.F 构建与性能

**【D-33】【中】【性能】审计导出静态引入 xlsx,导致 500KB 的 SheetJS 随首屏 modulepreload**
- 位置:`admin/src/utils/exporter.js:1`;`AuditLogView.vue:69`;`admin/dist/index.html:12`;对照 `RelationalExportView.vue:45`
- 证据:`import * as XLSX from 'xlsx';` 被 `AuditLogView` 静态导入,后台首页 HTML 因此有 `<link rel="modulepreload" ... href="/admin/assets/xlsx-D9UGuzH6.js">`;而同样要用 xlsx 的会员导出已经写成 `await import('xlsx')`。
- 影响:打开登录页就下载 500,050 字节(gzip 161,709)的 SheetJS,占首屏 JS 886,018 字节的 56%,而绝大多数会话不会导出表格。
- 建议方向:`exporter.js` 也改为点击时动态导入。

**【D-34】【中】【性能】全部视图静态导入,没有路由级懒加载**
- 位置:`App.vue:176-194`
- 证据:12 个视图/组件(含 41KB 的 `VoiceSettings.vue`、35KB 的 `RelationalSale.vue` 等)均为顶部 `import`;`main-BYujYiJw.js` 为 301,509 字节。
- 影响:不管用户是否使用语音、设备、审计页面,都要解析整包;登录页也要等整包下载解析。
- 建议方向:登录后再用 `defineAsyncComponent` 加载各页签,重模块(语音设置、备份)优先。

**【D-35】【低】【性能/架构】SheetJS 在后台内有两份,手机端产物也带着解析 Worker,且存在 `src → admin` 反向依赖**
- 位置:`admin/dist/assets/xlsx-D9UGuzH6.js`(500,050)与 `import-worker-CJ44ywa4.js`(371,991);`dist/assets/import-parser-DekObbtn.js`(371,046)与 `import-worker-CJ44ywa4.js`;`src/relational-profile-batches.js:1`
- 证据:`import { parseUploadedFile } from '../admin/src/utils/importer.js';`
- 影响:Worker 是独立打包的,内联了一份解析库,与主线程的 xlsx chunk 重复(仅在使用导入/导出时才会下载,影响有限);手机端 `dist` 也含这两个文件(合计 743,037 字节),是否随 `cap sync` 进入安装包待验证;且 `src` 依赖 `admin` 目录,职责边界反了。
- 建议方向:把导入工具移到共享目录,并确认手机端是否真需要在端上导入。

**【D-36】【低】【性能】`/admin/assets/*` 的带哈希静态文件没有长期缓存头**
- 位置:`deploy/Caddyfile:23-27`
- 证据:`handle /admin/* { root * /srv; try_files {path} /admin/index.html; file_server }`,无 `Cache-Control`;`encode zstd gzip` 在 `:2`(压缩已启用,好)。
- 影响:每次打开都要对约 8 个资源发条件请求;服务器上即使文件不变也多一轮往返。
- 建议方向:对 `/admin/assets/*` 设 `immutable` 长缓存,对 HTML 设 `no-cache`。

**【D-37】【中】【性能/维护】`src/style.css` 体积大且重复/死规则多;后台额外加载了手机端布局规则**
- 位置:`src/style.css:164,453,477,545,1200,1465`(`.app-content`)等;`admin/src/main.js:4`;`src/relational-workspace.css:363-427,588-651`
- 证据:见 1.4;`relational-workspace.css` 含 `.book-nav-bar`、`.keypad-grid`、`.app-sheet-backdrop` 等手机专用规则,后台产物中 `.book-nav-bar` 出现 6 次但 `App.vue` 不使用。
- 影响:手机端 CSS 为 138,421 字节(gzip 25,830);重复规则增加了后续改样式时的冲突风险(同名选择器在多个位置定义,后写覆盖前写,难以判断哪处生效)。
- 建议方向:先合并重复选择器、清理无引用类;再把手机专用规则从共享样式里拆出。

### 2.G 平台控制台(`PlatformApp.vue` / `platform-client.js`)

**【D-38】【中】【操作友好性】操作结果显示在页面顶部,长表单底部操作后看不到;发放授权没有二次确认**
- 位置:`PlatformApp.vue:13,21-22,84,91-92,94`
- 证据:`<main><p v-if="error" class="error" role="alert">…</p><p v-if="message" class="success" role="status">…</p>` 位于所有面板之前;`toggleStore`、`saveUser`(禁用)有 `confirm`,但 `saveLicense('renew')`、`issueOffline()` 没有;文案自述"签发后无法向断网设备即时撤销"。
- 影响:在门店详情下方的授权表单点"签发 / 续期"后,成功或失败信息出现在页顶,用户要滚动才发现;永久授权/离线授权码一旦签发无法撤回,却没有确认步骤。
- 建议方向:提示就近显示或使用右上角固定提示,签发永久/离线授权前增加确认。

**【D-39】【中】【操作友好性/无障碍】平台页表格无排序、固定表头、总数,日志无时间范围;导航无 `aria-current`,`th` 无 `scope`**
- 位置:`PlatformApp.vue:11,18,27`;`PlatformApp.vue:108-111`
- 证据:`<nav ...><button v-for="item in navigation" :class="{ active: tab === item.key }" @click="navigate(item.key)">`;`<table><thead><tr><th>门店</th>…`;日志查询只有"日志来源"和"门店 ID"。
- 影响:门店只能按名称前缀查询并"加载更多",没有总数;日志不能按日期过滤;读屏不知道当前页签。做得好:`.table-wrap{overflow:auto}`、`table{min-width:640px}` 保证窄窗口横向滚动,`.platform :focus-visible` 提供焦点环。
- 建议方向:为门店/日志加排序、日期范围与总数,导航加 `aria-current="page"`。

**【D-40】【低】【操作友好性】平台账号 15 分钟无操作静默登出,无提示;只统计点击和按键**
- 位置:`PlatformApp.vue:2,104`
- 证据:`@pointerdown="touch" @keydown="touch"`;`setInterval(() => { if (user.value && Date.now() - lastActivity >= 15 * 60000 && !busy.value) void logout(); }, 15000)`
- 影响:只读日志、核对授权时长时间不点击会被登出,且页面直接回到登录页,没有原因说明;未保存的表单内容丢失。
- 建议方向:登出前提示倒计时,滚动与鼠标移动也计入活动。

**【D-41】【低】【维护】平台页为 33,942 字节单文件,模板单行过长,全局 `<style>` 污染选择器**
- 位置:`PlatformApp.vue:4-30,108-112`
- 证据:模板有多行超过 2,000 字符(如 `:21`、`:22`);样式块是非 scoped 的 `*{box-sizing:border-box}body{margin:0}...main{...}table{...}th{...}dt{...}dd{...}`。
- 影响:修改或评审困难;`main`、`table`、`th` 等裸标签选择器若与其他页面共存会互相影响(目前该页独立入口,影响仅限本页,所以评为低)。
- 建议方向:拆成门店/日志/团队/系统/账号五个子组件。

## 3. 各页面/视图的电脑端体验评分(1–5)

| 页面/视图 | 评分 | 理由 |
|---|---:|---|
| `App.vue` 外壳(侧栏/顶栏/锁屏) | 3 | 真有桌面壳、`aria-current`、锁屏与自动锁定;但无路由、emoji 图标、状态色固定、锁屏卸载页面(D-03/21/25/27) |
| `LoginView.vue` | 3 | 标签、`autocomplete`、回车提交正确;错误无 `role="alert"`、显示密码不可键盘到达(D-23) |
| 经营大盘(`RelationalReports`) | 2 | 为手机设计的指标卡,明细表折叠在 `<details>` 内,样式有缺失(D-01/02) |
| 会员档案(`RelationalMembers`) | 2 | 卡片列表+底部抽屉,仅上一页/下一页,无排序/批量(D-01/02) |
| 财务流水(`RelationalLedger`) | 2 | 卡片流水,只有"下一页/回到第一页",有搜索与日期筛选,但不是表格(D-02) |
| 服务与卡项(`RelationalConfiguration`) | 2 | 手机表单堆叠,48/130 个工具类缺失(D-01) |
| 批量资料(`RelationalBatches`) | 2 | 500 行上限、单错误、无进度、无回滚(D-05~D-08) |
| 表格导出(`RelationalExportView`) | 3 | 有取消、进度、任务轮询与过期管理;会员导出 5,000 行硬上限且无筛选(D-09) |
| 备份与恢复(`RelationalBackup`) | 3 | 读回核验、摘要预览、二次确认设计扎实;仅 Chromium 可导出(D-12) |
| `StoreSettingsView` | 3 | 复用 `StoreSettings.vue`(29 个工具类仅缺 2 个),表单简单,可用 |
| `VoiceSettingsView` | 3 | 通过 `@source` 补齐了样式(114 个仅缺 4 个),功能完整,但是长表单、缺桌面布局 |
| `UsersView` | 2 | 有表格与状态徽标;弹窗缺键盘/语义,不能改角色或重置密码(D-17/18) |
| `DevicesView` | 2 | 卡片式逐台编辑,错误位置远、保存后丢失其他编辑(D-19) |
| `AuditLogView` | 2 | 有真表格;无筛选、详情截断、加载更多整表闪烁、导出不可取消(D-10/14/15) |
| `PlatformApp.vue` | 3 | 最接近桌面后台:固定侧栏、工具栏、横向滚动表格、`focus-visible`;反馈位置、确认与表格能力不足(D-38~D-41) |

## 4. 做得好的地方

- **导入安全预算完整**:文件大小、行/列/单元格、展开字节(`import-budget.js:1-2`)、Excel 压缩包解压预算(`zip-budget.js`)、单元格文本长度都有上限,且解析在 Worker 里执行并支持 `AbortSignal`(`importer.js:34-56`),不阻塞主线程。
- **导出一致性**:会员导出前后读取导出水位,期间账本变动则拒绝(`relational-export.js:19-24,41`);流水导出为服务端任务,可离开页面、有到期时间、请求带 `ledgerEpoch`、下载校验字节数(`ledger-export-jobs.js:34-46`)。
- **XLSX 公式注入防护**:`exporter.js:3-11` 对以 `= + - @` 开头的字符串加转义。
- **会话与多标签安全**:多标签通过 `storage` 事件同步(`merchant-session.js:25`)、`Web Locks` 串行化刷新(`browser-lock.js`)、令牌刷新去重(`refreshPromise`)、`cache: 'no-store'` 与 `redirect: 'error'`(`:136`)。
- **平台页隔离**:平台令牌放 `sessionStorage` 并校验格式与过期(`platform-client.js:5`),导航按权限过滤,有 `role="alert"/"status"` 与 `aria-label`。
- **构建**:lucide 全部具名按需引入,`icons` chunk 仅 6KB;`manualChunks` 拆出 vue/xlsx;`encode zstd gzip` 已开启;Caddy 配置了 CSP 与 `X-Frame-Options`(`Caddyfile:6-10`);xlsx 使用仓库内固定版本。
- **会员导出和备份**:可取消、有读取进度、完成后读回核验。
- **会员列表等共享组件**:有 `aria-label`、`aria-live` 的页码与数量提示(`RelationalMembers.vue:5,92-95`),空态区分查询无结果与无数据(`:31-39`)。

## 5. 附:检查方法与局限

- 体积:`Get-ChildItem … Sort-Object Length` 与 `System.IO.Compression.GZipStream`(Optimal)实测;gzip 仅测了关键文件,其余标"未测"。
- Tailwind 缺类:从 `admin/dist/assets/main-BRyNN_Dq.css` 里按字符串匹配类选择器;对组件模板里的静态 `class="…"` 提取并过滤出 Tailwind 前缀类,所以会有少量误报(例如 `animate-fade-in` 可能由 `src/style.css` 的主题变量生成,而后台不加载它,这反而是缺失)。
- 未验证项:真实渲染效果、读屏体验、10MB xlsx 在 Worker 中的耗时、停用自己账号是否被服务端拒绝、`useModalLayers` chunk 内容构成。
- 未覆盖:`server/**` 的接口行为,未审查 `src/components/RelationalSale.vue` 的内部交互细节与 `VoiceSettings.vue` 的表单逻辑(仅作为共享样式缺失的证据来源)。

## 6. 统计

- 发现总数:41
- 严重 1 / 高 9 / 中 21 / 低 10
