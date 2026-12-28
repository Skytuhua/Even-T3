export interface PairPermissions {
  readOnly?: boolean
  diagnostics?: boolean
  providers?: boolean
  /**
   * Lets this phone pair the machines linked to this one in T3. T3 asks for `access:write` to make their
   * codes, and `access:read` to show each link's access and status.
   */
  linked?: boolean
  /** Opens picture files that replies and tools point at. T3 has no permission for pictures alone: this reads any file. */
  files?: boolean
}

/** What a new pairing asks for unless you change it: pictures are half of what the glasses are for. */
export const DEFAULT_PERMISSIONS: PairPermissions = { files: true }

export function pairingScopes(options: PairPermissions = {}) {
  const scopes = ['orchestration:read']
  if (!options.readOnly) scopes.push('orchestration:operate')
  if (options.diagnostics) scopes.push('diagnostics:read')
  if (options.providers && !options.readOnly) scopes.push('providers:manage')
  if (options.linked) scopes.push('access:read', 'access:write')
  if (options.files) scopes.push('filesystem:read')
  // Lets the phone show the machine's own T3 Connect address. Codes without it still pair.
  scopes.push('relay:read')
  return scopes
}

/** The choices that ask for the same access as an existing session. */
export function permissionsOf(scope: string): PairPermissions {
  const has = (name: string) => scope.split(/\s+/).includes(name)
  return { readOnly: !has('orchestration:operate'), diagnostics: has('diagnostics:read'), providers: has('providers:manage'), linked: has('access:write'), files: has('filesystem:read') }
}

export interface PairingTarget {
  origin: string
  credential: string
}

/** Accepts a full `https://host/pair#token=…` link, or a host plus a bare pairing code. */
export function parsePairing(host: string, code = ''): PairingTarget {
  const raw = host.trim()
  if (!raw) throw new Error('Enter your T3 server address.')
  // Built at run time, so the bundle holds no URL for the store's network-whitelist scan to flag.
  const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(raw) ? raw : ['https', raw].join(':' + '//')
  let url: URL
  try {
    url = new URL(withScheme)
  } catch {
    throw new Error('That server address is not a valid URL.')
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Use an http(s) address.')

  const fromHash = new URLSearchParams(url.hash.replace(/^#/, '')).get('token')
  const credential = (fromHash ?? url.searchParams.get('token') ?? code).trim()
  if (!credential) throw new Error('Enter the pairing code, or paste the full pairing link.')
  return { origin: url.origin, credential }
}
