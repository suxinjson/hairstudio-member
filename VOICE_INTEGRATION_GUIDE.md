# 语音播报功能集成指南

**更新日期**: 2026-11-30  
**支持的 TTS 引擎**: 讯飞、Fish Audio、HeyGen

---

## 一、语音服务集成概览

### 1.1 支持的 TTS 引擎

| 引擎 | 特点 | 免费额度 | 推荐场景 |
|-----|------|---------|---------|
| **讯飞在线语音** | 中文收银播报，低延迟 | 500万字符/年 | 国内服务器 |
| **Fish Audio** | 极速流式 MP3，音色丰富 | 有免费模型 | 国际服务器，音质要求高 |
| **HeyGen** | 高品质 WAV，情感表达 | 有限免费 | 专业语音场景 |

### 1.2 功能特性

- ✅ 多引擎支持（讯飞/Fish Audio/HeyGen）
- ✅ 自动重试和错误恢复
- ✅ 音量控制和实时预览
- ✅ 自定义播报模板
- ✅ 场景化开关控制
- ✅ 触觉反馈（长按震动）

---

## 二、Fish Audio 集成

### 2.1 获取 API Key

1. 访问 [Fish Audio 控制台](https://fish.audio/zh-CN/go-api/)
2. 注册账号并登录
3. 创建 API Key（格式：`sk-fish-...`）

### 2.2 配置参数

```javascript
// 配置示例
{
  provider: 'fish_audio',
  apiUrl: 'https://api.fish.audio/v1/tts',
  apiKey: 'sk-fish-rIZLqffVSL97Y_D8p825oOP4KmXBmZxF6NFPDRaU6V4',
  model: 's2.1-pro-free',  // 免费模型
  voiceId: '74c6aba5cbf94a15bbdc547ffce5cb38'  // 可选，留空使用模型默认音色
}
```

### 2.3 请求示例

```bash
curl -X POST https://api.fish.audio/v1/tts \
  -H "Authorization: Bearer sk-fish-rIZLqffVSL97Y_D8p825oOP4KmXBmZxF6NFPDRaU6V4" \
  -H "Content-Type: application/json" \
  -H "model: s2.1-pro-free" \
  -d '{
    "text": "欢迎光临，张三消费 50 元，卡内余额 200 元",
    "reference_id": "74c6aba5cbf94a15bbdc547ffce5cb38",
    "format": "mp3"
  }' \
  --output welcome.mp3
```

### 2.4 音色 ID

| 音色 | reference_id | 特点 |
|-----|-------------|------|
| **默认中文女声** | `74c6aba5cbf94a15bbdc547ffce5cb38` | 清晰自然 |
| **自定义音色** | 留空 | 使用模型生成 |

**获取更多音色**:
- 访问 [Fish Audio 音色库](https://fish.audio/zh-CN/voices)
- 选择音色并复制 `reference_id`

### 2.5 错误码处理

| HTTP 状态 | 错误原因 | 解决方案 |
|----------|---------|---------|
| **401** | API Key 无效 | 重新生成 API Key |
| **404** | 音色 ID 不存在 | 检查 reference_id |
| **429** | 请求频率超限 | 降低调用频率或升级套餐 |
| **500** | 服务器错误 | 稍后重试 |

---

## 三、HeyGen 集成

### 3.1 获取 API Key

1. 访问 [HeyGen Developer Portal](https://app.heygen.com/settings?nav=API)
2. 创建 API Key（格式：`sk_V2_...`）

### 3.2 配置参数

```javascript
// 配置示例
{
  provider: 'heygen',
  apiUrl: 'https://api.heygen.com/v3/models/audio/tts',
  apiKey: 'sk_V2_hgu_kI0RqYQJF3g_G9iUKABtjbzmehsFy5JtedCaUIXCgamO',
  model: 'heygen-voice-1-turbo-free',  // 免费模型
  voiceId: '83548de556df48ba8c09c42a57c51d85'  // 必填
}
```

### 3.3 请求示例

```bash
curl -X POST https://api.heygen.com/v3/models/audio/tts \
  -H "X-Api-Key: sk_V2_hgu_kI0RqYQJF3g_G9iUKABtjbzmehsFy5JtedCaUIXCgamO" \
  -H "Content-Type: application/json" \
  -d '{
    "text": "欢迎光临，张三消费 50 元，卡内余额 200 元",
    "model": "heygen-voice-1-turbo-free",
    "voice_id": "83548de556df48ba8c09c42a57c51d85",
    "format": "wav"
  }' \
  --output welcome.wav
```

### 3.4 音色 ID

| 音色 | voice_id | 特点 |
|-----|----------|------|
| **默认中文女声** | `83548de556df48ba8c09c42a57c51d85` | 专业播报 |

**获取更多音色**:
- 访问 [HeyGen 音色列表](https://docs.heygen.com/reference/list-voices-v2)
- 使用 API 获取：`GET https://api.heygen.com/v2/voices`

---

## 四、讯飞语音集成

### 4.1 获取凭据

1. 访问 [讯飞开放平台](https://console.xfyun.cn/services/tts)
2. 创建应用并开通在线语音合成
3. 获取 APPID 和 APIPassword

### 4.2 配置参数

```javascript
// 配置示例
{
  provider: 'xfyun',
  apiUrl: 'wss://tts-api.xfyun.cn/v2/tts',
  apiKey: 'ak-xxxxxxxxxxxxxxxx',  // APIPassword
  appId: 'xxxxxxxx',
  voiceId: 'x4_xiaoyan'  // 小燕
}
```

### 4.3 音色选择

| 音色 | voiceId | 特点 |
|-----|---------|------|
| **小燕** | `x4_xiaoyan` | 温柔女声 |
| **小露** | `x4_yezi` | 活泼女声 |
| **许久** | `aisjiuxu` | 成熟男声 |
| **小婧** | `aisjinger` | 知性女声 |
| **许小宝** | `aisbabyxu` | 童声 |

---

## 五、使用指南

### 5.1 商家后台配置

1. **登录店主账号**
2. **进入设置 → 语音播报**
3. **选择 TTS 引擎**：
   - 国内服务器推荐：讯飞
   - 国际服务器推荐：Fish Audio
   - 专业场景推荐：HeyGen

4. **填写 API 凭据**：
   ```
   Fish Audio:  Authorization: Bearer sk-fish-...
   HeyGen:     X-Api-Key: sk_V2_...
   讯飞:        APPID + APIPassword
   ```

5. **配置音色和模型**：
   - Fish Audio: `s2.1-pro-free`（免费模型）
   - HeyGen: `heygen-voice-1-turbo-free`（免费模型）
   - 讯飞: 选择发音人

6. **自定义播报模板**：
   ```
   消费: {name} 消费 {amount} 元，卡内余额 {balance} 元
   充值: {name} 充值 {amount} 元，卡内余额 {balance} 元
   ```

7. **试听测试**：
   - 输入测试文本
   - 点击"试听测试"
   - 调整音量（10%-100%）

8. **保存配置**

### 5.2 移动端使用

#### 权限要求
- ✅ 音频播放权限
- ✅ 触觉反馈权限（可选）
- ✅ 网络连接

#### 触摸交互
- **点击扣款/充值**: 完成交易后自动播报
- **长按试听按钮**: 震动反馈 50ms
- **滑动停止**: 支持手势停止播放

---

## 六、API 接口说明

### 6.1 合成语音

**接口**: `POST /api/v1/voice/synthesize`

**请求头**:
```json
{
  "Authorization": "Bearer <access_token>",
  "Content-Type": "application/json"
}
```

**请求体**:
```json
{
  "text": "欢迎光临，张三消费 50 元，卡内余额 200 元",
  "test": false
}
```

**响应**: 音频二进制流（MP3/WAV）

### 6.2 获取配置

**接口**: `GET /api/v1/voice/config`

**响应**:
```json
{
  "enabled": true,
  "provider": "fish_audio",
  "model": "s2.1-pro-free",
  "voiceId": "74c6aba5cbf94a15bbdc547ffce5cb38",
  "volume": 1.0,
  "templates": {
    "consume": "{name} 消费 {amount} 元，卡内余额 {balance} 元",
    "recharge": "{name} 充值 {amount} 元，卡内余额 {balance} 元"
  },
  "events": {
    "consume": true,
    "recharge": true
  },
  "hasApiKey": true
}
```

---

## 七、性能优化

### 7.1 请求超时

| 引擎 | 超时时间 |
|-----|---------|
| Fish Audio | 60 秒 |
| HeyGen | 90 秒 |
| 讯飞 | 60 秒 |

### 7.2 错误重试

- ✅ 自动重试 1 次（网络错误）
- ✅ 指数退避（429 错误）
- ✅ 原号保留（请求未明）

### 7.3 缓存策略

- ✅ 配置缓存 30 秒
- ✅ 音频实时合成（不缓存）
- ✅ 预览音频复用

---

## 八、故障排查

### 8.1 常见问题

| 问题 | 原因 | 解决方案 |
|-----|------|---------|
| **403 Forbidden** | API Key 无效 | 重新配置 API Key |
| **404 Not Found** | 音色 ID 错误 | 检查 voiceId |
| **429 Too Many Requests** | 请求频率超限 | 降低调用频率 |
| **502 Bad Gateway** | 上游服务不可达 | 检查服务器出站网络 |
| **播放器阻止自动播放** | 浏览器策略 | 在设置页点击试听激活 |

### 8.2 调试模式

**开启调试日志**:
```javascript
// 浏览器控制台
localStorage.setItem('DEBUG_VOICE', 'true');
```

**查看请求详情**:
- Chrome DevTools → Network → 筛选 "synthesize"
- 检查请求头、响应状态、音频大小

---

## 九、安全建议

### 9.1 API Key 保护

- ❌ 不要提交到 Git 仓库
- ❌ 不要在前端代码中硬编码
- ✅ 存储在数据库加密字段
- ✅ 使用环境变量（服务器端）
- ✅ 定期轮换 API Key

### 9.2 权限控制

- ✅ 仅店主可修改配置
- ✅ 收银员只能使用播报
- ✅ API Key 仅显示掩码（`sk-fish-****-...`）

---

## 十、测试清单

### 10.1 功能测试

- [ ] Fish Audio 合成成功
- [ ] HeyGen 合成成功
- [ ] 讯飞合成成功
- [ ] 音量调节正常
- [ ] 自定义模板生效
- [ ] 场景开关生效
- [ ] 错误提示友好

### 10.2 性能测试

- [ ] 合成时间 < 5 秒
- [ ] 播放延迟 < 500ms
- [ ] 内存占用 < 10MB
- [ ] 并发请求正常

### 10.3 兼容性测试

- [ ] Android 7.0+
- [ ] iOS Safari 12+
- [ ] Chrome 90+
- [ ] 低端设备可用

---

## 十一、FAQ

### Q1: Fish Audio 和 HeyGen 哪个更好？

**Fish Audio 优势**:
- ✅ 极速流式返回（< 2 秒）
- ✅ MP3 格式，体积小
- ✅ 音色丰富，支持克隆
- ✅ 免费额度充足

**HeyGen 优势**:
- ✅ 专业音质（WAV 格式）
- ✅ 情感表达能力强
- ✅ 多语言支持好

**推荐**: 收银播报选 Fish Audio，专业场景选 HeyGen。

### Q2: 如何获取免费额度？

- **Fish Audio**: 注册即送免费额度，`s2.1-pro-free` 模型免费
- **HeyGen**: `heygen-voice-1-turbo-free` 模型有限免费
- **讯飞**: 新注册应用送 500万字符/年

### Q3: 播放器自动播放被阻止怎么办？

**原因**: 浏览器安全策略阻止未经用户交互的自动播放

**解决**:
1. 在语音设置页点击"试听测试"
2. 授权音频播放后，交易播报自动生效
3. 或在系统设置中允许该网站自动播放音频

---

## 十二、更新日志

### v2.0.0 (2026-11-30)

- ✨ 新增 Fish Audio 支持
- ✨ 新增 HeyGen 支持
- 🔧 优化错误处理和重试机制
- 🎨 改进移动端触摸体验
- 📝 完善 API 文档

---

**文档维护**: Kiro AI  
**最后更新**: 2026-11-30  
**下次更新**: 根据用户反馈持续迭代
