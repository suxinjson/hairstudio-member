<template>
  <div :class="{ 'review-open': preview }" class="app-modal-backdrop fixed inset-0 bg-black/60 z-50 flex flex-col justify-end animate-fade-in backdrop-blur-xs" @click.self="onBackdropClick">
    <!-- ======================================================== -->
    <!-- 1. 消费扣款抽屉 (ConsumeModal 经典复刻)                   -->
    <!-- ======================================================== -->
    <form 
      v-if="type === 'consume'"
      class="app-modal-surface consume-sheet bg-white animate-slide-up flex flex-col max-w-lg mx-auto w-full max-h-[92vh] rounded-t-[28px] overflow-hidden shadow-2xl"
      :class="{ 'consume-sheet-debt': isConsumeDebt, 'keypad-expanded': keypadExpanded }"
      role="dialog" 
      aria-modal="true" 
      aria-labelledby="consume-sheet-title"
      @submit.prevent="review"
    >
      <SheetHandle :disabled="busy" @dismiss="onBackdropClick" />
      <div class="sale-scroll">
        <header class="consume-header flex items-center justify-between px-4 py-2 border-b border-slate-100 shrink-0">
          <div class="consume-header-copy min-w-0">
            <h2 id="consume-sheet-title" class="modal-title text-base sm:text-lg font-black text-slate-900 flex items-center gap-1.5 m-0 truncate">
              <span>消费扣款</span>
              <span class="text-amber-800">· {{ currentMember.name }}</span>
            </h2>
            <p class="text-xs text-slate-500 font-medium mt-0.5 m-0">
              {{ BigInt(currentMember.balanceCents) < 0n ? '当前欠款' : '可用余额' }}
              <strong :class="BigInt(currentMember.balanceCents) < 0n ? 'text-rose-600' : 'text-slate-900'">{{ formatYuanAbs(currentMember.balanceCents) }}</strong>
              {{ currentMember.phone ? ' · 手机尾号 ' + currentMember.phone.slice(-4) : ' · 未留手机号' }}
            </p>
          </div>
          <button type="button" :disabled="busy" @click="requestClose" class="sheet-close" aria-label="关闭消费扣款"><X :size="20" aria-hidden="true" /></button>
        </header>

        <p v-if="error" class="mx-3.5 mt-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold" role="alert">{{ error }}</p>
        <p v-if="discardHint" class="mx-3.5 mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold" role="status">{{ discardHint }}</p>

        <!-- 醒目金额面板 -->
        <div class="consume-amount-panel mx-3.5 my-2 p-3 rounded-2xl bg-slate-50 border border-slate-200" :class="{ 'bg-rose-50 border-rose-200 text-rose-900': isConsumeDebt }">
          <div class="flex items-center justify-between text-xs font-bold text-slate-500 mb-0.5">
            <span>{{ selectedItems.length ? '已选 ' + totalQuantity + ' 次 · 合计' : '本次扣款金额' }}</span>
            <button v-if="selectedItems.length" type="button" @click="useManualAmount" class="text-emerald-800" aria-label="清空项目并改为手输金额">清空并手输</button>
            <button v-else-if="textEditing || pickingServices" type="button" @click="startManualInput" class="text-emerald-800" :aria-label="pickingServices ? '手输金额' : '返回数字键盘修改金额'">{{ pickingServices ? '手输金额' : '改金额' }}</button>
            <button v-else-if="!amountInputVisible && services.length" type="button" class="text-emerald-800" @click="manualEntry = false">收起键盘</button>
            <button v-else-if="amountInputVisible" type="button" class="toggle-keypad" :aria-expanded="keypadExpanded" @click="keypadExpanded = !keypadExpanded">
              {{ keypadExpanded ? '收起数字键盘' : '显示数字键盘' }}
            </button>
          </div>
          <div class="text-3xl sm:text-4xl font-black tracking-tight my-0.5 flex items-baseline gap-1" :class="isConsumeDebt ? 'text-rose-600' : 'text-slate-900'">
            <span class="text-xl sm:text-2xl text-amber-700">¥</span>
            <span v-if="selectedItems.length" class="consume-amount-display">{{ form.pay || '0.00' }}</span>
            <button v-else-if="!amountInputVisible" type="button" class="consume-amount-display" aria-label="编辑扣款金额" @click="startManualInput">{{ form.pay || '0.00' }}</button>
            <!-- 电脑（鼠标键盘）下直接显示并聚焦；手机仍用屏幕小键盘，仅在矮屏横放时显示（见 mobile-workspace.css） -->
            <input
              class="consume-amount-input"
              :class="{ 'consume-amount-input-visible': amountInputVisible && !selectedItems.length }"
              :value="form.pay"
              inputmode="decimal"
              autocomplete="off"
              aria-label="扣款金额"
              :aria-invalid="invalidAmount"
              :aria-describedby="invalidAmount ? 'consume-amount-error' : undefined"
              placeholder="0.00"
              :data-initial-focus="amountInputVisible && !selectedItems.length ? true : null"
              :readonly="selectedItems.length > 0"
              @input="onAmountInput"
              @keydown.enter.prevent="review"
            />
          </div>
          <button v-if="selectedItems.length" type="button" class="picked-summary" aria-label="查看已选服务并调整数量" @click="showSelected">
            <span>{{ selectedSummary }}</span><span>调整数量 ›</span>
          </button>
          <p v-else-if="pickingServices && !form.pay" class="service-instruction">点选下方服务，金额会自动合计</p>
          <p v-if="invalidAmount" id="consume-amount-error" role="alert" class="text-xs font-bold text-rose-700 mt-1">扣款金额格式有误。请用数字和小数点输入，最多两位小数，含小数点不超过 12 位。</p>
          <div v-if="isConsumeDebt" class="text-xs font-bold text-rose-700 mt-1 flex items-center gap-1">
            <TriangleAlert :size="14" aria-hidden="true" />
            <span>余额不足以扣除，将产生欠款记录</span>
          </div>
        </div>

        <!-- 可滚动区域：常用项目与备注 -->
        <div class="consume-content flex-1 overflow-y-auto px-3.5 space-y-2.5">
          <p v-if="currentMember.notes" class="p-2 bg-amber-50 rounded-xl border border-amber-200 text-amber-950 text-xs font-bold leading-relaxed break-words m-0">
            {{ memberNotesLabel }}：{{ currentMember.notes }}
          </p>

          <!-- 常用项目快捷选择 -->
          <div v-if="services.length || canManageServices" class="service-picker space-y-1">
            <div class="flex items-center justify-between text-xs font-bold text-slate-600">
              <span>常用项目</span>
              <small v-if="selectedItems.length">再次点选可增加次数</small>
              <button
                type="button"
                v-if="canManageServices && !isDirty"
                class="manage-services-btn"
                @click="$emit('manage-services')"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 1v6m0 6v6m6-15-3 3m-6 6-3 3m12 0-3-3m-6-6-3-3"/></svg>
                管理服务
              </button>
            </div>
            <input v-if="services.length > servicePageSize" v-model="serviceQuery" type="search" class="service-search"
              placeholder="按名称查找服务" aria-label="查找服务项目" maxlength="128"
              @focus="textEditing = true; centerOnFocus($event)" @keydown.enter.prevent="$event.target.blur()" />
            <p v-if="!services.length" class="service-tip">添加服务后可直接点选扣款。</p>
            <p v-else-if="!filteredServices.length" class="service-tip" role="status">没有匹配的服务，请更换关键词。</p>
            <div class="service-presets">
              <button
                v-for="item in visibleServices"
                :key="item.id"
                type="button"
                class="service-preset p-2 rounded-xl border text-left btn-press"
                :class="{ 'service-wide': item.wide }"
                :aria-pressed="quantities.has(item.id)"
                :aria-label="item.name + '，' + item.price + (quantities.has(item.id) ? '，已选' + quantities.get(item.id) + '次' : '')"
                @click="applyServicePreset(item)"
              >
                <div class="service-preset-name text-xs font-bold leading-tight">{{ item.name }}</div>
                <div class="service-preset-price text-xs font-black tabular-nums">{{ item.price }}<span v-if="quantities.has(item.id)"> ×{{ quantities.get(item.id) }}</span></div>
              </button>
            </div>
            <button v-if="visibleServices.length < filteredServices.length" class="service-more" type="button" @click="serviceLimit += servicePageSize">
              更多服务（还有 {{ filteredServices.length - visibleServices.length }} 项）
            </button>
          </div>

          <ul v-if="selectedItems.length" ref="selectedList" class="sale-items" aria-label="已选服务项目">
            <li v-for="item in selectedItems" :key="item.serviceId">
              <span>{{ item.name }} <small>{{ formatYuan(item.unitPriceCents) }}</small></span>
              <div class="sale-item-quantity">
                <button type="button" :aria-label="`减少${item.name}`" @click="changeQuantity(item, -1)">−</button>
                <span>{{ item.quantity }}</span>
                <button type="button" :disabled="item.quantity >= 9999" :aria-label="`增加${item.name}`" @click="changeQuantity(item, 1)">＋</button>
              </div>
            </li>
          </ul>
          <label class="block space-y-1">
            <span class="text-xs font-bold text-slate-600">补充说明（选填）</span>
            <input
              v-model.trim="form.note"
              type="text"
              maxlength="512"
              placeholder="补充服务要求，不影响项目金额"
              @focus="textEditing = true; centerOnFocus($event)"
              class="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 focus:bg-white focus:border-emerald-600 outline-none"
            />
          </label>
        </div>
      </div>

      <!-- 底部固定触控键盘 -->
      <footer class="consume-footer border-t border-slate-100 bg-white p-2 pb-gesture-safe shrink-0">
        <Keypad
          v-if="!selectedItems.length && !textEditing && !pickingServices"
          class="consume-keypad"
          v-model="form.pay"
          :confirm-text="isConsumeDebt ? '核对欠款' : '核对扣款'"
          :theme="isConsumeDebt ? 'danger' : 'consume'"
          :disabled="busy || blocked || invalidAmount"
          :keyboard="!preview && !busy"
          @confirm="review"
        />
        <button type="submit" class="consume-review book-primary" :class="{ 'consume-review-active': selectedItems.length || textEditing || pickingServices }" :disabled="busy || blocked || invalidAmount || !form.pay">{{ isConsumeDebt ? '核对欠款' : '核对扣款' }}</button>
        <p v-if="consumeHint" class="m-0 mt-1 text-center text-xs font-medium text-slate-500" role="status">{{ consumeHint }}</p>
      </footer>
    </form>

    <!-- ======================================================== -->
    <!-- 2. 会员充值抽屉 (RechargeModal 经典复刻)                   -->
    <!-- ======================================================== -->
    <form 
      v-else-if="type === 'recharge' && currentConfiguration"
      class="app-modal-surface recharge-sheet bg-white animate-slide-up flex flex-col max-w-lg mx-auto w-full max-h-[92vh] rounded-t-[28px] overflow-hidden shadow-2xl"
      role="dialog" 
      aria-modal="true" 
      aria-labelledby="recharge-sheet-title"
      @submit.prevent="review"
    >
      <SheetHandle :disabled="busy" @dismiss="onBackdropClick" />
      <div class="sale-scroll">
        <header class="recharge-header flex items-center justify-between px-4 py-2 border-b border-slate-100 shrink-0">
          <div class="recharge-header-copy min-w-0">
            <h2 id="recharge-sheet-title" class="modal-title text-base sm:text-lg font-black text-slate-900 flex items-center gap-1.5 m-0 truncate">
              <span>会员充值</span>
              <span class="text-emerald-800">· {{ currentMember.name }}</span>
            </h2>
            <p class="text-xs text-slate-500 font-medium mt-0.5 m-0">
              {{ BigInt(currentMember.balanceCents) < 0n ? '当前欠款' : '可用余额' }}
              <strong :class="BigInt(currentMember.balanceCents) < 0n ? 'text-rose-600' : 'text-slate-900'">{{ formatYuanAbs(currentMember.balanceCents) }}</strong>
              {{ currentMember.phone ? ' · 手机尾号 ' + currentMember.phone.slice(-4) : ' · 未留手机号' }}
            </p>
          </div>
          <button type="button" :disabled="busy" @click="requestClose" class="sheet-close" aria-label="关闭会员充值"><X :size="20" aria-hidden="true" /></button>
        </header>

        <p v-if="error" class="mx-4 mt-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold" role="alert">{{ error }}</p>
        <p v-if="discardHint" class="mx-4 mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold" role="status">{{ discardHint }}</p>

        <div class="recharge-content flex-1 overflow-y-auto p-4 space-y-3">
          <p v-if="currentMember.notes" class="p-2 bg-amber-50 rounded-xl border border-amber-200 text-amber-950 text-xs font-bold leading-relaxed break-words m-0">
            {{ memberNotesLabel }}：{{ currentMember.notes }}
          </p>
          <div v-if="BigInt(currentMember.balanceCents) < 0n" class="p-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
            充值将优先抵扣欠款，结清后剩余金额转为可用余额。
          </div>

          <!-- 快捷充值套餐 -->
          <div v-if="currentConfiguration.rechargePlans?.length" class="space-y-1.5">
            <div class="flex items-center justify-between text-xs font-bold text-slate-600">
              <span>快捷充值</span>
              <button v-if="form.planId" type="button" class="reset-plan" @click="clearPlan">清空并手输</button>
              <span v-else class="text-xs text-slate-500">点选自动计算</span>
            </div>
            <div class="recharge-options grid grid-cols-3 gap-1.5">
              <button
                v-for="plan in visiblePlans"
                :key="plan.id"
                type="button"
                class="p-2.5 rounded-xl border text-left btn-press"
                :class="form.planId === plan.id ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs' : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'"
                :aria-pressed="form.planId === plan.id"
                @click="togglePlan(plan)"
              >
                <div class="text-sm font-black tabular-nums">{{ formatYuan(plan.payCents) }}</div>
                <div
                  v-if="currentConfiguration.rechargeSettings?.giftEnabled && BigInt(plan.giftCents || 0) > 0n"
                  class="text-[11px] mt-0.5 opacity-90"
                >
                  送 {{ formatYuan(plan.giftCents) }}
                </div>
              </button>
            </div>
            <button v-if="visiblePlans.length < currentConfiguration.rechargePlans.length" type="button" class="service-more" @click="planLimit += servicePageSize">更多充值套餐</button>
          </div>

          <!-- 实收金额与赠送金额 -->
          <div :class="currentConfiguration.rechargeSettings?.giftEnabled ? 'grid grid-cols-2 gap-2.5' : 'space-y-1'">
            <label class="space-y-1 block">
              <span class="text-xs font-bold text-slate-700">实收（元）</span>
              <div class="recharge-input-box flex items-center bg-slate-50 border border-slate-200 rounded-xl px-3 focus-within:bg-white focus-within:border-emerald-600 focus-within:ring-1 focus-within:ring-emerald-600 transition-colors">
                <span class="text-slate-500 font-bold text-base mr-1.5 select-none shrink-0" aria-hidden="true">¥</span>
                <input
                  aria-label="实收金额"
                  v-model.trim="form.pay"
                  inputmode="decimal"
                  autocomplete="off"
                  :readonly="Boolean(form.planId)"
                  :data-initial-focus="amountInputVisible ? true : null"
                  placeholder="0.00"
                  required
                  class="recharge-currency-input flex-1 min-w-0 h-11 bg-transparent border-0 outline-none text-base font-black text-slate-900 focus:ring-0 shadow-none"
                  @focus="centerOnFocus"
                />
              </div>
            </label>

            <label v-if="currentConfiguration.rechargeSettings?.giftEnabled" class="space-y-1 block">
              <span class="text-xs font-bold text-slate-700">赠送（元）</span>
              <div class="recharge-input-box flex items-center bg-slate-50 border border-slate-200 rounded-xl px-3 focus-within:bg-white focus-within:border-emerald-600 focus-within:ring-1 focus-within:ring-emerald-600 transition-colors">
                <span class="text-emerald-700 font-bold text-base mr-1.5 select-none shrink-0" aria-hidden="true">¥</span>
                <input
                  v-model="form.gift"
                  aria-label="赠送金额"
                  inputmode="decimal"
                  autocomplete="off"
                  :readonly="Boolean(form.planId)"
                  :placeholder="automaticGiftDisplay"
                  class="recharge-currency-input flex-1 min-w-0 h-11 bg-transparent border-0 outline-none text-base font-black text-emerald-800 focus:ring-0 shadow-none"
                  @focus="centerOnFocus"
                />
              </div>
            </label>
          </div>

          <p class="recharge-totals" aria-live="polite">到账合计 <strong>{{ rechargeAmounts.error ? '—' : creditDisplay }}</strong><span v-if="currentConfiguration.rechargeSettings?.giftEnabled"> · {{ form.gift.trim() === '' ? '自动赠送 ¥' + automaticGiftDisplay + '，可手填覆盖' : '赠送使用当前填写金额' }}</span></p>
          <p v-if="form.pay && rechargeAmounts.error" class="text-xs text-rose-700" role="alert">{{ rechargeAmounts.error }}</p>
          <!-- 收款方式 -->
          <div class="space-y-1" role="radiogroup" aria-labelledby="recharge-payment-label">
            <span id="recharge-payment-label" class="text-xs font-bold text-slate-600">收款方式（默认微信，请按实收渠道核对）</span>
            <div class="grid grid-cols-4 gap-1.5">
              <button
                v-for="method in ['微信', '支付宝', '现金', '银行卡']"
                :key="method"
                type="button"
                role="radio"
                :aria-checked="form.payment === method"
                class="h-10 rounded-xl border text-xs font-bold transition-colors btn-press"
                :class="form.payment === method ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'"
                @click="form.payment = method"
              >
                {{ method }}
              </button>
            </div>
          </div>

          <label class="space-y-1 block">
            <span class="text-xs font-bold text-slate-600">充值备注（选填）</span>
            <input
              v-model.trim="form.note"
              type="text"
              maxlength="512"
              placeholder="补充活动或收款说明"
              class="w-full h-11 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 focus:bg-white focus:border-emerald-600 outline-none"
              @focus="centerOnFocus"
            />
          </label>
        </div>
      </div>

      <!-- 底部核对操作栏 -->
      <footer class="recharge-footer border-t border-slate-100 bg-white p-3.5 pb-gesture-safe shrink-0">
        <button
          type="submit"
          :disabled="busy || blocked || Boolean(rechargeAmounts.error)"
          class="w-full h-12 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl font-black text-base shadow-md shadow-emerald-500/20 flex items-center justify-center btn-press disabled:opacity-50"
          aria-label="核对金额"
        >
          核对金额
        </button>
        <p v-if="rechargeHint" class="m-0 mt-1.5 text-center text-xs font-medium text-slate-500" role="status">{{ rechargeHint }}</p>
      </footer>
    </form>

    <!-- ======================================================== -->
    <!-- 3. 冲正模式 (Reversal)                                   -->
    <!-- ======================================================== -->
    <section 
      v-else-if="type === 'reverse'"
      class="app-modal-surface reverse-sheet bg-white animate-slide-up flex flex-col max-w-lg mx-auto w-full p-4 rounded-t-[28px] shadow-2xl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reverse-sheet-title"
    >
      <SheetHandle :disabled="busy" @dismiss="onBackdropClick" />
      <div class="sheet-scroll">
        <header class="flex items-center justify-between pb-2 border-b border-slate-100">
          <h3 id="reverse-sheet-title" class="text-base font-black text-slate-900 m-0">账务冲正</h3>
          <button type="button" :disabled="busy" @click="requestClose" aria-label="关闭账务冲正" class="sheet-close"><X :size="20" aria-hidden="true" /></button>
        </header>
        <p v-if="error" class="mt-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold" role="alert">{{ error }}</p>
        <p v-if="discardHint" class="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold" role="status">{{ discardHint }}</p>
        <div class="py-3 space-y-2 text-xs">
          <p>原单号 <span class="selectable break-all">{{ entry?.id }}</span>，变动 {{ formatYuan(entry?.deltaCents) }}。冲正只调整账务，实际退款需另行处理。</p>
          <label class="block space-y-1">
            <span class="font-bold text-slate-700">冲正原因 <span class="text-rose-600">*</span></span>
            <input v-model.trim="form.note" maxlength="1000" required placeholder="填写冲正原因" data-initial-focus class="w-full h-11 px-3 border border-slate-200 rounded-xl outline-none focus:border-emerald-600" @keydown.enter.prevent="review" />
          </label>
          <div class="flex flex-wrap gap-1.5" aria-label="常用冲正原因">
            <button v-for="reason in reverseReasons" :key="reason" type="button" class="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 font-bold btn-press" @click="form.note = reason">{{ reason }}</button>
          </div>
        </div>
        <p v-if="blockedReason" role="status" class="text-sm text-amber-800">{{ blockedReason }}</p>
        <div class="grid grid-cols-2 gap-2 pt-2">
          <button type="button" :disabled="busy" class="h-11 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs" @click="requestClose">取消</button>
          <button type="button" class="h-11 rounded-xl bg-purple-700 text-white font-black text-xs" :disabled="busy || blocked" @click="review">核对冲正</button>
        </div>
      </div>
    </section>

    <!-- ======================================================== -->
    <!-- 4. 二次防误触金额核对弹窗 (Confirmation Modal)             -->
    <!-- ======================================================== -->
    <ModalTransition>
    <div
      v-if="preview"
      class="app-modal-backdrop feedback-backdrop fixed inset-0 z-[60] flex items-center justify-center p-4 animate-fade-in backdrop-blur-xs"
      @click.self="dismissPreview"
    >
      <section 
        class="app-modal-surface feedback-dialog sale-review w-full max-w-sm bg-white p-5 text-center shadow-2xl animate-scale-up"
        :class="isPreviewDebt ? 'sale-review-debt' : 'sale-review-' + type"
        role="dialog" 
        aria-modal="true" 
        aria-labelledby="confirm-modal-title"
      >
        <SheetHandle :disabled="busy" @dismiss="dismissPreview" />
        <div class="sheet-scroll">
          <div class="sale-review-icon w-12 h-12 rounded-2xl mx-auto flex items-center justify-center font-black text-2xl shadow-xs"
            :class="isPreviewDebt ? 'bg-rose-100 text-rose-600' : type === 'consume' ? 'bg-amber-100 text-amber-700' : type === 'reverse' ? 'bg-purple-100 text-purple-700' : 'bg-emerald-100 text-emerald-700'">
            <TriangleAlert v-if="isPreviewDebt" :size="26" aria-hidden="true" />
            <CreditCard v-else :size="26" aria-hidden="true" />
          </div>

          <h3 id="confirm-modal-title" class="mt-3 text-lg font-black text-slate-900 m-0">
            {{ isPreviewDebt ? (type === 'recharge' ? '充值后仍有待结欠款' : '注意：本次交易将产生欠款') : type === 'consume' ? '请核对扣款金额' : type === 'recharge' ? '请核对充值信息' : '请核对冲正信息' }}
          </h3>
          <p class="mt-1 text-xs text-slate-500 m-0">
            {{ isPreviewDebt ? (type === 'recharge' ? '本次充值将优先抵扣欠款，请核对还款金额。' : '确认后将记录欠款账目，请仔细核对。') : '请核对会员和金额，确认后提交。' }}
          </p>

          <div class="feedback-amount mt-3.5 rounded-2xl bg-slate-50 p-3.5 text-left text-xs space-y-2 border border-slate-200">
            <div class="flex justify-between items-center text-slate-600">
              <span>会员姓名</span>
              <strong class="text-slate-900 font-extrabold text-sm">{{ currentMember.name }}</strong>
            </div>
            <div class="flex justify-between items-center text-slate-600">
              <span>手机号码</span>
              <strong class="font-mono text-slate-800">{{ formatPhone(currentMember.phone) || '未留手机号' }}</strong>
            </div>
            <div v-if="type === 'recharge'" class="flex justify-between items-center text-slate-600"><span>收款方式</span><strong>{{ preview.draft.payMethod }}</strong></div>
            <ul v-if="type === 'consume'" class="sale-review-items"><li v-for="(item, index) in preview.draft.items" :key="index">{{ consumptionLineName(item, preview.draft) }} × {{ item.quantity }} <strong>{{ formatYuan(String(BigInt(item.unitPriceCents) * BigInt(item.quantity))) }}</strong></li></ul>
            <div v-if="form.note" class="flex justify-between items-center text-slate-600">
              <span>{{ type === 'reverse' ? '冲正原因' : '补充说明' }}</span>
              <strong class="sale-review-note text-slate-800">{{ form.note }}</strong>
            </div>
            <div class="flex justify-between items-center text-slate-600">
              <span>当前余额</span>
              <strong class="tabular-nums" :class="BigInt(currentMember.balanceCents) < 0n ? 'text-rose-600' : 'text-slate-800'">{{ formatYuan(currentMember.balanceCents) }}</strong>
            </div>
            <div class="sale-review-amount pt-2 border-t border-slate-200 flex justify-between items-baseline">
              <span class="text-slate-700 font-bold">{{ type === 'consume' ? '扣款金额' : type === 'recharge' ? '实收金额' : '冲正变动' }}</span>
              <strong class="text-xl font-black tabular-nums" :class="type === 'consume' ? 'text-amber-700' : type === 'reverse' ? 'text-purple-700' : 'text-emerald-700'">
                {{ formatYuan(type === 'recharge' ? preview.draft.actualPayCents : type === 'consume' ? preview.draft.amountCents : preview.financial.deltaCents) }}
              </strong>
            </div>
            <div v-if="type === 'recharge' && currentConfiguration.rechargeSettings?.giftEnabled && BigInt(preview.draft.giftCents || 0) > 0n" class="flex justify-between items-center text-emerald-800 font-semibold">
              <span>赠送额度</span>
              <strong class="tabular-nums">{{ formatYuan(preview.draft.giftCents) }}</strong>
            </div>
            <div class="sale-review-balance pt-1.5 border-t border-dashed border-slate-200 flex justify-between items-center font-bold">
              <span class="text-slate-600">{{ isPreviewDebt ? '交易后累计欠款' : '交易后可用余额' }}</span>
              <strong class="text-sm font-black tabular-nums" :class="isPreviewDebt ? 'text-rose-600' : 'text-slate-900'">
                {{ formatYuanAbs(preview.financial.balanceAfterCents) }}
              </strong>
            </div>
          </div>

          <div v-if="debtConsentRequired" class="mt-3 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-left">
            <label class="flex items-center gap-2 cursor-pointer">
              <input v-model="form.allowDebt" type="checkbox" :disabled="busy" class="w-4 h-4 rounded text-rose-600 accent-rose-600" />
              <span class="text-xs font-black text-rose-800">我已知晓并同意记录本次欠款</span>
            </label>
          </div>

          <div v-if="busy && (slow || offline)" class="mt-3 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-left text-xs font-bold text-amber-900" role="status">
            <p class="m-0">提交时间较长，网络可能不稳定。请不要重复提交；可先离开本页，稍后在页面顶部的待办或账务流水里核对这笔原单。</p>
            <button type="button" class="mt-2 h-10 w-full rounded-xl border border-amber-300 bg-white text-amber-900 font-bold btn-press" @click="leaveWhileWaiting">先离开，稍后核对</button>
          </div>

          <div class="sale-review-actions mt-4 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              class="h-12 rounded-xl border border-slate-200 text-sm font-bold text-slate-700 hover:bg-slate-50 btn-press"
              :disabled="busy"
              @click="dismissPreview"
            >
              返回修改
            </button>
            <button
              type="button"
              :disabled="busy || blocked || (debtConsentRequired && !form.allowDebt)"
              class="h-12 rounded-xl text-white font-black text-sm shadow-md btn-press disabled:opacity-50 flex items-center justify-center gap-1"
              :class="type === 'consume' ? 'bg-gradient-to-r from-amber-600 to-amber-700' : type === 'reverse' ? 'bg-gradient-to-r from-purple-600 to-purple-700' : 'bg-gradient-to-r from-emerald-600 to-emerald-700'"
              @click="commit"
            >
              <span v-if="busy">提交中…</span>
              <span v-else>{{ type === 'consume' ? '确认扣款' : type === 'recharge' ? '确认充值' : '确认冲正' }}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
    </ModalTransition>
  </div>
</template>

<script setup>
import SheetHandle from './SheetHandle.vue';
import ModalTransition from './ModalTransition.vue';
import { computed, nextTick, onScopeDispose, reactive, ref, shallowRef, watch } from 'vue';
import { CreditCard, TriangleAlert, X } from 'lucide-vue-next';
import { consumptionLineName, displayAbsoluteCents, displayCents, formatYuan, formatYuanAbs, suggestedGift, yuanCents } from '../relational-presentation.js';
import { createRecharge, createConsumption, createReversal, applyFinancialCommand } from '../ledger-domain.js';
import { consumptionSummary, prepareSale } from '../relational-sales.js';
import { sanitizeAmountInput } from './business-amount.js';
import { hasFinePointer } from './business-view.js';
import Keypad from './Keypad.vue';

const props = defineProps({
  workspace: { type: Object, required: true },
  scope: Object,
  type: { type: String, default: 'consume' },
  member: { type: Object, required: true },
  configuration: { type: Object, required: true },
  entry: Object,
  canManageServices: Boolean,
  offline: Boolean,
  memberNotesLabel: { type: String, default: '会员偏好与备注' }
});

const emit = defineEmits(['close', 'done', 'manage-services']);

const currentMember = shallowRef(props.member);
const currentConfiguration = shallowRef(props.configuration);
const servicePageSize = 9;
const serviceLimit = ref(servicePageSize), planLimit = ref(servicePageSize), serviceQuery = ref('');
const services = computed(() => currentConfiguration.value.services || []);
const visiblePlans = computed(() => currentConfiguration.value.rechargePlans?.slice(0, planLimit.value) || []);
const filteredServices = computed(() => {
  const query = serviceQuery.value.trim().toLowerCase();
  return query ? services.value.filter(item => item.name.toLowerCase().includes(query)) : services.value;
});
watch(serviceQuery, () => { serviceLimit.value = servicePageSize; });
const visibleServices = computed(() => filteredServices.value.slice(0, serviceLimit.value).map(item => {
  const price = formatYuan(item.priceCents);
  return { ...item, price, wide: item.name.length > 8 || price.length > 9 };
}));
const busy = ref(false);
const error = ref('');
const preview = ref(null);
const selectedItems = ref([]), textEditing = ref(false);
// 鼠标键盘环境：显示金额输入框、自动聚焦；触屏手机保持屏幕小键盘，不主动弹出软键盘。
const amountInputVisible = hasFinePointer();
const keypadExpanded = ref(false);
const manualEntry = ref(false), selectedList = ref(null);
const pickingServices = computed(() => !amountInputVisible && services.value.length > 0 && !manualEntry.value && !selectedItems.value.length);
const quantities = computed(() => new Map(selectedItems.value.map(row => [row.serviceId, row.quantity])));
const totalQuantity = computed(() => selectedItems.value.reduce((sum, row) => sum + row.quantity, 0));
const selectedSummary = computed(() => consumptionSummary({ items: selectedItems.value }));
function showSelected() {
  selectedList.value?.scrollIntoView?.({ block: 'nearest' });
}
function startManualInput() {
  manualEntry.value = true;
  textEditing.value = false;
}
const form = reactive({
  planId: '',
  pay: '',
  gift: '',
  note: '',
  allowDebt: false,
  payment: '微信'
});
const reverseReasons = ['录入金额错误', '选错会员', '重复录入', '客户退款'];

// Editing keeps the exact string and caret position. Only a fresh, valid parse
// may produce the amounts used by the review and its submission snapshot.
function parseRechargeAmounts() {
  const actualPayCents = yuanCents(form.pay, { positive: true });
  const settings = currentConfiguration.value?.rechargeSettings;
  const giftCents = !settings?.giftEnabled ? '0' : form.gift.trim() === ''
    ? suggestedGift(actualPayCents, settings) : yuanCents(form.gift);
  return { actualPayCents, giftCents };
}
const rechargeAmounts = computed(() => {
  try { return { ...parseRechargeAmounts(), error: '' }; }
  catch (cause) { return { error: cause.message }; }
});
const automaticGiftDisplay = computed(() => {
  try { return displayCents(suggestedGift(yuanCents(form.pay || '0'), currentConfiguration.value.rechargeSettings)); }
  catch { return '—'; }
});
const creditDisplay = computed(() => rechargeAmounts.value.error ? '—'
  : formatYuan(String(BigInt(rechargeAmounts.value.actualPayCents) + BigInt(rechargeAmounts.value.giftCents))));

let alive = true, slowTimer;
onScopeDispose(() => { alive = false; clearTimeout(slowTimer); });
// 表单内容变化：核对结果作废，并清掉「未提交」提示。
function invalidatePreview() {
  preview.value = null;
  form.allowDebt = false;
  discardHint.value = '';
}
watch(() => [form.planId, form.pay, form.gift, form.note, form.payment, currentMember.value, currentConfiguration.value], invalidatePreview, { flush: 'sync' });
watch(selectedItems, invalidatePreview, { flush: 'sync', deep: true });
watch(preview, value => { if (!value) form.allowDebt = false; }, { flush: 'sync' });

// 提交超过 12 秒仍无结果：给出不重复提交的退出路径（原单由账本待办与流水兜底核对）。
const slow = ref(false);
watch(busy, value => {
  clearTimeout(slowTimer); slow.value = false;
  if (value) slowTimer = setTimeout(() => { if (alive) slow.value = true; }, 12000);
});

const blockedReason = computed(() => {
  const state = props.workspace.state;
  if (props.offline) return '网络已断开，暂不能入账。联网后请重新核对。';
  if (!state.book) return '账本尚未打开，暂时不能入账。';
  if (state.pending) return '有一笔操作待确认，请先在页面顶部处理后再入账。';
  if (state.pendingError) return '账本待办读取失败，请稍后重试。';
  return '';
});
const blocked = computed(() => Boolean(blockedReason.value));
watch(() => props.offline, offline => {
  // An unsent draft is editable, but its confirmation and any debt consent
  // must be renewed. A submitted request is reconciled by its original ID.
  if (offline && !busy.value) invalidatePreview();
}, { flush: 'sync' });
// 按钮置灰时说明原因，而不是让用户猜。
const consumeHint = computed(() => blockedReason.value || (!form.pay ? (pickingServices.value ? '' : '输入扣款金额后即可核对。') : ''));
const rechargeHint = computed(() => blockedReason.value || (!form.pay ? '请输入实收金额，或点选上方快捷充值。' : ''));
const transactionError = cause => (cause?.message || '操作未完成，请重试。').replace('超出 BIGINT 范围', '超出支持的金额上限，请核对本次金额。');

const isConsumeDebt = computed(() => {
  if (props.type !== 'consume' || !form.pay) return false;
  try {
    const payCents = BigInt(yuanCents(form.pay, { positive: true }));
    const balanceCents = BigInt(currentMember.value.balanceCents);
    return balanceCents - payCents < 0n;
  } catch {
    return false;
  }
});

const isPreviewDebt = computed(() => {
  if (!preview.value) return false;
  return BigInt(preview.value.financial.balanceAfterCents) < 0n;
});
const debtConsentRequired = computed(() => props.type !== 'recharge' && isPreviewDebt.value);

const formatPhone = value => {
  if (!value) return '';
  const digits = value.replace(/\D/g, '');
  if (digits.length === 11) return digits.replace(/(\d{3})(\d{4})(\d{4})/, '$1 $2 $3');
  return value;
};

const invalidAmount = computed(() => props.type === 'consume' && !selectedItems.value.length && sanitizeAmountInput(form.pay) === null);
function onAmountInput(event) {
  if (selectedItems.value.length) return;
  const raw = event.target.value;
  form.pay = sanitizeAmountInput(raw) ?? raw;
  event.target.value = form.pay;
}
// 触屏软键盘弹起后把当前输入框滚到可见位置（键盘遮挡问题，需真机验证）。
function centerOnFocus(event) {
  if (amountInputVisible) return;
  const field = event.target;
  setTimeout(() => field?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }), 300);
}

function useManualAmount() {
  selectedItems.value = [];
  form.pay = '';
  startManualInput();
  nextTick(() => amountInputVisible && document.querySelector('.consume-amount-input-visible')?.focus());
}
function sumItems() {
  form.pay = selectedItems.value.length ? displayCents(String(selectedItems.value.reduce((sum, row) => sum + BigInt(row.unitPriceCents) * BigInt(row.quantity), 0n))) : '';
}
function changeQuantity(item, delta) {
  item.quantity = Math.max(0, Math.min(9999, item.quantity + delta));
  selectedItems.value = selectedItems.value.filter(row => row.quantity > 0);
  sumItems();
}
function applyServicePreset(item) {
  const row = selectedItems.value.find(row => row.serviceId === item.id);
  if (row?.quantity >= 9999 || (!row && selectedItems.value.length >= 100)) {
    error.value = row ? '单项最多 9999 次。' : '每笔最多 100 个服务项目。';
    return;
  }
  error.value = '';
  textEditing.value = false;
  manualEntry.value = false;
  if (row) changeQuantity(row, 1);
  else {
    selectedItems.value.push({ serviceId: item.id, name: item.name, unitPriceCents: item.priceCents, quantity: 1 });
    sumItems();
  }
}

function clearPlan() {
  form.planId = '';
  form.pay = '';
  form.gift = '';
}
function togglePlan(plan) {
  if (form.planId === plan.id) clearPlan();
  else {
    form.planId = plan.id;
    form.pay = displayCents(plan.payCents);
    form.gift = currentConfiguration.value?.rechargeSettings?.giftEnabled ? displayCents(plan.giftCents) : '';
  }
}

// 已填写内容时，误点背景不应直接丢弃；明确点 ✕ 才关闭（Esc / 返回键是主动操作，保持逐层关闭）。
const discardHint = ref('');
const isDirty = computed(() => Boolean(form.pay || form.gift || form.note || form.planId || selectedItems.value.length));

function onBackdropClick() {
  if (busy.value) return;
  if (preview.value) {
    preview.value = null;
  } else if (isDirty.value) {
    discardHint.value = '已填写的内容还没有提交。需要放弃请点右上角 ✕，或继续修改。';
  } else {
    emit('close');
  }
}
function requestClose() { if (!busy.value) emit('close'); }
function dismissPreview() { if (!busy.value) preview.value = null; }
// 提交已发出但迟迟没有结果：只离开界面，不撤销请求；结果以账本待办 / 流水为准。
function leaveWhileWaiting() { emit('close'); }

function goBack() {
  if (busy.value) return;
  if (preview.value) {
    preview.value = null;
    form.allowDebt = false;
  } else {
    emit('close');
  }
}

defineExpose({ goBack });

function review() {
  if (busy.value || blocked.value || invalidAmount.value) return;
  error.value = '';
  preview.value = null;
  form.allowDebt = false;
  try {
    const { type, entry } = props, member = currentMember.value, configuration = currentConfiguration.value;
    if (type !== 'reverse' && member.archivedAt) throw new Error('会员已归档，请重新打开档案核对。');
    const base = { memberId: member.id, type, expectedAccountVersion: member.accountVersion, expectedProfileVersion: member.version };
    let draft, financial;

    if (type === 'recharge') {
      if (!form.pay) throw new Error('请输入充值金额');
      const { actualPayCents, giftCents } = parseRechargeAmounts();
      draft = {
        ...base,
        actualPayCents,
        giftCents,
        configurationVersion: configuration.version,
        remark: form.note,
        ...(form.planId ? { planId: form.planId } : {}),
        payMethod: form.payment
      };
      financial = applyFinancialCommand(member.balanceCents, createRecharge(draft));
    } else if (type === 'consume') {
      if (!form.pay) throw new Error('请输入扣款金额');
      const unitPriceCents = yuanCents(form.pay, { positive: true });
      const items = selectedItems.value.length ? selectedItems.value.map(row => ({ ...row })) : [{ name: '自定义消费', unitPriceCents, quantity: 1 }];
      draft = {
        ...base,
        amountCents: unitPriceCents,
        items,
        itemsSummary: consumptionSummary({ items }),
        configurationVersion: configuration.version,
        remark: form.note,
        allowDebt: false
      };
      // Calculate the hypothetical balance without granting debt consent.
      financial = applyFinancialCommand(member.balanceCents, createConsumption({ ...draft, allowDebt: true }));
    } else {
      const reason = form.note.trim();
      if (!reason) throw new Error('请填写冲正原因，便于日后核对。');
      draft = { ...base, originalEntryId: entry.id, reason, allowDebt: false };
      financial = createReversal({ originalKind: entry.type, originalDeltaCents: entry.deltaCents, currentBalanceCents: member.balanceCents, allowDebt: true });
    }

    prepareSale(draft, configuration);
    preview.value = { draft, financial };
  } catch (cause) {
    error.value = transactionError(cause);
  }
}

async function commit() {
  if (!preview.value || busy.value || blocked.value || (debtConsentRequired.value && !form.allowDebt)) return;
  const draft = { ...preview.value.draft, ...(props.type !== 'recharge' ? { allowDebt: form.allowDebt === true } : {}) };
  busy.value = true;
  error.value = '';
  try {
    const result = await props.workspace.submit('command', draft, props.scope);
    if (alive) {
      if (result?.status) {
        if (result.status === 'rejected') props.workspace.state.financialMessage = '本次没有入账：' + result.failure.message + '。原单不会再执行，请核对后重新办理。';
        emit('close');
      }
      else emit('done', result, draft, currentMember.value);
    }
  } catch (cause) {
    if (!alive) return;
    preview.value = null;
    form.allowDebt = false;
    try {
      if (['MEMBER_VERSION_CHANGED', 'ACCOUNT_VERSION_CHANGED', 'WRITE_MEMBER_ARCHIVED', 'MEMBER_ARCHIVED'].includes(cause.code)) {
        const member = await props.workspace.read('getMember', currentMember.value.id);
        if (alive) {
          currentMember.value = member;
          error.value = '资料或余额已变化，请核对最新资料并重新确认。原操作已拒绝。原请求没有入账。';
        }
      } else if (cause.code === 'CONFIGURATION_VERSION_CHANGED') {
        const configuration = await props.workspace.read('getConfiguration');
        if (alive) {
          currentConfiguration.value = configuration;
          clearPlan();
          selectedItems.value = [];
          serviceQuery.value = '';
          manualEntry.value = textEditing.value = false;
          error.value = '成交规则已变化，请按最新价格和赠送规则重新确认。';
        }
      } else {
        error.value = transactionError(cause);
      }
    } catch (refreshError) {
      if (alive) error.value = transactionError(cause) + '。未能读取最新数据：' + refreshError.message;
    }
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.consume-sheet .consume-amount-panel { padding: 12px 16px; background: #fffbf3; border: 1px solid #f2dfc6; }
.consume-sheet-debt .consume-amount-panel { background: #fff5f5; border-color: #f3b5bf; }
.consume-sheet .consume-amount-panel .consume-amount-input,
.consume-sheet .consume-amount-display { font-size: clamp(26px,7vw,34px); font-weight: 750; line-height: 1.25; font-variant-numeric: tabular-nums; }
.consume-amount-input { display: none; width: 100%; min-width: 0; }
.consume-sheet .consume-amount-input-visible { display: block; }
.consume-amount-input::placeholder { color: #96795c; }
.consume-sheet .consume-amount-panel:has(input:focus) { border-color: #be701f; box-shadow: 0 0 0 3px #d990351a; }
.consume-sheet .consume-amount-panel input.consume-amount-input:focus-visible { outline: none; }
.toggle-keypad { display: none; }
.consume-sheet .consume-review { width: 100%; display: none; min-height: 48px; border-radius: 12px; color: white; font-weight: 700; background: #a24a0c; }
.consume-sheet .consume-review.consume-review-active { display: block; }
.consume-sheet-debt .consume-review { background: #b42441; }
.consume-sheet .consume-review:disabled { opacity: 1; background: #e5eae8; color: #52635e; }
.consume-sheet .service-presets { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 8px; }
.consume-sheet .service-picker { margin-block: 8px 14px; }
.consume-sheet .service-search { min-height: 44px; width: 100%; padding: 8px 12px; border: 1px solid #c8d7d2; border-radius: 11px; font-size: 16px; margin-bottom: 8px; }
.service-more, .reset-plan { color: #096451; min-height: 42px; font-weight: 650; font-size: 13px; }
.service-more { width: 100%; }
.service-tip { font-size: 14px; color: #546864; padding: 10px 0; }
.service-picker > div:first-child { min-height: 44px; }
.service-picker small { font-size: 12px; font-weight: 500; }
.service-instruction { display: flex; align-items: center; min-height: 40px; padding: 6px 0 0; border-top: 1px solid #eedfc8; margin: 0; font-size: 13px; color: #715636; }
.consume-sheet .picked-summary { min-height: 40px; display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; padding: 6px 0 0; border-top: 1px solid #eedfc8; font-weight: 650; color: #7a380d; font-size: 14px; }
.picked-summary span:first-child { text-align: left; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.picked-summary span:last-child { font-size: 13px; white-space: nowrap; color: #096451; }
.consume-sheet .consume-amount-panel > div:first-child button { color: #086650; font-size: 13px; min-height: 40px; padding: 4px 9px; background: #e0f4ec; border-radius: 9px; }
.consume-sheet .consume-amount-panel > div:first-child { min-height: 34px; }
.consume-sheet .service-preset-name { font-size: 14px; line-height: 1.35; overflow-wrap: anywhere; }
.consume-sheet .sale-items { background: #f6f9f8; border-radius: 12px; margin-block: 10px; padding-inline: 10px; }
.consume-sheet .sale-items li:last-child { border: none; }
.sale-items li > span, .sale-review-items li { min-width: 0; overflow-wrap: anywhere; }
.sale-review-items li strong { flex: none; }
.sale-item-quantity button { color: #095d50; background: white; font-size: 19px; }
.recharge-options button { min-width: 0; overflow-wrap: anywhere; }
.recharge-options button:not([aria-pressed="true"]):active { background: #e3f5ed; }
.consume-sheet .service-preset:not([aria-pressed="true"]):active { background: #fff1dd; }
.recharge-options button:only-child { grid-column: span 2; display: flex; align-items: center; gap: 12px; }
.recharge-options button[aria-pressed="true"] { background: #e4f6ee; border-color: #16826d; color: #07644e; box-shadow: inset 0 0 0 1px #16826d; }
.recharge-content .recharge-totals { border-radius: 12px; padding: 12px; background: #eff8f4; }
.recharge-footer button:disabled { background: #e5eae8; color: #52635e; opacity: 1; box-shadow: none; }
.consume-sheet .service-preset { border-radius: 11px; display: flex; flex-direction: column; justify-content: center; align-items: start; gap: 3px; min-width: 0; min-height: 66px; padding: 10px; color: #203832; background: #f7faf9; border: 1px solid #dce6e2; }
.consume-sheet .service-preset.service-wide { grid-column: 1 / -1; flex-direction: row; align-items: center; justify-content: space-between; gap: 10px; }
.consume-sheet .service-preset-price { display: flex; flex-wrap: wrap; gap: 4px; }
.service-preset-price span { font-size: 12px; color: #874213; }
.consume-sheet .service-preset[aria-pressed="true"] { box-shadow: inset 0 0 0 1px #b76217; background: #fff1dc; color: #863b0a; border-color: #b76217; }
@media (hover: hover) and (pointer: fine) {
  .consume-sheet .service-preset:hover { border-color: #b76217; }
}
.service-preset .service-preset-price { color: #994810; font-size: 15px; }
.consume-sheet .sale-items li, .sale-review-items li { display: flex; justify-content: space-between; gap: 8px; align-items: center; }
.sale-item-quantity { display: flex; align-items: center; gap: 10px; }
.sale-item-quantity button { width: 44px; min-height: 44px; border: 1px solid #dce4e1; border-radius: 10px; }
.recharge-sheet .recharge-totals { color: #52635d; font-size: 14px; }
.recharge-totals strong { color: #086651; font-size: 19px; }
.recharge-sheet .recharge-input-box .recharge-currency-input { font-size: 21px; font-weight: 700; }
.sale-review { --tone: #087661; max-height: calc(100dvh - 48px); overflow-y: auto; overscroll-behavior: var(--scroll-boundary, contain); }
.sale-review-consume { --tone: #a2490d; }
.sale-review-reverse { --tone: #7636b0; }
.sale-review-debt { --tone: #b42342; border: 2px solid var(--tone); }
.sale-review .feedback-amount { padding: 16px; background: #f8faf9; border: 1px solid #e1e9e6; color: #344941; border-radius: 14px; font-size: 14px; }
.sale-review-debt .feedback-amount { background: #fff6f6; border-color: #f6c9d1; }
.sale-review .feedback-amount > div { gap: 4px 10px; flex-wrap: wrap; }
.sale-review .feedback-amount strong { overflow-wrap: anywhere; text-align: right; font-variant-numeric: tabular-nums; }
.sale-review-note { max-width: 70%; white-space: pre-wrap; }
.sale-review .sale-review-amount strong { font-size: 26px; color: var(--tone); }
.sale-review .sale-review-balance strong { font-size: 18px; }
.sale-review .sale-review-actions button:last-child { background: var(--tone); box-shadow: none; }
.sale-review-actions button:first-child { background: white; }
@media (max-width: 1023px) {
  .app-modal-backdrop .consume-sheet, .app-modal-backdrop .recharge-sheet { height: min(92dvh,860px); }
  .app-modal-backdrop .consume-sheet:has(.service-picker):not(:has(.consume-keypad)), .app-modal-backdrop .recharge-sheet { height: min(84dvh,760px); }
  .app-modal-backdrop :is(.consume-header,.recharge-header) { padding: 8px 14px; }
  .app-modal-backdrop :is(.consume-content,.recharge-content) { padding-inline: 14px; overscroll-behavior: var(--scroll-boundary, contain); }
  .consume-content > label > span, .recharge-content label > span, .service-picker > div:first-child > span { font-size: 14px; color: #354e49; }
  .app-modal-backdrop :is(.consume-footer,.recharge-footer) { padding: 10px 12px max(10px,var(--safe-bottom,0px)); }
  .recharge-content > p:first-child { margin-bottom: 12px; }
  .app-modal-backdrop .recharge-footer button { border-radius: 12px; font-size: 16px; box-shadow: none; }
  .app-modal-backdrop .recharge-footer button:not(:disabled) { background: #087862; }
  .app-modal-backdrop .consume-footer :deep(.keypad-confirm span) { max-width: none; font-size: 14px; letter-spacing: 0; white-space: nowrap; }
  .app-modal-backdrop .consume-footer :deep(.keypad-confirm) { padding-inline: 0; }
  .consume-sheet .consume-amount-panel { padding: 6px 12px 9px; }
  .consume-sheet .consume-amount-display { font-size: 32px; }
  .consume-sheet .consume-amount-panel button.consume-amount-display { text-align: left; flex: 1; }
  .consume-sheet .service-picker .manage-services-btn { padding-inline: 10px; font-size: 13px; border: none; }
}
@media (max-width: 360px) {
  .consume-sheet .service-presets, .recharge-options { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .app-modal-backdrop .consume-footer :deep(.keypad-confirm span) { font-size: 13px; }
  .recharge-content [role="radiogroup"] .grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
}
@media (max-height: 680px) {
  .app-modal-backdrop .consume-sheet:has(.service-picker):not(:has(.consume-keypad)), .app-modal-backdrop .consume-sheet, .app-modal-backdrop .recharge-sheet { height: 97dvh; }
  .consume-sheet .consume-amount-panel { margin-block: 4px; }
  .consume-sheet .consume-amount-display { font-size: 26px; }
  .consume-sheet .consume-amount-panel > div:first-child { min-height: 24px; }
  .service-instruction { display: none; }
  .consume-sheet .consume-amount-panel > div:first-child button { min-height: 36px; }
  .app-modal-backdrop .consume-footer :deep(.keypad-key) { height: 44px; }
}
@media (min-width: 1024px) {
  .consume-sheet .consume-header, .recharge-sheet .recharge-header { padding: 16px 20px; }
  .consume-sheet .consume-content, .recharge-sheet .recharge-content { padding-inline: 20px; }
  .consume-sheet .consume-amount-panel { margin: 12px 20px; }
  .consume-sheet .consume-footer { padding: 14px 20px; }
  .consume-sheet .consume-content { min-height: 0; }
  .consume-sheet .consume-keypad :deep(.keypad-key) { min-height: 44px; }
  .consume-sheet .consume-keypad :deep(.keypad-confirm span) { max-width: none; white-space: nowrap; font-size: 15px; }
}
@media (min-width: 1024px) and (pointer:fine) {
  .toggle-keypad { display: block; min-height: 26px; color: #086651; font-weight: 650; }
  .app-modal-backdrop .consume-sheet:has(.consume-amount-input-visible) { height: auto; }
  .consume-sheet:not(.keypad-expanded):has(.consume-amount-input-visible) .consume-keypad { display: none; }
  .consume-sheet:not(.keypad-expanded):has(.consume-amount-input-visible) .consume-review { display: block; }
}
@media (max-height: 480px) {
  .sale-review.feedback-dialog { padding: 12px 16px; }
  .sale-review .sale-review-icon { display: none; }
  .sale-review h3 { margin-top: 0; }
  .sale-review .feedback-amount { padding: 8px 12px; margin-top: 8px; }
  .sale-review .sale-review-actions { margin-top: 10px; }
  .toggle-keypad, .consume-sheet .consume-keypad { display: none; }
  .consume-sheet .consume-review { display: block; }
  .consume-sheet .consume-amount-input:not([readonly]) { display: block; }
  .consume-sheet button.consume-amount-display { display: none; }
  .consume-sheet .consume-amount-input[readonly] { display: none; }
  .consume-sheet span.consume-amount-display { display: block; }
}
</style>
