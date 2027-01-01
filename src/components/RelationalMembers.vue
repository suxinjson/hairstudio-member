<template>
  <section ref="root" class="customers-page space-y-3" aria-label="会员档案">
    <p class="print-only member-print-title">会员名单 · {{ currentFilterLabel }}{{ query.trim() ? ' · 搜索“' + query.trim() + '”' : '' }} · 打印于 {{ printedAt }}</p>
    <div class="member-toolbar no-print">
      <div class="member-scopes" role="group" aria-label="常用会员范围">
        <button v-for="item in quickFilters" :key="item.value" type="button"
          :aria-pressed="balance === item.value" :title="item.description"
          :class="{ 'member-scope': balance === item.value }"
          @click="balance !== item.value && setBalanceFilter(item.value)">{{ item.label }}</button>
      </div>
      <span class="member-count" aria-live="polite">{{ page.busy.value ? '查询中…' : page.total.value === null ? `本页 ${page.rows.value.length} 人` : `共 ${page.total.value} 人` }}</span>
      <div v-if="desktop" class="member-tools">
        <button v-if="exportable" type="button" class="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 font-bold hover:bg-slate-50 disabled:opacity-50" :disabled="exporting || blocked" @click="exportMembers">
          <Download :size="14" aria-hidden="true" />{{ exporting ? `正在导出… 已读取 ${exportCount} 人` : '导出当前范围（CSV）' }}
        </button>
        <button v-if="printable" type="button" class="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 font-bold hover:bg-slate-50" @click="printMembers">
          <Printer :size="14" aria-hidden="true" />打印本页
        </button>
        <details class="member-help" @keydown.esc.stop="closeHelp" @focusout="leaveHelp">
          <summary><Keyboard :size="17" aria-hidden="true" />快捷键</summary>
          <div>
            <p><kbd>/</kbd> 搜索会员</p>
            <p v-if="canEdit"><kbd>N</kbd> 新建会员</p>
            <p><kbd>↑ ↓</kbd> 选择上一位或下一位</p>
            <p><kbd>Enter</kbd> 打开会员档案</p>
          </div>
        </details>
      </div>
    </div>
    <p v-if="exportMessage" class="no-print p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700" role="status">{{ exportMessage }}</p>
    <form v-if="showSearch" class="member-search" @submit.prevent="searchLocal">
      <input ref="searchField" v-model="query" aria-label="搜索会员" maxlength="128" placeholder="姓名、电话、尾号或备注" type="search" />
      <CustomerFilter :filter="balance" v-model:open="filterOpen" @update:filter="setBalanceFilter" />
      <button type="submit" class="book-primary">查询</button>
      <button v-if="canEdit" type="button" :disabled="blocked" @click="create">登记会员</button>
    </form>
    <p v-if="balance === 'recent'" class="book-hint">最近 12 位有有效消费的会员，按消费时间排序；完整交易可在账务流水查看。</p>
    <p v-else-if="balance === 'archived'" class="book-hint">归档会员已退出在用名单，历史流水保留，可打开档案查看。归档不可恢复：无法重新启用原档案，再次登记将创建独立的新档案。</p>
    <p v-else-if="balance === 'low'" class="book-hint">可用余额 0–50 元（含零余额）</p>
    <p v-if="error && !detail && !editor" class="book-panel book-alert" role="alert">{{ error }}</p>
    <!-- 成功回执：固定在屏幕底部，几秒后自动消失，不受列表滚动位置影响 -->
    <p v-if="receipt && !detail" class="member-toast no-print fixed left-1/2 -translate-x-1/2 bottom-24 z-30 w-[calc(100%-2rem)] max-w-md p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl text-sm font-semibold shadow-lg flex items-start justify-between gap-2" role="status">
      <span class="min-w-0 break-words">{{ receipt }}</span>
      <span class="shrink-0 flex items-center gap-2">
        <button v-if="receiptHistory" type="button" class="underline font-bold" @click="$emit('history', receiptHistory.id, receiptHistory.name); receipt = ''">查看流水</button>
        <button type="button" class="underline font-bold" aria-label="关闭提示" @click="receipt = ''">知道了</button>
      </span>
    </p>
    <p v-if="voiceNotice" class="book-panel" role="status">{{ voiceNotice }}</p>
    <div v-if="page.error.value" class="book-panel book-alert" role="alert">
      <p>{{ page.error.value }}</p>
      <button type="button" :disabled="page.busy.value" @click="page.load()">重试读取会员</button>
    </div>
    <p v-if="loadingLedgers && !detail" class="book-panel" role="status">正在读取会员档案…</p>
    <!-- 读取收银规则：浮在屏幕底部，滚动到列表下方也能看到 -->
    <p v-if="saleLoading" class="no-print fixed left-1/2 -translate-x-1/2 bottom-24 z-30 px-4 py-2 rounded-full bg-slate-900 text-white text-xs font-bold shadow-lg" role="status">正在读取收银规则…</p>

    <!-- 会员列表 -->
    <div v-if="page.busy.value && !page.rows.value.length" class="customer-empty bg-white rounded-2xl p-8 border border-slate-200 text-center" role="status">
      <span class="inline-block w-6 h-6 border-2 border-slate-300 border-t-emerald-600 rounded-full animate-spin" aria-hidden="true"></span>
      <p class="text-sm text-slate-500 mt-2 font-medium">正在读取会员资料…</p>
    </div>
    <div v-else-if="!page.error.value && !page.rows.value.length" class="customer-empty bg-white rounded-2xl p-8 border border-slate-200 text-center">
      <UsersRound :size="36" class="text-slate-400 mx-auto" aria-hidden="true" />
      <h3 class="text-base font-bold text-slate-800 mt-2">{{ query.trim() ? '未找到符合条件的会员' : balance === 'debt' ? '目前没有欠款会员' : balance === 'low' ? '目前没有低余额会员' : balance === 'recent' ? '暂无有效消费的会员' : balance === 'archived' ? '目前没有已归档会员' : '还没有会员档案' }}</h3>
      <p v-if="query.trim() || balance === 'all'" class="text-xs text-slate-500 mt-1">{{ query.trim() ? '试试姓名、手机号、手机尾号或备注' : '登记会员后即可扣款、充值和记录档案' }}</p>
      <div class="flex items-center justify-center gap-2 mt-3">
        <button v-if="query.trim()" class="reset-member-search" type="button" @click="resetSearch">清除搜索条件</button>
        <button v-else-if="balance !== 'all'" type="button" class="h-10 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold btn-press" @click="setBalanceFilter('all')">查看全部会员</button>
        <button v-if="canEdit" type="button" class="customer-empty-primary h-10 px-4 bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-bold shadow-sm btn-press" :disabled="blocked" aria-label="新增会员" @click="create">＋ 登记新会员</button>
      </div>
    </div>

    <!-- 电脑端：数据表格（表头排序仅对本页生效；↑↓ 在行之间移动，Enter 打开档案） -->
    <div v-else-if="desktop && page.rows.value.length" class="member-table-wrap bg-white rounded-2xl border border-slate-200 shadow-sm overflow-auto max-h-[70vh]">
      <table class="member-table w-full text-left border-collapse text-sm selectable">
        <caption class="sr-only">会员档案（本页，可点击表头排序，仅对本页生效）</caption>
        <thead>
          <tr class="text-xs text-slate-600">
            <th scope="col" class="px-3 py-2.5 font-bold" :aria-sort="ariaSort(sort, 'name')"><button type="button" class="inline-flex items-center gap-1 font-bold text-slate-700 hover:text-slate-900" aria-label="姓名，点击排序（仅本页）" @click="sortBy('name')">姓名<ArrowUpDown :size="12" aria-hidden="true" /></button></th>
            <th scope="col" class="px-3 py-2.5 font-bold">手机号</th>
            <th scope="col" class="px-3 py-2.5 font-bold">备注</th>
            <th scope="col" class="px-3 py-2.5 font-bold" :aria-sort="ariaSort(sort, 'visit')"><button type="button" class="inline-flex items-center gap-1 font-bold text-slate-700 hover:text-slate-900" aria-label="最近消费，点击排序（仅本页）" @click="sortBy('visit')">最近消费<ArrowUpDown :size="12" aria-hidden="true" /></button></th>
            <th scope="col" class="px-3 py-2.5 font-bold text-right" :aria-sort="ariaSort(sort, 'balance')"><button type="button" class="inline-flex items-center gap-1 font-bold text-slate-700 hover:text-slate-900" aria-label="余额，点击排序（仅本页）" @click="sortBy('balance')">余额<ArrowUpDown :size="12" aria-hidden="true" /></button></th>
            <th scope="col" class="px-3 py-2.5 font-bold text-right no-print">操作</th>
          </tr>
        </thead>
        <tbody @keydown="rowKeys">
          <tr v-for="member in sortedRows" :key="member.id" class="member-table-row border-t border-slate-100 hover:bg-slate-50/80" :class="{ 'member-table-row-debt': BigInt(member.balanceCents) < 0n }">
            <td class="px-3 py-2 max-w-[12rem]">
              <button type="button" data-member-open class="member-table-name inline-flex items-center gap-2 max-w-full text-left font-bold text-slate-900 hover:text-emerald-800" :aria-label="member.name" @click="select(member.id)">
                <span class="customer-avatar" aria-hidden="true">{{ avatarInitial(member.name) }}</span>
                <span class="truncate">{{ member.name }}</span>
              </button>
            </td>
            <td class="px-3 py-2 whitespace-nowrap tabular-nums text-slate-700">{{ formatPhone(member.phone) || '未留手机号' }}</td>
            <td class="px-3 py-2 text-slate-600 max-w-[16rem] truncate" :title="member.notes">{{ member.notes || '—' }}</td>
            <td class="px-3 py-2 whitespace-nowrap text-slate-600">{{ visitLabel(member) }}</td>
            <td class="px-3 py-2 text-right font-black tabular-nums whitespace-nowrap" :class="BigInt(member.balanceCents) < 0n ? 'text-rose-700' : 'text-slate-900'">{{ BigInt(member.balanceCents) < 0n ? '欠款 ' : '' }}{{ formatYuanAbs(member.balanceCents) }}</td>
            <td class="px-3 py-2 text-right whitespace-nowrap no-print">
              <template v-if="canCashier && !member.archivedAt">
                <button type="button" class="customer-recharge" :disabled="blocked" :aria-label="`为${member.name}充值`" @click="quickSale(member, 'recharge')">充值</button>
                <button type="button" class="customer-consume ml-1.5" :disabled="blocked" :aria-label="`为${member.name}扣款`" @click="quickSale(member, 'consume')">扣款</button>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 手机：会员卡片列表 -->
    <div v-else-if="page.rows.value.length" class="customer-list bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <article
        v-for="(member, index) in page.rows.value"
        :key="member.id"
        class="customer-row"
        :class="{ 'customer-row-debt': BigInt(member.balanceCents) < 0n, 'customer-row-large-balance': displayAbsoluteCents(member.balanceCents).length > 10 }"
      >
        <!-- 名称作为按钮名称；电话 / 备注 / 最近消费作为描述一并播报 -->
        <button
          type="button"
          class="customer-open cursor-pointer"
          :aria-label="member.name"
          :aria-describedby="`member-phone-${index} ${member.notes ? `member-notes-${index} ` : ''}member-visit-${index}`"
          @click="select(member.id)"
        >
          <span class="customer-avatar" aria-hidden="true">
            {{ avatarInitial(member.name) }}
          </span>
          <span class="customer-identity">
            <strong>{{ member.name }}</strong>
            <span :id="`member-phone-${index}`" class="customer-phone">{{ formatPhone(member.phone) || '未留手机号' }}</span>
            <span v-if="member.notes" :id="`member-notes-${index}`" class="customer-notes" :title="member.notes">{{ member.notes }}</span>
            <span :id="`member-visit-${index}`" class="customer-visit">{{ visitLabel(member) }}</span>
          </span>
        </button>

        <div class="customer-row-actions">
          <strong class="customer-balance" :class="{ 'balance-debt': BigInt(member.balanceCents) < 0n }">
            {{ BigInt(member.balanceCents) < 0n ? '欠款 ' : '' }}{{ formatYuanAbs(member.balanceCents) }}
          </strong>
          <div v-if="canCashier && !member.archivedAt" class="customer-quick-actions">
            <button
              type="button"
              class="customer-recharge"
              :disabled="blocked"
              :aria-label="`为${member.name}充值`"
              @click.stop="quickSale(member, 'recharge')"
            >
              充值
            </button>
            <button
              type="button"
              class="customer-consume"
              :disabled="blocked"
              :aria-label="`为${member.name}扣款`"
              @click.stop="quickSale(member, 'consume')"
            >
              扣款
            </button>
          </div>
        </div>
      </article>
    </div>

    <nav v-if="page.hasPrevious.value || page.next.value" class="customer-pagination-area member-pagination no-print" aria-label="会员分页">
      <button type="button" :disabled="!page.hasPrevious.value || page.busy.value" @click="navigateMembers('previous')">上一页</button>
      <span aria-live="polite">第 {{ page.pageNumber.value }} 页 · {{ page.rows.value.length }} 人<span v-if="page.busy.value"> · 更新中…</span></span>
      <button type="button" :disabled="!page.next.value || page.busy.value" @click="navigateMembers('next')">下一页</button>
    </nav>
    <p v-if="!page.next.value && page.rows.value.length" class="book-hint no-print">{{ balance === 'recent' ? '已显示当前最近消费名单（最多 12 人）' : '已到当前范围末页' }}</p>

    <!-- ======================================================== -->
    <!-- 会员详情卡片抽屉 (MemberDetailDrawer)                     -->
    <!-- ======================================================== -->
    <ModalTransition>
    <div v-if="detail" :class="{ 'detail-covered': sale || editor }" class="app-modal-backdrop member-detail-backdrop fixed inset-0 bg-black/60 z-40 flex flex-col justify-end animate-fade-in backdrop-blur-xs" @click.self="closeDetail">
      <div class="app-modal-surface member-detail-sheet bg-white rounded-t-[32px] max-h-[92vh] flex flex-col animate-slide-up shadow-2xl max-w-lg mx-auto w-full" role="dialog" aria-modal="true" aria-labelledby="member-detail-title">
        <SheetHandle @dismiss="closeDetail" />
        <header class="member-detail-heading">
          <span class="detail-avatar" aria-hidden="true">{{ avatarInitial(detail.name) }}</span>
          <div class="member-detail-identity">
            <h2 id="member-detail-title">{{ detail.name }} <small v-if="detail.archivedAt">已归档</small></h2>
            <span class="selectable">{{ formatPhone(detail.phone) || '未留手机号' }}</span>
          </div>
          <div class="member-detail-actions-top">
            <button
              v-if="canEdit && !detail.archivedAt"
              type="button"
              aria-label="修改档案"
              class="member-edit-btn"
              :disabled="blocked"
              @click="edit"
            >
              <PencilLine :size="16" aria-hidden="true" />
              <span>修改</span>
            </button>
            <button type="button" aria-label="收起档案" class="member-close sheet-close" @click="closeDetail">
              <X :size="20" aria-hidden="true" />
              <span class="sr-only">收起档案</span>
            </button>
          </div>
        </header>

        <p v-if="copyNotice" class="mx-4 my-2 text-sm" :class="copyFailed ? 'text-rose-700' : 'text-emerald-800'" :role="copyFailed ? 'alert' : 'status'">{{ copyNotice }}</p>
        <div class="member-detail-content flex-1 overflow-y-auto p-3.5 space-y-3">
          <p v-if="error" class="book-alert" role="alert">{{ error }}</p>
          <p v-if="receipt && receiptMemberId === detail.id" class="book-panel book-success" role="status">{{ receipt }}</p>
          <p v-if="voiceNotice && receiptMemberId === detail.id" role="status">{{ voiceNotice }}</p>
          <div class="member-balance-panel" :class="{ 'member-balance-debt': BigInt(detail.balanceCents) < 0n }">
            <div class="balance-caption">{{ BigInt(detail.balanceCents) < 0n ? '会员当前欠款' : '当前可用余额' }}</div>
            <div class="member-balance-value text-3xl sm:text-4xl font-black tracking-tight mt-1 tabular-nums"
              :class="{ 'member-balance-value-large': displayAbsoluteCents(detail.balanceCents).length > 10 }">
              {{ formatYuanAbs(detail.balanceCents) }}
            </div>
            <div v-if="BigInt(detail.balanceCents) < 0n" class="member-debt-message">
              <TriangleAlert :size="14" aria-hidden="true" />
              <span>待收回欠款 {{ formatYuanAbs(detail.balanceCents) }}（充值将自动优先结清欠款）</span>
            </div>

            <div v-if="feature('cashier')" class="balance-totals grid grid-cols-2">
              <div>
                <span>累计净充值：</span>
                <span class="font-bold tabular-nums">{{ formatYuan(detailStats.totalRecharge) }}</span>
              </div>
              <div>
                <span>累计净消费：</span>
                <span class="font-bold tabular-nums">{{ formatYuan(detailStats.totalConsume) }}</span>
              </div>
            </div>
            <p v-if="feature('cashier')" class="balance-explanation">开账后累计，充值含赠送，均已扣除冲正。</p>
          </div>

          <!-- 标签 -->
          <div v-if="detail.tags && detail.tags.length" class="flex flex-wrap gap-1.5">
            <span v-for="tag in detail.tags" :key="tag" class="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg text-xs font-semibold">
              # {{ tag }}
            </span>
          </div>

          <!-- 会员备注与服务偏好 -->
          <div v-if="detail.notes" class="member-detail-note">
            <small>{{ memberNotesLabel }}</small>
            <p>{{ detail.notes }}</p>
          </div>

          <!-- 近期消费与充值记录 (原汁原味还原历史交易) -->
          <div v-if="feature('cashier')">
            <div v-if="detailError" class="book-alert p-3 rounded-xl mb-2" role="alert">
              <p>{{ detailError }}</p>
              <button type="button" :disabled="loadingLedgers" @click="select(detail.id, { keepOpen: true })">重试读取明细</button>
            </div>
            <div class="text-xs font-black uppercase tracking-wider text-slate-500 mb-1.5 flex items-center justify-between">
              <span>近期消费与充值记录 ({{ detailLedgers.length }})</span>
              <span v-if="loadingLedgers" class="text-xs text-slate-500">读取中…</span>
            </div>

            <div v-if="!loadingLedgers && !detailError && detailLedgers.length === 0" class="text-sm text-slate-500 py-3 text-center font-bold">
              暂无历史记录
            </div>
            <div v-else class="space-y-2">
              <div 
                v-for="l in detailLedgers"
                :key="l.id"
                class="member-history-row bg-slate-50 p-3 rounded-2xl border border-slate-200 flex items-center justify-between text-xs"
                :class="{ 'member-history-row-large': displayCents(l.deltaCents).length > 10 || displayCents(l.balanceAfterCents).length > 10 }"
              >
                <div class="min-w-0 pr-2">
                  <div class="flex items-center space-x-1.5">
                    <span 
                      class="px-2 py-0.5 rounded-lg text-[11px] font-black shrink-0 whitespace-nowrap"
                      :class="getBadgeClass(l.type)"
                    >
                      {{ getTypeText(l.type) }}
                    </span>
                    <span v-if="l.reversed" class="text-slate-500 shrink-0">已冲正</span>
                    <span class="font-bold text-slate-800 text-sm min-w-0 break-all line-clamp-2">{{ l.type === 'consume' ? consumptionLabel(l) : l.remark || (l.type === 'recharge' ? '会员充值' : '账务冲正') }}</span>
                  </div>
                  <div class="text-slate-500 mt-1 font-medium whitespace-nowrap">
                    {{ formatBusinessTime(l.occurredAt || l.created_at) }}
                  </div>
                </div>

                <div class="text-right shrink-0">
                  <div 
                    class="font-black tabular-nums text-base"
                    :class="BigInt(l.deltaCents || 0) > 0n ? 'text-emerald-700' : 'text-amber-800'"
                  >
                    {{ formatSignedYuan(l.deltaCents) }}
                  </div>
                  <div class="text-slate-500 font-medium whitespace-nowrap">
                    <span :class="{ 'text-rose-700 font-bold': BigInt(l.balanceAfterCents || 0) < 0n }">
                      {{ BigInt(l.balanceAfterCents || 0) < 0n ? '欠款' : '余额' }} {{ formatYuanAbs(l.balanceAfterCents) }}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 次要操作 -->
          <div class="flex items-center justify-between pt-1">
            <button v-if="feature('cashier')" type="button" aria-label="查看会员流水" class="text-xs font-bold text-emerald-800 hover:underline py-1" @click="$emit('history', detail.id, detail.name)">
              查看此会员历史明细 →
            </button>
            <button v-if="owner && canEdit && !detail.archivedAt && detail.balanceCents === '0'" type="button" aria-label="归档" class="text-xs text-rose-700 underline font-bold py-1" @click="archive">
              归档会员（保留历史，不可恢复）
            </button>
          </div>
        </div>

        <!-- 底部快捷充值与扣款 (大按钮52px，通俗明白大白话) -->
        <div v-if="canCashier && !detail.archivedAt" class="member-detail-actions border-t border-slate-200 bg-white grid grid-cols-2 gap-2.5 p-3 pb-gesture-safe shrink-0">
          <button 
            type="button"
            aria-label="充值"
            v-if="canCashier"
            :disabled="blocked"
            class="detail-recharge btn-press"
            @click="openSale('recharge')"
          >
            <Wallet class="detail-action-icon" :size="20" aria-hidden="true" />
            <span>{{ BigInt(detail.balanceCents) < 0n ? '充值 / 还款' : '充值' }}</span>
          </button>

          <button 
            type="button"
            aria-label="消费"
            v-if="canCashier"
            :disabled="blocked"
            class="detail-consume btn-press"
            @click="openSale('consume')"
          >
            <ReceiptText class="detail-action-icon" :size="20" aria-hidden="true" />
            <span>消费扣款</span>
          </button>
        </div>
      </div>
    </div>
    </ModalTransition>

    <!-- ======================================================== -->
    <!-- 交易抽屉 (RelationalSale: 扣款 / 充值 / 冲正)            -->
    <!-- ======================================================== -->
    <ModalTransition>
    <RelationalSale
      v-if="sale"
      ref="saleForm"
      :key="sale.key"
      v-bind="sale"
      :workspace="workspace"
      :member-notes-label="memberNotesLabel"
      :offline="offline"
      :can-manage-services="owner && writable && feature('settings')"
      @close="sale = null"
      @done="settled"
      @manage-services="handleManageServices"
    />
    </ModalTransition>

    <!-- ======================================================== -->
    <!-- 新增 / 编辑会员表单抽屉                                  -->
    <!-- ======================================================== -->
    <ModalTransition>
    <div v-if="editor" class="app-modal-backdrop fixed inset-0 bg-black/60 z-50 flex flex-col justify-end animate-fade-in backdrop-blur-xs" @click.self="requestCloseEditor">
      <form class="profile-sheet book-panel book-stack app-modal-surface animate-slide-up bg-white rounded-t-[28px] max-w-lg mx-auto w-full" role="dialog" aria-modal="true" aria-labelledby="member-editor-title" novalidate @submit.prevent="saveProfile" @keydown.enter="editorEnter">
        <SheetHandle :disabled="profileBusy" @dismiss="requestCloseEditor" />
        <div class="profile-header flex items-center justify-between border-b border-slate-100">
          <h3 id="member-editor-title" class="text-base font-extrabold text-slate-900 m-0">{{ editor.memberId ? '编辑会员档案' : '新增会员 · 初始余额为零' }}</h3>
          <button type="button" aria-label="关闭" :disabled="profileBusy" class="sheet-close" @click="requestCloseEditor"><X :size="20" aria-hidden="true" /></button>
        </div>
        <div class="profile-content">

        <fieldset :disabled="profileBusy" class="space-y-3 min-w-0">
          <label class="block text-xs font-bold text-slate-700">
            <span class="profile-label">姓名 <span class="text-rose-500">*</span></span>
            <input v-model.trim="editor.name" required maxlength="128" autocomplete="off" enterkeyhint="next" data-initial-focus placeholder="会员姓名" :aria-invalid="Boolean(fieldErrors.name)" :aria-describedby="fieldErrors.name ? 'editor-name-error' : undefined" class="mt-1 w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:bg-white focus:border-emerald-600 outline-none" :class="{ 'border-rose-400': fieldErrors.name }" @focus="centerOnFocus" />
          </label>
          <p v-if="fieldErrors.name" id="editor-name-error" class="m-0 text-xs font-bold text-rose-700" role="alert">{{ fieldErrors.name }}</p>
          <label class="block text-xs font-bold text-slate-700">
            <span class="profile-label">手机号码</span>
            <input v-model.trim="editor.phone" type="tel" inputmode="tel" autocomplete="off" enterkeyhint="next" maxlength="64" placeholder="手机号码（选填）" :aria-invalid="Boolean(fieldErrors.phone)" :aria-describedby="fieldErrors.phone ? 'editor-phone-error' : undefined" class="mt-1 w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:bg-white focus:border-emerald-600 outline-none" :class="{ 'border-rose-400': fieldErrors.phone }" @focus="centerOnFocus" @blur="checkPhone" />
          </label>
          <p v-if="fieldErrors.phone" id="editor-phone-error" class="m-0 text-xs font-bold text-rose-700" role="alert">{{ fieldErrors.phone }}</p>
          <label class="block text-xs font-bold text-slate-700">
            <span class="profile-label">标签（以 | 分隔）</span>
            <input v-model.trim="editor.tags" maxlength="1024" autocomplete="off" enterkeyhint="next" placeholder="例如：常剪发 | 熟客" class="mt-1 w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:bg-white focus:border-emerald-600 outline-none" @focus="centerOnFocus" />
          </label>
          <ul v-if="editorTags.length" class="flex flex-wrap gap-1.5 p-0 m-0 list-none" aria-label="标签预览">
            <li v-for="tag in editorTags" :key="tag" class="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg text-xs font-semibold"># {{ tag }}</li>
          </ul>
          <label class="block text-xs font-bold text-slate-700">
            <span class="profile-label">{{ memberNotesLabel }}</span>
            <textarea v-model.trim="editor.notes" rows="2" maxlength="1000" placeholder="发型偏好、染膏色号或特别要求" class="mt-1 w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-emerald-600 outline-none" @focus="centerOnFocus"></textarea>
          </label>
        </fieldset>

        <div v-if="duplicate" class="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-1">
          <p class="font-bold">有其他同名的在用会员。本次未留手机号，请先核对是否为同一人：</p>
          <ul class="pl-4 list-disc space-y-0.5">
            <li v-for="match in duplicate.matches.slice(0, 3)" :key="match.id">
              {{ match.name }} · {{ match.phone ? '尾号 ' + match.phone.slice(-4) : '未留手机号' }}{{ match.notes ? ' · ' + match.notes.slice(0, 60) : '' }}
            </li>
          </ul>
          <label class="flex items-center gap-2 pt-1 font-bold">
            <input v-model="duplicate.acknowledged" type="checkbox" :disabled="profileBusy" class="w-4 h-4 rounded text-emerald-600">
            <span>确认确系不同人，登记同名会员</span>
          </label>
        </div>

        </div>
        <!-- 保存失败的原因固定在按钮上方，不会被滚出视野 -->
        <p v-if="profileError" class="book-alert p-3 rounded-xl m-0" role="alert">{{ profileError }}</p>
        <p class="hidden lg:block m-0 text-xs text-slate-500">Enter 跳到下一项 · <kbd class="member-kbd">Ctrl</kbd>+<kbd class="member-kbd">Enter</kbd> 保存</p>
        <div class="profile-actions grid grid-cols-2 gap-2">
          <button type="button" :disabled="profileBusy" class="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs" @click="requestCloseEditor">取消</button>
          <button type="submit" :disabled="profileBusy || Boolean(duplicate && !duplicate.acknowledged)" class="book-primary h-11 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm disabled:opacity-50" :aria-label="duplicate ? '仍然保存' : '保存档案'">
            {{ profileBusy ? '保存中…' : duplicate ? '确认并保存' : '保存档案' }}
          </button>
        </div>
      </form>
    </div>
    </ModalTransition>

    <!-- 应用内二次确认（归档不可恢复、放弃未保存的修改） -->
    <ConfirmModal :modal="confirmation.modal.value" @accept="confirmation.accept" @cancel="confirmation.cancel" />
  </section>
</template>

<script setup>
import SheetHandle from './SheetHandle.vue';
import ModalTransition from './ModalTransition.vue';
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, shallowRef, watch } from 'vue';
import { ArrowUpDown, Download, Keyboard, Printer, ReceiptText, TriangleAlert, UsersRound, Wallet, X, PencilLine } from 'lucide-vue-next';
import { consumptionLabel, formatBusinessTime, formatSignedYuan, BUSINESS_OFFSET, displayAbsoluteCents, displayCents, formatBusinessStamp, formatYuan, formatYuanAbs } from '../relational-presentation.js';
import { useRelationalPage } from '../composables/useRelationalPage.js';
import { memberIdentitySignature } from '../member-identity.js';
import RelationalSale from './RelationalSale.vue';
import CustomerFilter from './CustomerFilter.vue';
import ConfirmModal from './ConfirmModal.vue';
import { MEMBER_FILTERS } from '../member-filters.js';
import { isEditableTarget } from './business-amount.js';
import { useBusinessConfirm } from './business-confirm.js';
import { canExportFiles, canPrint, downloadCsv, printPage, toCsv } from './business-export.js';
import { useDesktop } from '../composables/useDesktop.js';
import { ariaSort, hasFinePointer, nextSort, sortRows, useElementVisible, useStaleRefresh } from './business-view.js';

const props = defineProps({
  workspace: { type: Object, required: true },
  owner: Boolean,
  writable: Boolean,
  cashierWritable: Boolean,
  offline: Boolean,
  feature: { type: Function, required: true },
  announce: Function,
  copyText: Function,
  balanceFilter: { type: String, default: 'all' },
  searchQuery: { type: String, default: '' },
  showSearch: Boolean,
  memberNotesLabel: { type: String, default: '会员偏好与备注' }
});

const emit = defineEmits(['history', 'update:balanceFilter', 'update:searchQuery', 'manage-services']);

const root = ref(null);
const visible = useElementVisible(root);
const desktop = useDesktop();
const confirmation = useBusinessConfirm();
const balance = ref(props.balanceFilter || 'all');
const filterOpen = ref(false);
const query = ref(props.searchQuery || '');
const error = ref('');
const receipt = ref('');
const receiptMemberId = ref(null), copyNotice = ref(''), copyFailed = ref(false);
const receiptHistory = shallowRef(null);
const voiceNotice = ref('');
const detail = shallowRef(null);
const avatarInitial = name => name?.match(/^./u)?.[0] || '';
const historyLimit = 5;
const detailLedgers = shallowRef([]);
const loadingLedgers = ref(false);
const detailStats = reactive({ totalRecharge: null, totalConsume: null });
const detailError = ref('');
const sale = shallowRef(null);
const saleLoading = ref(false);
const editor = ref(null);
const profileBusy = ref(false), profileError = ref('');
const duplicate = ref(null);
const sort = ref({ key: '', direction: 'asc' });
const exporting = ref(false), exportCount = ref(0), exportMessage = ref('');
const fieldErrors = reactive({ name: '', phone: '' });
let editorSnapshot = '', configurationCache = null;
let alive = true, detailSequence = 0, announcementId = null, saleSequence = 0, copyTimer, searchTimer, receiptTimer, exportToken = 0;
const EXPORT_LIMIT = 5000;
const exportable = computed(() => canExportFiles() && props.owner);
const printable = canPrint();
const printedAt = computed(() => formatBusinessStamp(new Date(Date.now()).toISOString()));
const fieldsOf = value => value ? [value.name, value.phone, value.notes, value.tags] : null;
watch(() => editor.value ? [editor.value.memberId, editor.value.name, editor.value.phone, editor.value.notes, editor.value.tags] : null, () => {
  duplicate.value = null;
  profileError.value = '';
}, { flush: 'sync' });
watch(() => editor.value?.name, () => { fieldErrors.name = ''; });
watch(() => editor.value?.phone, () => { fieldErrors.phone = ''; });
const saleForm = ref(null);

const canEdit = computed(() => Boolean(props.writable && props.feature('members')));
const canCashier = computed(() => Boolean(props.cashierWritable && props.feature('cashier')));
const blocked = computed(() => Boolean(!props.workspace.state.book || props.workspace.state.busy || props.workspace.state.pending || props.workspace.state.pendingError || saleLoading.value));

const searchField = ref(null);
const quickFilters = computed(() => MEMBER_FILTERS.filter(item => item.value !== (balance.value === 'archived' ? 'recent' : 'archived')));
function closeHelp(event) {
  event.currentTarget.open = false;
  event.currentTarget.querySelector('summary')?.focus();
}
function leaveHelp(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
}
function resetSearch() {
  clearTimeout(searchTimer);
  query.value = '';
  searchLocal();
  (searchField.value || document.querySelector('.header-search-input'))?.focus();
}
const currentFilterLabel = computed(() => {
  return MEMBER_FILTERS.find(o => o.value === balance.value)?.label || '全部会员';
});
const editorTags = computed(() => editor.value ? editor.value.tags.split('|').map(tag => tag.trim()).filter(Boolean) : []);
const editorDirty = computed(() => Boolean(editor.value && JSON.stringify(fieldsOf(editor.value)) !== editorSnapshot));

let criteria = { search: query.value, balance: balance.value };
const page = useRelationalPage(cursor => props.workspace.read('listMembers', {
  ...criteria,
  cursor,
  limit: desktop.value ? 50 : 30
}), { bounded: true });

const sortValue = (member, key) => key === 'balance' ? BigInt(member.balanceCents || '0')
  : key === 'visit' ? (member.lastVisitedAt || member.lastConsumeAt || '') : member.name;
const sortedRows = computed(() => sortRows(page.rows.value, sort.value, sortValue));
function sortBy(key) { sort.value = nextSort(sort.value, key); }

async function navigateMembers(direction) {
  if (direction === 'previous') await page.loadPrevious(); else await page.loadMore();
  root.value?.scrollIntoView?.({ block: 'start' });
}
function searchLocal() { emit('update:searchQuery', query.value); criteria = { search: query.value, balance: balance.value }; void page.load(); }

watch(() => props.balanceFilter, val => {
  if (val && val !== balance.value) {
    clearTimeout(searchTimer);
    balance.value = val;
    criteria = { search: query.value, balance: balance.value };
    void page.load();
  }
});

watch(() => props.searchQuery, val => {
  if (val !== undefined && val !== query.value) {
    query.value = val;
    criteria = { search: query.value, balance: balance.value };
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { if (alive) void page.load(); }, 150);
  }
});

// 账本变化只刷新当前可见的会员页（停留在当前页）；隐藏页标记过期，显示时再刷新。
function refreshAll() {
  criteria = { search: query.value, balance: balance.value };
  void page.refresh();
  if (detail.value) void select(detail.value.id, { keepOpen: true });
}
const refresher = useStaleRefresh(visible, refreshAll);
watch(() => props.workspace.state.book, book => {
  if (book) refreshAll();
  else closeDetail();
}, { immediate: true });
// A successful submit bumps revision before the dialog emits done. Refresh
// the covered page once on close, including after a pending/rejected command.
let refreshAfterSale = false;
watch(() => props.workspace.state.revision, () => {
  if (!props.workspace.state.book) return;
  if (sale.value) refreshAfterSale = true;
  else refresher.notify();
});
watch(sale, value => {
  if (!value && refreshAfterSale) {
    refreshAfterSale = false;
    refresher.notify();
  }
});
watch(visible, shown => { if (shown) refresher.show(); });

function setBalanceFilter(val) {
  clearTimeout(searchTimer);
  balance.value = val;
  sort.value = { key: '', direction: 'asc' };
  emit('update:balanceFilter', val);
  criteria = { search: query.value, balance: balance.value };
  void page.load();
}

function search() {
  clearTimeout(searchTimer);
  query.value = props.searchQuery || '';
  emit('update:searchQuery', query.value);
  criteria = { search: query.value, balance: balance.value };
  void page.load();
}

const formatPhone = value => {
  if (!value) return '';
  const digits = value.replace(/\D/g, '');
  if (digits.length === 11) return digits.replace(/(\d{3})(\d{4})(\d{4})/, '$1 $2 $3');
  return value;
};

function visitLabel(member) {
  const visitedAt = member.lastVisitedAt || member.lastConsumeAt;
  const date = new Date(visitedAt || '');
  if (!Number.isFinite(date.valueOf())) return '暂无有效消费';
  const shifted = new Date(date.valueOf() + BUSINESS_OFFSET * 60000);
  const today = new Date(Date.now() + BUSINESS_OFFSET * 60000);
  const action = '消费';
  if (shifted.toISOString().slice(0, 10) === today.toISOString().slice(0, 10)) {
    return '今天 ' + String(shifted.getUTCHours()).padStart(2, '0') + ':' + String(shifted.getUTCMinutes()).padStart(2, '0') + ' ' + action;
  }
  return (shifted.getUTCFullYear() === today.getUTCFullYear() ? '' : shifted.getUTCFullYear() + '年') + (shifted.getUTCMonth() + 1) + '月' + shifted.getUTCDate() + '日' + action;
}

// 语义色：消费 = 琥珀，充值 = 绿，冲正 = 紫（红色只留给欠款）。
function getBadgeClass(type) {
  if (type === 'consume' || type === 'CONSUME') return 'bg-amber-100 text-amber-900';
  if (type === 'recharge' || type === 'RECHARGE') return 'bg-emerald-100 text-emerald-800';
  return 'bg-purple-100 text-purple-800';
}

function getTypeText(type) {
  if (type === 'consume' || type === 'CONSUME') return '消费';
  if (type === 'recharge' || type === 'RECHARGE') return '充值';
  if (type === 'reversal' || type === 'REVERSAL') return '冲正';
  return '记录';
}

async function copyField(text, label) {
  if (!text) return;
  const selected = detailSequence;
  try {
    if (props.copyText) await props.copyText(text);
    else if (globalThis.navigator?.clipboard?.writeText) await navigator.clipboard.writeText(text);
    else throw new Error('暂时无法复制，请长按可复制的文字核对。');
    if (!alive || selected !== detailSequence) return;
    copyFailed.value = false; copyNotice.value = '已复制' + label;
  } catch (cause) { if (alive && selected === detailSequence) { copyFailed.value = true; copyNotice.value = cause.message; } }
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => { copyNotice.value = ''; }, 3000);
}

function showReceipt(message, memberId = null, history = null) {
  receipt.value = message;
  receiptMemberId.value = memberId;
  receiptHistory.value = history;
  clearTimeout(receiptTimer);
  receiptTimer = setTimeout(() => { receipt.value = ''; receiptHistory.value = null; }, 9000);
}

async function select(id, { keepOpen = false } = {}) {
  const request = ++detailSequence;
  const current = () => alive && request === detailSequence;
  const refreshing = keepOpen && detail.value?.id === id;
  error.value = '';
  detailError.value = '';
  loadingLedgers.value = true;
  // 原地刷新时保留旧内容，避免详情抽屉每次账本变化都闪成空白。
  if (!refreshing) {
    detailLedgers.value = [];
    detailStats.totalRecharge = null;
    detailStats.totalConsume = null;
    detail.value = null;
  }
  try {
    // 会员资料、近期流水、累计合计同时发出；先显示资料，其余到达后补上。
    const memberRequest = props.workspace.read('getMember', id);
    const related = props.feature('cashier') ? Promise.allSettled([
      props.workspace.read('listLedger', { memberId: id, limit: historyLimit }),
      props.workspace.read('getMemberTotals', id)
    ]) : null;
    const member = await memberRequest;
    if (!current()) return;
    detail.value = member;
    if (!related) return;
    const [history, totals] = await related;
    if (!current()) return;
    if (history.status === 'fulfilled') detailLedgers.value = (history.value.items || []).slice(0, historyLimit);
    if (totals.status === 'fulfilled') {
      detailStats.totalRecharge = totals.value.netRechargeCents;
      detailStats.totalConsume = totals.value.netConsumptionCents;
    }
    detailError.value = [history, totals].filter(result => result.status === 'rejected').map(result => result.reason.message).join('；');
  } catch (err) {
    if (current()) error.value = err.message;
  } finally {
    if (current()) loadingLedgers.value = false;
  }
}

function closeDetail() {
  detailSequence++;
  saleSequence++; saleLoading.value = false;
  clearTimeout(copyTimer); copyNotice.value = '';
  detail.value = null;
  detailLedgers.value = [];
  detailStats.totalRecharge = null;
  detailStats.totalConsume = null;
  detailError.value = '';
  loadingLedgers.value = false;
}

// 收银规则在同一账本版本内短时复用，避免每次点「充值 / 扣款」都等一次读取。
async function readConfiguration() {
  const revision = props.workspace.state.revision;
  if (configurationCache && configurationCache.revision === revision && Date.now() - configurationCache.at < 60000) return configurationCache.value;
  const value = await props.workspace.read('getConfiguration');
  configurationCache = { revision, at: Date.now(), value };
  return value;
}

async function openSale(type, member = detail.value) {
  if (!canCashier.value || blocked.value || !member) return;
  error.value = '';
  if (type !== 'reverse' && member.archivedAt) {
    error.value = '会员已归档，无法发起充值或扣款。';
    return;
  }
  const request = ++saleSequence, selected = detailSequence;
  saleLoading.value = true;
  try {
    const configuration = await readConfiguration();
    if (!alive || request !== saleSequence || selected !== detailSequence) return;
    sale.value = {
      key: `${member.id}-${Date.now()}`,
      type,
      member,
      configuration,
      scope: props.workspace.getScope?.()
    };
  } catch (err) {
    if (alive && request === saleSequence) error.value = err.message;
  } finally { if (request === saleSequence) saleLoading.value = false; }
}

function quickSale(member, type) {
  void openSale(type, member);
}

function handleManageServices() {
  sale.value = null;
  closeDetail();
  configurationCache = null;
  emit('manage-services');
}

function settled(result, draft, currentMember) {
  refreshAfterSale = true;
  sale.value = null;
  configurationCache = null;
  const summary = draft.type === 'consume' ? consumptionLabel(draft) : '会员充值';
  const operation = summary.length > 44 ? Array.from(summary).slice(0, 42).join('') + '…' : summary;
  showReceipt(currentMember.name + ' · ' + operation + ' · 已确认原单 ' + result.entryId + ' · 该笔完成后余额 ' + formatYuan(result.balanceAfterCents), currentMember.id, { id: currentMember.id, name: currentMember.name });
  if (detail.value?.id === currentMember.id && BigInt(detail.value.accountVersion) <= BigInt(result.accountVersion)) {
    detail.value = { ...detail.value, balanceCents: result.balanceAfterCents, accountVersion: result.accountVersion };
  }
  voiceNotice.value = '';
  announcementId = result.entryId;
  const failed = () => { if (alive && announcementId === result.entryId) voiceNotice.value = '本次交易已入账，语音播报未成功。'; };
  if (props.announce) {
    try {
      Promise.resolve(props.announce(result, draft, currentMember)).catch(failed);
    } catch { failed(); }
  }
}

function resetEditorState() { fieldErrors.name = ''; fieldErrors.phone = ''; editorSnapshot = JSON.stringify(fieldsOf(editor.value)); }
function closeEditor() { if (!profileBusy.value) editor.value = null; }
// 有未保存的修改时先在应用内确认，避免误点背景 / Esc 丢失已填内容。
async function requestCloseEditor() {
  if (profileBusy.value || !editor.value) return;
  if (editorDirty.value && !(await confirmation.ask({
    type: 'warning',
    title: '放弃未保存的修改？',
    message: '已填写的会员资料还没有保存，关闭后这些内容会丢失。',
    confirmText: '放弃修改',
    cancelText: '继续编辑'
  }))) return;
  if (alive) closeEditor();
}
// Enter 跳到下一项；Ctrl/⌘ + Enter 直接保存（电脑端）。
function editorEnter(event) {
  if (event.isComposing) return;
  if (event.ctrlKey || event.metaKey) { event.preventDefault(); void saveProfile(); return; }
  nextEditorField(event);
}
function nextEditorField(event) {
  if (event.target.tagName !== 'INPUT' || event.target.type === 'checkbox') return;
  const fields = [...event.currentTarget.querySelectorAll('fieldset input, fieldset textarea')].filter(field => !field.disabled);
  const next = fields[fields.indexOf(event.target) + 1];
  if (next) { event.preventDefault(); next.focus(); }
}
// 触屏软键盘弹起后把当前输入框滚到可见位置；电脑端不需要。
function centerOnFocus(event) {
  if (hasFinePointer()) return;
  const field = event.target;
  setTimeout(() => field?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }), 300);
}
// 手机号只在新填或修改后校验；保持宽松（支持区号、分机常见写法），其余交给服务端。
function phoneProblem(phone) {
  const value = String(phone || '').trim();
  if (!value) return '';
  if (editor.value?.memberId && value === (editor.value.originalPhone || '')) return '';
  if (!/^\+?[0-9()\s-]+$/.test(value) || value.replace(/\D/g, '').length < 5) return '手机号格式不正确：只能填写数字、空格、+ - ( )，且不少于 5 位数字。';
  return '';
}
function checkPhone() { if (editor.value) fieldErrors.phone = phoneProblem(editor.value.phone); }

function create() {
  if (!canEdit.value || blocked.value) return;
  duplicate.value = null;
  editor.value = { memberId: '', name: '', phone: '', notes: '', tags: '' };
  resetEditorState();
}

function edit() {
  if (!detail.value || !canEdit.value || blocked.value) return;
  duplicate.value = null;
  editor.value = {
    memberId: detail.value.id,
    expectedVersion: detail.value.version,
    name: detail.value.name,
    phone: detail.value.phone,
    originalPhone: detail.value.phone || '',
    notes: detail.value.notes,
    tags: (detail.value.tags || []).join(' | ')
  };
  resetEditorState();
}

async function saveProfile() {
  if (!editor.value || blocked.value || profileBusy.value) return;
  const capturedEditor = editor.value;
  const { memberId, expectedVersion, name, phone, notes, tags } = capturedEditor;
  fieldErrors.name = String(name || '').trim() ? '' : '请填写会员姓名。';
  fieldErrors.phone = phoneProblem(phone);
  if (fieldErrors.name || fieldErrors.phone) {
    await nextTick();
    document.querySelector('[aria-invalid="true"]')?.focus?.();
    return;
  }
  const scope = props.workspace.getScope?.();
  const data = {
    name,
    phone,
    notes,
    tags: tags.split('|').map(s => s.trim()).filter(Boolean),
    ...(memberId ? { expectedVersion } : {})
  };
  profileBusy.value = true;
  profileError.value = '';
  try {
    if (!phone) {
      const res = await props.workspace.read('listMembers', { sameName: name, limit: 4 });
      if (!alive || editor.value !== capturedEditor) return;
      const matches = (res?.items || []).filter(row => row.id !== memberId);
      const signature = memberIdentitySignature(matches);
      if (matches.length && duplicate.value?.signature !== signature) {
        duplicate.value = { matches, signature, acknowledged: false };
        return;
      }
      if (matches.length && !duplicate.value?.acknowledged) {
        profileError.value = '请先核对并勾选同名会员确认。';
        return;
      }
    }
    const row = await props.workspace.submit('task', {
      type: memberId ? 'member.update' : 'member.create',
      ...(memberId ? { memberId } : {}),
      data
    }, scope);
    if (!alive) return;
    editor.value = null;
    duplicate.value = null;
    if (row) { detail.value = row; void select(row.id, { keepOpen: true }); }
    showReceipt('会员档案已保存。', row?.id || null);
    announcementId = null; voiceNotice.value = '';
    void page.load();
  } catch (err) {
    if (alive) profileError.value = err.message;
  } finally {
    profileBusy.value = false;
  }
}

async function archive() {
  if (!detail.value || !props.owner || !canEdit.value || blocked.value) return;
  const memberId = detail.value.id, name = detail.value.name;
  const accepted = await confirmation.ask({
    type: 'danger',
    title: '归档会员「' + name + '」？',
    message: '归档不可恢复：之后无法重新启用这份档案，再次登记同一个人只会创建全新的档案。\n历史流水会保留，可在“已归档会员”中查看。\n只有余额为零的会员才能归档。',
    confirmText: '确认归档（不可恢复）',
    cancelText: '先不归档'
  });
  if (!accepted || !alive || detail.value?.id !== memberId) return;
  const scope = props.workspace.getScope?.();
  try {
    await props.workspace.submit('task', { type: 'member.archive', memberId, data: {} }, scope);
    closeDetail();
    showReceipt('会员「' + name + '」已归档。');
    void page.load();
  } catch (err) {
    error.value = err.message;
  }
}

// ---- 电脑端：键盘 ----
// 表格内 ↑ ↓ 在行首的「打开档案」按钮之间移动；Enter 沿用按钮自身的点击。
function rowKeys(event) {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  const buttons = [...event.currentTarget.querySelectorAll('[data-member-open]')];
  const index = buttons.indexOf(event.target.closest('tr')?.querySelector('[data-member-open]'));
  if (index < 0) return;
  const next = buttons[index + (event.key === 'ArrowDown' ? 1 : -1)];
  if (next) { event.preventDefault(); next.focus(); }
}
function pageKeys(event) {
  if (!desktop.value || !visible.value || event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
  if (detail.value || sale.value || editor.value || confirmation.modal.value || isEditableTarget(event.target)) return;
  if (event.key === '/' && searchField.value && !document.querySelector('.admin-modal-backdrop')) {
    event.preventDefault(); searchField.value.focus(); searchField.value.select(); return;
  }
  if ((event.key === 'n' || event.key === 'N') && canEdit.value && !blocked.value) {
    event.preventDefault(); create();
  }
}
onMounted(() => window.addEventListener('keydown', pageKeys));

// ---- 电脑端：导出 / 打印 ----
function printMembers() { printPage(); }
const exportColumns = [
  { label: '姓名', value: member => member.name },
  { label: '手机号', value: member => member.phone || '' },
  { label: '备注', value: member => member.notes || '' },
  { label: '标签', value: member => (member.tags || []).join(' | ') },
  { label: '余额(元)', value: member => displayCents(member.balanceCents), numeric: true },
  { label: '最近消费', value: member => formatBusinessStamp(member.lastVisitedAt || member.lastConsumeAt) },
  { label: '状态', value: member => member.archivedAt ? '已归档' : '在用' },
  { label: '会员编号', value: member => member.id }
];
async function exportMembers() {
  if (exporting.value || blocked.value) return;
  const token = ++exportToken, rows = [], base = { search: query.value, balance: balance.value };
  exporting.value = true; exportCount.value = 0; exportMessage.value = '';
  try {
    let cursor = null, truncated = false;
    do {
      const result = await props.workspace.read('listMembers', { ...base, cursor, limit: 100 });
      if (!alive || token !== exportToken) return;
      rows.push(...result.items);
      exportCount.value = rows.length;
      cursor = result.nextCursor;
      if (cursor && rows.length >= EXPORT_LIMIT) { truncated = true; break; }
    } while (cursor);
    if (!rows.length) { exportMessage.value = '当前范围没有可导出的会员。'; return; }
    downloadCsv('会员名单-' + formatBusinessStamp(new Date(Date.now()).toISOString()).slice(0, 10) + '.csv', toCsv(exportColumns, rows));
    exportMessage.value = '已导出 ' + rows.length + ' 位会员（含手机号，请妥善保管文件）。' + (truncated ? '已达到 ' + EXPORT_LIMIT + ' 人上限，请缩小范围后分批导出。' : '');
  } catch (cause) {
    if (alive && token === exportToken) exportMessage.value = '导出失败：' + cause.message;
  } finally {
    if (alive && token === exportToken) exporting.value = false;
  }
}

onUnmounted(() => {
  alive = false;
  detailSequence++;
  saleSequence++;
  exportToken++;
  window.removeEventListener('keydown', pageKeys);
  clearTimeout(copyTimer); clearTimeout(searchTimer); clearTimeout(receiptTimer);
});

defineExpose({
  hasOpenAction: computed(() => Boolean(sale.value || saleLoading.value || editor.value || detail.value || loadingLedgers.value || confirmation.modal.value)),
  create,
  search,
  goBack: () => {
    if (confirmation.modal.value) { confirmation.cancel(); return true; }
    if (saleLoading.value) { saleSequence++; saleLoading.value = false; return true; }
    if (sale.value) {
      if (saleForm.value?.goBack) {
        saleForm.value.goBack();
      } else {
        sale.value = null;
      }
      return true;
    }
    if (editor.value) {
      if (profileBusy.value) return true;
      void requestCloseEditor();
      return true;
    }
    if (detail.value || loadingLedgers.value) {
      closeDetail();
      return true;
    }
    return false;
  }
});
</script>

<style scoped>
.member-toolbar, .member-search, .member-pagination { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.member-toolbar { flex-wrap: wrap; justify-content: flex-start; }
.member-scopes { display: flex; align-items: center; gap: 16px; }
.member-scopes button {
  position: relative; padding: 0 3px; min-height: 44px; border: 0; color: #536765; background: transparent;
  font-size: 14px; font-weight: 550; white-space: nowrap;
}
@media (hover: hover) and (pointer: fine) {
  .member-scopes button:hover { color: #06715e; }
}
.member-scopes button.member-scope { color: #06715e; font-weight: 700; }
.member-scopes .member-scope::after {
  content: ''; position: absolute; height: 3px; border-radius: 3px; background: #098269; inset: auto 3px 0;
}
.member-toolbar .member-count { font-size: 13px; color: #536866; margin-left: 4px; font-variant-numeric: tabular-nums; }
.member-tools { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-left: auto; }
.member-tools > button, .member-help summary, .reset-member-search, .member-search button {
  display: inline-flex; align-items: center; justify-content: center; background: white; gap: 6px;
  border: 1px solid #d7e2df; border-radius: 9px; padding: 0 12px; color: #334e49; min-height: 38px; font-size: 13px; font-weight: 600;
}
.member-help { position: relative; }
.member-help summary { list-style: none; cursor: pointer; }
.member-help summary::-webkit-details-marker { display: none; }
.member-help[open] summary { background: #e9f4f0; }
@media (hover: hover) and (pointer: fine) {
  .member-tools > button:hover, .member-help summary:hover, .member-search button:hover { background: #e9f4f0; }
}
.member-help > div {
  position: absolute; z-index: 4; right: 0; top: calc(100% + 6px); padding: 12px 16px; background: white;
  width: 230px; border: 1px solid #d7e2df; border-radius: 12px; box-shadow: var(--app-elevated-shadow);
}
.member-help p { display: flex; align-items: center; gap: 10px; font-size: 13px; padding: 5px 0; color: #435452; }
.member-help kbd { border-radius: 5px; background: #eef4f1; min-width: 49px; text-align: center; padding: 3px; font-size: 12px; }
.member-search button { min-height: 44px; }
.member-search button:last-child { color: white; background: #087863; }
.member-search input:focus { border-color: #16836f; outline: 3px solid #16836f1c; }
@media (max-width: 1023.98px) {
  .customers-page .member-toolbar { gap: 6px; flex-wrap: nowrap; justify-content: space-between; }
  .member-scopes { flex: 1; justify-content: space-between; gap: 0; max-width: 360px; }
  .member-scopes button { padding: 0 2px; font-size: clamp(12px,3.55vw,15px); }
  .member-toolbar .member-count { font-size: 12px; text-align: right; }
}
.member-count { color: #64748b; font-size: 12px; line-height: 1.5; }
.member-search { flex-wrap: wrap; }
.member-search input { flex: 1; min-width: 140px; padding: 10px; border: 1px solid #e2e8f0; border-radius: 12px; background: white; }
.member-pagination { font-size: 12px; color: #64748b; }
.member-pagination button { min-height: 44px; padding: 8px 14px; border: 1px solid #e2e8f0; border-radius: 12px; background: white; color: #167c68; font-weight: 600; }
.member-pagination button:disabled { opacity: .4; }
.member-kbd { display: inline-block; min-width: 1.4em; padding: 0 5px; border: 1px solid #cbd5e1; border-bottom-width: 2px; border-radius: 5px; background: #f8fafc; color: #334155; font: 600 11px/1.6 inherit; text-align: center; }
.member-table thead th { position: sticky; top: 0; z-index: 1; background: #f8fafc; border-bottom: 1px solid #e2e8f0; white-space: nowrap; }
.member-table-name:focus-visible, .member-table-row button:focus-visible { outline: 2px solid #047857; outline-offset: 2px; border-radius: 6px; }
.member-table-row .customer-avatar { width: 34px; height: 34px; border-radius: 11px; font-size: 15px; }
.member-table-wrap, .customer-list { border-radius: 16px; border-color: #dce6e2; box-shadow: 0 4px 16px #203a3506; }
.member-table thead th { background: #f5f9f8; color: #47615c; padding-block: 4px; font-size: 13px; height: 48px; }
.member-table th:first-child, .member-table td:first-child { padding-inline-start: 20px; }
.member-table th:last-child, .member-table td:last-child { padding-inline-end: 20px; }
.member-table th[aria-sort="ascending"] button, .member-table th[aria-sort="descending"] button { color: #06725e; }
.member-table-row td { padding-block: 10px; }
.member-table-row:has(:focus-visible) { background: #f5fbf9; }
@media (hover: hover) and (pointer: fine) {
  .member-table-row:hover { background: #f5fbf9; }
}
.member-table-row td:nth-child(5) { font-size: 16px; letter-spacing: -.02em; }
.customer-avatar { font-weight: 700; }
:is(.customer-row,.member-table-row):nth-child(4n+2) .customer-avatar { background: #eaf0ff; color: #385398; }
:is(.customer-row,.member-table-row):nth-child(4n+3) .customer-avatar { background: #f3ebfa; color: #73518e; }
:is(.customer-row,.member-table-row):nth-child(4n) .customer-avatar { background: #f8efdf; color: #835729; }
.customer-row.customer-row-debt { border-left: 0; box-shadow: inset 3px 0 #cc394e; background: #fff9f8; }
.customer-row .customer-row-actions { flex-wrap: wrap; }
.customer-row .customer-balance { overflow-wrap: anywhere; max-width: 100%; }
@media (max-width: 400px) {
  .customer-row .customer-open { gap: 8px; }
}
.member-table-row .customer-recharge, .member-table-row .customer-consume { min-width: 58px; min-height: 36px; margin-top: 0; padding: 6px 14px; }
@media screen {
  .member-table-wrap { container-type: inline-size; }
  .member-table th:last-child, .member-table td:last-child { position: sticky; right: 0; background: white; }
  .member-table thead th:last-child { z-index: 2; background: #f5f9f8; }
  .member-table-row:has(:focus-visible) td:last-child { background: #f5fbf9; }
  @media (hover: hover) and (pointer: fine) {
    .member-table-row:hover td:last-child { background: #f5fbf9; }
  }
  @container (max-width: 980px) {
    .member-table tr > :is(th,td) { padding-inline: 8px; }
    .member-table-row td:first-child { max-width: 124px; }
    .member-table-row td:nth-child(3) { max-width: clamp(72px, calc(100cqw - 690px), 220px); }
    .member-table-row .customer-recharge, .member-table-row .customer-consume { min-width: 52px; padding-inline: 10px; }
  }
  @container (max-width: 800px) {
    .member-table-row .customer-avatar { display: none; }
    .member-table-row td:first-child { max-width: 84px; }
  }
}
.customer-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 12px; padding: 12px; min-height: 100px; }
.customer-row + .customer-row { border-top: 1px solid #e2e8f0; }
.customer-open { display: flex; align-items: center; gap: 12px; min-width: 0; text-align: left; }
.customer-avatar { display: grid; place-items: center; flex: none; width: 34px; height: 34px; border-radius: 11px; color: #167c68; background: #e3f1ec; }
.customer-identity { display: grid; min-width: 0; gap: 4px; }
.customer-identity > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.customer-identity strong { font-size: 17px; font-weight: 650; }
.customer-phone { color: #51626a; font-size: 14px; }
.customer-notes, .customer-visit { color: #64748b; font-size: 12px; }
.customer-row-actions { display: grid; align-content: center; justify-items: end; gap: 8px; min-width: 0; }
.customer-balance { font-size: 19px; font-variant-numeric: tabular-nums; }
.customer-row-debt .customer-balance { color: #b42318; }

.customer-quick-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  width: clamp(110px, 32vw, 138px);
  gap: 6px;
}

/* Both actions share one touch target and never inherit a single-button offset. */
.customer-recharge, .customer-consume {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 8px;
  border-radius: 12px;
  border: 1px solid transparent;
  font-size: 14px;
  font-weight: 700;
  line-height: 1.3;
  white-space: nowrap;
  transition: background-color 120ms ease, color 120ms ease, transform 120ms ease;
}
.customer-recharge { color: #04634e; background: #def4eb; border-color: #c6eadc; }
.customer-consume { color: #924009; background: #fff0dd; border-color: #f5dfc4; }
.customer-recharge:disabled, .customer-consume:disabled, .member-edit-btn:disabled { opacity: .5; cursor: not-allowed; }
.customer-quick-actions button:active:not(:disabled) { transform: scale(.96); transition-duration: 60ms; }
.customer-recharge:active:not(:disabled) { background: #bee8d7; }
.customer-consume:active:not(:disabled) { background: #ffddb6; }
.customer-open:active .customer-identity strong { color: #08745e; }
@media (hover: hover) and (pointer: fine) {
  .customer-recharge:hover:not(:disabled) { color: white; background: #086c52; }
  .customer-consume:hover:not(:disabled) { color: white; background: #a4480a; }
}

.customer-row-large-balance { grid-template-columns: minmax(0, 1fr); }
.customer-row-large-balance .customer-row-actions { display: flex; justify-content: space-between; width: 100%; }
/* 小屏优先保留姓名、手机和操作空间。 */
@media (max-width: 360px) {
  .customer-row .customer-avatar { display: none; }
  .customer-row-large-balance .customer-row-actions { align-items: center; }
}
.member-balance-panel {
  --balance-ink: #e1f4ed;
  --balance-highlight: #dafa80;
  border-radius: 18px;
  padding: 15px 16px 13px;
  background: radial-gradient(ellipse at top right, #167a5d 0%, transparent 64%), #074438;
  color: white;
  font-variant-numeric: tabular-nums;
}
.member-balance-panel.member-balance-debt {
  --balance-ink: #ffe8df;
  --balance-highlight: #ffdfbb;
  background: linear-gradient(118deg, #70283b, #923c39);
}
.balance-caption { display: flex; align-items: center; gap: 7px; color: var(--balance-ink); font-size: 13px; font-weight: 600; }
.balance-caption::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: var(--balance-highlight); }
.member-balance-panel .member-balance-value { margin-top: 4px; font-size: 32px; line-height: 1.25; letter-spacing: -.02em; color: white; }
.balance-totals { margin-top: 12px; padding-top: 10px; border-top: 1px solid #ffffff35; gap: 10px; }
.balance-totals > div { min-width: 0; display: grid; gap: 3px; font-size: 15px; }
.balance-totals > div > span:first-child, .balance-explanation { color: var(--balance-ink); font-size: 12px; line-height: 1.5; }
.member-balance-panel .balance-explanation { margin: 8px 0 0; }
.member-debt-message {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
  padding: 8px 10px;
  border-radius: 10px;
  background: #fff0e5;
  color: #832336;
  font-size: 13px;
  font-weight: 650;
  overflow-wrap: anywhere;
}
.member-debt-message svg { flex: none; }
.member-balance-panel .tabular-nums { white-space: normal; overflow-wrap: anywhere; }
.member-balance-panel .member-balance-value-large { font-size: clamp(16px, 5vw, 24px); }
.member-detail-note { border: 1px solid #f5d789; border-radius: 12px; padding: 10px; color: #713f12; background: #fffbeb; }
.member-detail-note small { display: block; font-size: 12px; line-height: 1.5; }
.member-detail-note p { margin: 2px 0 0; font-size: 14px; font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; }

.member-detail-actions-top { display: flex; align-items: center; gap: 8px; flex: none; }
.member-edit-btn {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  gap: 5px;
  min-height: 44px;
  padding: 8px 12px;
  background: #e5f5ee;
  color: #075e4b;
  border-radius: 13px;
  font-size: 14px;
  font-weight: 650;
  transition: background-color 120ms ease;
}
.member-edit-btn:active:not(:disabled) { background: #c7e9dc; }
.detail-avatar {
  display: grid;
  place-items: center;
  flex: none;
  width: 42px;
  height: 42px;
  border-radius: 14px;
  background: #e6f3ef;
  color: #0b6551;
  font-size: 19px;
  font-weight: 750;
}
@media (max-width: 360px) { .detail-avatar { display: none; } }
@media (max-width: 420px) { .member-search input { flex-basis: 100%; } }
.member-detail-actions button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  min-height: 52px;
  border-radius: 15px;
  font-weight: 700;
  color: white;
}
.member-detail-actions .detail-recharge { background: #06715a; }
.member-detail-actions .detail-consume { background: #a34a0e; }
@media (hover: hover) and (pointer: fine) {
  .member-edit-btn:hover:not(:disabled) { background: #d6efe4; }
  .member-detail-actions .detail-recharge:hover:not(:disabled) { background: #065f46; }
  .member-detail-actions .detail-consume:hover:not(:disabled) { background: #92400e; }
}
</style>
