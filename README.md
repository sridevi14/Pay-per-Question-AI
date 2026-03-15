# GOAT Payment Agent

> Pay-per-use AI chat agent with **ERC-8004 on-chain identity** + **x402 payments** on GOAT Network.

Built at OpenClaw Hackathon — Chennai, March 2026.

---

## What This Is

A working AI agent that:

- Has a **verified on-chain identity** (ERC-8004, GOAT Testnet3)
- Charges **per question** using x402 (HTTP 402 payment protocol)
- Answers questions for **0.1 USDC** per request via MetaMask
- No accounts. No subscriptions. Just pay and ask.

```
User asks a question
  → Agent returns 402 + payment order details
  → User pays 0.1 USDC on-chain via MetaMask
  → x402 API confirms payment on GOAT Testnet3
  → Agent returns the AI answer
```

---

## Stack

| Layer | Tech |
|---|---|
| Payments | x402 protocol (GOAT Network) |
| Identity | ERC-8004 Identity Registry |
| Chain | GOAT Testnet3 (Chain ID 48816) |
| Token | USDC (`0x29d1ee93e9ecf6e50f309f498e40a6b42d352fa1`) |
| Backend | Node.js + Express |
| Frontend | Vanilla JS + MetaMask |
| AI | OpenAI-compatible (mock fallback included) |

---

## Quick Start

### 1. Clone and install

```bash
git clone <repo>
cd hack
npm install
```

### 2. Set up environment

```bash
cp .env.example .env
# Fill in your credentials
```

Required `.env` fields:

```env
GOATX402_API_URL=https://x402-api-lx58aabp0r.testnet3.goat.network
GOATX402_MERCHANT_ID=your_merchant_id
GOATX402_API_KEY=your_api_key
GOATX402_API_SECRET=your_api_secret

AGENT_PRIVATE_KEY=your_private_key
AGENT_WALLET_ADDRESS=0xYourWalletAddress

# Optional — mock responses used if not set
OPENAI_API_KEY=sk-...
```

Get credentials from the GOAT onboarding bot — see [GOAT Network docs](https://docs.goat.network).

### 3. Run

```bash
npm start
# → http://localhost:3000
```

### 4. Register on-chain identity (optional, one-time)

```bash
npm run register-agent
# Outputs: AGENT_ID=42
# Add to .env: AGENT_ID=42
```

---

## How to Use

1. Open `http://localhost:3000`
2. Click **Connect MetaMask** (auto-adds GOAT Testnet3 with chain ID 48816)
3. Type a question and click **Ask →**
4. Approve the 0.1 USDC payment in MetaMask
5. Wait for on-chain confirmation (~10–30 seconds)
6. Get your AI answer

> **Important:** Pay from a **different wallet** than the agent's receive wallet. Paying to yourself (same address) won't be detected by the x402 system.

---

## MetaMask Setup

GOAT Testnet3 network settings:

| Field | Value |
|---|---|
| Network Name | GOAT Testnet3 |
| RPC URL | `https://rpc.testnet3.goat.network` |
| Chain ID | **48816** |
| Currency | BTC |
| Explorer | `https://explorer.testnet3.goat.network` |

Get testnet tokens: [bridge.testnet3.goat.network/faucet](https://bridge.testnet3.goat.network/faucet)

---

## API Reference

### `GET /agent`
Agent card — identity, services, pricing.

### `GET /identity`
ERC-8004 on-chain identity details.

### `POST /chat` — 0.1 USDC

**Step 1 — Request without payment:**
```bash
curl -X POST http://localhost:3000/chat \
  -H "Content-Type: application/json" \
  -H "X-From-Address: 0xYourWallet" \
  -d '{"question": "What is GOAT Network?"}'
```

Response (HTTP 402):
```json
{
  "error": "Payment required",
  "orderId": "abc-123",
  "payToAddress": "0xAgentWallet...",
  "amountWei": "100000",
  "amountUsdc": 0.1,
  "chainId": 48816
}
```

**Step 2 — Pay on-chain (via MetaMask or cast):**
```bash
cast send 0x29d1ee93e9ecf6e50f309f498e40a6b42d352fa1 \
  "transfer(address,uint256)" 0xAgentWallet 100000 \
  --private-key $PK \
  --rpc-url https://rpc.testnet3.goat.network
```

**Step 3 — Retry with payment proof:**
```bash
curl -X POST http://localhost:3000/chat \
  -H "Content-Type: application/json" \
  -H "X-Order-ID: abc-123" \
  -d '{"question": "What is GOAT Network?"}'
```

Response (HTTP 200):
```json
{
  "question": "What is GOAT Network?",
  "answer": "GOAT Network is a Bitcoin Layer 2...",
  "payment": { "orderId": "abc-123", "txHash": "0x..." },
  "paidUsdc": 0.1
}
```

### `GET /payment/status/:orderId`
Poll order status. Returns `CHECKOUT_VERIFIED` → `PAYMENT_CONFIRMED`.

---

## Project Structure

```
hack/
  .env                    ← credentials (never commit)
  package.json
  public/
    index.html            ← MetaMask UI + payment flow
  src/
    config.js             ← env config
    x402-client.js        ← GOAT x402 REST client (HMAC-SHA256 auth)
    x402.js               ← requirePayment() Express middleware
    agent-identity.js     ← ERC-8004 on-chain identity
    chat.js               ← AI responses (OpenAI or mock)
    server.js             ← Express routes
    register-agent.js     ← one-time ERC-8004 registration
```

---

## x402 Payment Flow

```
┌─────────────┐         ┌───────────────┐         ┌──────────────────┐
│   Browser   │         │ Express Server│         │  GOAT x402 API   │
│  + MetaMask │         │               │         │                  │
└──────┬──────┘         └───────┬───────┘         └────────┬─────────┘
       │  POST /chat            │                          │
       │ ─────────────────────► │                          │
       │                        │  POST /api/v1/orders     │
       │                        │ ────────────────────────►│
       │                        │         402 + orderId    │
       │    402 + payToAddress  │ ◄────────────────────────│
       │ ◄───────────────────── │                          │
       │                        │                          │
       │  [MetaMask USDC tx]    │                          │
       │ ──────────────────────────────────────────────►   │
       │                        │                          │
       │  POST /chat            │                          │
       │  + X-Order-ID header   │                          │
       │ ─────────────────────► │                          │
       │                        │  GET /api/v1/orders/id   │
       │                        │ ────────────────────────►│
       │                        │   PAYMENT_CONFIRMED      │
       │                        │ ◄────────────────────────│
       │                        │                          │
       │     AI answer          │                          │
       │ ◄───────────────────── │                          │
```

---

## ERC-8004 + x402: The Stack

```
ERC-8004 Identity Registry   →  Who is this agent?
  agentId, owner, agentURI      Discoverable, portable, on-chain

x402 Payments                →  How does it charge?
  HTTP 402, USDC, GOAT L2       Frictionless, no accounts needed

Reputation Registry          →  Should I trust it?
  feedback + proofOfPayment     Economic reputation, hard to fake
```

---

## Chain Info

| | |
|---|---|
| Chain ID | 48816 (0xBEB0) |
| RPC | `https://rpc.testnet3.goat.network` |
| Backup RPC | `https://rpc.ankr.com/goat_testnet` |
| Explorer | `https://explorer.testnet3.goat.network` |
| USDC | `0x29d1ee93e9ecf6e50f309f498e40a6b42d352fa1` |
| Identity Registry | `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` |
| Reputation Registry | `0x8004BAa17C55a88189AE136b182e5fdA19dE9b63` |

---

Built on [GOAT Network](https://goat.network) — the Bitcoin L2 for the Agent Economy.
