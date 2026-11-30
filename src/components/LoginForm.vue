<template>
  <form class="book-panel book-stack bg-white rounded-2xl p-4 sm:p-6 shadow-sm border border-slate-200" @submit.prevent="$emit('submit')">
    <h2 class="text-xl font-black text-slate-900 m-0 mb-4">{{ standalone ? '登录本地账号' : '登录门店账号' }}</h2>
    
    <label v-if="!standalone" class="flex flex-col gap-2">
      <span class="text-sm font-bold text-slate-700">服务器</span>
      <input 
        :value="origin" 
        @input="$emit('update:origin', $event.target.value.trim())"
        type="url" 
        autocomplete="url" 
        :readonly="Boolean(binding)" 
        class="w-full px-4 py-3 text-base border border-slate-300 rounded-xl focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 outline-none transition-colors"
        placeholder="https://example.com"
        required
      >
    </label>
    
    <label class="flex flex-col gap-2">
      <span class="text-sm font-bold text-slate-700">账号</span>
      <input 
        :value="username"
        @input="$emit('update:username', $event.target.value.trim())"
        autocomplete="username" 
        autocapitalize="none" 
        class="w-full px-4 py-3 text-base border border-slate-300 rounded-xl focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 outline-none transition-colors"
        placeholder="输入账号"
        required
      >
    </label>
    
    <label class="flex flex-col gap-2">
      <span class="text-sm font-bold text-slate-700">密码</span>
      <PasswordField 
        :model-value="password"
        @update:model-value="$emit('update:password', $event)"
        autocomplete="current-password" 
        :disabled="busy" 
        class="w-full"
        required 
      />
    </label>
    
    <button 
      class="book-primary w-full h-12 mt-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl disabled:opacity-50 disabled:cursor-not-allowed transition-colors" 
      type="submit" 
      :disabled="busy"
    >
      {{ busy ? '登录中…' : '登录' }}
    </button>
  </form>
</template>

<script setup>
import PasswordField from './PasswordField.vue';

defineProps({
  standalone: Boolean,
  origin: String,
  username: String,
  password: String,
  binding: Object,
  busy: Boolean
});

defineEmits(['submit', 'update:origin', 'update:username', 'update:password']);
</script>
