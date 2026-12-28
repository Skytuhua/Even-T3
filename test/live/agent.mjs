#!/usr/bin/env node
// A stand-in coding agent for the live tests. A real T3 server runs it over the Agent Client Protocol
// (JSON-RPC, one message per line), so threads get real text, pictures and approvals with no account.
// The prompt picks what it does: "show pictures", "show a file" or "ask first", otherwise it echoes.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { samplePng } from './samplePng.mjs'

const send = message => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n')
const sessions = new Map()
const waiting = new Map()
let nextId = 1

const update = (sessionId, body) => send({ method: 'session/update', params: { sessionId, update: body } })
const say = (sessionId, text) => update(sessionId, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } })
const ask = (method, params) => new Promise(resolve => {
  const id = `agent-${nextId++}`
  waiting.set(id, resolve)
  send({ id, method, params })
})

async function prompt({ sessionId, prompt: blocks }) {
  const text = blocks.filter(b => b.type === 'text').map(b => b.text).join(' ')
  const cwd = sessions.get(sessionId)
  const toolCallId = `call-${nextId++}`
  if (/show pictures/.test(text)) {
    // As an MCP tool result: T3 keeps those pictures, and drops ones sent as ACP content blocks.
    const content = [320, 200].map(width => ({ type: 'image', mimeType: 'image/png', data: samplePng(width, 200).toString('base64') }))
    update(sessionId, { sessionUpdate: 'tool_call', toolCallId, title: 'Take screenshots', kind: 'other', status: 'in_progress' })
    update(sessionId, { sessionUpdate: 'tool_call_update', toolCallId, status: 'completed', rawOutput: { content } })
    say(sessionId, 'Two screenshots are ready.')
  } else if (/show a file/.test(text)) {
    mkdirSync(join(cwd, 'shots'), { recursive: true })
    writeFileSync(join(cwd, 'shots', 'home page.png'), samplePng(1280, 800))
    say(sessionId, 'Here is the page.\n\n![Home page](<shots/home page.png>)')
  } else if (/ask first/.test(text)) {
    const answer = await ask('session/request_permission', {
      sessionId,
      toolCall: { toolCallId, title: 'rm -rf build', kind: 'execute', status: 'pending', rawInput: { command: 'rm -rf build' } },
      options: [
        { optionId: 'yes', name: 'Allow once', kind: 'allow_once' },
        { optionId: 'no', name: 'Reject', kind: 'reject_once' },
      ],
    })
    say(sessionId, `Permission: ${answer?.outcome?.optionId ?? answer?.outcome?.outcome}`)
  } else {
    say(sessionId, `Echo: ${text}`)
  }
  return { stopReason: 'end_turn' }
}

const methods = {
  initialize: () => ({
    protocolVersion: 1,
    agentInfo: { name: 't3-code-glasses-stand-in', version: '1.0.0' },
    agentCapabilities: { loadSession: false, promptCapabilities: { image: true } },
    authMethods: [],
  }),
  'session/new': ({ cwd }) => {
    const sessionId = `session-${nextId++}`
    sessions.set(sessionId, cwd)
    return { sessionId }
  },
  'session/prompt': prompt,
}

createInterface({ input: process.stdin }).on('line', async line => {
  if (!line.trim()) return
  const { id, method, params, result } = JSON.parse(line)
  if (!method) {
    waiting.get(id)?.(result)
    waiting.delete(id)
    return
  }
  if (id === undefined) return
  const run = methods[method]
  if (!run) return send({ id, error: { code: -32601, message: `Unknown method ${method}` } })
  try {
    send({ id, result: await run(params) })
  } catch (error) {
    send({ id, error: { code: -32000, message: String(error) } })
  }
})
