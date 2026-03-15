/**
 * x402 payment middleware
 *
 * Flow:
 *  1. Client hits endpoint with no X-Order-ID → server returns 402 + order details
 *  2. Client pays on-chain, retries with X-Order-ID header
 *  3. Middleware verifies payment on-chain → request proceeds
 */

import { GoatX402Client } from './x402-client.js'
import { config } from './config.js'

export const client = new GoatX402Client({
  baseUrl:   config.apiUrl,
  apiKey:    config.apiKey,
  apiSecret: config.apiSecret,
})

// In-memory cache of verified orders (avoids double-verifying the same order)
const verifiedOrders = new Map()

export function requirePayment(amountWei) {
  return async (req, res, next) => {
    const orderId = req.headers['x-order-id']

    // No payment header → create order and return 402
    if (!orderId) {
      const fromAddress = req.headers['x-from-address'] || '0x0000000000000000000000000000000000000000'

      try {
        const order = await client.createOrder({
          dappOrderId:   `agent-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          chainId:       config.chainId,
          tokenSymbol:   config.tokenSymbol,
          tokenContract: config.tokenContract,
          fromAddress,
          amountWei,
        })

        console.log(`[x402] Order created: ${order.orderId} payTo=${order.payToAddress}`)

        return res.status(402).json({
          error:        'Payment required',
          orderId:      order.orderId,
          payToAddress: order.payToAddress || config.agentWalletAddress,
          amountWei:    String(amountWei),
          amountUsdc:   amountWei / 1e6,
          tokenSymbol:  config.tokenSymbol,
          chainId:      config.chainId,
          expiresAt:    order.expiresAt,
          instructions: `Pay ${amountWei / 1e6} USDC to ${order.payToAddress} on GOAT Testnet3, then retry with header X-Order-ID: ${order.orderId}`,
        })
      } catch (err) {
        console.error('[x402] createOrder failed:', err.message)
        return res.status(500).json({ error: 'Failed to create payment order', details: err.message })
      }
    }

    // Already verified? Let through immediately
    if (verifiedOrders.has(orderId)) {
      req.payment = verifiedOrders.get(orderId)
      return next()
    }

    // Verify payment on-chain
    try {
      const status = await client.getOrderStatus(orderId)

      if (status.status === 'PAYMENT_CONFIRMED' || status.status === 'INVOICED') {
        const paymentInfo = {
          orderId,
          paidAt:      status.confirmedAt,
          fromAddress: status.fromAddress,
          amountWei:   status.amountWei,
          txHash:      status.txHash,
        }
        verifiedOrders.set(orderId, paymentInfo)
        req.payment = paymentInfo
        console.log(`[x402] Payment verified: ${orderId} tx=${status.txHash}`)
        return next()
      }

      return res.status(402).json({
        error:   'Payment not confirmed',
        orderId,
        status:  status.status,
        message: `Order is ${status.status}. Pay first, then retry.`,
      })
    } catch (err) {
      console.error('[x402] getOrderStatus failed:', err.message)
      return res.status(402).json({ error: 'Could not verify payment', details: err.message })
    }
  }
}
