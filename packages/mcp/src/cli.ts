import { Command } from 'commander'
import {
  NewsjackClient,
  type AgentOperationName,
  type AgentOperationResult,
} from '@totalaudiopromo/newsjack-sdk'
import { resolveAuth } from './auth'
import { createNewsjackMcpServer } from './server'

type GlobalOptions = { apiKey?: string; baseUrl?: string }

function clientFor(program: Command): NewsjackClient {
  const options = program.opts<GlobalOptions>()
  const auth = resolveAuth({ apiKey: options.apiKey, baseUrl: options.baseUrl })
  return new NewsjackClient({ apiKey: auth.apiKey, baseUrl: auth.baseUrl })
}

function resultText(result: AgentOperationResult): string {
  return result.content
    .filter((item) => item.type === 'text')
    .map((item) => item.text)
    .join('\n')
}

async function invoke(
  program: Command,
  name: AgentOperationName | (string & {}),
  input: Record<string, unknown>
): Promise<void> {
  try {
    const result = await clientFor(program).agentOperations.invoke(name, input)
    const output = resultText(result)
    if (result.isError) throw new Error(output || `${name} failed without an error message.`)
    console.log(output || JSON.stringify(result.structuredContent ?? {}, null, 2))
  } catch (error) {
    console.error(`Error: ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  }
}

export function buildCli(): Command {
  const program = new Command()

  program
    .name('newsjack')
    .description('NewsJack CLI and Model Context Protocol server')
    .version('0.1.0')
    .option('--api-key <key>', 'NewsJack API key (nj_ak_*)')
    .option('--base-url <url>', 'NewsJack API base URL')

  program
    .command('stories')
    .description('List owned, scored music-industry Stories')
    .option('-l, --limit <number>', 'Number of Stories to return', '10')
    .option('-r, --min-relevance <number>', 'Minimum relevance score', '0.4')
    .option('-c, --category <name>', 'Filter by category')
    .option('--sort <order>', 'Sort by relevance or recency', 'relevance')
    .action((options) =>
      invoke(program, 'list_stories', {
        limit: Number.parseInt(options.limit, 10),
        min_relevance: Number.parseFloat(options.minRelevance),
        category: options.category,
        sort_by: options.sort,
      })
    )

  program
    .command('story <id>')
    .description('Get an owned Story by ID')
    .action((id) => invoke(program, 'get_story', { story_id: id }))

  program
    .command('generate <storyId> [platform]')
    .description('Create and save a Jack for an owned Story')
    .option('--style <style>', 'Jack format', 'take')
    .action((storyId, platform = 'linkedin', options) =>
      invoke(program, 'generate_post', {
        story_id: storyId,
        platform,
        style: options.style,
      })
    )

  program
    .command('roast <postText>')
    .description('Critique a draft Post against current music-industry news')
    .option('-p, --platform <platform>', 'Twitter or LinkedIn', 'twitter')
    .action((postText, options) =>
      invoke(program, 'roast_post', {
        post_content: postText,
        platform: options.platform,
      })
    )

  program
    .command('operations')
    .description('List the hosted Agent Operations')
    .action(async () => {
      try {
        const operations = await clientFor(program).agentOperations.list()
        for (const operation of operations) console.log(`${operation.name}\t${operation.title}`)
      } catch (error) {
        console.error(`Error: ${error instanceof Error ? error.message : String(error)}`)
        process.exitCode = 1
      }
    })

  program
    .command('call <name>')
    .description('Invoke any hosted Agent Operation')
    .requiredOption('--input <json>', 'JSON object containing the operation input')
    .action((name, options) => {
      try {
        const input = JSON.parse(options.input) as unknown
        if (typeof input !== 'object' || input === null || Array.isArray(input)) {
          throw new Error('--input must be a JSON object.')
        }
        return invoke(program, name, input as Record<string, unknown>)
      } catch (error) {
        console.error(`Error: ${error instanceof Error ? error.message : String(error)}`)
        process.exitCode = 1
      }
    })

  program
    .command('mcp')
    .description('Start the stdio MCP adapter over hosted Agent Operations')
    .action(async () => {
      const options = program.opts<GlobalOptions>()
      const auth = resolveAuth({ apiKey: options.apiKey, baseUrl: options.baseUrl })
      await createNewsjackMcpServer({ apiKey: auth.apiKey, baseUrl: auth.baseUrl }).startStdio()
    })

  return program
}
