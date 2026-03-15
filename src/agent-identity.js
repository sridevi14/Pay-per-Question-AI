/**
 * ERC-8004 Agent Identity
 *
 * Reads and surfaces the agent's on-chain registration from GOAT Network.
 * Run `npm run register-agent` once to get your AGENT_ID, then add it to .env.
 */

import { ethers } from 'ethers'
import { config } from './config.js'

const IDENTITY_REGISTRY_ABI = [
  'function register(string agentURI) returns (uint256 agentId)',
  'function getAgentWallet(uint256 agentId) external view returns (address)',
  'function tokenURI(uint256 agentId) external view returns (string)',
  'function ownerOf(uint256 agentId) external view returns (address)',
  'event Registered(uint256 indexed agentId, string agentURI, address indexed owner)',
]

let _provider = null
let _registry = null
let _cached = null

function getProvider() {
  if (!_provider) _provider = new ethers.JsonRpcProvider(config.rpcUrl)
  return _provider
}

function getRegistry(signerOrProvider) {
  const conn = signerOrProvider || getProvider()
  if (!_registry || signerOrProvider) {
    _registry = new ethers.Contract(config.identityRegistry, IDENTITY_REGISTRY_ABI, conn)
  }
  return _registry
}

export async function loadAgentIdentity() {
  if (_cached) return _cached

  const agentId = process.env.AGENT_ID
  if (!agentId) {
    _cached = { registered: false, hint: 'Run: npm run register-agent' }
    return _cached
  }

  try {
    const reg = getRegistry()
    const [owner, wallet, uri] = await Promise.all([
      reg.ownerOf(agentId).catch(() => null),
      reg.getAgentWallet(agentId).catch(() => null),
      reg.tokenURI(agentId).catch(() => null),
    ])

    let registrationFile = null
    if (uri && uri.startsWith('data:application/json;base64,')) {
      try {
        const json = Buffer.from(uri.split(',')[1], 'base64').toString('utf-8')
        registrationFile = JSON.parse(json)
      } catch {}
    }

    _cached = {
      registered:       true,
      agentId:          agentId.toString(),
      agentRegistry:    `eip155:${config.chainId}:${config.identityRegistry}`,
      owner,
      wallet,
      registrationFile,
    }

    console.log(`[8004] Agent #${agentId} loaded — owner: ${owner}`)
    return _cached
  } catch (err) {
    console.warn('[8004] Could not load identity:', err.message)
    _cached = { registered: false, error: err.message }
    return _cached
  }
}

export async function registerAgent(name, description, serviceEndpoint) {
  if (!config.agentPrivateKey) throw new Error('AGENT_PRIVATE_KEY not set in .env')

  const wallet = new ethers.Wallet(
    config.agentPrivateKey.startsWith('0x') ? config.agentPrivateKey : `0x${config.agentPrivateKey}`,
    getProvider()
  )

  const reg = new ethers.Contract(config.identityRegistry, IDENTITY_REGISTRY_ABI, wallet)

  const registrationFile = {
    type: 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1',
    name,
    description,
    services: [{ name: 'web', endpoint: serviceEndpoint }],
    x402Support:   true,
    active:        true,
    supportedTrust: ['reputation'],
  }

  const b64      = Buffer.from(JSON.stringify(registrationFile)).toString('base64')
  const agentURI = `data:application/json;base64,${b64}`

  console.log('[8004] Registering on GOAT Network...')
  console.log('[8004] Wallet:', wallet.address)

  const tx = await reg.register(agentURI)
  console.log('[8004] TX sent:', tx.hash)

  const receipt = await tx.wait()
  const event = receipt.logs
    .map(log => { try { return reg.interface.parseLog(log) } catch { return null } })
    .find(e => e?.name === 'Registered')

  const agentId = event?.args?.agentId?.toString() || 'unknown'
  console.log(`[8004] Agent registered! ID: #${agentId}`)

  return { agentId, txHash: tx.hash }
}
