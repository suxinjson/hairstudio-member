/**
 * HeyGen TTS 集成 - 返回音频URL而不是直接返回buffer
 * https://developers.heygen.com/docs/reference/create-audio
 * 
 * Note: HeyGen API 返回一个包含 audio_url 的 JSON 响应
 * 调用方需要用第二个请求下载实际的音频文件
 */
import { ApiError } from './security.js';

/**
 * 调用 HeyGen TTS API - 仅返回音频 URL
 * @param {object} options - 配置选项
 * @param {string} options.apiUrl - API 地址
 * @param {string} options.apiKey - API Key (X-Api-Key)
 * @param {string} options.model - 模型标识
 * @param {string} options.voiceId - 音色 ID
 * @param {string} options.text - 待合成文本
 * @param {AbortSignal} options.signal - 取消信号
 * @param {Function} options.fetch - Fetch 函数
 * @returns {Promise<string>} 返回音频文件的 URL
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

  // 构建请求体
  const body = {
    text: text.trim(),
    model: model,
    voice_id: voiceId.trim(),
    language: 'zh',
    expressiveness_boost: 0.8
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

      // 特定错误码提示 - 所有上游错误都转换为 502
      if (response.status === 401 || response.status === 403) {
        errorMessage = 'HeyGen API Key 无效或无权限';
        errorCode = 'VOICE_AUTH_FAILED';
      } else if (response.status === 402) {
        errorMessage = 'HeyGen 当前模型额度不足';
        errorCode = 'VOICE_QUOTA_EXCEEDED';
      } else if (response.status === 422 || response.status === 400) {
        errorMessage = 'HeyGen 请求参数错误，请检查音色 ID 和模型';
        errorCode = 'VOICE_INVALID_REQUEST';
      } else if (response.status === 429) {
        errorMessage = 'HeyGen 调用频率超限或免费模型繁忙';
        errorCode = 'VOICE_RATE_LIMIT';
      } else if (response.status === 503) {
        errorMessage = 'HeyGen 当前模型繁忙或服务暂不可用';
        errorCode = 'VOICE_SERVICE_BUSY';
      } else if (response.status === 404) {
        errorMessage = 'HeyGen 音色 ID 或模型不存在';
        errorCode = 'VOICE_ID_NOT_FOUND';
      }

      // 所有上游错误统一返回 502
      throw new ApiError(502, errorMessage, errorCode);
    }

    // 读取 JSON 响应
    const buffer = Buffer.from(await response.arrayBuffer());
    
    if (buffer.length === 0) {
      throw new ApiError(502, 'HeyGen 返回了空响应', 'VOICE_EMPTY_RESPONSE');
    }

    if (buffer.length > 64 * 1024) { // 64KB 限制（JSON响应不应该太大）
      throw new ApiError(502, 'HeyGen 响应过大', 'VOICE_RESPONSE_LIMIT');
    }

    // 解析 JSON
    let data;
    try {
      data = JSON.parse(buffer.toString('utf8'));
    } catch {
      throw new ApiError(502, 'HeyGen 返回了无效的 JSON', 'VOICE_INVALID_RESPONSE');
    }

    // 提取音频 URL
    const audioUrl = data?.data?.audio_url || data?.data?.url;
    if (typeof audioUrl !== 'string' || !audioUrl) {
      throw new ApiError(502, 'HeyGen 未返回有效的音频地址', 'VOICE_INVALID_RESPONSE');
    }

    return audioUrl;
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
    throw new ApiError(502, 'HeyGen 请求失败', 'VOICE_UPSTREAM_FAILED');
  }
}
