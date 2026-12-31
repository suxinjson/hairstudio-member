/**
 * 设备性能检测与自适应优化
 * 根据设备内存、连接速度和电池状态动态调整性能参数
 */

export function detectDeviceCapabilities() {
  const capabilities = {
    isLowEndDevice: false,
    isSlowNetwork: false,
    isLowBattery: false,
    deviceMemory: null,
    effectiveType: null,
    batteryLevel: null
  };

  // 检测设备内存（< 2GB 视为低端设备）
  if (navigator.deviceMemory !== undefined) {
    capabilities.deviceMemory = navigator.deviceMemory;
    capabilities.isLowEndDevice = navigator.deviceMemory < 2;
  } else if (navigator.hardwareConcurrency !== undefined) {
    // 降级检测：CPU 核心数 < 4 可能是低端设备
    capabilities.isLowEndDevice = navigator.hardwareConcurrency < 4;
  }

  // 检测网络连接速度
  if (navigator.connection) {
    const conn = navigator.connection;
    capabilities.effectiveType = conn.effectiveType;
    // slow-2g, 2g, 3g 视为慢速网络
    capabilities.isSlowNetwork = ['slow-2g', '2g', '3g'].includes(conn.effectiveType);
  }

  return capabilities;
}

export async function detectBatteryStatus() {
  if (!navigator.getBattery) return { isLowBattery: false, batteryLevel: null };
  
  try {
    const battery = await navigator.getBattery();
    const isLowBattery = battery.level < 0.2 && !battery.charging;
    return {
      isLowBattery,
      batteryLevel: battery.level,
      charging: battery.charging
    };
  } catch {
    return { isLowBattery: false, batteryLevel: null };
  }
}

/**
 * 获取性能优化配置
 */
export function getPerformanceConfig(capabilities) {
  const config = {
    // 分页大小
    memberPageSize: 50,
    ledgerPageSize: 50,
    // 同步设置
    syncInterval: 30000, // 30秒
    batchSize: 50,
    // UI 特性
    enableVirtualScroll: true,
    enableAnimations: true,
    // 预加载
    enablePrefetch: true
  };

  // 低端设备优化
  if (capabilities.isLowEndDevice) {
    config.memberPageSize = 20;
    config.ledgerPageSize = 20;
    config.enableVirtualScroll = false; // 虚拟滚动在低端设备可能更慢
    config.enableAnimations = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  // 慢速网络优化
  if (capabilities.isSlowNetwork) {
    config.batchSize = 10;
    config.syncInterval = 60000; // 降低同步频率到 60秒
    config.enablePrefetch = false;
  }

  // 低电量优化
  if (capabilities.isLowBattery) {
    config.syncInterval = 120000; // 降低到 2分钟
    config.enableAnimations = false;
  }

  return config;
}

/**
 * 监听性能变化并触发回调
 */
export function watchPerformanceChanges(callback) {
  const handlers = [];
  let disposed = false;

  // 监听网络变化
  if (navigator.connection) {
    const handler = () => {
      const capabilities = detectDeviceCapabilities();
      callback(capabilities);
    };
    navigator.connection.addEventListener('change', handler);
    handlers.push(() => navigator.connection.removeEventListener('change', handler));
  }

  // 监听电池变化
  if (navigator.getBattery) {
    navigator.getBattery().then(battery => {
      if (disposed) return; // 清理函数已在电池对象就绪前被调用，不再注册监听，避免泄漏
      const handler = () => {
        detectBatteryStatus().then(status => callback(status));
      };
      battery.addEventListener('levelchange', handler);
      battery.addEventListener('chargingchange', handler);
      handlers.push(() => {
        battery.removeEventListener('levelchange', handler);
        battery.removeEventListener('chargingchange', handler);
      });
    }).catch(() => {});
  }

  // 返回清理函数
  return () => { disposed = true; handlers.forEach(cleanup => cleanup()); };
}
