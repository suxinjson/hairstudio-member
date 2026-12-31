# A 区审查报告：应用外壳、全局样式、导航、通用组件

- 审查范围：`src/NativeCashier.vue`、`src/OnlineCashier.vue`、`src/main.js`、`index.html`、`src/style.css`、`src/mobile-workspace.css`、`src/relational-workspace.css`、`src/components/{AppHeader,RelationalWorkbench,ConfirmModal,Keypad,NoticeCenter,NoticeTicker,FinancialConfirmation,FinancialPendingList,LoginForm,PasswordField,OfflineActivation}.vue`、`DevicePerformance.js`、`src/composables/*`、`src/utils/performance.js`。为核对证据另读了 `MainActivity.java`、`styles.xml`、`vite.config.js`、`RelationalSale.vue`（仅 Keypad 用法）和 `dist/assets/*` 构建产物。
- 方法：静态阅读，逐文件按行号取证。未修改任何源码。没有真机或浏览器实测，凡依赖渲染结果的结论标注「待验证」。
- 工具版本事实：Tailwind 4.3.3（`node_modules/tailwindcss/package.json`），Capacitor 7，`minSdkVersion = 24`（`android/variables.gradle:2`）。
- CSS 加载顺序（`src/main.js:3-5`）：`style.css` → `relational-workspace.css` → `mobile-workspace.css`。同特异性规则后者胜出。三份 CSS 均不在 `@layer` 内，因此压过 Tailwind 的 `@layer utilities`。

---

## 0. 汇总

共 **35 条**发现：严重 2、高 4、中 16、低 13。

| 严重度 | 数量 | 编号 |
|---|---|---|
| 严重 | 2 | A-01, A-02 |
| 高 | 4 | A-03, A-04, A-08, A-17 |
| 中 | 16 | A-05, A-06, A-07, A-09, A-10, A-11, A-18, A-20, A-23, A-24, A-25, A-26, A-27, A-32, A-33, A-34 |
| 低 | 13 | A-12, A-13, A-14, A-15, A-16, A-19, A-21, A-22, A-28, A-29, A-30, A-31, A-35 |

### 前 10 条最重要发现

| 序 | 编号 | 标题 | 位置 |
|---|---|---|---|
| 1 | A-01 | 浏览器端与手机共用 880px 单栏，没有任何桌面布局 | `style.css:50-60,1158-1160`；`mobile-workspace.css:301-304`；`RelationalWorkbench.vue:162-163` |
| 2 | A-02 | 桌面端无法用键盘录入金额，金额输入框被 CSS 隐藏 | `mobile-workspace.css:207-209,233-236`；`RelationalSale.vue:43-45`；`Keypad.vue` 全文无键盘处理 |
| 3 | A-08 | 资金核对弹窗的按钮没有任何样式，主次不分 | `FinancialConfirmation.vue:2-4,24-29`；`relational-workspace.css:159` |
| 4 | A-03 | 浏览器端文本全部不可选择、不可复制 | `OnlineCashier.vue:2`；`style.css:62-80`；`main.js:12` |
| 5 | A-04 | 浏览器版没有路由和历史记录，后退键直接离开应用 | `OnlineCashier.vue:124-130`；`RelationalWorkbench.vue:243-247` |
| 6 | A-17 | 三份全局 CSS 互相覆盖，实际生效值与「老年人友好」注释相反 | `style.css:1146-1600`；`mobile-workspace.css:46-47,195,197` |
| 7 | A-09 | 没有 toast，「再按返回键」提示永久驻留页面顶部 | `NativeCashier.vue:27,257-263` |
| 8 | A-10 | 危险操作使用原生 `confirm()`，样式和默认焦点不可控 | `NativeCashier.vue:213`；`OnlineCashier.vue:148` |
| 9 | A-23 | 禁止缩放并锁死字体缩放，低视力用户无法放大 | `index.html:5`；`MainActivity.java:26,46,103` |
| 10 | A-32 | Tailwind 4 加 `:has()`、`inert`、`dvh` 对旧 WebView 的兼容风险（待验证） | `android/variables.gradle:2`；`mobile-workspace.css:53`；`useModalLayers.js:28` |

---

## 1. 手机 vs 电脑差异（用户核心关切，单独列出）

结论：**当前没有区分。** 浏览器版 `OnlineCashier` 与原生版 `NativeCashier` 共用同一套单栏手机布局，桌面只是把手机界面居中并收窄。

| 项目 | 手机（≤640px） | 电脑宽屏（≥1024px）实际表现 | 证据 |
|---|---|---|---|
| 应用容器 | 全宽 | `#app` 固定 `max-width: 880px` 居中，两侧留灰底 | `style.css:50-60`，`1158-1160` |
| Header | 全宽，sticky | 只有 880px 宽（`.app-header` 在 `.app-shell` 内），内层 `max-w-4xl` | `AppHeader.vue:3-4` |
| 内容区 | 宽度随屏幕，`max-w-4xl` | ≥768px 反而收窄为 **672px** | `mobile-workspace.css:301-304` |
| 导航 | 底部 5 项以内 Tab | 仍是固定底部 Tab，内层 `max-w-lg`（512px）。没有侧栏或顶部导航 | `RelationalWorkbench.vue:162-163` |
| 弹窗 | 底部抽屉 | 560px 抽屉贴在视口底部，带上滑动画。ConfirmModal 与资金核对弹窗是居中弹窗 | `style.css:675-685`；`RelationalSale.vue:8` |
| 列表 | 单列卡片 | 仍是单列，无多栏、无表格视图 | `style.css:603-631` |
| 表单 | 单列 | 单列。输入框放大到 44px 最小高度，对鼠标反而偏大 | `mobile-workspace.css:51-52` |
| 数字键盘 | 屏幕键盘 | 同一块屏幕键盘，只能用鼠标点。没有物理键盘支持 | `Keypad.vue`，`mobile-workspace.css:207-209` |
| 断点 | 14 种 `max-width`（280–520）加少量 `min-width` | CSS 中没有 ≥1024px 的媒体查询，构建产物 `dist` 中 0 条。Tailwind 响应式前缀仅用了 `sm:`（24 处）和 `md:`（4 处），`lg:`/`xl:` 为 0 | `Select-String` 对 `src/**/*.vue` 统计；`dist/assets/index-DBwPc6z1.css` |
| 文本选择 | 禁用（合理） | 同样禁用，无法复制 | A-03 |
| 光标/悬停 | 不适用 | 按钮多数保持箭头光标；`hover:` 类 68 处，导航与列表行无悬停态 | A-05 |
| 快捷键/右键 | 不适用 | 无快捷键、无右键菜单、无 `title` 提示 | A-05 |
| 后退/刷新 | Android 返回键由原生处理 | 浏览器后退直接离开；刷新回到会员页 | A-04 |

`relational-workspace.css:363-427` 里其实写过一版桌面导航（`.book-nav-bar` 在 ≥640px 变成静态横向导航），但该类名没有任何模板引用，属于死代码。设计意图存在，没有落地。

---

## 2. 发现清单

### 2.1 手机 vs 电脑

#### 【编号 A-01】【严重】【手机vs电脑】浏览器端与手机共用 880px 单栏，没有任何桌面布局
- 位置：`src/style.css:50-60`、`style.css:1158-1160`；`src/mobile-workspace.css:301-304`；`src/components/AppHeader.vue:4`；`src/components/RelationalWorkbench.vue:162-163`；`dist/assets/index-DBwPc6z1.css`
- 现象与证据：
  ```css
  #app { max-width: 880px; ... margin: 0 auto; }            /* style.css:50-55 */
  @media (min-width: 768px) { .app-shell .cashier-content { max-width: 672px; } }  /* mobile-workspace.css:301-304 */
  ```
  Header 内层 `max-w-4xl`（896px）、内容区 672px、底部导航内层 `max-w-lg`（512px）。三者宽度各不相同，在 1920px 屏幕上居中堆成一条窄带。构建产物里 ≥1024px 的媒体查询为 0。内容区宽度在 767→768px 处从约 832px 跳到 672px，是倒退。
- 对用户的影响：电脑端收银只能看到一块手机界面，两侧各约 500px 空白。无法并排查看会员列表与详情，无法用表格浏览流水，鼠标与键盘的操作效率低于手机。
- 建议方向：为 ≥1024px 设计独立壳层（侧栏或顶栏导航、左列表右详情、表格化流水），并让 Online 与 Native 按能力而非按平台共享组件。

#### 【编号 A-02】【严重】【手机vs电脑】桌面端无法用键盘录入金额，金额输入框被 CSS 隐藏
- 位置：`src/mobile-workspace.css:207-209`、`233-236`；`src/components/RelationalSale.vue:43-45`、`111-120`（引用）；`src/components/Keypad.vue` 全文
- 现象与证据：
  ```css
  .consume-amount-input { display: none; ... }   /* mobile-workspace.css:207 */
  .consume-review { display: none; ... }          /* :208 */
  @media (max-height: 480px) { .app-shell .consume-amount-input { display: block; } ... }  /* :232-236 */
  ```
  真正的 `<input inputmode="decimal">`（`RelationalSale.vue:45`）只在视口高度 ≤480px 时显示。电脑浏览器窗口通常高于 480px，因此输入框不可见也无法 Tab 聚焦。`Keypad.vue` 没有 `keydown` 处理，物理数字键、退格、Enter 全部无效。金额展示是一个点击后只执行 `textEditing = false` 的按钮（`RelationalSale.vue:44`）。
- 对用户的影响：电脑端扣款必须逐个点屏幕键盘。屏幕阅读器和纯键盘用户无法录入金额。
- 建议方向：在非触控或宽屏环境下显示真实输入框，并给 Keypad 加物理键盘映射（数字、`.`、Backspace、Enter、Esc）。

#### 【编号 A-03】【高】【手机vs电脑】浏览器端文本全部不可选择、不可复制
- 位置：`src/OnlineCashier.vue:2`；`src/style.css:62-67`、`76-80`；`src/main.js:12`
- 现象与证据：
  ```js
  document.body.classList.remove('select-none');            // main.js:12，只移除 body 上的类
  ```
  但 `OnlineCashier.vue:2` 根节点仍带 `select-none`，且 `style.css:62-67` 对 `.app-shell` 设 `user-select: none`，`style.css:76-80` 对 `.app-shell` 下所有非输入元素再设一遍。只有 `.selectable`（全 `src` 仅 7 处）和 `<input>`、`<textarea>` 例外。
- 对用户的影响：电脑端无法选中、复制会员姓名、手机号、金额、流水号，拖选和 Ctrl+A 也选不到内容。`main.js` 的意图被根节点类抵消。
- 建议方向：浏览器端去掉壳层的 `user-select: none`，仅对按钮与手势区域禁用。

#### 【编号 A-04】【高】【手机vs电脑】浏览器版没有路由和历史记录，后退键直接离开应用
- 位置：`src/OnlineCashier.vue:124-130`；`src/components/RelationalWorkbench.vue:243-247`、`407-428`；对 `src` 全局搜索 `pushState|popstate|hashchange|vue-router|document.title` 无结果
- 现象与证据：页面切换全由 `active`、`ledgerView`、`settingsSubTab` 三个 `ref` 控制（`RelationalWorkbench.vue:243-247`）。`NativeCashier.vue:270` 注册了 Capacitor `backButton`，`OnlineCashier.vue` 没有任何对应处理。标题永远是「会员管家」（`index.html:11`）。
- 对用户的影响：电脑用户在会员详情或设置子页按浏览器「后退」，会直接退出收银页；刷新后回到会员首页；无法收藏或分享某个页面；多标签页难以区分。
- 建议方向：浏览器版引入基于 `history` 或 hash 的路由，让 `goHome()` 与后退共用同一套栈，并随页面更新 `document.title`。

#### 【编号 A-05】【中】【手机vs电脑】桌面指针和键盘交互缺失：箭头光标、无悬停态、无快捷键、Esc 行为两端不一致
- 位置：`src/components/RelationalWorkbench.vue:164-203`；`src/style.css:280-282`；`src/NativeCashier.vue:254-256`；`src/OnlineCashier.vue:104-107`；`dist/assets/index-DBwPc6z1.css`
- 现象与证据：
  - 构建产物的 Tailwind preflight 对 `button` 没有 `cursor:pointer`（只有 `font:inherit;...;background-color:#0000;border-radius:0`）。`dist` 里 `cursor:pointer` 共 15 处，全在具体类里（`.book-panel button`、`.keypad-key` 等）。导航按钮、Header 按钮、ConfirmModal 按钮因此显示箭头光标（待验证：浏览器实测）。
  - 导航项只有 `:active` 背景（`style.css:280-282`），没有 `:hover`。
  - 全局快捷键为零。`NativeCashier` 在 `window` 上监听 Esc 调用 `closeTop()`，无弹窗时也会触发 `goHome()`；`OnlineCashier` 只在有弹窗时响应 Esc（`useModalLayers.js:67`）。
  - 没有右键菜单、没有 `title` 提示（仅 `AppHeader.vue:10` 的品牌名有）。
- 对用户的影响：鼠标用户得不到可点击提示，键盘用户没有高效路径；同一个 Esc 在原生与浏览器里行为不同。
- 建议方向：补全 `cursor:pointer` 与 `:hover`，定义一组桌面快捷键，并统一 Online 与 Native 的 Esc 语义。

#### 【编号 A-06】【中】【手机vs电脑】弹窗在桌面上仍是贴底抽屉，全屏模糊遮罩开销大
- 位置：`src/style.css:675-685`、`378-384`；`src/components/RelationalSale.vue:2,8`
- 现象与证据：`RelationalSale.vue:2` 容器是 `flex-col justify-end`，抽屉宽 `min(100%, 560px)`、`border-radius: 22px 22px 0 0`，带 `animate-slide-up`。1080p 屏幕上抽屉只占约 29% 宽度并贴在窗口底边。遮罩 `backdrop-filter: blur(7px) saturate(80%)`（`style.css:381`）覆盖整屏。
- 对用户的影响：桌面上弹窗位置远离鼠标，每次打开都从底部滑入，信息密度低。
- 建议方向：宽屏下改为居中对话框或右侧面板，并去掉遮罩模糊。

#### 【编号 A-07】【中】【手机vs电脑】断点体系只向下收缩且碎片化，横屏矮屏时导航与头部占去大半高度
- 位置：`src/style.css:462,522,544,560,568,583,741,745,809,817,904,1013,1130,1464,1489,1537,1580`；`src/mobile-workspace.css:232,241,248,257,262,286,294,301`；`src/components/AppHeader.vue:3`；`RelationalWorkbench.vue:162`
- 现象与证据：宽度断点有 280、300、320、340、350、360、380、420、480、520、560、640、700、768 共 14 种，除 640/700/768 外全是 `max-width`。高度断点 480、500、600、620、640。`mobile-workspace.css:262-267` 只处理 `min-width:640px` 且 `max-height:480px` 的横屏，把头部改成两列。底部导航固定 64px（`--app-nav-height`，`mobile-workspace.css:11`、`194`），没有任何矮屏收缩。
- 对用户的影响：横屏手机（高约 360px）上，sticky Header（约 120px，估算）加固定导航 64px，留给列表约一半屏幕。规则互相交叠，改一处容易破坏另一处。
- 建议方向：收敛为少量语义断点（手机、平板、桌面、矮屏），导航在矮屏收为图标或侧栏。

### 2.2 操作友好性

#### 【编号 A-08】【高】【操作友好性 / 美观性】资金核对弹窗的按钮没有任何样式，主次不分
- 位置：`src/components/FinancialConfirmation.vue:2-4`、`24-29`、`66-72`；`src/relational-workspace.css:159`
- 现象与证据：
  ```vue
  <Teleport to="#app"> ... <section class="financial-dialog book-stack" ...>
    <div class="book-actions"> <button ...>取消本次</button> <button class="book-primary">…继续扣 ¥…</button>
  ```
  按钮样式只存在于 `.book-panel button`、`.book-stack > button`（`relational-workspace.css:159`）和 `.app-shell button`。这里的按钮是 `.book-stack` 的孙级、没有 `.book-panel` 祖先，并且 Teleport 到 `#app` 后位于 `.app-shell` 之外。组件自带 `<style scoped>` 只定义了遮罩、对话框、列表，没有按钮规则。结果：按钮只剩 Tailwind preflight 的透明背景、无边框，`book-primary` 也不生效，「取消本次」「继续扣款」「稍后到铃铛处理」看起来是三段普通文字。`min-height: 44px` 的兜底（`mobile-workspace.css:51`）也不适用（待验证：以截图确认渲染）。
- 对用户的影响：这是全应用最关键的资金确认步骤，主操作与取消、稍后看起来一样，既不易发现可点击，也容易误触。
- 建议方向：让该弹窗的按钮落在统一的按钮样式作用域内，并明确区分主、次、危险三类。

#### 【编号 A-09】【中】【操作友好性】没有 toast，「再按返回键」提示永久驻留页面顶部
- 位置：`src/NativeCashier.vue:27`、`183`、`208`、`214`、`239`、`257-263`；`src/style.css:115-121`
- 现象与证据：
  ```js
  else message.value = backCount === 1 ? '再按两次返回键退出应用' : '再按一次返回键退出应用';  // :262
  ```
  `message` 在页面顶部渲染为 `book-alert` 面板（`:27`，`role="alert"`），全文件只有 `account()` 里会清空（`:208`）。没有任何定时清除。`.app-toast` 的 CSS 存在（`style.css:115`）但没有组件使用。「设备标识已复制」（`:214`）、「本机未能保存提醒状态」（`:183`）也走同一条通道。退出需要连按三次返回键（`:261`），不是常见的两次。
- 对用户的影响：提示不消失，还会把内容顶下去；用户在页面中部点复制后，在页首的提示可能不在视野内；三次返回才退出，与习惯不符。
- 建议方向：引入带自动消失的 toast 组件，返回键退出改为标准的「两次」。

#### 【编号 A-10】【中】【操作友好性】危险操作使用原生 `confirm()`，样式、文案和默认焦点不可控
- 位置：`src/NativeCashier.vue:213`；`src/OnlineCashier.vue:148`；`src/components/ConfirmModal.vue`；`src/NativeCashier.vue:164`
- 现象与证据：
  ```js
  confirm('确定要退出所有设备吗？所有手机和电脑上的该账号都需要重新登录。')   // NativeCashier.vue:213
  ```
  `ConfirmModal` 写得好（默认焦点在取消、`alertdialog`），但全局只有「发现新版本」一处使用（`NativeCashier.vue:164`）。`OnlineCashier` 里没有挂载它。浏览器原生 `confirm()` 按钮文案固定为「确定／取消」，没有动词，也不能默认聚焦取消。同一类问题在其他区域另有 6 处：`RelationalMembers.vue:687`、`RelationalPending.vue:59`、`RelationalBackup.vue:71`、`RelationalBatches.vue:89,113`、`RelationalConfiguration.vue:311`。
- 对用户的影响：退出所有设备、恢复备份、取消批次这类操作的确认界面与应用风格不一致，也不适配大字号用户。
- 建议方向：把 `ConfirmModal` 做成共享的 `useConfirm()`，替换所有 `confirm()`，按钮文案写成动词。

#### 【编号 A-11】【中】【操作友好性】键盘弹起后，固定头部与导航占去可视高度（待验证）
- 位置：`src/components/AppHeader.vue:3`；`src/components/RelationalWorkbench.vue:162`；`android/app/src/main/java/com/hairstudio/memberapp/MainActivity.java:73,84`
- 现象与证据：原生层用 `SOFT_INPUT_ADJUST_RESIZE`（`:84`）并把 `max(bars.bottom, keyboard.bottom)` 设为内容底部内边距（`:73`），WebView 随输入法缩小，这点处理得对。但前端 Header 是 `sticky top-0`（含搜索行，约 120px，估算），导航是 `fixed bottom-0`（64px），没有「输入法打开时隐藏导航」的逻辑。以 640px 高的手机、约 260px 的键盘估算，列表可视区只剩约 190px。
- 对用户的影响：在搜索框或备注输入时，只能看到一两行结果。
- 建议方向：监听 `visualViewport` 高度，在输入法弹出时隐藏底部导航并收起 Header 次要行。

#### 【编号 A-12】【低】【操作友好性】Keypad 细节：无值播报、小数点无标签、前导零、禁用无原因
- 位置：`src/components/Keypad.vue:60-68`、`71-77`、`89-95`、`143-163`
- 现象与证据：
  - `.` 键没有 `aria-label`，读屏会读作「点」或「句号」。
  - `append()` 只在 `val === '0'` 时替换，因此先按 `00`（`:89-95`）得到 `'00'`，再按 `5` 得到 `'005'`，显示为 `¥005`。`isValidMoney('005')` 通过，所以仅是显示怪异。
  - 确认键禁用时只是 `bg-slate-400 opacity-50`（`:65`），没有说明为什么不可点。
  - 键盘没有 `aria-live` 区域播报当前金额。
- 对用户的影响：读屏用户不知道已输入多少；视力正常用户偶尔看到前导零。
- 建议方向：补标签与 `aria-live`，规范化前导零，并在禁用时给出原因文字。

#### 【编号 A-13】【低】【操作友好性】登录表单缺少忙碌反馈和输入法细节，且存在一份未使用的重复表单
- 位置：`src/NativeCashier.vue:32-38`；`src/OnlineCashier.vue:30-39`；`src/components/LoginForm.vue`（全文）
- 现象与证据：登录按钮在请求期间只是 `:disabled`，文字仍是「登录」（`NativeCashier.vue:37`、`OnlineCashier.vue:36`）。`LoginForm.vue:49` 才有「登录中…」，但这个组件没有被任何文件引用。账号输入框没有 `spellcheck="false"`、`autocorrect="off"`（只有 `autocapitalize`）。失败消息显示在页面顶部，焦点不移动。
- 对用户的影响：弱网下用户不知道是否在登录，容易重复点击。
- 建议方向：合并为一份登录组件，加上忙碌文案，失败时把焦点移到错误提示。

#### 【编号 A-14】【低】【操作友好性】加载与错误态只有纯文本，没有骨架或重试入口
- 位置：`src/NativeCashier.vue:28-30`；`src/components/RelationalWorkbench.vue:9-12`；`src/main.js:18-23`；`src/mobile-workspace.css:29-38`；`index.html:18-19,26-28`
- 现象与证据：「正在读取设备授权…」「正在打开账本…」只是一行文字；`.skeleton`（`mobile-workspace.css:29`）没有被引用。`main.js` 的失败兜底直接 `root.textContent = '应用加载失败，请刷新页面重试。'`，没有按钮，也没有样式。启动 spinner 没有 `role="status"` 或可访问名称。
- 对用户的影响：慢设备上看起来像卡死；加载失败时原生 App 里没有刷新入口。
- 建议方向：加统一的加载占位和带「重试」按钮的错误页。

#### 【编号 A-15】【低】【操作友好性】主要动作集中在屏幕上端，不在拇指可达区
- 位置：`src/components/AppHeader.vue:35-46`、`54-91`
- 现象与证据：「登记会员」按钮在 Header 右上角（`:35-46`），搜索框在顶部（`:54-91`）。底部只有三个 Tab（`RelationalWorkbench.vue:162-205`）。
- 对用户的影响：单手握持大屏手机时，最常用的两个入口需要换手或手指大幅伸展。
- 建议方向：把「登记会员」放到列表底部悬浮位或导航栏上方，搜索保持顶部。

#### 【编号 A-16】【低】【操作友好性】写操作期间导航被禁用，返回键被静默吞掉
- 位置：`src/components/RelationalWorkbench.vue:168,182,195,408`
- 现象与证据：三个导航按钮都有 `:disabled="workspace.state.busy"`；`goHome()` 在 `busy` 时直接 `return true`（`:408`），`NativeCashier.closeTop()` 因此认为已处理。`busy` 只在写入与重建时为真（`relational-native-workspace.js:175,341`），时间通常较短。
- 对用户的影响：写入期间点导航或按返回键毫无反应，且没有任何提示。
- 建议方向：忙碌时显示进度提示，而不是静默忽略。

### 2.3 美观性

#### 【编号 A-17】【高】【美观性】三份全局 CSS 互相覆盖，实际生效值与「老年人友好」注释相反
- 位置：`src/style.css:1146-1600`；`src/mobile-workspace.css:46-47,195,197`；`src/relational-workspace.css:6-27`
- 现象与证据：
  - `style.css:1147-1149` 声明「大字体（≥16px）、大触控（≥48px）」，并在 `:1163-1166` 把导航字号设为 15px，`:1456-1461` 把 `.text-xs` 设为 15px、`.text-sm` 设为 17px。但后加载的 `mobile-workspace.css:46-47` 把 `.app-shell .text-xs` 改回 13px、`.text-sm` 改回 15px；`:195` 把导航项改回 13px；`:197` 把所有 `.font-black` 降为 700。同特异性，后者胜。构建产物里 `.app-shell .text-xs` 出现 3 次（14px、15px、13px）。
  - `.customer-avatar` 在 5 处定义（`style.css:613,1478,1586`、`relational-workspace.css:462`、`mobile-workspace.css:90`），`.app-nav .grid` 在 3 处定义。
  - 颜色变量三套并存且值冲突：`--app-ink` 在 `style.css:17` 是 `#1a2722`，在 `relational-workspace.css:10` 是 `#1e293b`；`--app-canvas` 同理；`mobile-workspace.css:4-8` 另有 `--ui-*` 一套。`--safe-top`、`--safe-bottom` 在 `style.css:14-15` 与 `mobile-workspace.css:9-10` 重复。
  - 大量 `!important`（`style.css:124,126,127,219,223,227,298,339-346` 等）。
- 对用户的影响：给长辈放大的字号被悄悄改回小字（导航标签实际 13px）；改任何一处样式都要排查三个文件，容易出现「改了没效果」。
- 建议方向：只保留一套设计令牌和一份壳层样式，按顺序合并后删除被覆盖的规则。

#### 【编号 A-18】【中】【美观性 / 无障碍】多处文字对比度低于 WCAG AA（4.5:1）
- 位置：`src/style.css:991,995,1007,1385,950`；`src/style.css:290`、`src/components/AppHeader.vue:63`；`src/style.css:113`
- 现象与证据（按 sRGB 公式实算，白底或所在背景）：
  | 位置 | 颜色 | 字号 | 对比度 |
  |---|---|---|---|
  | `.notice-card-top`（`style.css:991`） | `#79867f` | 12px | 3.80:1 |
  | `.notice-read-label`（`:995`） | `#7d8982` | 12px | 3.64:1 |
  | `.notice-footnote`（`:1007`，画布底） | `#7c8981` | 12px | 3.39:1 |
  | `.cash-snapshot dt`（`:1385`） | `#7a887f` | 14px | 3.71:1 |
  | `.header-meta`（`:950`） | `#71817a` | 12px | 4.10:1 |
  | 搜索框占位符（`style.css:135` 加 `:290` 的 `opacity:.78`） | `#637771` | 16px | 约 2.93:1 |
  | `.settings-chevron`（`:113`，图形需 3:1） | `#94a3b8` | 图标 | 2.56:1 |
  旧报表与流水规则里还有 `#8a958e`（3.10）、`#829087`（3.34）、`#8c998f`（2.97）等（`style.css:1040,1060,1068,1087,1092,1117,1126`），但对应类名当前没有被模板引用（见 A-24），属潜伏问题。白字压 `#167c68` 为 5.10:1，通过；白字压 `#059669` 为 3.77:1（Keypad 确认键渐变起点，字号 18px 粗体属大字，勉强通过）。
- 对用户的影响：弱光、老花和户外强光下，提醒中心的次要文字和搜索占位符难以辨认。
- 建议方向：次要文字统一提到 ≥4.5:1（建议不浅于 `#5f6f69`），占位符不再叠加透明度。

#### 【编号 A-19】【低】【美观性】深色模式被强制关闭，但遗留了深色残余样式和不一致的主题色
- 位置：`src/mobile-workspace.css:279-283`；`src/style.css:158-162`；`index.html:9,23`；`android/app/src/main/res/values/styles.xml:5-6`
- 现象与证据：
  ```css
  @media (prefers-color-scheme: dark) { :root { color-scheme: light; } }   /* mobile-workspace.css:279-283 */
  ```
  应用是「有意只做浅色」，不存在「只覆盖一部分」的深色模式，这点无问题。遗留项：`style.css:158-162` 的 `.app-header input { background:#304147 }` 是深色头部时代的残留（被 `:134` 覆盖，实际无效）；`index.html:9` 的 `theme-color` 是 `#0f172a`，`:23` 的 `bg-slate-900` 也是深色，而实际 Header 和状态栏是白色（`MainActivity.java:86`）。
- 对用户的影响：浏览器地址栏颜色与页面不匹配；夜间用户只有强光界面。
- 建议方向：把 `theme-color` 改为白色，清理死规则；如需夜间模式，另做一套令牌。

#### 【编号 A-20】【中】【美观性】圆角、阴影、强调色、图标风格不统一
- 位置：`src/style.css:218-228,683`；`src/components/RelationalSale.vue:8`；`src/components/ConfirmModal.vue:17-18,39`；`src/components/RelationalWorkbench.vue:49,267-269`
- 现象与证据：
  - Tailwind 圆角类被 `!important` 重新映射：`.rounded-3xl`→14px、`.rounded-2xl`→11px、`.rounded-xl`→9px（`style.css:218-228`）。类名与实际值不符。`RelationalSale.vue:8` 的 `rounded-t-[28px]` 被 `.consume-sheet { border-radius: 22px 22px 0 0 }`（`style.css:683`）覆盖，28px 实际不生效。自定义卡片又用 10、12、14、15、16、18px。
  - 阴影至少 6 种（`style.css:127,214,267,391,684`，`relational-workspace.css:25-26`）。
  - 强调色：全应用主色是 `#167c68` 绿，`ConfirmModal.vue:39` 的确认按钮却是 `bg-indigo-600`。
  - 图标：导航与提醒用 lucide 线性图标，账务子 Tab 用 emoji（`RelationalWorkbench.vue:267-269` 的 📊📝📈），ConfirmModal 用 `⚠`、`❓`（`:17-18`），后者在不同厂商字体里渲染差异大。
- 对用户的影响：视觉层级不稳，同一类弹窗在不同页面颜色不同。
- 建议方向：统一为一组圆角、阴影、强调色令牌，全部图标改用同一图标库。

#### 【编号 A-21】【低】【美观性】文案术语与时间格式不统一
- 位置：`src/components/RelationalWorkbench.vue:170,175,184,189,198,203`；`src/components/AppHeader.vue:42,45`；`src/components/FinancialConfirmation.vue:28`；`src/NativeCashier.vue:77`；`src/components/OfflineActivation.vue:7`
- 现象与证据：同一个导航项有两套名字：「会员收银／会员」「财务流水／账务」「账号与设置／设置」。「登记会员」与「新增会员」并存。资金弹窗说「到铃铛处理」，页面里叫「提醒中心」（`NoticeCenter.vue:5`）。时间格式：`FinancialConfirmation.vue:41` 固定 `Asia/Shanghai`、24 小时制，`NativeCashier.vue:77` 与 `OfflineActivation.vue:7` 使用不带参数的 `toLocaleString()`。
- 对用户的影响：用户需要记两套叫法；跨时区或系统语言不同的设备上时间显示不一致。
- 建议方向：建立术语表，时间统一走一个格式化函数。

#### 【编号 A-22】【低】【美观性 / 性能】动效：常驻脉冲、`transition: all`、启动 spinner 不受 reduced-motion 控制
- 位置：`src/components/AppHeader.vue:14`；`src/style.css:918-920`；`index.html:19`；`src/mobile-workspace.css:269-276`
- 现象与证据：Header 在线点 `animate-pulse` 永远循环（`AppHeader.vue:14`）。`.btn-press` 使用 `transition: all`（`style.css:919`），全应用多处使用。启动 spinner 的 `animation: spin 1s linear infinite`（`index.html:19`）在 `<style>` 内联，不受 `mobile-workspace.css:269-276` 的 reduced-motion 规则覆盖（该规则只作用于 `.app-shell` 内部）。`Teleport` 到 `#app` 的资金弹窗也在 `.app-shell` 之外，但它自身没有动画。
- 对用户的影响：低端机上长时间运行的小动画消耗电量；对前庭敏感的用户在启动时仍会看到旋转。
- 建议方向：把 reduced-motion 规则提升到 `:root` 级，脉冲点改为静态。

#### 【编号 A-23】【中】【美观性 / 无障碍】禁止缩放并锁死字体缩放，低视力用户无法放大
- 位置：`index.html:5`；`src/main.js:10-13`；`android/app/src/main/java/com/hairstudio/memberapp/MainActivity.java:26,46,103`；`src/components/AppHeader.vue:31`
- 现象与证据：
  ```html
  <meta name="viewport" content="... maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />   <!-- index.html:5 -->
  ```
  浏览器版会被 `main.js:11` 改写为可缩放，原生版保留 `user-scalable=no`，同时 `MainActivity` 把 `fontScale` 强制为 1.0（`:26,46`）并 `setTextZoom(100)`（`:103`）。因此原生版用户无论系统字体设置多大都无法放大。原本为长辈做的大字（`style.css:1146` 起）又被 A-17 改回小字。另有 `text-[10px]` 的数字徽标（`AppHeader.vue:31`）。
- 对用户的影响：弱视用户无法通过系统设置或双指放大阅读；违反 WCAG 1.4.4。
- 建议方向：允许系统字体缩放并在布局中验证，或在应用内提供字号档位设置。

### 2.4 性能

#### 【编号 A-24】【中】【性能】大量死 CSS，全局样式体积偏大
- 位置：`src/style.css`（约 700–1143 行区段）；`src/relational-workspace.css:363-685`；`src/mobile-workspace.css:29-38`
- 现象与证据：对三份 CSS 提取类名并在 `src`、`admin/src` 的 `.vue/.js/.html` 中查找，449 个类名里约 164 个没有任何引用：`style.css` 129/268，`relational-workspace.css` 23/43，`mobile-workspace.css` 12/138。例如 `consume-preset*`、`recharge-*`、`report-*`、`ledger-item-*`、`.book-nav-bar`、`.app-sheet-surface`、`.customer-card`、`.skeleton`。这是粗略统计，需排除动态拼接（如 `notice-type-reminder`）和 Tailwind 工具类（`h-14`、`text-5xl`），待验证。`RelationalSale.vue` 确认已改用 Tailwind 类（`:8,36`），旧类遗留。构建后 `index-*.css` 为 135 KB（gzip 25 KB），`@keyframes fadeIn`、`slideUp` 各定义两次（`style.css:928,937` 与 `relational-workspace.css:577,582`）。
- 对用户的影响：每次启动解析的 CSS 偏大；死规则增加后续修改的误判风险。
- 建议方向：用覆盖率工具标出未使用规则后分批删除。

#### 【编号 A-25】【中】【性能】`backdrop-filter` 使用过多，导航栏常驻模糊
- 位置：`src/components/RelationalWorkbench.vue:37,162`；`src/style.css:373-384`；`src/components/ConfirmModal.vue:4`
- 现象与证据：
  ```vue
  <nav class="app-nav fixed bottom-0 ... bg-white/95 backdrop-blur-md ...">          <!-- Workbench.vue:162 -->
  ```
  导航背景已是 95% 不透明，模糊几乎看不出，却在每次滚动时持续合成。`ledger-tabs`（`:37`）是页面内的普通行，同样带 `backdrop-blur-md`。弹窗遮罩 `blur(7px) saturate(80%)`（`style.css:381-382`）和 `.feedback-backdrop` 的 `blur(4px)`（`:375`）都是全屏。`ConfirmModal.vue:4` 同时挂了两个类再加 `backdrop-blur-xs`。构建产物里共有 18 处 `backdrop-filter`。
- 对用户的影响：低端 Android WebView 上滚动和弹窗开关掉帧、耗电。
- 建议方向：删除导航与 Tab 上的模糊，遮罩改为纯色半透明。

#### 【编号 A-26】【中】【性能】`useModalLayers` 的 MutationObserver 监听整个 `#app` 子树（待验证）
- 位置：`src/composables/useModalLayers.js:35-65`、`90-91`
- 现象与证据：
  ```js
  observer = new window.MutationObserver(sync);
  observer.observe(root, { childList: true, subtree: true });   // :90-91
  ```
  任意节点增删（列表刷新、金额文字替换）都会执行 `sync()`。有弹窗时 `sync()` 每次都调用 `blockBackground(active)`（`:39`），先 `restoreBackground()` 再对所有祖先的兄弟重新设置 `inert`，触发大范围样式失效。没有弹窗时代价较小（一次 `querySelectorAll`）。
- 对用户的影响：弹窗里点按键盘、列表更新时可能出现额外的样式重算。
- 建议方向：只在层级真正变化时重设 `inert`，或改为由弹窗组件主动注册与注销。

#### 【编号 A-27】【中】【性能】`v-show` 让已访问页面常驻并继续响应数据变化，存在重复读取（待验证）
- 位置：`src/components/RelationalWorkbench.vue:16,35,55-56,64,67-68`；`src/components/FinancialOverview.vue:372-374,383`；`src/NativeCashier.vue:177-182`
- 现象与证据：`visitedPages`/`visitedLedger` 记录访问过的页后用 `v-if` 加 `v-show` 保留实例（`:16,55-56`）。`FinancialOverview` 在 `workspace.state.revision` 变化时执行 `loadAll()`（`FinancialOverview.vue:372-374`），即使它被隐藏。`NativeCashier.vue:177-182` 同样在每次 `revision` 变化时读取 `reportBusiness`。两处读取同一类数据。`FinancialOverview` 还有一个常驻 60s 定时器（`:383`）。
- 对用户的影响：每次记账后后台页面各自重新查询，低端机上会拖慢刚完成的操作。
- 建议方向：隐藏页面不响应 `revision`，切回时再刷新，并共用一次报表读取。

#### 【编号 A-28】【低】【性能】异步加载不一致，首屏包偏大
- 位置：`src/components/RelationalWorkbench.vue:212-219`；`src/NativeCashier.vue:124-137`；`src/main.js:17`
- 现象与证据：`main.js:17` 按平台动态加载 `NativeCashier` 或 `OnlineCashier`，这点正确。`RelationalWorkbench` 里 `RelationalReports`、`RelationalConfiguration`、`RelationalBatches`、`RelationalBackup` 是 `defineAsyncComponent`，但 `RelationalMembers`（847 行）、`RelationalLedger`、`FinancialOverview`（907 行）是同步导入。`NativeCashier.vue:129,133,135,136` 同步导入的 `NativeUpdate`、`RelationalNativeSync`、`StoreSettings`、`VoiceSettings`（809 行）只在设置子页使用。构建产物：`NativeCashier-*.js` 197 KB（gzip 60 KB），共享块 259 KB（gzip 79 KB），入口 92 KB（gzip 36 KB），为已构建的 `dist`，数字仅供参考。
- 对用户的影响：低端机首次启动需要解析约 550 KB JS。资源在本地，没有网络成本，影响主要是解析时间。
- 建议方向：把设置子页和账务概览改为异步组件。

#### 【编号 A-29】【低】【性能】定时器与轮询：未发现重复的 30s 轮询，但每轮打包三个请求且不自适应
- 位置：`src/NativeCashier.vue:218-232,275`；`src/relational-online-workspace.js:117`；`src/components/NoticeTicker.vue:26-28`；`src/components/FinancialOverview.vue:383`
- 现象与证据：全 `src` 的 `setInterval` 只有 4 处：`NativeCashier` 30s、在线工作区 60s、`FinancialOverview` 60s、`NoticeTicker` 6s。没有重复的 30s 轮询。`NativeCashier` 的 30s 定时器每轮调用 `resume()`，内含 `heartbeat()`、`workspace.sync()`、`workspace.financial.refresh()`（`:218-232`），被 `reconnecting` 合并，不会并发。`NoticeTicker` 的 6s 定时器在只有 1 条提醒时也运行（`:26`，每次仅做条件判断）。所有定时器在卸载时清除，未发现泄漏。「按电量、网络降频」的逻辑在 `DevicePerformance.js` 里，但该文件未被使用（见 A-30）。
- 对用户的影响：长时间亮屏时每 30 秒至少三次网络往返，耗电略高。
- 建议方向：把心跳、同步、资金刷新合并为一次请求，并按网络与电量调节间隔。

#### 【编号 A-30】【低】【性能 / 可维护性】五个文件无人引用，且其中包含逻辑错误
- 位置：`src/components/LoginForm.vue`；`src/composables/useTouchGestures.js`；`src/composables/usePerformanceOptimization.js`；`src/components/DevicePerformance.js`；`src/utils/performance.js`；`usePerformanceOptimization.js:35-52`；`DevicePerformance.js:111-122`
- 现象与证据：对 `src`、`admin/src`、`tests` 搜索，`LoginForm`、`useTouchGestures`、`usePerformanceOptimization`、`utils/performance` 没有任何导入；`DevicePerformance.js` 只被 `usePerformanceOptimization.js` 导入，而后者无人使用。合计约 440 行。其中的错误：
  - `usePerformanceOptimization.js:41-44` 先把 `isLowBattery` 设为 true，随即调用 `updateConfig()`，后者用 `detectDeviceCapabilities()`（`isLowBattery` 恒为 false）整体覆盖 `capabilities`，低电量状态丢失。
  - `DevicePerformance.js:111-122` 的 `getBattery().then()` 异步注册监听，若在 resolve 之前调用清理函数，`handlers` 里还没有这一项，监听器会泄漏。
- 对用户的影响：目前无运行时影响，但文档或代码里容易让人误以为应用已具备自适应降级。
- 建议方向：删除，或接入后修正上述两处。

#### 【编号 A-31】【低】【性能】全局通配选择器较多（待验证）
- 位置：`src/style.css:76-80`、`169-185`；`src/mobile-workspace.css:270`
- 现象与证据：`.app-shell :not(input):not(textarea):not(select):not([contenteditable="true"])`、`.app-shell :where(p, span, div, h1, h2, h3)`、`.app-shell *, ::before, ::after`（reduced-motion）都会匹配壳内几乎所有元素。当前页面节点量有限，实际代价小，需用 DevTools 的 Recalculate Style 数据确认。
- 对用户的影响：节点很多的长列表上会增加样式重算时间。
- 建议方向：在清理 CSS 时顺带收窄这些选择器。

#### 【编号 A-32】【中】【性能 / 兼容性】Tailwind 4、`:has()`、`inert`、`dvh` 对旧 WebView 的兼容风险（待验证）
- 位置：`android/variables.gradle:2`；`src/mobile-workspace.css:53,133,218`；`src/composables/useModalLayers.js:28,33`；`src/style.css:54,336,412`；`vite.config.js:18-20`
- 现象与证据：`minSdkVersion = 24`（Android 7）。构建产物使用 `@layer`（5 个）、`@property` 回退、`:has(`（4 处）。`useModalLayers` 依赖 `inert` 属性做背景隔离，样式里大量用 `dvh`。`vite.config.js` 的 `build` 没有设置 `target`。这些特性分别需要较新的系统 WebView：`@layer`（Chrome 99）、`:has()`（105）、`inert`（102）、`dvh`（108）。没有升级 WebView 的老设备上，可能出现样式整体失效或弹窗背景可点击。我没有核对 Capacitor 7 对 WebView 的最低版本要求。
- 对用户的影响：若门店用的是不再更新 WebView 的旧手机，界面可能错乱，且无提示。
- 建议方向：确认目标设备的 WebView 版本，必要时提高 `minSdk` 或在启动时检测并提示升级。

### 2.5 无障碍

#### 【编号 A-33】【中】【无障碍】`aria-label` 与可见文字不一致（WCAG 2.5.3 Label in Name）
- 位置：`src/components/AppHeader.vue:42,45`；`src/components/RelationalWorkbench.vue:184,189`
- 现象与证据：「登记会员」按钮的 `aria-label="新增会员"`（`AppHeader.vue:42`），可见文字是「登记会员」（`:45`）。账务 Tab 的 `aria-label="财务流水"`（`Workbench.vue:184`），可见文字是「账务」（`:189`）。会员 Tab（`:170` 与 `:175`）、设置 Tab（`:198` 与 `:203`）的可见文字被包含在标签里，没有问题。
- 对用户的影响：语音控制用户说「点击登记会员」「点击账务」会失败。
- 建议方向：让可访问名称以可见文字开头，或去掉多余的 `aria-label`。

#### 【编号 A-34】【中】【无障碍】多处 ARIA 语义不完整
- 位置：`src/components/RelationalWorkbench.vue:37-51`；`src/components/NoticeCenter.vue:9-11`；`src/components/PasswordField.vue:7-8`；`src/components/ConfirmModal.vue:7-12`
- 现象与证据：
  - 账务切换器声明了 `role="tablist"` 与 `role="tab"`（`Workbench.vue:37-41`），但没有 `role="tabpanel"`、没有方向键切换、没有 roving `tabindex`，不符合 tab 模式的预期交互。
  - `NoticeCenter.vue:9` 的 `<div aria-label="提醒状态">` 没有 `role`，`aria-label` 在无语义的 `div` 上被忽略。
  - `PasswordField.vue:7-8` 的按钮同时用会变化的 `aria-label` 和 `aria-pressed`，读屏会念成「隐藏密码，已按下」，语义重复。
  - `ConfirmModal.vue` 是 `alertdialog` 但没有 `aria-describedby` 指向消息。
- 对用户的影响：读屏用户对切换器的操作方式有误判。
- 建议方向：要么补全 tab 模式，要么改为普通按钮加 `aria-pressed`。

#### 【编号 A-35】【低】【无障碍】动态消息区域在插入时才创建，可能不被播报
- 位置：`src/components/OfflineActivation.vue:15`；`src/components/RelationalWorkbench.vue:5,10`；`src/components/FinancialPendingList.vue:32`
- 现象与证据：`<p v-if="message" :role="failed ? 'alert' : 'status'">`，live region 随内容一起被插入。`role="alert"` 插入时通常会被播报，`role="status"` 则依赖浏览器与读屏的实现，可能漏读。全 `src` 只有 3 处 `aria-live`，`role="status|alert"` 58 处。
- 对用户的影响：读屏用户可能听不到「设备标识已复制」「已取消，没有入账」之类的结果。
- 建议方向：在页面里常驻一个空的 `aria-live="polite"` 区域，消息写入其中。

---

## 3. 维度结论速览

| 维度 | 结论 | 关键编号 |
|---|---|---|
| 触控目标 | 壳内按钮、输入框、链接、`summary` 都有 44px 最小高度兜底（`mobile-workspace.css:51-57`）。已查证 `.customer-consume` 在 ≤480px 被 `style.css:1563-1568` 设为 36px，但被 `mobile-workspace.css:96` 的更高特异性规则改回 44px，实际合格 | A-08（Teleport 弹窗在兜底范围之外） |
| 安全区 | 原生层统一处理（`MainActivity.java:65-77`），前端在原生下把 `--safe-*` 清零，Web 下用 `env()`，设计合理 | A-11 |
| 返回键/Esc/焦点陷阱 | `useModalLayers` 完整（焦点陷阱、返回焦点、`inert`、滚动锁）；Native 有返回键，Online 没有 | A-04、A-05、A-09 |
| 危险操作确认 | 退出所有设备等仍用原生 `confirm()` | A-10 |
| 加载/空/错误态 | 只有文字态 | A-14 |
| 深色模式 | 有意只做浅色，不是半成品 | A-19 |
| 重渲染与 `v-show`/`v-if` | 已访问页面常驻，隐藏时仍响应 `revision` | A-27 |
| 异步加载 | 平台入口与部分页面已异步，其余不一致 | A-28 |
| 重复 30s 轮询 | **未发现** | A-29 |
| 监听器与定时器泄漏 | 壳层与 composables 均成对清理，未发现泄漏；仅死代码里有一处竞态 | A-30 |
| reduced-motion | 壳内覆盖，启动 spinner 与 Teleport 弹窗在范围外 | A-22 |

---

## 4. 做得好的地方

- **模态层管理扎实**：`useModalLayers.js` 同时处理焦点陷阱、返回焦点、`inert` 隔离背景、滚动锁和 Esc，卸载时全部还原（`:97-106`）。
- **原生输入法与系统栏处理正确**：`MainActivity.java:65-77` 用 IME 与系统栏 insets 动态设置内边距，`SOFT_INPUT_ADJUST_RESIZE`，WebView 因此不会被键盘遮挡。
- **触控兜底到位**：`.app-shell button { min-height: 44px }`、输入框、链接、`summary`、复选框标签都有 44px 兜底（`mobile-workspace.css:51-57`）。`touch-action: manipulation` 去掉点击延迟（`style.css:253-256`）。
- **ConfirmModal 默认焦点在「取消」**，使用 `alertdialog`，同时支持 Esc 和遮罩点击取消（`ConfirmModal.vue:7-9,30`、`NativeCashier.vue:245`）。
- **提醒区域考虑周到**：`NoticeCenter` 打开后聚焦标题（`:36`）；`NoticeTicker` 有暂停按钮、悬停和聚焦暂停、尊重 `prefers-reduced-motion`、页面隐藏时不轮播（`:2-10,27`）。
- **表单细节**：`PasswordField` 有显示与隐藏、`autocomplete`、`autocapitalize="none"`、`spellcheck=false`；`OfflineActivation` 对新密码使用 `new-password` 与 `minlength=12`；`AppHeader` 的搜索是 `role="search"` 且带 `aria-describedby`。
- **资源清理严谨**：`NativeCashier.vue:278-284` 卸载时清理定时器、`window` 监听、Capacitor 监听器，`listen()` 还处理了「监听器在卸载之后才注册成功」的竞态（`:264-266`）。`watch` 用 `onCleanup` 丢弃过期读取（`:177-181`）。
- **平台入口按需加载**：`main.js:17` 只动态加载当前平台需要的根组件，失败有 `role="alert"` 兜底。
- **请求时序保护**：`useRelationalPage.js` 用 `sequence` 丢弃过期响应，`useNotices` 的回执按服务器、门店、用户三级隔离存储。
- **资金核对文案严谨**：`FinancialConfirmation` 与 `FinancialPendingList` 明确区分「尚未入账」「已完成」「结果待核对」，并防重复记账。
- **布局稳定性**：`html`/`body` 用 `overflow-x: clip` 而不是 `hidden`，不破坏 `position: sticky`；主容器使用 `100dvh`；金额使用 `tabular-nums`。

---

## 5. 审查局限

- 未在真机或浏览器中渲染，A-08（按钮是否真无样式）、A-05（光标）、A-11（键盘占用）、A-26/A-27（性能代价）、A-31、A-32 均需实测确认。
- A-24 的「无引用类名」统计是字符串匹配，对动态拼接类名和 Tailwind 工具类有误报，数字仅作量级参考。
- 对比度按 sRGB 相对亮度公式手算，占位符一项叠加了 `opacity:.78`，为近似值。
- `dist/` 是已构建产物（2026-12-17 构建），体积数字可能与当前源码有出入。
- A-10 中其他区域的 `confirm()` 位置仅作交叉线索，未逐一审查。
