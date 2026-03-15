/**
 * One-time script: register this agent on the ERC-8004 Identity Registry
 *
 * Run: npm run register-agent
 * Then add the printed AGENT_ID to your .env
 */

import 'dotenv/config'
import { registerAgent } from './agent-identity.js'
import { config } from './config.js'

if (!config.agentPrivateKey) {
  console.error('AGENT_PRIVATE_KEY not set in .env')
  process.exit(1)
}

const SERVICE_ENDPOINT = `http://localhost:${config.port}`

console.log('Registering agent on GOAT Network ERC-8004...')
console.log(' Registry:', config.identityRegistry)
console.log(' Wallet:  ', config.agentWalletAddress)
console.log(' Endpoint:', SERVICE_ENDPOINT)
console.log()

registerAgent(
  'GOAT Payment Agent',
  'Pay-per-use AI chat agent. Ask a question, pay 0.1 USDC via x402, get an AI answer. Running on GOAT Network Testnet3.',
  SERVICE_ENDPOINT
).then(({ agentId, txHash }) => {
  console.log()
  console.log('Registration complete!')
  console.log(' Agent ID:', agentId)
  console.log(' TX Hash: ', txHash)
  console.log()
  console.log('Add this line to your .env:')
  console.log(` AGENT_ID=${agentId}`)
}).catch(err => {
  console.error('Registration failed:', err.message)
  if (err.message.includes('insufficient funds') || err.message.includes('gas')) {
    console.error(' Need BTC for gas -> https://bridge.testnet3.goat.network/faucet')
  }
  process.exit(1)
})
