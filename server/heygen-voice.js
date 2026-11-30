/**
 * HeyGen TTS 集成
 * https://developers.heygen.com/docs/reference/create-audio
 */
import { ApiError } from './security.js';

/**
 * 调用 HeyGen TTS API
 * @param {object} options - 配置选项
 * @param {string} options.apiUrl - API 地址
 * @param {string} options.apiKey - API Key (X-Api-Key)
 * @param {string} options.model - 模型标识
 * @param {string} options.voiceId - 音色 ID
 * @param {string} options.text - 待合成文本
 * @param {AbortSignal} options.signal - 取消信号
 * @param {Function} options.fetch - Fetch 函数
 */
export async function synthesizeHeyGen({ 
  apiUrl = 'https://api.heygen.com/v3/models/audio/tts', 
  apiKey, 
  model = 'heygen-voice-1-turbo-free', 
  voiceId, 
  text, 
  signal,
  fetch: fetchFn = fetch 
}) {
  if (!apiKey) {
    throw new ApiError(500, 'HeyGen API Key 未配置', 'VOICE_CONFIG_MISSING');
  }

  if (!text || text.trim().length === 0) {
    throw new ApiError(400, '待合成文本不能为空', 'VOICE_TEXT_EMPTY');
  }

  if (!voiceId || voiceId.trim().length === 0) {
    throw new ApiError(400, 'HeyGen 需要指定音色 ID', 'VOICE_ID_REQUIRED');
  }

  // 构建请求体
  const body = {
    text: text.trim(),
    model: model,
    voice_id: voiceId.trim(),
    format: 'wav' // HeyGen 推荐 WAV 格式
  };

  try {
    // 发起请求
    const response = await fetchFn(apiUrl, {
      method: 'POST',
      headers: {
        'X-Api-Key': apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body),
      signal
    });

    if (!response.ok) {
      let errorMessage = `HeyGen API 返回错误 (${response.status})`;
      let errorCode = 'VOICE_UPSTREAM_ERROR';

      try {
        const errorData = await response.json();
        if (errorData.error) {
          errorMessage = `HeyGen: ${errorData.error}`;
        }
        if (errorData.message) {
          errorMessage = `HeyGen: ${errorData.message}`;
        }
        if (errorData.code) {
          errorCode = errorData.code;
        }
      } catch {
        // 如果解析 JSON 失败，使用默认错误消息
      }

      // 特定错误码提示
      if (response.status === 401 || response.status === 403) {
        errorMessage = 'HeyGen API Key 无效或无权限';
        errorCode = 'VOICE_AUTH_FAILED';
      } else if (response.status === 429) {
        errorMessage = 'HeyGen 调用频率超限，请稍后重试';
        errorCode = 'VOICE_RATE_LIMIT';
      } else if (response.status === 404) {
        errorMessage = 'HeyGen 音色 ID 或模型不存在';
        errorCode = 'VOICE_ID_NOT_FOUND';
      } else if (response.status === 400) {
        errorMessage = 'HeyGen 请求参数错误，请检查音色 ID 和模型';
        errorCode = 'VOICE_INVALID_REQUEST';
      }

      throw new ApiError(response.status >= 500 ? 502 : response.status, errorMessage, errorCode);
    }

    // 检查响应内容类型
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('audio/')) {
      throw new ApiError(502, 'HeyGen 返回了非音频内容', 'VOICE_INVALID_RESPONSE');
    }

    // 读取音频数据
    const buffer = Buffer.from(await response.arrayBuffer());

    if (buffer.length === 0) {
      throw new ApiError(502, 'HeyGen 返回了空音频', 'VOICE_EMPTY_AUDIO');
    }

    if (buffer.length > 10 * 1024 * 1024) { // 10MB 限制
      throw new ApiError(502, 'HeyGen 音频过大', 'VOICE_RESPONSE_LIMIT');
    }

    return {
      buffer,
      contentType: 'audio/wav' // HeyGen 返回 WAV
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
      throw new ApiError(502, 'HeyGen 服务不可达', 'VOICE_UPSTREAM_UNAVAILABLE');
    }

    // 重新抛出已知的 ApiError
    if (error instanceof ApiError) {
      throw error;
    }

    // 未知错误
    throw new ApiError(502, `HeyGen 请求失败: ${error.message}`, 'VOICE_UPSTREAM_FAILED');
  }
}
