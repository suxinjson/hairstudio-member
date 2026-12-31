<template>
  <p role="status">{{ warningSeconds }}</p>
</template>

<script setup>
import { adminApi } from '../../admin/src/api/session.js';
import { useAutoLock } from '../../admin/src/utils/security.js';

const { warningSeconds } = useAutoLock(adminApi);
</script>
