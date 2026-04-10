import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')

test('execute_typescript runs successfully through the built MCP server', async () => {
  const client = new Client({
    name: 'codex-code-mode-smoke-test',
    version: '0.0.0',
  })

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(repoRoot, 'dist/index.js')],
    cwd: repoRoot,
    stderr: 'pipe',
  })

  const stderrChunks: string[] = []
  transport.stderr?.on('data', (chunk) => {
    stderrChunks.push(String(chunk))
  })

  try {
    await client.connect(transport)

    const { tools } = await client.listTools()
    assert.equal(
      tools.some((tool) => tool.name === 'execute_typescript'),
      true,
      'expected execute_typescript to be exposed',
    )

    const result = await client.callTool({
      name: 'execute_typescript',
      arguments: {
        typescriptCode: [
          'const values = [1, 2, 3]',
          "console.log('sum', values.reduce((total, value) => total + value, 0))",
          'return values.map((value) => value * 2)',
        ].join('\n'),
      },
    })

    assert.equal(result.isError, undefined)
    assert.equal(result.content.length, 1)

    const [content] = result.content
    assert.equal(content.type, 'text')

    const payload = JSON.parse(content.text) as {
      success: boolean
      result?: unknown
      logs?: unknown
    }

    assert.deepEqual(payload, {
      success: true,
      result: [2, 4, 6],
      logs: ['sum 6'],
    })
    assert.equal(stderrChunks.join(''), '')
  } finally {
    await transport.close()
  }
})
