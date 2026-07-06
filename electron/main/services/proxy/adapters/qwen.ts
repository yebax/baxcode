import { OpenAICompatibleAdapter } from './openai-base'

export class QwenAdapter extends OpenAICompatibleAdapter {
  readonly toolName = 'qwen-code'
  readonly routePrefix = '/tool/qwen-code'
}
