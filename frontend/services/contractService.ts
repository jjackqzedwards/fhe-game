/**
 * Contract Interaction Service
 * Handles all interactions with the EncryptedRoulette contract
 */

import { ethers } from 'ethers';
import { createEncryptedInput, decryptMultipleHandles } from '../utils/fhevm';

// Contract address (from deployment information)
const CONTRACT_ADDRESS = '0x82d3acA1515D93D752fFd5A8Ea8325F21f08f217';

// Contract ABI (simplified, only includes required functions)
const CONTRACT_ABI = [
  {
    inputs: [
      { internalType: 'bytes32', name: 'encryptedBetType', type: 'bytes32' },
      { internalType: 'bytes32', name: 'encryptedBetValue', type: 'bytes32' },
      { internalType: 'bytes32', name: 'encryptedBetAmount', type: 'bytes32' },
      { internalType: 'bytes', name: 'inputProof', type: 'bytes' }
    ],
    name: 'placeBet',
    outputs: [],
    stateMutability: 'payable',
    type: 'function'
  },
  {
    inputs: [{ internalType: 'uint256', name: 'betIndex', type: 'uint256' }],
    name: 'requestReveal',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function'
  },
  {
    inputs: [
      { internalType: 'address', name: 'player', type: 'address' },
      { internalType: 'uint256', name: 'betIndex', type: 'uint256' },
      { internalType: 'bytes', name: 'cleartexts', type: 'bytes' },
      { internalType: 'bytes', name: 'decryptionProof', type: 'bytes' }
    ],
    name: 'resolveCallback',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function'
  },
  {
    inputs: [{ internalType: 'uint256', name: 'betIndex', type: 'uint256' }],
    name: 'claimWinnings',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function'
  },
  {
    inputs: [
      { internalType: 'address', name: 'player', type: 'address' },
      { internalType: 'uint256', name: 'betIndex', type: 'uint256' }
    ],
    name: 'getBetDetails',
    outputs: [
      { internalType: 'bool', name: 'revealed', type: 'bool' },
      { internalType: 'bool', name: 'claimed', type: 'bool' },
      { internalType: 'uint8', name: 'actualResult', type: 'uint8' },
      { internalType: 'bool', name: 'actualIsWin', type: 'bool' },
      { internalType: 'uint256', name: 'actualWinAmount', type: 'uint256' },
      { internalType: 'uint256', name: 'betAmount', type: 'uint256' },
      { internalType: 'uint256', name: 'timestamp', type: 'uint256' }
    ],
    stateMutability: 'view',
    type: 'function'
  },
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: 'address', name: 'player', type: 'address' },
      { indexed: false, internalType: 'uint256', name: 'betIndex', type: 'uint256' },
      { indexed: false, internalType: 'uint256', name: 'timestamp', type: 'uint256' }
    ],
    name: 'BetPlaced',
    type: 'event'
  },
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: 'address', name: 'player', type: 'address' },
      { indexed: false, internalType: 'uint256', name: 'betIndex', type: 'uint256' },
      { indexed: false, internalType: 'bytes32', name: 'resultHandle', type: 'bytes32' },
      { indexed: false, internalType: 'bytes32', name: 'isWinHandle', type: 'bytes32' },
      { indexed: false, internalType: 'bytes32', name: 'winAmountHandle', type: 'bytes32' }
    ],
    name: 'RevealRequested',
    type: 'event'
  }
];

// BetType enum (matches contract)
export enum BetType {
  STRAIGHT_UP = 0,
  ODD = 1,
  EVEN = 2,
  HIGH = 3,
  LOW = 4
}

/**
 * Get contract instance
 */
function getContract(signerOrProvider: ethers.Signer | ethers.Provider): ethers.Contract {
  return new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signerOrProvider);
}

/**
 * Place a bet
 * @param betType - Bet type (BetType.ODD, BetType.EVEN, BetType.HIGH, BetType.LOW)
 * @param betValue - Bet value (for straight-up bets, 0-7; for other types, 0)
 * @param betAmount - Bet amount in ETH (e.g., 0.01)
 * @param provider - Ethers provider instance
 */
export async function placeBet(
  betType: BetType,
  betValue: number,
  betAmount: number,
  provider: ethers.BrowserProvider
): Promise<{ betIndex: number; txHash: string }> {
  if (!provider) {
    throw new Error('Provider is required');
  }

  const signer = await provider.getSigner();
  const userAddress = await signer.getAddress();
  const contract = getContract(signer);

  console.log('📤 Starting bet placement...', { betType, betValue, betAmount });

  // 1. Encrypt input
  // Note: betAmount is encrypted in gwei (not wei) to fit in uint32
  // The actual ETH value is sent via msg.value in the transaction
  const betAmountWei = betAmount * 1e18;
  const encrypted = await createEncryptedInput(
    CONTRACT_ADDRESS,
    userAddress,
    [betType, betValue, betAmountWei] // Will be converted to gwei in fhevm.ts
  );

  // 2. Call contract with encrypted data and proof, send ETH
  const tx = await contract.placeBet(
    encrypted.encryptedData[0], // encryptedBetType
    encrypted.encryptedData[1], // encryptedBetValue
    encrypted.encryptedData[2], // encryptedBetAmount
    encrypted.proof,
    {
      value: ethers.parseEther(betAmount.toString())
    }
  );

  console.log('⏳ Waiting for transaction confirmation...', tx.hash);
  const receipt = await tx.wait();

  // 3. Get betIndex from event
  const event = receipt.logs.find((log: any) => {
    try {
      const parsed = contract.interface.parseLog(log);
      return parsed && parsed.name === 'BetPlaced';
    } catch {
      return false;
    }
  });

  if (!event) {
    throw new Error('BetPlaced event not found');
  }

  const parsedEvent = contract.interface.parseLog(event);
  const betIndex = Number(parsedEvent.args.betIndex);

  console.log('✅ Bet placed successfully! Bet Index:', betIndex);

  return {
    betIndex,
    txHash: receipt.hash
  };
}

/**
 * Request reveal results
 * 
 * NOTE: This function REQUIRES a signed transaction.
 * The contract's requestReveal() function is an external state-changing function that:
 * - Marks encrypted data as publicly decryptable using FHE.makePubliclyDecryptable()
 * - Emits handles that can be used for public decryption
 * 
 * According to FHEVM documentation, this is the first of two signature-required steps
 * in the public decryption process.
 * 
 * @param betIndex - Bet index
 * @param provider - Ethers provider instance
 */
export async function requestReveal(
  betIndex: number,
  provider: ethers.BrowserProvider
): Promise<{
  resultHandle: string;
  isWinHandle: string;
  winAmountHandle: string;
}> {
  if (!provider) {
    throw new Error('Provider is required');
  }

  const signer = await provider.getSigner();
  const contract = getContract(signer);

  console.log('📤 Requesting reveal...', betIndex);

  // Call requestReveal - REQUIRES SIGNATURE (state-changing function)
  const tx = await contract.requestReveal(betIndex);
  const receipt = await tx.wait();

  // 2. Get handles from event
  const event = receipt.logs.find((log: any) => {
    try {
      const parsed = contract.interface.parseLog(log);
      return parsed && parsed.name === 'RevealRequested';
    } catch {
      return false;
    }
  });

  if (!event) {
    throw new Error('RevealRequested event not found');
  }

  const parsedEvent = contract.interface.parseLog(event);
  const handles = {
    resultHandle: parsedEvent.args.resultHandle,
    isWinHandle: parsedEvent.args.isWinHandle,
    winAmountHandle: parsedEvent.args.winAmountHandle
  };

  console.log('📋 Retrieved handles:', handles);

  return handles;
}

/**
 * Execute public decryption and submit results
 * 
 * NOTE: According to FHEVM documentation, this process requires TWO signed transactions:
 * 1. requestReveal() - Marks encrypted data as publicly decryptable (REQUIRES SIGNATURE)
 * 2. resolveCallback() - Submits decryption results and proof (REQUIRES SIGNATURE)
 * 
 * The process involves:
 * 1. Request reveal to get handles (REQUIRES SIGNATURE - modifies contract state)
 * 2. Public decrypt using FHE SDK (no signature needed, just SDK call)
 * 3. Submit decryption results to contract (REQUIRES SIGNATURE - modifies contract state)
 * 
 * Note: Some wallets may batch or merge these transactions, so you might only see one
 * signature prompt. However, both contract calls are state-changing and require signatures.
 * 
 * @param playerAddress - Player address
 * @param betIndex - Bet index
 * @param provider - Ethers provider instance
 */
export async function revealAndResolve(
  playerAddress: string,
  betIndex: number,
  provider: ethers.BrowserProvider
): Promise<{ result: number; isWin: boolean; winAmount: number }> {
  if (!provider) {
    throw new Error('Provider is required');
  }

  const signer = await provider.getSigner();
  const contract = getContract(signer);

  console.log('🔐 Starting public decryption process...');
  console.log('⚠️ This requires signed transactions. Please approve in your wallet.');

  // 1. Request reveal (get handles for decryption) - REQUIRES SIGNATURE
  console.log('📤 Step 1: Requesting reveal (requires signature)...');
  const handles = await requestReveal(betIndex, provider);

  // 2. Public decrypt using FHE SDK (no signature needed, just SDK call)
  console.log('🔐 Step 2: Public decrypting using FHE SDK (no signature needed)...');
  const handlesArray = [
    handles.resultHandle,
    handles.isWinHandle,
    handles.winAmountHandle
  ];

  const { cleartexts, decryptionProof, values } = await decryptMultipleHandles(handlesArray);
  const [result, isWin, winAmount] = values;

  console.log(`✅ Decryption completed: Result=${result}, IsWin=${isWin}, WinAmount=${winAmount}`);

  // 3. Submit decryption results to contract (REQUIRES SIGNATURE)
  console.log('📤 Step 3: Submitting decryption results and proof (requires signature)...');
  const tx = await contract.resolveCallback(
    playerAddress,
    betIndex,
    cleartexts,
    decryptionProof
  );

  await tx.wait();
  console.log('🎉 Results revealed!');

  return {
    result,
    isWin,
    winAmount: winAmount / 1e18 // Convert back to ETH
  };
}

/**
 * Claim winnings
 * @param betIndex - Bet index
 * @param provider - Ethers provider instance
 */
export async function claimWinnings(
  betIndex: number,
  provider: ethers.BrowserProvider
): Promise<string> {
  if (!provider) {
    throw new Error('Provider is required');
  }

  const signer = await provider.getSigner();
  const contract = getContract(signer);

  console.log('💰 Claiming winnings...', betIndex);

  const tx = await contract.claimWinnings(betIndex);
  const receipt = await tx.wait();

  console.log('✅ Winnings claimed!', receipt.hash);

  return receipt.hash;
}

/**
 * Get bet details
 * @param playerAddress - Player address
 * @param betIndex - Bet index
 * @param provider - Ethers provider instance
 */
export async function getBetDetails(
  playerAddress: string,
  betIndex: number,
  provider: ethers.BrowserProvider
): Promise<{
  revealed: boolean;
  claimed: boolean;
  actualResult: number;
  actualIsWin: boolean;
  actualWinAmount: number;
  betAmount: number;
  timestamp: number;
}> {
  if (!provider) {
    throw new Error('Provider is required');
  }

  const contract = getContract(provider);

  const details = await contract.getBetDetails(playerAddress, betIndex);

  return {
    revealed: details.revealed,
    claimed: details.claimed,
    actualResult: Number(details.actualResult),
    actualIsWin: details.actualIsWin,
    actualWinAmount: Number(details.actualWinAmount) / 1e18,
    betAmount: Number(details.betAmount) / 1e18,
    timestamp: Number(details.timestamp)
  };
}

