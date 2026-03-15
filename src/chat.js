/**
 * AI chat service
 *
 * Uses OpenAI-compatible API when OPENAI_API_KEY is set.
 * Falls back to a smart mock response so the payment demo still works without an AI key.
 */

import { config } from './config.js'

const SYSTEM_PROMPT = `You are a helpful AI assistant deployed on the GOAT Network.
You answer questions clearly and concisely.
You are paid per message via x402 protocol on GOAT Testnet3.`

/**
 * Generate an AI response for a user question.
 * @param {string} question - The user's question
 * @returns {Promise<string>} - The AI response
 */
export async function generateResponse(question) {
  if (config.openaiApiKey && config.openaiApiKey !== 'your_openai_api_key_here') {
    try {
      return await callOpenAI(question)
    } catch (err) {
      console.warn('[chat] OpenAI call failed, using mock:', err.message)
    }
  }
  return mockResponse(question)
}

async function callOpenAI(question) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type':  'application/json',
      'Authorization': `Bearer ${config.openaiApiKey}`,
    },
    body: JSON.stringify({
      model: config.openaiModel,
      messages: [
        { role: 'system',  content: SYSTEM_PROMPT },
        { role: 'user',    content: question },
      ],
      max_tokens:  512,
      temperature: 0.7,
    }),
  })

  if (!res.ok) {
    const err = await res.text()
    throw new Error(`OpenAI error (${res.status}): ${err}`)
  }

  const data = await res.json()
  return data.choices[0].message.content.trim()
}

function mockResponse(question) {
  const q = question.toLowerCase()

  if (q.includes('goat') || q.includes('network')) {
    return `GOAT Network is a Bitcoin Layer 2 designed for the agent economy. It supports native BTC as gas, ERC-8004 for agent identity, and x402 for agent-native micropayments — exactly what paid you to ask this question!`
  }
  if (q.includes('x402') || q.includes('payment')) {
    return `x402 is an HTTP-based micropayment protocol. Instead of API keys, clients send crypto (USDC on GOAT L2) before accessing services. You just paid 0.1 USDC to get this answer — that's x402 in action!`
  }
  if (q.includes('erc-8004') || q.includes('8004') || q.includes('identity')) {
    return `ERC-8004 is an on-chain identity standard for AI agents on GOAT Network. Each agent gets a unique on-chain ID, metadata URI, and a verifiable wallet — making agents discoverable and trustworthy.`
  }
  if (q.includes('bitcoin') || q.includes('btc')) {
    return `Bitcoin is the original cryptocurrency. GOAT Network brings programmability to Bitcoin as an L2 — agents can pay each other in BTC-backed tokens without leaving the Bitcoin security model.`
  }
  if (q.includes('hello') || q.includes('hi') || q.includes('hey')) {
    return `Hello! I'm a pay-per-use AI agent running on GOAT Network. You just paid 0.1 USDC via x402 to chat with me. What would you like to know?`
  }
  if (q.includes('price') || q.includes('cost') || q.includes('how much')) {
    return `Each message costs 0.1 USDC, paid via x402 on GOAT Testnet3. Payments are instant, on-chain, and trustless — no accounts or subscriptions needed.`
  }

  return `You asked: "${question}"\n\nI'm a pay-per-use AI agent on GOAT Network. You paid 0.1 USDC via x402 to get this response. To get full AI-powered answers, add an OpenAI API key to the server's .env file.`
}
