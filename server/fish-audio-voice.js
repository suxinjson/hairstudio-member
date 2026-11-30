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

      // 特定错误码提示 - 所有上游错误都转换为 502
      if (response.status === 401) {
        errorMessage = 'Fish Audio API Key 无效或已过期';
        errorCode = 'VOICE_AUTH_FAILED';
      } else if (response.status === 402) {
        errorMessage = 'Fish Audio 当前模型额度不足';
        errorCode = 'VOICE_QUOTA_EXCEEDED';
      } else if (response.status === 422 || response.status === 400) {
        errorMessage = 'Fish Audio 请求参数错误，请检查模型和音色 ID';
        errorCode = 'VOICE_INVALID_REQUEST';
      } else if (response.status === 429) {
        errorMessage = 'Fish Audio 调用频率超限或免费模型繁忙';
        errorCode = 'VOICE_RATE_LIMIT';
      } else if (response.status === 503) {
        errorMessage = 'Fish Audio 当前模型繁忙或服务暂不可用';
        errorCode = 'VOICE_SERVICE_BUSY';
      } else if (response.status === 404) {
        errorMessage = 'Fish Audio 音色 ID 不存在或无权访问';
        errorCode = 'VOICE_ID_NOT_FOUND';
      }

      // 所有上游错误统一返回 502
      throw new ApiError(502, errorMessage, errorCode);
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
    // 重新抛出已知的 ApiError
    if (error instanceof ApiError) {
      throw error;
    }

    // 重新抛出 AbortError 和网络错误让 voiceOperation 处理
    // voiceOperation 会根据错误代码添加适当的诊断信息
    if (signal?.aborted || error.name === 'AbortError' || error.code) {
      throw error;
    }

    // 其他未知错误 - 不要包含原始错误消息以防泄露敏感信息
    throw new ApiError(502, 'Fish Audio 请求失败', 'VOICE_UPSTREAM_FAILED');
  }
}
