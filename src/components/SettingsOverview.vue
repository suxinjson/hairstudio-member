<template>
  <div class="space-y-4">
    <!-- 分类菜单列表 -->
    <section v-for="group in groups" :key="group.title" class="settings-category">
      <h3 class="text-xs font-black text-slate-500 uppercase tracking-wider mb-2 px-1">{{ group.title }}</h3>
      <div class="settings-menu bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden">
        <button
          v-for="entry in group.items"
          :key="entry.page"
          type="button"
          :aria-label="entry.title"
          :aria-current="entry.page === activePage ? 'page' : undefined"
          :aria-describedby="describedBy(entry)"
          @click="emit('navigate', entry.page)"
          class="settings-menu-item flex items-center gap-3.5 w-full p-4 text-left hover:bg-slate-50 active:bg-slate-100 transition-colors border-b last:border-b-0 border-slate-100 btn-press"
          :class="{ 'settings-menu-item-active': entry.page === activePage }"
        >
          <span class="settings-entry-icon text-2xl w-8 text-center shrink-0" aria-hidden="true"><component v-if="icons[entry.icon]" :is="icons[entry.icon]" :size="21" /><span v-else>{{ entry.icon }}</span></span>
          <div class="settings-entry-copy flex-1 min-w-0">
            <strong class="block text-sm font-bold text-slate-800 leading-snug">{{ entry.title }}<span v-if="dirtyPages.includes(entry.page)" class="settings-dirty-badge ml-2 rounded-full bg-amber-100 px-2 py-0.5 align-middle text-[11px] font-black text-amber-800" :id="'settings-dirty-' + entry.page">未保存</span></strong>
            <small v-if="entry.description" :id="'settings-description-' + entry.page" class="block text-xs text-slate-500 leading-normal mt-0.5">{{ entry.description }}</small>
          </div>
          <ChevronRight class="settings-chevron text-slate-400 shrink-0" :size="18" aria-hidden="true" />
        </button>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ChevronRight, Scissors, Store, Volume2, UserRound, ShieldCheck, Files, Download, CircleHelp } from 'lucide-vue-next';
const icons = { scissors: Scissors, store: Store, voice: Volume2, account: UserRound, backup: ShieldCheck, batches: Files, update: Download, help: CircleHelp };
const props = defineProps({
  groups: { type: Array, required: true },
  activePage: { type: String, default: '' },
  // 有未保存修改的设置页（page 键），入口上显示“未保存”标记。
  dirtyPages: { type: Array, default: () => [] },
  storeName: { type: String, default: '我的门店' },
  connectionLabel: { type: String, default: '' },
  cloudOnline: { type: Boolean, default: false }
});

const emit = defineEmits(['navigate']);
// 入口名称保持不变（读屏软件和现有用例都按名称找入口）；“未保存”和说明文字通过 aria-describedby 补充。
function describedBy(entry) {
  const ids = [];
  if (props.dirtyPages.includes(entry.page)) ids.push('settings-dirty-' + entry.page);
  if (entry.description) ids.push('settings-description-' + entry.page);
  return ids.join(' ') || undefined;
}
</script>
