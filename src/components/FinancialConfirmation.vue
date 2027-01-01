<template>
  <Teleport to="#app">
    <ModalTransition>
    <div v-if="review" class="app-modal-backdrop financial-mask" @click.self="close">
      <section class="app-modal-surface financial-dialog book-stack" role="dialog" aria-modal="true" aria-labelledby="financial-confirm-title">
        <SheetHandle :disabled="busy" @dismiss="close" />
        <div class="sheet-scroll">
          <h2 id="financial-confirm-title" ref="heading" tabindex="-1" data-initial-focus>{{ review.type === 'recharge' ? '请核对本次收款与充值' : review.type === 'reverse' ? '请核对本次冲正' : '请核对本次扣款' }}</h2>
          <p><strong>{{ review.review?.memberName || '会员' }}</strong><span v-if="review.review?.phoneTail">（手机尾号 {{ review.review.phoneTail }}）</span></p>
          <p v-if="review.type === 'consume' && review.command" class="break-all">本次消费 · {{ consumptionLabel(review.command) }}</p>
          <template v-if="review.review">
            <p v-if="review.review.recentCount">这位会员近三分钟已有 {{ review.review.recentCount }} 笔同类操作，请确认本次是另一笔真实{{ review.type === 'recharge' ? '收款' : '消费' }}。</p>
            <ul class="financial-recent">
              <li v-for="entry in review.review.recent" :key="entry.entryId">
                {{ time(entry.occurredAt) }} · {{ entry.operator }} · {{ entry.type === 'recharge' ? '充值实收' : '扣款' }} ¥{{ amount(entry.type === 'recharge' ? entry.actualPayCents : entry.deltaCents) }}
                <span v-if="entry.type === 'recharge' && entry.giftCents !== '0'">，赠送 ¥{{ displayCents(entry.giftCents) }}</span>
                <strong v-if="entry.reversed">（已冲正）</strong>
              </li>
            </ul>
            <p><strong>本次尚未{{ review.type === 'recharge' ? '充值入账' : review.type === 'reverse' ? '冲正入账' : '扣款' }}。</strong></p>
            <p v-if="review.type === 'recharge'">本次实收 ¥{{ displayCents(review.command.actualPayCents) }}，赠送 ¥{{ displayCents(review.command.giftCents || '0') }}。请核实另有一笔实际收款。</p>
            <p v-else-if="review.type === 'consume'">本次准备扣 ¥{{ amount(review.review.deltaCents) }}。</p>
            <p v-else>本次冲正将{{ BigInt(review.review.deltaCents) > 0n ? '返还' : '扣回' }} ¥{{ amount(review.review.deltaCents) }}。</p>
            <p>当前余额 ¥{{ displayCents(review.review.balanceBeforeCents) }}，继续后余额 ¥{{ displayCents(review.review.balanceAfterCents) }}。</p>
            <p v-if="sameAmount">本次金额与最近一笔相同，请留意是否重复录入。</p>
          </template>
          <p v-if="offline" role="status">当前离线，联网后请在提醒中心按原单核对，避免重复办理。</p>
          <p v-if="error" class="book-alert" role="alert">{{ error }}</p>
          <div class="book-actions">
            <button type="button" :disabled="busy || offline" @click="act('cancel')">取消本次</button>
            <button v-if="review.confirmationToken" type="button" class="book-primary" :disabled="busy || offline" @click="act('confirm')">{{ review.type === 'recharge' ? '已核实另一笔收款，继续充值' : review.type === 'reverse' ? '已核对，确认冲正' : '这是另一笔，继续扣 ¥' + amount(review.review.deltaCents) }}</button>
            <button v-else type="button" class="book-primary" :disabled="busy || offline" @click="act('review')">重新核对</button>
            <button type="button" :disabled="busy" @click="close">稍后到提醒中心处理</button>
          </div>
        </div>
      </section>
    </div>
    </ModalTransition>
  </Teleport>
</template>

<script setup>
import SheetHandle from './SheetHandle.vue';
import ModalTransition from './ModalTransition.vue';
import { computed, nextTick, ref, watch } from 'vue';
import { consumptionLabel, displayCents, displayAbsoluteCents } from '../relational-presentation.js';
const props = defineProps({ offline: Boolean, workspace: { type: Object, required: true } });
const review = computed(() => props.workspace.state.financialReview), busy = ref(false), error = ref(''), heading = ref(null);
const amount = value => displayAbsoluteCents(value);
const time = value => new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
const sameAmount = computed(() => {
  const value = review.value, recent = value?.review?.recent?.[0];
  return recent && (value.type === 'recharge' ? recent.actualPayCents === value.command.actualPayCents
    : recent.deltaCents === value.review.deltaCents);
});
watch(() => review.value?.commandId, async () => { error.value = ''; await nextTick(); heading.value?.focus(); });
function close() { if (!busy.value) props.workspace.financial.closeReview(); }
async function act(action) {
  if (busy.value || props.offline || !review.value) return;
  busy.value = true; error.value = '';
  const shown = review.value, id = shown.commandId;
  const approval = action === 'confirm' ? { reviewVersion: shown.reviewVersion, confirmationToken: shown.confirmationToken } : undefined;
  try {
    const result = await props.workspace.financial[action](id, approval);
    if (result?.entryId) props.workspace.state.financialMessage = '已查到这笔完成，本次没有重复记账。该笔完成后余额 ¥' + displayCents(result.balanceAfterCents) + '，可在流水中核对。';
    else if (result?.status === 'awaiting_confirmation' && action === 'confirm') error.value = '核对信息已更新，本次尚未执行，请按最新内容再次确认。';
    else if (result?.status === 'cancelled') props.workspace.state.financialMessage = '本次已取消，没有入账。';
    else if (result?.status === 'expired') props.workspace.state.financialMessage = '这笔待办已到期，原单不会再执行。如仍需办理，请核对后重新发起。';
    else if (result?.status === 'rejected') props.workspace.state.financialMessage = '这笔没有入账：' + result.failure.message + '。原单不会再执行，请核对后重新办理。';
  } catch (cause) { error.value = cause.message + '。请到提醒中心（顶部铃铛）按原单查询结果，避免重新发起。'; }
  finally { busy.value = false; }
}
</script>

<style scoped>
.financial-mask { position: fixed; inset: 0; z-index: 120; background: #0f172a99; display: grid; align-items: center; justify-items: center; padding: 16px; }
.financial-dialog { width: min(100%, 540px); max-height: 90dvh; overflow: auto; padding: 22px; border-radius: 20px; background: white; box-shadow: 0 20px 60px #0003; }
.financial-dialog h2 { margin: 0; font-size: 20px; font-weight: 800; }
.financial-recent { padding-left: 18px; font-size: 13px; color: #475569; }
.financial-recent li + li { margin-top: 8px; }
/* 弹窗被 Teleport 到 #app，落在 .app-shell / .book-panel 之外，按钮样式必须自带（A-08）。 */
.financial-dialog .book-actions { display: flex; flex-direction: column; gap: 10px; margin-top: 4px; }
.financial-dialog .book-actions button { display: flex; align-items: center; justify-content: center; width: 100%; min-height: 48px; padding: 10px 16px; border: 1px solid #cbd5e1; border-radius: 12px; background: #fff; color: #334155; font-size: 15px; font-weight: 600; line-height: 1.35; text-align: center; cursor: pointer; }
@media (hover: hover) and (pointer: fine) {
  .financial-dialog .book-actions button:hover:not(:disabled) { background: #f1f5f9; border-color: #94a3b8; }
}
.financial-dialog .book-actions button.book-primary { border-color: #105949; background: #167c68; color: #fff; font-weight: 700; }
@media (hover: hover) and (pointer: fine) {
  .financial-dialog .book-actions button.book-primary:hover:not(:disabled) { background: #116252; }
}
.financial-dialog .book-actions button:disabled { opacity: 0.5; cursor: not-allowed; }
.financial-dialog .book-actions button:focus-visible { outline: 3px solid #167c68; outline-offset: 2px; }
.financial-dialog .book-alert { padding: 10px 12px; border: 1px solid #fce8b3; border-radius: 12px; background: #fffbf0; color: #7a3e00; }
</style>
