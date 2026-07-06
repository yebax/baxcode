import { OpenAICompatibleAdapter } from './openai-base'

export class HermesAdapter extends OpenAICompatibleAdapter {
  readonly toolName = 'hermes'
  readonly routePrefix = '/tool/hermes'
}
