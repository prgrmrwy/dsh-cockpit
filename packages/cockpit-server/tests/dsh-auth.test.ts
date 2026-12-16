import { describe, expect, it, vi } from 'vitest'
import { dshCookieName, exchangeDshLaunchToken, inspectDshCookie, isDshAuthenticationRequired } from '../src/connectivity/dsh-auth.js'

const endpoint = new URL('http://127.0.0.1:3081')
const otherAuthority = '127.0.0.1:3999'
const token = 'abcdefghijklmnop'
/** Same single source of truth the server uses, so a change to the binding
 * derivation cannot pass this suite by being duplicated here. */
const cookieNameFor = dshCookieName

function response(body: string, status: number, headers: Record<string, string>): Response {
  return new Response(body, { status, headers })
}

describe('DSH authentication challenge', () => {
  const html = `<!doctype html>
<html lang="en"><head><title>Connect to this Host</title></head><body>
<section id="auth-card" class="card"><form id="token-form" action="./" method="get" aria-labelledby="token-title">
<input id="token" type="password" name="token" required></form>
<dsh-device-pairing></dsh-device-pairing></section>
<script defer src="./pairing/client.js"></script></body></html>`

  it('recognizes the 0.3 Host login form and the legacy text challenge', () => {
    expect(isDshAuthenticationRequired(401, html, 'text/html; charset=utf-8')).toBe(true)
    expect(isDshAuthenticationRequired(401, 'dsh web authentication required; reopen the URL printed by dsh web.', 'text/plain')).toBe(true)
  })

  it('rejects generic or incomplete login pages and unexpected response types', () => {
    expect(isDshAuthenticationRequired(200, html, 'text/html')).toBe(false)
    expect(isDshAuthenticationRequired(401, html, 'text/plain')).toBe(false)
    expect(isDshAuthenticationRequired(401, '<title>Connect to this Host</title>', 'text/html')).toBe(false)
    for (const marker of ['action="./"', 'name="token"', '<dsh-device-pairing>', './pairing/client.js']) {
      expect(isDshAuthenticationRequired(401, html.replace(marker, ''), 'text/html')).toBe(false)
    }
  })
})

describe('DSH launch token exchange authority binding', () => {
  it.each(['/', './'])('accepts only the known clean root redirect %s without following it', async location => {
    const fetcher = vi.fn(async (_input, init) => {
      expect(init?.redirect).toBe('manual')
      expect(init?.method).toBe('GET')
      return response('', 303, { location, 'set-cookie': `${cookieNameFor(endpoint.host)}=signed; Max-Age=60; Path=/; HttpOnly` })
    }) as unknown as typeof fetch
    const result = await exchangeDshLaunchToken(endpoint, token, { fetch: fetcher })
    expect(result.cleanUrl.href).toBe(new URL('/', endpoint).href)
    expect(result.authority).toBe(endpoint.host)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it.each(['', '//example.invalid/', 'http://127.0.0.1:3081/', '/?x=1', './?token=x', '/#x', './#x', '/child', '../', '/%2e/', '%2f', '.'])('rejects unrecognized redirect %j', async location => {
    const fetcher = vi.fn(async () => response('', 303, { location, 'set-cookie': `${cookieNameFor(endpoint.host)}=signed; Max-Age=60` })) as unknown as typeof fetch
    await expect(exchangeDshLaunchToken(endpoint, token, { fetch: fetcher })).rejects.toThrow(/authentication failed/)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it.each([
    undefined,
    `${cookieNameFor(endpoint.host)}=; Max-Age=60`,
    `${cookieNameFor(endpoint.host)}=signed`,
    `${cookieNameFor(endpoint.host)}=signed; Expires=Thu, 01 Jan 1970 00:00:00 GMT`,
    `${cookieNameFor(otherAuthority)}=signed; Max-Age=60`,
  ])('keeps cookie validation strict for relative redirect: %j', async cookie => {
    const fetcher = vi.fn(async () => response('', 303, { location: './', ...(cookie === undefined ? {} : { 'set-cookie': cookie }) })) as unknown as typeof fetch
    await expect(exchangeDshLaunchToken(endpoint, token, { fetch: fetcher })).rejects.toThrow(/authentication failed/)
  })
  it('allows the same current typert token to validate and then exchange for the browser', async () => {
    // The supported typert contract: one current token can be exchanged by the
    // server to VALIDATE it and then by the browser to obtain its own cookie.
    // Each exchange mints a different cookie value; only the name is stable,
    // and the name must bind to the endpoint authority.
    let minted = 0
    const fetcher = vi.fn(async (input: Parameters<typeof fetch>[0]) => {
      minted += 1
      expect(String(input)).toBe('http://127.0.0.1:3081/?token=' + token)
      return response('', 303, {
        location: '/',
        'set-cookie': `${cookieNameFor(endpoint.host)}=signed-${minted}; Max-Age=2592000; Path=/; HttpOnly; SameSite=Strict`,
      })
    }) as unknown as typeof fetch

    const serverSession = await exchangeDshLaunchToken(endpoint, token, { fetch: fetcher })
    const browserSession = await exchangeDshLaunchToken(endpoint, token, { fetch: fetcher })

    expect(serverSession.cookie).toBe(`${cookieNameFor(endpoint.host)}=signed-1`)
    expect(browserSession.cookie).toBe(`${cookieNameFor(endpoint.host)}=signed-2`)
    expect(serverSession.authority).toBe(endpoint.host)
    expect(inspectDshCookie(serverSession.cookie, endpoint.host, serverSession.expiresAt)).toBe(true)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('rejects a cookie whose name is not the deterministic name for the endpoint authority', async () => {
    const fetcher = vi.fn(async () => response('', 303, {
      location: '/',
      // Right prefix, wrong authority: the exact class of response that must
      // never be accepted as proof that this endpoint validated the token.
      'set-cookie': `${cookieNameFor(otherAuthority)}=foreign; Max-Age=2592000; Path=/; HttpOnly`,
    })) as unknown as typeof fetch

    await expect(exchangeDshLaunchToken(endpoint, token, { fetch: fetcher })).rejects.toThrow(/authentication failed/iu)
  })

  it('rejects a response that is not the official clean 303 redirect', async () => {
    const wrongStatus = vi.fn(async () => response('', 200, {
      'set-cookie': `${cookieNameFor(endpoint.host)}=signed; Max-Age=60; Path=/; HttpOnly`,
    })) as unknown as typeof fetch
    const wrongLocation = vi.fn(async () => response('', 303, {
      location: '/somewhere-else',
      'set-cookie': `${cookieNameFor(endpoint.host)}=signed; Max-Age=60; Path=/; HttpOnly`,
    })) as unknown as typeof fetch
    const noExpiry = vi.fn(async () => response('', 303, {
      location: '/',
      'set-cookie': `${cookieNameFor(endpoint.host)}=signed; Path=/; HttpOnly`,
    })) as unknown as typeof fetch

    await expect(exchangeDshLaunchToken(endpoint, token, { fetch: wrongStatus })).rejects.toThrow(/authentication failed/iu)
    await expect(exchangeDshLaunchToken(endpoint, token, { fetch: wrongLocation })).rejects.toThrow(/authentication failed/iu)
    await expect(exchangeDshLaunchToken(endpoint, token, { fetch: noExpiry })).rejects.toThrow(/authentication failed/iu)
  })

  it('rejects an invalid token shape before issuing any request', async () => {
    const fetcher = vi.fn() as unknown as typeof fetch
    await expect(exchangeDshLaunchToken(endpoint, 'short', { fetch: fetcher })).rejects.toThrow(/token invalid/iu)
    expect(fetcher).not.toHaveBeenCalled()
  })
})
