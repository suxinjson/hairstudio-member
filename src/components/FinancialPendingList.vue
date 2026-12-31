<template>
  <section class="book-panel book-stack" aria-label="资金原单核对" :aria-busy="busy">
    <div class="book-actions book-between"><h3>资金原单核对<span v-if="rows.length">（{{ rows.length }}）</span></h3><button type="button" :disabled="busy" @click="refresh">查询待办</button></div>
    <p v-if="!rows.length">暂无待核对资金原单。</p>
    <article v-for="row in rows" :key="row.id" class="financial-pending book-stack">
      <strong>{{ row.response?.review?.memberName || '会员原单' }} · {{ label(row.command.type) }} ¥{{ amount(row) }}</strong>
      <p v-if="row.command.type === 'consume'" class="break-all">{{ consumptionLabel(row.command) }}</p>
      <p v-if="row.response?.status === 'committed'">这笔已经完成，本次没有再次记账。该笔完成后余额 ¥{{ displayCents(row.response.result.balanceAfterCents) }}。</p>
      <p v-else-if="row.response?.status === 'cancelled'">本次已取消，没有入账。<span v-if="row.response.linkedEntryId">已关联核对流水 {{ row.response.linkedEntryId }}。</span></p>
      <p v-else-if="row.response?.status === 'expired'">本次待办已到期，不会再执行。</p>
      <p v-else-if="row.response?.status === 'rejected'">本次没有入账：{{ row.response.failure?.message }}。原单不会再执行。</p>
      <p v-else-if="row.generationChanged">原单属于恢复前的账本，请保留原号核对；不会提交到新账本。</p>
      <p v-else-if="row.observation === 'unknown'">{{ row.action === 'cancel' ? '取消结果待核对。' : '这笔结果待核对，尚不能确定是否完成。' }}请先按原号查询，避免重新发起。</p>
      <p v-else>本次尚未执行。请核对近期操作，再决定继续或取消。</p>
      <p class="financial-id selectable">原单：{{ row.id }}</p>
      <div class="book-actions">
        <button v-if="row.response?.status === 'committed' || row.response?.linkedEntryId" type="button" :disabled="busy" @click="$emit('view-ledger', row.command.memberId, row.response?.review?.memberName)">查看对应会员流水</button>
        <button v-if="terminal(row)" type="button" :disabled="busy" @click="dismiss(row.id)">知道了</button>
        <template v-else-if="!row.generationChanged">
          <button type="button" :disabled="busy" @click="act(row.id, 'query')">查询这笔结果</button>
          <button v-if="row.observation === 'unknown'" type="button" :disabled="busy" @click="act(row.id, 'retry')">按原号恢复</button>
          <button v-else type="button" :disabled="busy" @click="act(row.id, 'review')">核对后继续</button>
          <button type="button" :disabled="busy" @click="act(row.id, 'cancel')">取消本次</button>
          <button v-if="row.command.type !== 'reverse'" type="button" :disabled="busy" @click="findExisting(row)">已经办理，核对已有流水</button>
        </template>
      </div>
      <div v-if="matchingId === row.id" class="book-stack">
        <label>选择实际已完成的流水<select v-model="selectedEntry"><option value="">请选择并核对时间与金额</option><option v-for="entry in candidates" :key="entry.id" :value="entry.id">{{ time(entry.occurredAt) }} · ¥{{ displayCents(entry.type === 'recharge' ? entry.actualPayCents : String(-BigInt(entry.deltaCents))) }} · {{ entry.type === 'consume' ? consumptionLabel(entry) : entry.remark || entry.id }}</option></select></label>
        <p>确认后将取消本次未执行意图，并关联所选流水；不会再次记账。</p>
        <button type="button" :disabled="busy || !selectedEntry" @click="link(row.id)">已核实，关联这笔并取消本次</button>
      </div>
    </article>
    <div role="status" aria-live="polite"><p v-if="message || workspace.state.financialError">{{ message || workspace.state.financialError }}</p></div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue';
import { consumptionLabel, displayCents } from '../relational-presentation.js';
const props = defineProps({ workspace: { type: Object, required: true } });
defineEmits(['view-ledger']);
const rows = computed(() => props.workspace.state.financialRows ?? []), busy = ref(false), message = ref('');
const matchingId = ref(''), candidates = ref([]), selectedEntry = ref('');
const time = value => new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
const label = type => ({ consume: '扣款', recharge: '充值实收', reverse: '冲正' })[type];
const amount = row => displayCents(row.command.type === 'recharge' ? row.command.actualPayCents : row.command.amountCents ?? '0');
const terminal = row => ['committed', 'cancelled', 'expired', 'rejected'].includes(row.response?.status);
async function run(action) { busy.value = true; message.value = ''; try { await action(); } catch (error) { message.value = error.message; } finally { busy.value = false; } }
function refresh() { return run(() => props.workspace.financial.refresh()); }
function dismiss(id) { return run(() => props.workspace.financial.dismiss(id)); }
function act(id, action) { return run(async () => {
  const value = await props.workspace.financial[action](id);
  if (value?.entryId) message.value = '已查到这笔完成，本次没有再次记账。';
}); }
function findExisting(row) { return run(async () => {
  const page = await props.workspace.read('listLedger', { memberId: row.command.memberId, limit: 100 });
  candidates.value = page.items.filter(entry => !entry.reversed && entry.type === row.command.type && (entry.type === 'consume'
    ? -BigInt(entry.deltaCents) === BigInt(row.command.amountCents) : entry.actualPayCents === row.command.actualPayCents && entry.giftCents === (row.command.giftCents ?? '0')));
  matchingId.value = row.id; selectedEntry.value = '';
  if (!candidates.value.length) message.value = '最近流水中没有匹配记录，请先到财务流水核对，勿重复记账。';
}); }
function link(id) { return run(async () => { await props.workspace.financial.link(id, selectedEntry.value); matchingId.value = ''; }); }
</script>

<style scoped>
.financial-pending { padding: 14px; border: 1px solid #cbd5e1; border-radius: 12px; }
.financial-id { font-size: 11px; overflow-wrap: anywhere; color: #64748b; }
</style>
