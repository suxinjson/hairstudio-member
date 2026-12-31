# D 路修复记录:电脑端后台 + 导入导出 + 构建性能

范围:`admin/src/**`(除 `style.css`、`VoiceSettingsView.vue`、`StoreSettingsView.vue`)、`admin/index.html`、`admin/vite.config.js`、根 `vite.config.js`、`deploy/Caddyfile*`、`src/relational-profile-batches.js`、`src/relational-server-files.js`,以及新增文件。未改 `server/**`,未改 `admin/dist`、`dist`,未提交/删除任何文件。

## 1. 结果概览

审查报告 D-02 ~ D-41 共 40 条,其中 D-01、D-37 归 P 路,本路处理 39 条。

| 状态 | 条数 | 条目 |
|---|---:|---|
| 已修复 | 24 | D-04、D-06、D-10、D-13、D-14、D-15、D-16、D-17、D-19、D-20、D-22、D-23、D-24、D-25、D-27、D-29、D-30、D-31、D-32、D-33、D-34、D-36、D-38、D-40 |
| 部分修复 | 10 | D-02、D-03、D-05、D-07、D-09、D-12、D-18、D-21、D-26、D-39(剩余部分见第 3、4 节) |
| 未修复 | 5 | D-08、D-11、D-28、D-35、D-41 |

首屏 JS(`admin/dist/index.html` 里的 script + modulepreload):886,018 字节 → 231,787 字节(-74%)。主包 301,509 → 129,720 字节,xlsx(500,050 字节)不再预加载。

## 2. 已修复(ID → 做法 → 文件)

| ID | 做法 | 文件 |
|---|---|---|
| D-04 | 侧栏窗口 <1024px 默认收成图标栏,可手动展开/收起;导航区单独滚动;内容区加 `max-w-[1680px]` 居中。视觉待真机 | `admin/src/App.vue` |
| D-06 | 预检一次收集全部行级错误(`error.issues=[{row,message}]`,物理行号),消息给前 5 条和总数;新增 `profileIssuesCsv`(问题清单)、`profileBatchTemplate`(仅表头的新增/编辑模板,避免示例行被误导入)、`profilePreviewRows`(前 20 行预览)。B 路 `RelationalBatches.vue` 已接入 | `src/relational-profile-batches.js` |
| D-10 | 审计导出:可取消(AbortSignal 贯穿分页请求与生成)、429 限流时显示"将在 N 秒后自动继续"并可取消、xlsx 改动态导入、分块生成并在块间让出主线程、超过 100 万行自动拆成多张工作表(Excel 上限 1,048,576)、详情超过 32,000 字符截断(否则 SheetJS 写文件会抛错)、失败改页内提示、导出期间自动锁屏顺延 | `admin/src/utils/exporter.js`、`admin/src/api/merchant-session.js`(`getAllActivity` 新增 `{signal,onWait}`)、`admin/src/views/AuditLogView.vue` |
| D-13 | 审计导出文件名与时间显示统一用北京时间业务日 | `admin/src/utils/audit-events.js`、`exporter.js` |
| D-14 | "加载更早记录"保留已显示的表格,只在按钮上显示加载状态,滚动位置不丢 | `AuditLogView.vue` |
| D-15 | 审计日志:关键词搜索、事件类型/操作人/起止日期筛选、按时间/操作人/事件排序(`aria-sort`)、"加载到起始日期"、事件类型显示中文名(`audit-events.js` 登记 30 个服务端事件,未登记的原样显示)、详情可展开并一键复制、非店主给出明确提示 | `AuditLogView.vue`、`admin/src/utils/audit-events.js` |
| D-16 | `<caption>`、`<th scope="col">`、sticky 表头、每行详情只序列化一次并缓存检索文本 | `AuditLogView.vue` |
| D-17 | 员工弹窗改为 `role="dialog" aria-modal`、`<form>`(Enter 提交)、Esc 关闭、Tab 焦点陷阱、打开聚焦首项、关闭后还原焦点、`label for/id`;新增可复用 `AdminModal` | `admin/src/components/AdminModal.vue`、`UsersView.vue` |
| D-19 | 设备页改为语义表格;错误显示在对应设备行下;保存只覆盖被保存的那台,其他设备未保存的编辑保留;"未保存"标记、"还原"按钮、设备搜索;禁用确认改自定义对话框 | `admin/src/views/DevicesView.vue` |
| D-20 | 全局默认边框色改为浅灰(base 层,可被任何 `border-*` 覆盖) | `admin/src/admin-desktop.css` |
| D-22 | 解锁失败按原因提示:429 带倒计时并禁用按钮、401"密码错误"、403 原文、网络/超时"无法连接服务器(密码未被验证)"、503;锁屏框 `role="dialog"`、`label for`、自动聚焦密码框、`aria-describedby` 错误 | `admin/src/utils/auth-errors.js`、`App.vue` |
| D-23 | 登录页:错误 `role="alert"`;"显示密码"改为带 `aria-label`/`aria-pressed` 的按钮并保留在 Tab 序;自动聚焦用户名;429 倒计时禁用提交 | `LoginView.vue`、`auth-errors.js` |
| D-24 | 顶栏新增"退出所有设备"(确认后调用 `logoutAll`,服务器确认才清本机登录,失败可重试) | `App.vue` |
| D-25 | 同步状态按状态着色并配图标:在线=绿、连接中=灰、失败/待确认=警示色 | `App.vue` |
| D-27 | 本路文件中的 emoji 图标全部改为 lucide 具名按需导入(`icons` 分包仅 21 KB);读屏不再朗读 emoji | `App.vue`、`LoginView.vue`、`UsersView.vue`、`AuditLogView.vue`、`DevicesView.vue` |
| D-29 | 本路文件中 `text-slate-400` 全部提到 `text-slate-600` 以上,去掉 `text-[10px]`(最小 12px);平台页表头/页脚色加深 | 同上、`PlatformApp.vue` |
| D-30 | 新增全局 `:focus-visible`(3px #167c68,与 P 路 `desktop-common.css` 取值一致,压过单点 `focus:outline-none`);本路表单去掉 `focus:outline-none` | `admin/src/admin-desktop.css` |
| D-31 | 桌面居中弹窗不显示拖拽条(P 路 `desktop-common.css` 已提供规则,本路新弹窗沿用) | — |
| D-32 | `index.html` 加载占位与 `<noscript>`;`main.js` 加 `app.config.errorHandler`、`vite:preloadError` 与挂载失败兜底(带"刷新页面重试");懒加载页签失败显示 `AsyncViewError` | `admin/index.html`、`admin/src/main.js`、`admin/src/components/AsyncView*.vue` |
| D-33 | `exporter.js` 改 `await import('xlsx')`;首屏不再预加载 SheetJS | `admin/src/utils/exporter.js` |
| D-34 | `App.vue` 12 个视图/业务组件全部 `defineAsyncComponent`(含 150ms 加载提示、30s 超时、失败重试);`manualChunks` 改为只匹配 `node_modules` 路径(原 `id.includes('xlsx')` 过宽);根 `vite.config.js` 同样拆出 `vue`/`icons` 固定分包 | `App.vue`、`admin/vite.config.js`、`vite.config.js` |
| D-36 | `/admin/assets/*` 与 `/assets/*` 带哈希文件加 `Cache-Control: public, max-age=31536000, immutable`(用 `file {path}` 匹配器限定"文件存在",不会把缺失文件的 404 缓存一年);`/admin/`、`index.html`、`platform.html`、`/`、`/index.html` 设 `no-cache`。保留了原有未提交的 CSP / X-Frame-Options 改动,只在 `handle` 块内增补 | `deploy/Caddyfile`、`deploy/Caddyfile.ip` |
| D-38 | 平台页结果提示 sticky 固定在视口顶部;"签发/续期在线授权"与"签发离线授权码"增加确认(写明期限与不可撤回) | `admin/src/PlatformApp.vue` |
| D-40 | 平台页:鼠标移动/滚动也计入活动;到期前 1 分钟顶部提示并有"继续使用";自动退出后在登录页说明原因;请求忙碌期间顺延 | `PlatformApp.vue` |

## 3. 部分修复

| ID | 已做 | 未做 / 原因 |
|---|---|---|
| D-02 | 外层:内容区最大宽度、侧栏折叠、业务页统一懒加载、`book-stack` 外包容器。未在 admin 复制业务组件 | 会员/流水/报表/服务与卡项的桌面表格、排序、固定表头、批量操作在 `src/components/*`,归 B/C 路,见移交 |
| D-03 | 当前页签写入 URL hash(`#/members`),刷新、后退、收藏可回到同一页;忽略自己写入造成的延迟 hashchange | 各页签内的搜索词/页码仍随页签切换丢失(需组件自己保存状态,或 `keep-alive`,后者会让隐藏页面继续轮询,需 B 路评估),见移交 |
| D-05 | 确认 500 行/批是**服务端硬限**(`server`/`src/relational-batches.js:34` 的 `1–500`,整请求 ≤512 KiB),不放大。统一常量 `PROFILE_BATCH_ROWS`/`PROFILE_BATCH_BYTES`;超限时报真实行数、需要拆几个文件;文件超 2 MiB 时报实际大小 | 数万行自动分块逐批提交需要产品决策与 UI(多个批次的捕获/确认流程),见待决策 |
| D-07 | 解析超时按文件大小递增(基础 10s,每多 1 MiB +5s,上限 40s),超时文案带文件大小与建议;`readProfileBatch` 新增 `onStage` 回调 | "正在解析…"与取消按钮属于 `RelationalBatches.vue`(B 路),见移交 |
| D-09 | 导出新增"导出范围"(全部/仅在册/仅已归档/有余额/低余额/欠款,对应服务端 `listMembers` 的 `balance` 筛选);超限提示带已读取行数并指向范围选择;进度显示上限;导出期间锁屏顺延 | 5,000 行/12 MiB 上限未放大,见待决策 |
| D-12 | `createServerArchiveFiles` 新增 `canDownload` 与 `download({signal,onProgress})`:无保存选择器的浏览器接收并逐帧校验完整备份后用普通下载保存(内存上限 256 MiB,超限给出明确错误);`save`/`chooseRestore` 新增 `onProgress(已处理字节)`。下载结果状态为 `downloaded`,**不冒充** `saved-verified`(无法读回磁盘) | 按钮与文案在 `RelationalBackup.vue`(C 路),见移交 |
| D-18 | 员工列表可改岗位角色(确认框,升店主为危险确认);新建店主二次确认;前端校验用户名(3–64 位字符集)与密码(12–128 位)并显示当前位数;当前登录账号不可自停/改角色;搜索/状态筛选/排序 | 重置员工密码:服务端 `updateUser` 只接受 `role/active`,没有改密接口,需服务端协同,见待决策 |
| D-21 | 锁屏前 60 秒顶部预警(含"继续使用"与将被中止的任务名);`adminApi.holdIdle(label)` 让导出/写入确认期间自动锁屏顺延(单次最长 30 分钟);手动锁屏时若有会被中止的任务先确认;锁屏后在锁屏框告知哪些任务被中止;`scroll` 改捕获阶段监听,内部滚动容器也算活动;`App` 通过 `provide('holdIdle')` 供子组件使用;`workspace.state.busy` 自动登记 | 锁屏仍会卸载工作区(现有测试"a locked tab never renders the book"明确要求锁屏时不渲染账本),所以筛选/搜索/翻页/未保存表单不保留,见待决策;批量资料执行需 B 路调用 `holdIdle`,见移交 |
| D-26 | 后台改为统一的 `confirmDialog`/`noticeDialog`(`AdminDialogHost`,危险操作红色按钮并默认聚焦"取消",Esc 取消);`App`、`UsersView`、`DevicesView`、`AuditLogView` 全部不再用 `confirm/alert`。没有 Host(单独挂载视图)时自动退回原生,不会静默失败 | `PlatformApp.vue` 仍用原生 `confirm`(独立入口,未挂 Host);`RelationalBatches`/`RelationalBackup`/`RelationalConfiguration`/`RelationalMembers` 的 `confirm()` 归 B/C 路(P 路已提供 `useConfirm`) |
| D-39 | 导航 `aria-current="page"`、全部 `<th scope="col">`、sticky 表头、表格区最大高度、日志起止日期筛选(仅作用于已加载记录)与"已加载 N 条" | 门店表/日志表的列排序、服务端总数、服务端日期范围查询需要 `platform` 接口支持,未改 |

## 4. 未修复

| ID | 原因 |
|---|---|
| D-08 | 批次列表/明细展示(时间、文件名、姓名)在 `RelationalBatches.vue`(B 路);"撤销本批新增"需要新的服务端操作与产品流程。已写入移交与待决策 |
| D-11 | 实测不构成问题:Node 下解析 650 KB、10,000 行的 xlsx(含 ZIP 预算检查)约 257 ms;业务上限 2 MiB。不改 |
| D-28 | 三端主色/圆角统一与深色模式属于设计决策(商家后台 #047857、手机端 #167c68、平台 #285cca),未擅自改色。见待决策 |
| D-35 | 主线程 xlsx 与 Worker 内的 SheetJS 是两个独立打包,Vite 的 Worker 构建无法共享 chunk;二者都只在导入/导出时按需下载,不在首屏。`src → admin` 的反向依赖需要移动 `admin/src/utils/import*.js` 到共享目录(要删除/改动多处测试导入路径,且不允许删除文件)。未做 |
| D-41 | 把 34 KB 的 `PlatformApp.vue` 拆成 5 个子组件是纯重构,风险高、收益低(独立入口、已稳定),按"不做未请求的重构"跳过。本次只做了定点修改 |

## 5. 移交清单

**B 路**
1. `RelationalBatches.vue`:在选择文件后立即显示"正在解析…",`readProfileBatch(file, { signal, onStage })` 的 `onStage('parsing' | 'checking')` 可用来显示阶段,并提供"取消解析"按钮(`selection.abort()` 已有)(D-07)。
2. `RelationalBatches.vue`:批量执行(继续原批次)期间调用 `const holdIdle = inject('holdIdle', null)`,`const release = holdIdle?.('批量资料执行')`,结束(含取消/失败)时 `release()`。后台 `App` 已 `provide('holdIdle')`;手机端没有提供者,所以必须用 `inject(..., null)`。否则 15 分钟无操作锁屏会静默中止批次(D-21)。
3. `RelationalBatches.vue`:批次列表补创建时间、文件名、状态摘要,明细带会员姓名(D-08)。
4. 超限提示:`profileBatchRows` 超 500 行时抛出的错误带 `code: 'PROFILE_ROWS_LIMIT'`、`rows`、`files`(需要拆成几个文件),界面可直接用。
5. 桌面表格视图(D-02):`RelationalMembers`(排序、固定表头、列宽、批量选择、上一页/下一页之外的页码)、`RelationalLedger`(缺"上一页")、`RelationalReports`(明细表别藏在 `<details>`)。后台外层已给 `max-w-[1680px]` 容器,`.desktop-grid-2`/`.desktop-split` 可直接用。
6. D-03:列表的搜索词/页码若要在切页签后保留,需组件自己存(例如模块级 Map 按 `bookKey` 存),`App` 不会 `keep-alive`。

**C 路**
1. `RelationalBackup.vue`(D-12/C-46):`controller.canSave` 为 false 时,若 `controller.canDownload` 为 true,显示"下载备份文件"按钮,调用 `controller.download({ signal, onProgress })`;返回 `{ status: 'downloaded', digest, sha256, byteLength, fileName }`。文案请写"已下载,未能读回核验(浏览器限制)",不要沿用"已保存并读回核验";不要把它当作 `saved-verified` 去记 `recordBackup`,除非产品认可"下载成功"也算一次备份。超过 `controller.downloadLimitBytes`(256 MiB)抛 `code: 'BACKUP_TOO_LARGE'`。
2. 进度(C-42):`controller.save({ signal, onProgress })`、`controller.download({ onProgress })`、`controller.chooseRestore(file, { signal, onProgress })` 的 `onProgress(bytes)` 回调传已处理字节数(服务端备份总大小未知,只能显示"已接收 N MB")。`restore` 上传阶段没有进度(`fetch` 上传不提供)。
3. `RelationalBackup.vue:71`、`RelationalConfiguration.vue:311` 的 `confirm()` 改 `useConfirm()`(P 路也已提)。

**P 路**
1. 无阻塞项。`desktop-common.css` 的焦点环与弹窗规则已与本路对齐;`admin/src/admin-desktop.css` 只补充它没覆盖的部分(全局 `:focus-visible`、默认边框色)。
2. `A-32`(`build.target` 与旧 WebView):已查看,未改,见待决策第 5 条。
3. `tests/relational-online-ui.test.js` "merchant batch with no phone column…" 的偶发失败已定位并修复,原因在后台 `App` 的 hash 路由(见第 6 节),与调试输出无关;我临时加过的 `DBG` 输出已全部移除(`grep DBG` 为 0)。

## 6. 待决策

1. **批量资料大文件(D-05)**:服务端单批上限 500 行是硬限。要不要做"选一个 N 万行文件 → 客户端自动切成多个批次依次捕获/确认"?这需要多批次的暂停/确认流程设计,且每批仍要店员逐批执行。替代方案:提供界面入口调用已有的 `tools/relational-import.mjs`(服务端导入)。
2. **会员导出上限(D-09)**:`EXPORT_ROWS = 5000`、`EXPORT_BYTES = 12 MiB` 是客户端上限,服务端不限(`DATA_LIMITS.members = 20000` 才是门店会员总数上限)。若要让 2 万会员能一次导出,可把行数对齐到 20,000 并改为 Worker/分块生成(xlsx 写文件目前在主线程同步完成,约 20 万个单元格)。不确定可接受的卡顿,所以未放大。
3. **锁屏是否保留页面状态(D-21)**:现有测试明确要求"锁屏时不渲染账本"(隐私)。若要保留筛选/翻页/未保存表单,需要把这些状态放进 App 级存储,并确认可以在锁屏期间把它们留在内存里。
4. **重置员工密码(D-18)**:服务端 `PATCH /api/v1/users/:id` 只接受 `role/active`,需要新增接口(店主重置并撤销该员工会话)。
5. **WebView 最低版本(A-32)**:`minSdk=24`,但代码已用到 `Array.prototype.at`、`AbortSignal.throwIfAborted`(Chrome 100)、Web Locks 等运行时 API,只降低语法 `build.target` 没用。需先定"支持的最低 Android WebView 版本",再决定是否设 `build.target` 与补 polyfill。
6. **品牌色与深色模式(D-28)**:三端色板统一、后台是否做深色。
7. **撤销批次(D-08)**:是否要"撤销本批新增"(需服务端操作和审计设计)。

## 7. 改过及新增的测试

新增 `tests/admin-desktop.test.js`(21 个)、`tests/fixtures/AutoLockProbe.vue`(锁屏预警探针组件):

- 审计事件中文名/北京时间/日期边界;导出行截断与公式转义;工作表拆分计划;分块导出真写出 xlsx 并可取消;限流等待提示与取消。
- 长任务登记(`holdIdle`/`lockAbortedTasks`/30 分钟上限);自动锁屏提前 1 分钟预警、任务期间顺延、释放后仍会锁屏。
- 登录/解锁错误按原因提示;确认框无 Host 时退回原生、有 Host 时排队解决;解锁 429 不再说"密码错误"、自动聚焦密码框、有 `role=dialog`。
- 审计表:语义、中文事件名、搜索筛选、加载更多不替换表格、展开详情;非店主提示不弹 `alert`。
- 员工弹窗:对话框语义、`label for`、聚焦、密码校验、Enter 提交、Esc 关闭;不能停用自己;改角色。
- 资料批次:超 500 行报真实行数与文件数;一次收集全部行错误并导出;模板仅含表头;预览行;超大文件提示实际大小;解析超时随大小增长。
- 会员导出按范围读取、非法范围拒绝、超限提示带已读取行数。
- Caddyfile 两份都含 immutable/no-cache 规则;`exporter.js` 无静态 xlsx 导入、`App.vue` 12 个视图全部懒加载;`manualChunks` 只匹配 `node_modules`。
- 备份降级下载:有选择器时不可用、无选择器时可用、非 ndjson 响应被拒绝、超过内存上限抛 `BACKUP_TOO_LARGE`。

修改既有测试:无断言被改。`tests/relational-online-ui.test.js` 只做过临时调试输出,已还原。

## 8. 待真机/浏览器验证

- 审计表、员工表、设备表的 sticky 表头、滚动区高度、hover/焦点环、1024px 以下侧栏折叠与展开。
- 锁屏框自动聚焦与 Tab 陷阱;锁屏前预警条的位置与遮挡;手动锁屏时存在导出任务的确认框。
- 全局默认边框色改为浅灰后,设备页等原先"黑色边框"的观感。
- hash 路由:浏览器后退/前进、手动改网址、新开标签直达 `#/audit`。
- 懒加载页签失败态(断网刷新)与 `vite:preloadError` 兜底页。
- Caddy:本机没有 `caddy` 可执行文件,无法 `caddy validate`。需在服务器上验证两份配置语法,并用 `curl -I /admin/assets/<hash>.js`(应带 immutable)、`curl -I /admin/`(应为 no-cache)、`curl -I /admin/assets/不存在.js`(应为 404 且无 immutable)确认。
- 100 万行以上审计日志的多工作表 Excel 能否被 Excel/WPS 正常打开;生成时主线程冻结时长(`XLSX.writeFile` 仍是同步调用)。
- Firefox/Safari 的备份降级下载(需要 C 路接入按钮后)。

## 9. 跑过的命令与结果

| 命令 | 结果 |
|---|---|
| `node --test tests/admin-desktop.test.js` | 21 / 21 通过 |
| `node --test tests/relational-online-ui.test.js tests/admin-management-ui.test.js` | 26 / 26 通过(整文件运行;期间一次失败由后台 hash 路由对延迟 `hashchange` 的处理与测试环境 `history` 缺失引起,已修复为只响应非自己写入的 hash 变化,并用 `window.history.replaceState` 清理) |
| `node --test tests/admin-desktop.test.js tests/admin-importer.test.js tests/admin-lock.test.js tests/admin-management-ui.test.js tests/admin-relational-export.test.js tests/relational-online-ui.test.js tests/deployment.test.js tests/review-regressions.test.js tests/dev-proxy.test.js tests/relational-batches.test.js server/tests/merchant-session.test.js` | 123 个,122 通过,1 跳过,0 失败 |
| `cd admin; npx vite build --outDir $env:TEMP\d-build-admin --emptyOutDir` | 成功。`npm --workspace=admin exec -- vite build --outDir …` 在 Windows 下会把 `--outDir` 当作入口解析而失败("Could not resolve entry module"),与 P 路遇到的相同,改用上面的命令 |
| `npx vite build --outDir $env:TEMP\d-build-main --emptyOutDir` | 成功;Vue 运行时与 lucide 现为 `vue-*.js`(83 KB)、`icons-*.js`(20 KB)固定分包 |
| Node 内解析 10,000 行 xlsx 计时(一次性脚本,已删除) | 650 KB / 257 ms,支持 D-11 的"不修"结论 |

未运行 `npm test` 全量(并行修改)。构建产物只写入 `%TEMP%`,未碰 `admin/dist`、`dist`。

## 10. 注意事项

- `App.vue`、`importer.js`、`UsersView.vue`、`DevicesView.vue`、`LoginView.vue`、`AuditLogView.vue`、`exporter.js`、`security.js`、`main.js` 为整文件改写,行尾由 CRLF 变为 LF(`App.vue`、`importer.js` 原为 CRLF)。Git 会显示整文件差异,内容差异以本文为准。
- 服务端未改动,`server/tests` 只跑了 `merchant-session.test.js`(涉及 `getAllActivity` 限流重试,通过)。
