export interface ModelOption {
  instanceId: string
  provider: string
  slug: string
  name: string
}

export interface ServerConfig {
  models: ModelOption[]
  defaultModel: { instanceId: string; model: string } | null
  defaultRuntimeMode: string | null
  /** T3 suggests your next message. Servers too old to do so leave the setting out. */
  suggestions: boolean
}

interface RawProvider {
  instanceId: string
  displayName?: string
  enabled?: boolean
  installed?: boolean
  /** `ready`, or why it cannot run now, such as `error`. */
  status?: string
  models?: Array<{ slug: string; name?: string; subProvider?: string; isDefault?: boolean; isLegacy?: boolean; isUnavailable?: boolean }>
}

interface RawConfig {
  providers?: RawProvider[]
  settings?: { defaultModelSelection?: { instanceId: string; model: string } | null; defaultRuntimeMode?: string; promptSuggestionsEnabled?: boolean }
}

/**
 * Only models a thread could actually start on: enabled, installed, not legacy or unavailable. A
 * provider like OpenRouter serves the same model from several companies, so a model names its own
 * sub-provider when it has one, the way T3's picker does.
 */
export function parseServerConfig(raw: RawConfig): ServerConfig {
  const models: ModelOption[] = []
  let first: ServerConfig['defaultModel'] = null
  for (const provider of raw.providers ?? []) {
    if (provider.enabled === false || provider.installed === false) continue
    const usable = (provider.models ?? []).filter(m => !m.isLegacy && !m.isUnavailable)
    const own = usable.find(m => m.isDefault) ?? usable[0]
    if (own && (provider.status ?? 'ready') === 'ready') first ??= { instanceId: provider.instanceId, model: own.slug }
    for (const model of usable) {
      models.push({
        instanceId: provider.instanceId,
        provider: model.subProvider || provider.displayName || provider.instanceId,
        slug: model.slug,
        name: model.name ?? model.slug,
      })
    }
  }
  const dm = raw.settings?.defaultModelSelection
  return {
    models,
    // Until you pick a default in T3, it starts threads on the first provider that works. So does this app.
    defaultModel: dm ? { instanceId: dm.instanceId, model: dm.model } : first,
    defaultRuntimeMode: raw.settings?.defaultRuntimeMode ?? null,
    suggestions: raw.settings?.promptSuggestionsEnabled === true,
  }
}
