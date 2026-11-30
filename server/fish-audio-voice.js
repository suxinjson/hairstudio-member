/**
 * Fish Audio TTS 集成
 * https://docs.fish.audio/text-to-speech/api-reference/tts
 */
import { ApiError } from './security.js';

/**
 * 调用 Fish Audio TTS API
 * @param {object} options - 配置选项
 * @param {string} options.apiUrl - API 地址
 * @param {string} options.apiKey - API Key (Authorization: Bearer)
 * @param {string} options.model - 模型标识 (通过 HTTP Header 传递)
 * @param {string} options.voiceId - 音色 ID (reference_id)
 * @param {string} options.text - 待合成文本
 * @param {AbortSignal} options.signal - 取消信号
 * @param {Function} options.fetch - Fetch 函数
 */
export async function synthesizeFishAudio({ 
  apiUrl = 'https://api.fish.audio/v1/tts', 
  apiKey, 
  model = 's2.1-pro-free', 
  voiceId, 
  text, 
  signal,
  fetch: fetchFn = fetch 
}) {
  if (!apiKey) {
    throw new ApiError(500, 'Fish Audio API Key 未配置', 'VOICE_CONFIG_MISSING');
  }

  if (!text || text.trim().length === 0) {
    throw new ApiError(400, '待合成文本不能为空', 'VOICE_TEXT_EMPTY');
  }

  // 构建请求体
  const body = {
    text: text.trim(),
    format: 'mp3'
  };

  // 如果提供了音色 ID，添加到请求体
  if (voiceId && voiceId.trim()) {
    body.reference_id = voiceId.trim();
  }

  try {
    // 发起请求
    const response = await fetchFn(apiUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'model': model // Fish Audio 通过 Header 传递模型
      },
      body: JSON.stringify(body),
      signal
    });

    if (!response.ok) {
      let errorMessage = `Fish Audio API 返回错误 (${response.status})`;
      let errorCode = 'VOICE_UPSTREAM_ERROR';

      try {
        const errorData = await response.json();
        if (errorData.error) {
          errorMessage = `Fish Audio: ${errorData.error}`;
        }
        if (errorData.code) {
          errorCode = errorData.code;
        }
      } catch {
        // 如果解析 JSON 失败，使用默认错误消息
      }

      // 特定错误码提示
      if (response.status === 401) {
        errorMessage = 'Fish Audio API Key 无效或已过期';
        errorCode = 'VOICE_AUTH_FAILED';
      } else if (response.status === 429) {
        errorMessage = 'Fish Audio 调用频率超限，请稍后重试';
        errorCode = 'VOICE_RATE_LIMIT';
      } else if (response.status === 404) {
        errorMessage = 'Fish Audio 音色 ID 不存在或无权访问';
        errorCode = 'VOICE_ID_NOT_FOUND';
      }

      throw new ApiError(response.status >= 500 ? 502 : response.status, errorMessage, errorCode);
    }

    // 检查响应内容类型
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('audio/')) {
      throw new ApiError(502, 'Fish Audio 返回了非音频内容', 'VOICE_INVALID_RESPONSE');
    }

    // 读取音频数据
    const buffer = Buffer.from(await response.arrayBuffer());

    if (buffer.length === 0) {
      throw new ApiError(502, 'Fish Audio 返回了空音频', 'VOICE_EMPTY_AUDIO');
    }

    if (buffer.length > 10 * 1024 * 1024) { // 10MB 限制
      throw new ApiError(502, 'Fish Audio 音频过大', 'VOICE_RESPONSE_LIMIT');
    }

    return {
      buffer,
      contentType: 'audio/mpeg' // Fish Audio 返回 MP3
    };
  } catch (error) {
    // 网络错误或取消
    if (signal?.aborted) {
      throw new ApiError(499, '语音合成请求已取消', 'VOICE_CANCELLED');
    }

    if (error.name === 'AbortError') {
      throw new ApiError(499, '语音合成请求已取消', 'VOICE_CANCELLED');
    }

    if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
      throw new ApiError(502, 'Fish Audio 服务不可达', 'VOICE_UPSTREAM_UNAVAILABLE');
    }

    // 重新抛出已知的 ApiError
    if (error instanceof ApiError) {
      throw error;
    }

    // 未知错误
    throw new ApiError(502, `Fish Audio 请求失败: ${error.message}`, 'VOICE_UPSTREAM_FAILED');
  }
}
