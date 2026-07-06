import { OpenAICompatibleAdapter } from './openai-base'

export class KimiAdapter extends OpenAICompatibleAdapter {
  readonly toolName = 'kimi-cli'
  readonly routePrefix = '/tool/kimi-cli'
}
