/**
 * GoatX402Client — direct REST implementation
 *
 * Auth algorithm from GOATNetwork/x402/goatx402-sdk-server-ts/src/signature.ts:
 *   1. Stringify all body values, add api_key + timestamp + nonce
 *   2. Filter empty values, remove "sign" if present
 *   3. Sort keys ASCII, build k=v&k=v string
 *   4. HMAC-SHA256(string, apiSecret) → hex
 *   Headers: X-API-Key, X-Timestamp, X-Nonce, X-Sign
 */

import { createHmac, randomBytes } from 'crypto'

function signRequest(params, apiKey, apiSecret) {
  // Stringify all param values
  const strParams = {}
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) {
      strParams[k] = String(v)
    }
  }

  // Add auth fields
  const timestamp = Math.floor(Date.now() / 1000).toString()
  const nonce = `${Date.now().toString(36)}-${randomBytes(12).toString('hex')}`
  strParams.api_key  = apiKey
  strParams.timestamp = timestamp
  strParams.nonce    = nonce

  // Build signature string: remove "sign", drop empty, sort ASCII, join
  const sigStr = Object.keys(strParams)
    .filter(k => k !== 'sign' && strParams[k] !== '')
    .sort()
    .map(k => `${k}=${strParams[k]}`)
    .join('&')

  const sign = createHmac('sha256', apiSecret).update(sigStr).digest('hex')

  return {
    'X-API-Key':   apiKey,
    'X-Timestamp': timestamp,
    'X-Nonce':     nonce,
    'X-Sign':      sign,
  }
}

export class GoatX402Client {
  constructor({ baseUrl, apiKey, apiSecret }) {
    this.baseUrl   = baseUrl.replace(/\/$/, '')
    this.apiKey    = apiKey
    this.apiSecret = apiSecret
  }

  async _request(method, path, body) {
    const url     = `${this.baseUrl}${path}`
    const authHdr = signRequest(body || {}, this.apiKey, this.apiSecret)

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...authHdr },
      body: body ? JSON.stringify(body) : undefined,
    })

    const text = await res.text()
    let data = {}
    try { data = JSON.parse(text) } catch {}

    // 402 is a *success* for order creation
    if (!res.ok && res.status !== 402) {
      const msg = data.error || data.message || text || `HTTP ${res.status}`
      const err = new Error(msg)
      err.status = res.status
      err.body   = text
      throw err
    }

    return data
  }

  /**
   * Create a payment order.
   * API returns HTTP 402 on success — that is correct per spec.
   * Returns normalized: { orderId, payToAddress, flow, expiresAt, amountWei, tokenSymbol }
   */
  async createOrder({ dappOrderId, chainId, tokenSymbol, tokenContract, fromAddress, amountWei }) {
    const body = {
      dapp_order_id: dappOrderId,
      chain_id:      chainId,
      token_symbol:  tokenSymbol,
      from_address:  fromAddress,
      amount_wei:    String(amountWei),
    }
    if (tokenContract) body.token_contract = tokenContract

    const raw = await this._request('POST', '/api/v1/orders', body)
    return normalizeOrder(raw)
  }

  /**
   * Get order status.
   * API: GET /api/v1/orders/{order_id}
   */
  async getOrderStatus(orderId) {
    const raw = await this._request('GET', `/api/v1/orders/${orderId}`)

    // Debugging: log the raw x402 order payload so we can inspect stuck CHECKOUT_VERIFIED
    console.log(`[x402] getOrderStatus raw for ${orderId}:`, JSON.stringify(raw))

    if (raw.status === 'CHECKOUT_VERIFIED' && !raw.tx_hash) {
      console.warn(`[x402] Order ${orderId} is CHECKOUT_VERIFIED with no txHash yet. Waiting for indexer updates.`)
    }

    return {
      orderId:     raw.order_id,
      status:      raw.status,
      txHash:      raw.tx_hash      || null,
      confirmedAt: raw.confirmed_at || null,
      fromAddress: raw.from_address || null,
      amountWei:   raw.amount_wei   || null,
    }
  }
}

// ── Parse x402 response into our middleware's expected shape ──

function normalizeOrder(raw) {
  const opt    = raw.accepts?.[0] || {}
  const goatEx = raw.extensions?.goatx402 || {}

  let flow = raw.flow
  if (!flow && opt.extra?.flow) flow = opt.extra.flow

  let tokenSymbol = raw.token_symbol
  if (!tokenSymbol && opt.extra?.tokenSymbol) tokenSymbol = opt.extra.tokenSymbol

  return {
    orderId:      raw.order_id,
    payToAddress: opt.payTo || '',
    flow:         flow || 'ERC20_DIRECT',
    expiresAt:    goatEx.expiresAt || null,
    tokenSymbol:  tokenSymbol || '',
    amountWei:    opt.amount || opt.maxAmountRequired || '',
    raw,
  }
}
