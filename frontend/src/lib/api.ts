const API_URL = import.meta.env.VITE_API_URL as string | undefined

if (!API_URL) {
  throw new Error('VITE_API_URL is not set. Copy .env.example to .env.local.')
}

export interface ApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  token?: string
}

export class ApiError extends Error {
  readonly status: number
  /** FastAPI's `detail`: a message, or the list of invalid fields of a 422. */
  readonly detail: unknown

  constructor(status: number, detail: unknown) {
    super(typeof detail === 'string' ? detail : `Request failed with status ${status}`)
    this.status = status
    this.detail = detail
  }
}

interface RawAnswer {
  status: number
  data: unknown
}

type Transport = (path: string, options: ApiOptions) => Promise<RawAnswer>

const overHttp: Transport = async (path, { method = 'GET', body, token }) => {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  const response = await fetch(`${API_URL}/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data: unknown = response.status === 204 ? null : await response.json().catch(() => null)
  return { status: response.status, data }
}

let transport = overHttp

/** The demo answers requests in the browser instead of sending them (see src/demo). */
export function setTransport(next: Transport) {
  transport = next
}

/** One API call. `T` is the answer's type: Answer<'/barbers'> for `GET /barbers`. */
export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const { status, data } = await transport(path, options)
  if (status < 200 || status > 299) throw new ApiError(status, (data as { detail?: unknown } | null)?.detail)
  return data as T
}
