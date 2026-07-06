import { OpenAICompatibleAdapter } from './openai-base'

export class MimoCodeAdapter extends OpenAICompatibleAdapter {
  readonly toolName = 'mimo-code'
  readonly routePrefix = '/tool/mimo-code'
}
