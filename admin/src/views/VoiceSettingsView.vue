<template>
  <VoiceSettings :key="[adminApi.user.value?.id, adminApi.user.value?.role].join(':')" :active="active" :api="adminApi" :player="voicePlayer" :user="adminApi.user.value"
    :online="online" :can-read-users="canReadUsers" @reconnect="reconnect" />
</template>
<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import VoiceSettings from '../../../src/components/VoiceSettings.vue';
import { allowsFeature } from '../../../src/license-policy.js';
import { adminApi } from '../api/session.js';
import { voicePlayer } from '../utils/voice-player.js';
defineProps({ active: { type: Boolean, default: true } });
// 与手机端口径一致：断网时显示“联网后可设置语音播报”，未开通员工功能时不读取账号列表。
const online = ref(globalThis.navigator?.onLine !== false);
const canReadUsers = computed(() => !adminApi.entitlements.value || allowsFeature(adminApi.entitlements.value.features, 'staff'));
const goOnline = () => { online.value = true; }, goOffline = () => { online.value = false; };
const reconnect = () => { online.value = globalThis.navigator?.onLine !== false; };
onMounted(() => { globalThis.addEventListener?.('online', goOnline); globalThis.addEventListener?.('offline', goOffline); });
onUnmounted(() => { globalThis.removeEventListener?.('online', goOnline); globalThis.removeEventListener?.('offline', goOffline); });
</script>
