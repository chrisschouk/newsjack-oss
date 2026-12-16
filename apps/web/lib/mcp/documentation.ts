/**
 * Self-Contained MCP Tool Documentation Module
 * Produces complete, API-grade documentation blocks for every tool.
 */

import { MCP_TOOLS } from './tools-registry';
import { zodToJsonSchema } from './executor';

export interface McpToolDoc {
  name: string;
  title: string;
  category: string;
  description: string;
  requiredScopes: string[];
  annotations: {
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint: boolean;
    openWorldHint: boolean;
  };
  parameters: Array<{
    name: string;
    type: string;
    required: boolean;
    default?: any;
    description: string;
  }>;
  jsonSchema: Record<string, any>;
  exampleCall: {
    method: 'tools/call';
    params: {
      name: string;
      arguments: Record<string, any>;
    };
  };
  exampleResponse: Record<string, any>;
  errorScenarios: Array<{
    condition: string;
    recovery: string;
  }>;
}

export function generateAllToolDocs(): McpToolDoc[] {
  return MCP_TOOLS.map((tool) => {
    const jsonSchema = zodToJsonSchema(tool.inputSchema);
    const properties = jsonSchema.properties || {};
    const requiredKeys = new Set(jsonSchema.required || []);

    const parameters = Object.entries(properties).map(([key, val]: [string, any]) => ({
      name: key,
      type: val.type || (val.enum ? `enum(${val.enum.join('|')})` : 'string'),
      required: requiredKeys.has(key),
      default: val.default,
      description: val.description || '',
    }));

    // Generate specific sample args for each tool
    const sampleArgs: Record<string, any> = {};
    if (tool.name === 'list_stories') {
      sampleArgs.limit = 5;
      sampleArgs.min_relevance = 0.5;
      sampleArgs.sort_by = 'relevance';
    } else if (tool.name === 'get_story') {
      sampleArgs.story_id = 'story_12345';
    } else if (tool.name === 'generate_post') {
      sampleArgs.story_id = 'story_12345';
      sampleArgs.platform = 'linkedin';
      sampleArgs.style = 'thought-leadership';
    } else if (tool.name === 'roast_post') {
      sampleArgs.post_content = 'Excited to announce our new single is dropping on Spotify today!';
      sampleArgs.platform = 'twitter';
    } else if (tool.name === 'add_source') {
      sampleArgs.name = 'Music Week Feed';
      sampleArgs.url = 'https://musicweek.com/rss';
      sampleArgs.industry_slug = 'music';
    } else if (tool.name === 'schedule_post') {
      sampleArgs.content = 'Analysis on today streaming accord: why direct fan relations win.';
      sampleArgs.platform = 'twitter';
      sampleArgs.scheduled_for = '2026-08-25T14:00:00Z';
    } else {
      parameters.forEach((p) => {
        if (p.required) sampleArgs[p.name] = p.default || (p.type === 'number' ? 10 : 'sample_value');
      });
    }

    return {
      name: tool.name,
      title: tool.title,
      category: tool.category,
      description: tool.description,
      requiredScopes: tool.requiredScopes,
      annotations: {
        readOnlyHint: tool.annotations.readOnlyHint,
        destructiveHint: tool.annotations.destructiveHint,
        idempotentHint: tool.annotations.idempotentHint,
        openWorldHint: tool.annotations.openWorldHint,
      },
      parameters,
      jsonSchema,
      exampleCall: {
        method: 'tools/call',
        params: {
          name: tool.name,
          arguments: sampleArgs,
        },
      },
      exampleResponse: {
        content: [
          {
            type: 'text',
            text: `[Sample Output for ${tool.name}]`,
          },
        ],
      },
      errorScenarios: [
        {
          condition: 'Missing or unauthenticated bearer token',
          recovery: 'Provide a valid Bearer nj_ak_* key or OAuth access token in Authorization header.',
        },
        {
          condition: 'Invalid parameter schema types',
          recovery: 'Ensure all required fields match the specified types in parameters table.',
        },
      ],
    };
  });
}
