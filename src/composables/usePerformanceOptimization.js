import { ref, readonly, onMounted, onUnmounted } from 'vue';
import { detectDeviceCapabilities, detectBatteryStatus, getPerformanceConfig, watchPerformanceChanges } from '../components/DevicePerformance.js';

/**
 * 性能优化 Composable
 * 自动检测设备能力并返回优化配置
 */
export function usePerformanceOptimization() {
  const capabilities = ref({
    isLowEndDevice: false,
    isSlowNetwork: false,
    isLowBattery: false,
    deviceMemory: null,
    effectiveType: null,
    batteryLevel: null
  });

  const config = ref({
    memberPageSize: 50,
    ledgerPageSize: 50,
    syncInterval: 30000,
    batchSize: 50,
    enableVirtualScroll: true,
    enableAnimations: true,
    enablePrefetch: true
  });

  let cleanup = null;

  // 重新检测会覆盖电量等异步得到的状态，所以单独保存，每次刷新时合并回去。
  let extra = {};
  function updateConfig() {
    capabilities.value = { ...detectDeviceCapabilities(), ...extra };
    config.value = getPerformanceConfig(capabilities.value);
  }

  onMounted(async () => {
    // 初始检测
    updateConfig();
    
    // 电池状态检测
    const battery = await detectBatteryStatus();
    if (battery.isLowBattery) {
      extra = { ...extra, isLowBattery: true, batteryLevel: battery.batteryLevel };
      updateConfig();
    }

    // 监听性能变化
    cleanup = watchPerformanceChanges((changes) => {
      extra = { ...extra, ...changes };
      updateConfig();
    });
  });

  onUnmounted(() => {
    cleanup?.();
  });

  return {
    capabilities: readonly(capabilities),
    config: readonly(config),
    isLowEndDevice: () => capabilities.value.isLowEndDevice,
    isSlowNetwork: () => capabilities.value.isSlowNetwork,
    isLowBattery: () => capabilities.value.isLowBattery
  };
}
