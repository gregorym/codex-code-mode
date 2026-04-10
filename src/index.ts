import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { stripTypeScript } from '@tanstack/ai-code-mode'
import { createQuickJSIsolateDriver } from '@tanstack/ai-isolate-quickjs'
import { z } from 'zod/v4'

const DEFAULT_TIMEOUT_MS = Number(process.env.TANSTACK_CODE_MODE_TIMEOUT_MS ?? 30_000)
const DEFAULT_MEMORY_LIMIT_MB = Number(process.env.TANSTACK_CODE_MODE_MEMORY_LIMIT_MB ?? 128)

const ExecuteTypescriptInput = z.object({
  typescriptCode: z
    .string()
    .min(1)
    .describe(
      'TypeScript function body to execute in the sandbox. You can use top-level await and return a value.',
    ),
  timeoutMs: z.number().int().min(100).max(120_000).optional(),
  memoryLimitMb: z.number().int().min(16).max(1024).optional(),
})

const ExecuteTypescriptOutput = z.object({
  success: z.boolean(),
  result: z.unknown().optional(),
  logs: z.array(z.string()).optional(),
  error: z
    .object({
      message: z.string(),
      name: z.string().optional(),
      line: z.number().optional(),
    })
    .optional(),
})

const driver = createQuickJSIsolateDriver({
  timeout: DEFAULT_TIMEOUT_MS,
  memoryLimit: DEFAULT_MEMORY_LIMIT_MB,
})

async function executeTypescript(
  input: z.infer<typeof ExecuteTypescriptInput>,
): Promise<z.infer<typeof ExecuteTypescriptOutput>> {
  let transpiledCode: string

  try {
    transpiledCode = await stripTypeScript(input.typescriptCode)
  } catch (error) {
    return {
      success: false,
      error: {
        message: error instanceof Error ? error.message : String(error),
        name: 'TypeScriptError',
      },
    }
  }

  const context = await driver.createContext({
    bindings: {},
    timeout: input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    memoryLimit: input.memoryLimitMb ?? DEFAULT_MEMORY_LIMIT_MB,
  })

  try {
    const result = await context.execute(transpiledCode)

    if (result.success) {
      return {
        success: true,
        result: result.value,
        logs: result.logs,
      }
    }

    return {
      success: false,
      logs: result.logs,
      error: result.error
        ? {
            message: result.error.message,
            name: result.error.name,
          }
        : {
            message: 'Unknown execution error',
          },
    }
  } finally {
    await context.dispose()
  }
}

const server = new McpServer({
  name: 'codex-code-mode',
  version: '0.2.0',
})

server.tool(
  'execute_typescript',
  'Execute arbitrary TypeScript in a QuickJS sandbox. This runs code only inside the sandbox: no filesystem, network, process, or shell access is available unless separate tools are added later.',
  ExecuteTypescriptInput.shape,
  async (rawInput) => {
    try {
      const input = ExecuteTypescriptInput.parse(rawInput)
      const output = await executeTypescript(input)

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(output, null, 2),
          },
        ],
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                success: false,
                error: {
                  message,
                  name: 'ToolError',
                },
              },
              null,
              2,
            ),
          },
        ],
        isError: true,
      }
    }
  },
)

const transport = new StdioServerTransport()
await server.connect(transport)
