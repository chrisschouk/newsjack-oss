import { buildCli } from './cli'
import { createNewsjackMcpServer } from './server'

const cli = buildCli()

if (process.argv.length === 2 && !process.stdin.isTTY) {
  createNewsjackMcpServer()
    .startStdio()
    .catch((error) => {
      console.error('MCP server error:', error)
      process.exitCode = 1
    })
} else {
  cli.parse(process.argv)
}
