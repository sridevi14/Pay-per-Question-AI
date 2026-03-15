import 'dotenv/config'

export const config = {
  // x402 merchant
  apiUrl:      process.env.GOATX402_API_URL    || 'https://x402-api-lx58aabp0r.testnet3.goat.network',
  merchantId:  process.env.GOATX402_MERCHANT_ID || '',
  apiKey:      process.env.GOATX402_API_KEY     || '',
  apiSecret:   process.env.GOATX402_API_SECRET  || '',

  // Agent wallet
  agentPrivateKey:    process.env.AGENT_PRIVATE_KEY     || '',
  agentWalletAddress: process.env.AGENT_WALLET_ADDRESS  || '',

  // AI
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  openaiModel:  process.env.OPENAI_MODEL   || 'gpt-4o',

  // Server
  port: parseInt(process.env.PORT || '3000'),

  // Pricing (USDC, 6 decimals)
  prices: {
    chat: parseInt(process.env.PRICE_PER_CHAT || '100000'), // 0.1 USDC
  },

  // GOAT Testnet3
  chainId:        48816,
  tokenSymbol:    'USDC',
  tokenContract:  '0x29d1ee93e9ecf6e50f309f498e40a6b42d352fa1',
  rpcUrl:         'https://rpc.testnet3.goat.network',

  // ERC-8004
  identityRegistry:   '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432',
  reputationRegistry: '0x8004BAa17C55a88189AE136b182e5fdA19dE9b63',
}
