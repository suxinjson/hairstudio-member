<template><StoreSettings :profile="adminApi.storeProfile.value" :can-edit="owner && online" :readonly-reason="reason"
  :save-profile="save" :load-profile="load" /></template>
<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import StoreSettings from '../../../src/components/StoreSettings.vue';
import { adminApi } from '../api/session.js';
const online = ref(globalThis.navigator?.onLine !== false);
const owner = computed(() => adminApi.user.value?.role === 'owner');
const reason = computed(() => owner.value ? '连接服务器后可修改云端门店设置。' : '仅店主可以修改门店设置。');
const goOnline = () => { online.value = true; }, goOffline = () => { online.value = false; };
onMounted(() => { globalThis.addEventListener?.('online', goOnline); globalThis.addEventListener?.('offline', goOffline); });
onUnmounted(() => { globalThis.removeEventListener?.('online', goOnline); globalThis.removeEventListener?.('offline', goOffline); });
const save = (profile, version) => adminApi.saveStoreProfile(profile, version);
const load = () => adminApi.loadStoreProfile();
</script>
