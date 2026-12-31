# 桌面端约定（供 B / C / D 路参考）

维护者：P 路（外壳与全局）。样式文件：`src/desktop-common.css`（收银端与 admin 后台共用）、`src/desktop-workspace.css`（仅收银端外壳）。

## 1. 断点

- **宽度 ≥ 1024px = 桌面布局，< 1024px = 手机布局（保持原样）。** 以视口宽度为准，不看设备类型。
- CSS 里统一写：`@media (min-width: 1024px)`（桌面）和 `@media (max-width: 1023.98px)`（手机/平板）。
- JS 里用 `useDesktop()`（`src/composables/useDesktop.js`），返回响应式 `isDesktop`；没有 `matchMedia`（测试环境）时按手机处理。
- 768–1023px（竖屏平板）仍沿用手机布局，内容区最大 672px（`mobile-workspace.css`）。
- 鼠标 / 键盘相关样式（光标、hover、文字可选）用 `@media (hover: hover) and (pointer: fine)`，与宽度无关。

## 2. 外壳（P 路已做，B / C 路不需要处理）

| 区域 | 手机 | 桌面（≥1024px） |
|---|---|---|
| 导航 | 底部固定 3 个 Tab（`nav.app-nav`） | 左侧固定侧边栏，宽 232px（1024–1279px 为 200px），同一个 `nav`，样式切换 |
| 头部 | 两行：品牌 + 按钮，搜索 | 一行：品牌 \| 搜索（300–680px）\| 提醒 + 新增会员 |
| 内容区 | 全宽，平板 672px | 最大 1200px，居中，左右内边距 32px |
| 设置页 | 分类列表 → 点进二级页（下钻） | 左侧分类（280px）+ 右侧详情，进入设置默认选中第一项 |
| 弹窗 / 抽屉 | 贴底抽屉 | 居中对话框，宽 560px |

CSS 变量（`:root`）：`--desktop-sidebar-w`（232px）、`--desktop-content-max`（1200px）、`--desktop-dialog-w`（560px）、`--desktop-dialog-w-wide`（760px）。

## 3. 可直接使用的类名

| 类名 | 作用 |
|---|---|
| `.desktop-only` | 仅 ≥1024px 显示（<1024px 为 `display:none !important`），不改变元素在桌面的 display |
| `.mobile-only` | 仅 <1024px 显示（≥1024px 为 `display:none !important`） |
| `.desktop-grid-2` / `.desktop-grid-3` | ≥1024px 变为 2 / 3 列等宽网格（手机不生效，保持原有布局） |
| `.desktop-split` | ≥1024px 左列表（280–340px）+ 右详情 两栏，`align-items:start` |
| `.dialog-sheet` | 桌面端居中对话框外观（宽 560px、圆角 16px、阴影）。新组件想自己控制容器时使用 |
| `.dialog-wide` | 加在 `.app-modal-surface` 上，桌面对话框宽度 760px |
| `.dialog-sheet-keep` | 加在 `.app-modal-backdrop` 上，桌面也保持贴底抽屉（一般不需要） |
| `.skip-link` | 键盘用户“跳到主要内容”，已在两个根组件里放好 |
| `.auth-panel` | 登录 / 锁屏 / 授权面板，桌面限宽 460px 并居中 |

## 4. 弹窗 / 抽屉（B / C 路最常用）

沿用现有写法即可，**不需要改组件**：

```html
<div class="app-modal-backdrop fixed inset-0 bg-black/60 z-50 flex flex-col justify-end animate-fade-in">
  <div class="app-modal-surface bg-white rounded-t-[28px] max-w-lg mx-auto w-full animate-slide-up" role="dialog" aria-modal="true">…</div>
</div>
```

- 桌面上 `.app-modal-backdrop` 自动居中（`justify-content/align-items:center`，四周留 24px），`.app-modal-surface` 自动变成宽 560px、圆角 16px 的对话框，去掉顶部拖拽条，`animate-slide-up` 改为淡入缩放。
- 规则作用于 `.app-modal-backdrop` 的**任意后代** `.app-modal-surface`（不要求是直接子节点）。`.feedback-dialog`（成功/失败提示、确认框）不受影响，保持窄卡片。
- 弹窗内容请自己处理高度：根容器用 `flex flex-col` + 内部滚动区 `overflow-y-auto min-h-0`，最大高度已限制为 `min(90dvh, 860px)`。
- 必须保留 `.app-modal-backdrop` 类名：`useModalLayers` 靠它做焦点陷阱、`inert` 背景和 Esc。
- 遮罩不再使用 `backdrop-filter` 模糊（性能），`backdrop-blur-*` 类对 `.app-modal-backdrop` 无效，请不要依赖。
- admin 后台同样加载 `desktop-common.css`（由 `admin/src/style.css` 导入），后台里共享弹窗效果与收银端一致。

## 5. 确认框 / 提示（替代 `confirm()`）

- 确认：`useConfirm()`（`src/composables/useConfirm.js`）+ `<ConfirmModal :modal="confirmation" @cancel="finish(false)" @accept="finish(true)" />`。`ask({ type: 'danger', title, message, confirmText })` 返回 Promise<boolean>。按钮文案写动词（“退出所有设备”“取消批次”），不要“确定”。`NativeCashier` / `OnlineCashier` 各自挂载了一个 `ConfirmModal`（用于退出所有设备、发现新版本），没有向子组件提供注入。B / C 路的组件需要确认时，在自己模板里渲染一个 `ConfirmModal` 并调用 `useConfirm()` 即可。
- 短提示（复制成功等）：`useToast()` + `<AppToast :text="toast" />`，3.2 秒自动消失。**错误和需要处理的信息继续用 `role="alert"` 的页内面板。**

## 6. 键盘与指针

- `:focus-visible` 焦点环全局统一（3px `#167c68`，偏移 2px）。**不要**再用 `outline: none` 去掉，除非父级有等价的 `:focus-within` 样式。
- 桌面鼠标环境下按钮有 `cursor: pointer`、禁用态 `not-allowed`；文字可选可复制。`button`、`summary`、导航、`.keypad-key` 不可选。**需要强制可复制的文本加 `.selectable`**（手机上同样有效）。
- Esc：弹窗最上层关闭 → 筛选菜单 → 提醒中心 → 工作台返回上一级（与原生返回键同一套 `closeTop()`）。
- 快捷键：`/` 聚焦头部搜索框（无弹窗、不在输入框时）。
- Tab 顺序按 DOM：头部 → 内容 → 侧栏。已提供 `.skip-link` 直达内容。
- 新增的图标按钮请带 `aria-label` 与 `title`；可见文字与 `aria-label` 必须一致或以可见文字开头（WCAG 2.5.3）。

## 7. 自测清单

1. 窗口拉到 1440px：侧栏在左、内容 ≤1200px、弹窗居中；缩到 1000px：回到手机布局（底部导航、抽屉）。
2. 不要在组件里写 `max-w-2xl` / `max-w-4xl` 来限制宽度（会让桌面内容区变窄）。要限制可读宽度请用 `max-w-[72ch]`，并用 `lg:` 前缀放宽。
3. 新增 `@media` 时优先复用 1024px，不要再引入新的宽度断点。
4. 新增 CSS 只用 `str_replace` 往 `relational-workspace.css` 末尾追加，不要整文件改写。
