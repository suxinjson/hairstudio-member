<template>
  <details class="book-panel book-stack" @toggle="closed">
    <summary>新空账本 · 期初余额</summary>
    <p>把旧账本结转过来的会员余额一次性导入新账本。需要两样东西：旧账本停写后导出的会员文件，以及这份文件的两个校验码（SHA-256，由导出文件的人提供）。期初余额不是充值，不计入收入。</p>
    <p v-if="pending" class="book-break" role="status">上次导入没有确认完成：原批次 {{ pending.batchId }} · 账本版本 {{ pending.ledgerEpoch }}。{{ stale ? '账本已经换了新版本，这一批不能再继续，请保留原文件并交给店主核对。' : '请重新选择同一份文件，并填入原来的两个校验码，系统会按原批次继续。' }}</p>
    <div class="book-fields">
      <label>来源校验码（SHA-256）<input v-model.trim="sourceDigest" maxlength="64" autocomplete="off" spellcheck="false" aria-describedby="opening-digest-hint" :disabled="working || stale" @input="lowerDigests"></label>
      <label>内容校验码（SHA-256）<input v-model.trim="payloadDigest" maxlength="64" autocomplete="off" spellcheck="false" aria-describedby="opening-digest-hint" :disabled="working || stale" @input="lowerDigests"></label>
    </div>
    <!-- 选文件按钮置灰时说明原因 -->
    <p id="opening-digest-hint" class="book-hint" :role="digestProblem ? 'alert' : 'status'">{{ digestHint }}</p>
    <button v-if="native" type="button" :disabled="!canRead" @click="choose()">选择并核对期初文件</button>
    <label v-else>选择并核对期初文件<input type="file" accept=".json,application/json" :disabled="!canRead" @change="selected"></label>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="message" role="status">{{ message }}</p>
    <div v-if="review" class="book-stack">
      <p class="book-break">目标门店 {{ workspace.state.book.storeId }} · 账本版本 {{ review.ledgerEpoch }} · 批次 {{ review.batchId }}</p>
      <p>{{ review.memberCount }} 人 · 储值合计 {{ formatYuan(review.positiveBalanceCents) }} · 欠款合计 {{ formatYuan(review.negativeBalanceCents) }} · 净额 {{ formatYuan(review.netBalanceCents) }} · 负余额 {{ review.negativeBalanceCount }} 人 · 零余额 {{ review.zeroBalanceCount }} 人</p>
      <!-- 会员多时分页显示，并可按姓名 / 电话 / 编号查找或只看欠款，方便逐人核对 -->
      <div class="book-fields">
        <label>在核对名单中查找<input v-model.trim="rowFilter" type="search" maxlength="64" autocomplete="off" placeholder="姓名、电话或编号" @input="rowPage = 0"></label>
        <label>显示范围<select v-model="onlyNegative" @change="rowPage = 0"><option :value="false">全部会员</option><option :value="true">只看欠款（负余额）</option></select></label>
      </div>
      <ol class="book-list" :start="rowPage * ROW_PAGE + 1">
        <li v-for="row in visibleRows" :key="row.id" class="book-break">
          <strong>{{ row.name }} · {{ formatYuan(row.balanceCents) }}</strong>
          <p>编号 {{ row.id }}{{ row.sourceMemberId && row.sourceMemberId !== row.id ? ' · 原编号 ' + row.sourceMemberId : '' }} · {{ row.phone || '未留手机号' }}</p>
          <p v-if="row.notes || row.tags.length">{{ row.notes }} {{ row.tags.join('、') }}</p>
        </li>
      </ol>
      <p v-if="!filteredRows.length" class="book-hint">没有符合条件的会员。</p>
      <div v-if="rowPages > 1" class="book-actions">
        <button type="button" :disabled="rowPage === 0" @click="rowPage--">上一页</button>
        <span role="status">第 {{ rowPage + 1 }} / {{ rowPages }} 页 · 共 {{ filteredRows.length }} 人</span>
        <button type="button" :disabled="rowPage >= rowPages - 1" @click="rowPage++">下一页</button>
      </div>
      <label class="book-inline"><input v-model="approved" type="checkbox" :disabled="working">旧账本已停写，已逐人核对档案和余额并验证外部备份</label>
      <button type="button" class="book-primary" :disabled="!approved || working || blocked || stale" @click="submit">确认导入期初</button>
      <p v-if="!approved" class="book-hint">勾选上方确认后才能导入。</p>
    </div>
  </details>
</template>
<script setup>
import { computed, onScopeDispose, ref, shallowRef } from 'vue';
import { androidBackupDocuments } from '../android-backup-documents.js';
import { createOpeningFiles, OPENING_FILE_LIMIT } from '../relational-openings.js';
import { formatYuan } from '../relational-presentation.js';
const props = defineProps({ workspace: { type: Object, required: true }, native: Boolean });
const files = createOpeningFiles(props.workspace);
const review = shallowRef(null), pending = shallowRef(null);
const working = ref(false), error = ref(''), message = ref(''), approved = ref(false);
const sourceDigest = ref(''), payloadDigest = ref('');
const rowFilter = ref(''), onlyNegative = ref(false), rowPage = ref(0);
const ROW_PAGE = 100;
const DIGEST = /^[a-f0-9]{64}$/;
const blocked = computed(() => Boolean(props.workspace.state.busy || props.workspace.state.pending || props.workspace.state.pendingError));
const stale = computed(() => pending.value && pending.value.ledgerEpoch !== props.workspace.state.book?.ledgerEpoch);
const digestsValid = computed(() => DIGEST.test(sourceDigest.value) && DIGEST.test(payloadDigest.value));
const canRead = computed(() => !working.value && !blocked.value && !stale.value && digestsValid.value);
// 按钮不可用的原因：校验码格式不对 / 账本忙 / 已换版本，逐条说清。
const digestProblem = computed(() => {
  if (!sourceDigest.value && !payloadDigest.value) return '';
  const bad = [['来源校验码', sourceDigest.value], ['内容校验码', payloadDigest.value]].filter(([, value]) => !DIGEST.test(value));
  return bad.length ? bad.map(([label, value]) => label + (value ? `还差 ${Math.max(0, 64 - value.length)} 位或含有非法字符` : '还没填写')).join('；') + '。校验码是 64 位的 0–9、a–f 字符，大写会自动转成小写。' : '';
});
const digestHint = computed(() => {
  if (stale.value) return '账本已换版本，当前不能继续这一批。';
  if (blocked.value) return '账本正忙或有待确认的操作，暂时不能核对期初文件。';
  if (digestProblem.value) return digestProblem.value;
  if (!sourceDigest.value && !payloadDigest.value) return '先填写上面两个校验码（64 位十六进制），再选择期初文件。';
  return '校验码格式正确，可以选择期初文件。';
});
const filteredRows = computed(() => {
  const needle = rowFilter.value.trim().toLowerCase();
  return (review.value?.members || []).filter(row => (!onlyNegative.value || BigInt(row.balanceCents) < 0n)
    && (!needle || [row.name, row.phone, row.id, row.sourceMemberId].some(value => String(value || '').toLowerCase().includes(needle))));
});
const rowPages = computed(() => Math.max(1, Math.ceil(filteredRows.value.length / ROW_PAGE)));
const visibleRows = computed(() => filteredRows.value.slice(rowPage.value * ROW_PAGE, (rowPage.value + 1) * ROW_PAGE));
let live = true;
function reset() { files.clear(); review.value = null; approved.value = false; error.value = ''; message.value = ''; rowFilter.value = ''; onlyNegative.value = false; rowPage.value = 0; }
// 摘要大小写不敏感：在电脑上用 Get-FileHash 得到的是大写，粘贴后自动转成小写。
function lowerDigests() { sourceDigest.value = sourceDigest.value.toLowerCase(); payloadDigest.value = payloadDigest.value.toLowerCase(); reset(); }
function refresh() { try { pending.value = files.pending(); } catch (cause) { error.value = cause.message; } }
refresh();
if (pending.value) { sourceDigest.value = pending.value.sourceDigest; payloadDigest.value = pending.value.payloadDigest; }
onScopeDispose(() => { live = false; files.clear(); });
function closed(event) { if (!event.currentTarget.open && !working.value) reset(); }
function selected(event) { const file = event.target.files?.[0]; event.target.value = ''; if (file) void choose(file); }
async function choose(file) {
  if (!canRead.value) return;
  reset(); working.value = true;
  try {
    let content;
    if (props.native) {
      const value = await androidBackupDocuments().open({ maxBytes: OPENING_FILE_LIMIT });
      if (value.status === 'cancelled') return;
      content = value.content;
    } else {
      if (!file || file.size < 1 || file.size > OPENING_FILE_LIMIT) throw new Error('期初文件为空或超出 4 MiB 上限');
      content = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    }
    if (!live) return;
    const value = await files.review(content, { sourceDigest: sourceDigest.value, payloadDigest: payloadDigest.value });
    if (live) review.value = value;
  } catch (cause) { if (live) error.value = cause.message; }
  finally { if (live) { working.value = false; refresh(); } }
}
async function submit() {
  if (!review.value || !approved.value || working.value || blocked.value || stale.value) return;
  working.value = true; error.value = '';
  try {
    const result = await files.submit();
    if (live) { reset(); message.value = '原期初批次已确认：' + result.memberCount + ' 人。'; }
  } catch (cause) { if (live) { approved.value = false; error.value = cause.message; } }
  finally { if (live) { working.value = false; refresh(); } }
}
</script>
