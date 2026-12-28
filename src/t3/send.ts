import { assertAudible } from '../audio/wav'
import type { Net } from '../net'
import { canOperate, ReadOnlyError, uploadFile } from './launch'
import { rpc } from './rpc'
import type { Session } from './session'
import type { ThreadStatus } from './types'

import { uuid } from '../uuid'

interface Target { id: string; status: ThreadStatus }

/** What T3 knows a message by. Sent again with the same ones, a message that had arrived after all does not arrive twice. */
export interface SendIds { commandId: string; messageId: string; threadId: string }
export const sendIds = (): SendIds => ({ commandId: uuid(), messageId: uuid(), threadId: uuid() })

/**
 * Messages from the glasses always steer: the server folds them into the running turn if there is one,
 * and starts a turn otherwise. They are never queued behind the current run.
 */
function dispatchMessage(net: Net, session: Session, thread: Target, text: string, attachments: unknown[], ids: SendIds) {
  void thread.status
  return rpc(net, session, 'orchestration.dispatchCommand', {
    type: 'message.dispatch',
    commandId: ids.commandId,
    createdBy: 'user',
    creationSource: 'mobile',
    threadId: thread.id,
    messageId: ids.messageId,
    text,
    attachments,
    deliveryIntent: 'steer',
    dispatchMode: { type: 'start_immediately' },
  })
}

/**
 * Sends a voice message by attaching the raw WAV to the thread. The agent transcribes it itself
 * (the prompt tells it how); nothing else on the phone or in the cloud touches the audio.
 */
export async function sendVoiceMessage(net: Net, session: Session, thread: Target, wav: Uint8Array, prompt: string, ids = sendIds(), now = new Date()) {
  if (!canOperate(session)) throw new ReadOnlyError()
  assertAudible(wav)
  const name = `voice-${now.toISOString().replace(/[:.]/g, '-')}.wav`
  const attachment = await uploadFile(net, session, { name, mimeType: 'audio/wav', bytes: wav })
  await dispatchMessage(net, session, thread, prompt, [attachment], ids)
}

export async function sendTextMessage(net: Net, session: Session, thread: Target, text: string, ids = sendIds()) {
  if (!canOperate(session)) throw new ReadOnlyError()
  await dispatchMessage(net, session, thread, text, [], ids)
}

/** Pins or unpins a thread, as the pin in T3's sidebar does. A new pin goes at the end of the pinned list. */
export async function setThreadPinned(net: Net, session: Session, threadId: string, pinned: boolean) {
  if (!canOperate(session)) throw new ReadOnlyError()
  await rpc(net, session, 'orchestration.dispatchCommand', pinned
    ? { type: 'thread.pin', commandId: uuid(), threadId }
    : { type: 'thread.unpin', commandId: uuid(), threadId })
}

export type RequestResponse =
  | { decision: string }
  | { answers: Record<string, string | string[]>; voiceByQuestionId?: Record<string, Uint8Array> }

/**
 * Answers a question or approval the agent is waiting on. A spoken answer is attached to its question
 * as a WAV, with a text answer that tells the agent to transcribe it.
 */
export async function respondToRequest(net: Net, session: Session, threadId: string, requestId: string | number, response: RequestResponse) {
  if (!canOperate(session)) throw new ReadOnlyError()
  // The server's commands take the request id as a string, though its snapshots may carry a number.
  requestId = String(requestId)
  if ('decision' in response) {
    await rpc(net, session, 'orchestration.dispatchCommand', {
      type: 'runtime-request.respond', commandId: uuid(), threadId, requestId, decision: response.decision,
    })
    return
  }
  const attachmentsByQuestionId: Record<string, unknown[]> = {}
  for (const [questionId, wav] of Object.entries(response.voiceByQuestionId ?? {})) {
    assertAudible(wav)
    attachmentsByQuestionId[questionId] = [await uploadFile(net, session, { name: `answer-${questionId}.wav`, mimeType: 'audio/wav', bytes: wav })]
  }
  await rpc(net, session, 'orchestration.dispatchCommand', {
    type: 'runtime-request.respond', commandId: uuid(), threadId, requestId, answers: response.answers,
    ...(Object.keys(attachmentsByQuestionId).length ? { attachmentsByQuestionId } : {}),
  })
}

/** The text answer sent alongside a spoken one. */
export const VOICE_ANSWER = 'Answered by voice: the attached WAV is my answer. Transcribe it and use it.'
