import { describe, it, expect } from 'vitest'
import { ClaudeAdapter } from '../../../electron/main/services/proxy/adapters/claude'

// Test subclass to expose private conversion helpers
class TestableClaudeAdapter extends ClaudeAdapter {
  readonly toolName = 'claude-code'
  readonly routePrefix = '/tool/claude-code'

  testConvertAnthropicToOpenAI(anthropicRequest: any, defaultModel: string): any {
    // @ts-expect-error accessing private method for testing
    return this.convertAnthropicToOpenAI(anthropicRequest, defaultModel)
  }

  testConvertOpenAIToAnthropic(openaiResponse: any): any {
    // @ts-expect-error accessing private method for testing
    return this.convertOpenAIToAnthropic(openaiResponse)
  }
}

const adapter = new TestableClaudeAdapter()

describe('ClaudeAdapter protocol conversion', () => {
  it('converts a simple Anthropic message request to OpenAI format', () => {
    const anthropicRequest = {
      model: 'claude-3-5-sonnet',
      max_tokens: 1024,
      temperature: 0.7,
      system: 'You are a helpful assistant.',
      messages: [
        { role: 'user', content: 'Hello' }
      ]
    }

    const openaiRequest = adapter.testConvertAnthropicToOpenAI(anthropicRequest, 'gpt-4o')

    expect(openaiRequest.model).toBe('gpt-4o')
    expect(openaiRequest.max_tokens).toBe(1024)
    expect(openaiRequest.temperature).toBe(0.7)
    expect(openaiRequest.messages).toHaveLength(2)
    expect(openaiRequest.messages[0]).toEqual({ role: 'system', content: 'You are a helpful assistant.' })
    expect(openaiRequest.messages[1]).toEqual({ role: 'user', content: 'Hello' })
  })

  it('converts Anthropic tools to OpenAI tool format', () => {
    const anthropicRequest = {
      model: 'claude-3-5-sonnet',
      max_tokens: 1024,
      messages: [
        { role: 'user', content: 'What is the weather?' }
      ],
      tools: [
        {
          name: 'get_weather',
          description: 'Get the current weather',
          input_schema: {
            type: 'object',
            properties: {
              location: { type: 'string' }
            }
          }
        }
      ]
    }

    const openaiRequest = adapter.testConvertAnthropicToOpenAI(anthropicRequest, 'gpt-4o')

    expect(openaiRequest.tools).toHaveLength(1)
    expect(openaiRequest.tools[0]).toEqual({
      type: 'function',
      function: {
        name: 'get_weather',
        description: 'Get the current weather',
        parameters: {
          type: 'object',
          properties: {
            location: { type: 'string' }
          }
        }
      }
    })
  })

  it('converts OpenAI response with content to Anthropic format', () => {
    const openaiResponse = {
      id: 'chatcmpl-123',
      model: 'gpt-4o',
      usage: {
        prompt_tokens: 10,
        completion_tokens: 5,
        total_tokens: 15
      },
      choices: [
        {
          message: {
            role: 'assistant',
            content: 'Hi there!'
          },
          finish_reason: 'stop'
        }
      ]
    }

    const anthropicResponse = adapter.testConvertOpenAIToAnthropic(openaiResponse)

    expect(anthropicResponse.type).toBe('message')
    expect(anthropicResponse.role).toBe('assistant')
    expect(anthropicResponse.content).toEqual([{ type: 'text', text: 'Hi there!' }])
    expect(anthropicResponse.stop_reason).toBe('end_turn')
    expect(anthropicResponse.usage).toEqual(openaiResponse.usage)
  })

  it('converts OpenAI tool_calls to Anthropic tool_use blocks', () => {
    const openaiResponse = {
      id: 'chatcmpl-456',
      model: 'gpt-4o',
      usage: {
        prompt_tokens: 20,
        completion_tokens: 10,
        total_tokens: 30
      },
      choices: [
        {
          message: {
            role: 'assistant',
            content: null,
            tool_calls: [
              {
                id: 'call_1',
                type: 'function',
                function: {
                  name: 'get_weather',
                  arguments: '{"location":"Beijing"}'
                }
              }
            ]
          },
          finish_reason: 'tool_calls'
        }
      ]
    }

    const anthropicResponse = adapter.testConvertOpenAIToAnthropic(openaiResponse)

    expect(anthropicResponse.stop_reason).toBe('tool_use')
    expect(anthropicResponse.content).toHaveLength(1)
    expect(anthropicResponse.content[0]).toEqual({
      type: 'tool_use',
      id: 'call_1',
      name: 'get_weather',
      input: { location: 'Beijing' }
    })
  })

  it('converts Anthropic tool_use and tool_result message blocks', () => {
    const anthropicRequest = {
      model: 'claude-3-5-sonnet',
      max_tokens: 1024,
      messages: [
        {
          role: 'assistant',
          content: [
            { type: 'text', text: 'Let me check.' },
            {
              type: 'tool_use',
              id: 'call_1',
              name: 'get_weather',
              input: { location: 'Beijing' }
            }
          ]
        },
        {
          role: 'user',
          content: [
            {
              type: 'tool_result',
              tool_use_id: 'call_1',
              content: [{ type: 'text', text: 'Sunny, 25°C' }]
            }
          ]
        }
      ]
    }

    const openaiRequest = adapter.testConvertAnthropicToOpenAI(anthropicRequest, 'gpt-4o')

    expect(openaiRequest.messages).toHaveLength(2)
    expect(openaiRequest.messages[0]).toEqual({
      role: 'assistant',
      content: 'Let me check.',
      tool_calls: [
        {
          id: 'call_1',
          type: 'function',
          function: {
            name: 'get_weather',
            arguments: '{"location":"Beijing"}'
          }
        }
      ]
    })
    expect(openaiRequest.messages[1]).toEqual({
      role: 'tool',
      tool_call_id: 'call_1',
      content: 'Sunny, 25°C'
    })
  })
})
