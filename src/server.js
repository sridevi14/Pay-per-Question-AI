/**
 * GOAT Payment Agent — Express server
 *
 * Routes:
 *   GET  /             → agent card (identity + pricing)
 *   GET  /identity     → ERC-8004 on-chain identity
 *   POST /chat         → pay 0.1 USDC via x402, get AI answer
 *   GET  /payment/status/:orderId → poll order status
 */

import express from 'express'
import cors from 'cors'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { config } from './config.js'
import { requirePayment, client } from './x402.js'
import { loadAgentIdentity } from './agent-identity.js'
import { generateResponse } from './chat.js'

const __dirname = dirname(fileURLToPath(import.meta.url))

const app = express()
app.use(cors())
app.use(express.json())

// Serve frontend
app.use(express.static(join(__dirname, '../public')))

// Cache identity on startup
let agentIdentity = {}
loadAgentIdentity().then(id => { agentIdentity = id }).catch(() => {})

// ── GET / — agent card ────────────────────────────────────────
app.get('/agent', (req, res) => {
  res.json({
    agent:       'GOAT Payment Agent',
    description: 'Pay-per-use AI chat powered by x402 on GOAT Network',
    identity: agentIdentity.registered ? {
      agentId:       agentIdentity.agentId,
      agentRegistry: agentIdentity.agentRegistry,
      name:          agentIdentity.registrationFile?.name,
    } : { registered: false, hint: 'Run: npm run register-agent' },
    services: [
      {
        endpoint:    'POST /chat',
        description: 'Ask anything — get an AI answer',
        price:       `${config.prices.chat / 1e6} USDC`,
        chain:       `GOAT Testnet3 (${config.chainId})`,
      },
    ],
    network: {
      chainId:       config.chainId,
      rpc:           config.rpcUrl,
      tokenSymbol:   config.tokenSymbol,
      tokenContract: config.tokenContract,
    },
    x402Support: true,
  })
})

// ── GET /identity — ERC-8004 ──────────────────────────────────
app.get('/identity', async (req, res) => {
  const identity = await loadAgentIdentity()
  res.json(identity)
})

// ── GET /payment/status/:orderId ──────────────────────────────
app.get('/payment/status/:orderId', async (req, res) => {
  try {
    const status = await client.getOrderStatus(req.params.orderId)
    console.log(`[x402] /payment/status/${req.params.orderId} -> ${status.status}`)
    if (status.txHash) {
      console.log(`[x402] txHash=${status.txHash} confirmedAt=${status.confirmedAt}`)
    }
    res.json(status)
  } catch (err) {
    console.error(`[x402] /payment/status/${req.params.orderId} failed:`, err.message)
    res.status(404).json({ error: err.message })
  }
})

// ── POST /chat — paid endpoint ────────────────────────────────
app.post('/chat',
  requirePayment(config.prices.chat),
  async (req, res) => {
    const { question } = req.body
    if (!question || !question.trim()) {
      return res.status(400).json({ error: 'Provide a "question" field in the request body' })
    }

    try {
      const answer = await generateResponse(question.trim())
      res.json({
        question,
        answer,
        payment: req.payment,
        agent: agentIdentity.agentId ? `Agent #${agentIdentity.agentId}` : 'GOAT Agent',
        paidUsdc: config.prices.chat / 1e6,
      })
    } catch (err) {
      console.error('[chat] Error:', err.message)
      res.status(500).json({ error: 'Failed to generate response', details: err.message })
    }
  }
)

// ── Start ─────────────────────────────────────────────────────
app.listen(config.port, () => {
  console.log(`
GOAT Payment Agent running on http://localhost:${config.port}

  Open: http://localhost:${config.port}
  GET  /agent            → agent card
  GET  /identity         → ERC-8004 identity
  POST /chat             → 0.1 USDC per question
  GET  /payment/status/:id

Chain:    GOAT Testnet3 (${config.chainId})
Token:    ${config.tokenSymbol} (${config.tokenContract})
Merchant: ${config.merchantId || '(set GOATX402_MERCHANT_ID)'}
Wallet:   ${config.agentWalletAddress || '(set AGENT_WALLET_ADDRESS)'}
  `)
})
