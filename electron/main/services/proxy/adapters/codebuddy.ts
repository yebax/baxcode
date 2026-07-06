import { OpenAICompatibleAdapter } from './openai-base'

export class CodeBuddyAdapter extends OpenAICompatibleAdapter {
  readonly toolName = 'codebuddy'
  readonly routePrefix = '/tool/codebuddy'
}
