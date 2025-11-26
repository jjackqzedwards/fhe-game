/**
 * FHEVM Utility Functions
 * Used for initializing and using FHEVM SDK for encryption and public decryption
 */

// Global FHEVM instance
let fheInstance: any = null;

/**
 * Initialize FHEVM instance
 * Must be called after RelayerSDK CDN is loaded in the page
 */
export async function initializeFhevm(): Promise<any> {
  // Check browser environment
  if (typeof window === 'undefined' || !window.ethereum) {
    throw new Error('MetaMask or other Web3 wallet is required');
  }

  // Get RelayerSDK (loaded from CDN)
  const sdk = (window as any).RelayerSDK || (window as any).relayerSDK;

  if (!sdk) {
    throw new Error('RelayerSDK not loaded. Please ensure the CDN script is included in HTML');
  }

  const { initSDK, createInstance, SepoliaConfig } = sdk;

  // Initialize SDK
  await initSDK();
  console.log('✅ FHEVM SDK initialized');

  // Create instance, connect to Sepolia network
  const config = { ...SepoliaConfig, network: window.ethereum };

  try {
    fheInstance = await createInstance(config);
    console.log('✅ FHEVM instance created successfully');
    return fheInstance;
  } catch (err) {
    console.error('Failed to create FHEVM instance:', err);
    throw err;
  }
}

/**
 * Get current FHEVM instance
 */
export function getFhevmInstance(): any {
  if (!fheInstance) {
    throw new Error('FHEVM not initialized. Please call initializeFhevm() first');
  }
  return fheInstance;
}

/**
 * Create encrypted input
 * @param contractAddress - Contract address
 * @param userAddress - User wallet address
 * @param values - Array of values to encrypt [betType, betValue, betAmount]
 * @returns Promise<{encryptedData: string[], proof: string}>
 */
export async function createEncryptedInput(
  contractAddress: string,
  userAddress: string,
  values: number[]
): Promise<{ encryptedData: string[]; proof: string }> {
  const fhe = getFhevmInstance();
  if (!fhe) throw new Error('FHEVM not initialized');

  console.log(`🔐 Encrypting data: values=${values}, contract=${contractAddress}`);

  // 1. Create encrypted input handle
  const inputHandle = fhe.createEncryptedInput(contractAddress, userAddress);

  // 2. Add values to encrypt
  // betType: uint8
  inputHandle.add8(values[0]);
  // betValue: uint8
  inputHandle.add8(values[1]);
  // betAmount: uint32 (in gwei, not wei - to fit in 32-bit integer)
  // Convert from wei to gwei: divide by 1e9
  const betAmountGwei = Math.floor(values[2] / 1e9);
  if (betAmountGwei > 4294967295) {
    throw new Error(`Bet amount in gwei (${betAmountGwei}) exceeds uint32 limit (4294967295)`);
  }
  console.log(`🔐 Converting bet amount: ${values[2]} wei = ${betAmountGwei} gwei`);
  inputHandle.add32(betAmountGwei);

  // 3. Execute encryption
  const result = await inputHandle.encrypt();

  console.log('✅ Encryption completed');

  // 4. Extract encrypted data and proof
  if (result.handles && result.handles.length >= 3) {
    return {
      encryptedData: [
        result.handles[0], // betType
        result.handles[1], // betValue
        result.handles[2]  // betAmount
      ],
      proof: result.inputProof
    };
  }

  throw new Error('Invalid encryption result format');
}

/**
 * Public decrypt multiple handles
 * @param handles - Array of encrypted data handles [resultHandle, isWinHandle, winAmountHandle]
 * @returns Promise<{cleartexts: string, decryptionProof: string, values: any[]}>
 */
export async function decryptMultipleHandles(
  handles: string[]
): Promise<{
  cleartexts: string;
  decryptionProof: string;
  values: [number, boolean, number];
}> {
  const fhe = getFhevmInstance();
  if (!fhe) throw new Error('FHEVM not initialized');

  if (!handles || handles.length === 0) {
    throw new Error('Handles array cannot be empty');
  }

  console.log('🔐 Starting public decryption, handles:', handles);
  console.log('⏳ This may take 30-60 seconds. Please wait...');

  // Add timeout wrapper (60 seconds)
  const decryptWithTimeout = async () => {
    return new Promise(async (resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Decryption timeout: The operation took longer than 60 seconds. Please try again.'));
      }, 60000);

      try {
        // Log before calling
        console.log('📡 Calling relayer for public decryption...');
        const startTime = Date.now();

        // 1. Call SDK's publicDecrypt method
        const result = await fhe.publicDecrypt(handles);

        const elapsed = Date.now() - startTime;
        console.log(`⏱️ Decryption request completed in ${elapsed}ms`);

        clearTimeout(timeout);
        resolve(result);
      } catch (error) {
        clearTimeout(timeout);
        reject(error);
      }
    });
  };

  let result: any;
  try {
    result = await decryptWithTimeout();
  } catch (error: any) {
    console.error('❌ Decryption error:', error);
    if (error.message?.includes('timeout')) {
      throw new Error('Decryption timeout: Relayer response took too long. This may be due to network issues or Relayer service being busy. Please try again later.');
    }
    throw new Error(`Decryption failed: ${error.message || 'Unknown error'}`);
  }

  console.log('🔐 Decryption result structure:', {
    hasClearValues: !!result?.clearValues,
    hasAbiEncoded: !!result?.abiEncodedClearValues,
    hasProof: !!result?.decryptionProof,
    resultKeys: result ? Object.keys(result) : [],
  });

  // 2. Extract decrypted values in order
  console.log('🔍 Extracting decrypted values from result...');
  console.log('🔍 Available handles in clearValues:', result?.clearValues ? Object.keys(result.clearValues) : 'none');
  
  const resultValue = result?.clearValues?.[handles[0]];
  const isWinValue = result?.clearValues?.[handles[1]];
  const winAmountValue = result?.clearValues?.[handles[2]];

  console.log('🔍 Extracted values:', {
    resultValue: resultValue !== undefined ? resultValue : 'MISSING',
    isWinValue: isWinValue !== undefined ? isWinValue : 'MISSING',
    winAmountValue: winAmountValue !== undefined ? winAmountValue : 'MISSING',
  });

  if (resultValue === undefined || isWinValue === undefined || winAmountValue === undefined) {
    console.error('❌ Incomplete decryption result. Full result:', JSON.stringify(result, null, 2));
    throw new Error(`Incomplete decryption result: Missing some values. Please check Relayer service status.\nMissing: result=${resultValue === undefined}, isWin=${isWinValue === undefined}, winAmount=${winAmountValue === undefined}`);
  }

  // 3. Convert types
  const resultNumber = typeof resultValue === 'bigint' ? Number(resultValue) : Number(resultValue);
  const isWinBool = Boolean(isWinValue);
  const winAmountNumber = typeof winAmountValue === 'bigint' ? Number(winAmountValue) : Number(winAmountValue);

  if (isNaN(resultNumber) || isNaN(winAmountNumber)) {
    throw new Error('Invalid decrypted values');
  }

  // 4. Get ABI-encoded cleartexts and proof
  const abiEncodedClearValues = result?.abiEncodedClearValues;
  const decryptionProof = result?.decryptionProof;

  if (!decryptionProof) {
    throw new Error('Decryption proof does not exist');
  }

  // 5. If SDK doesn't provide ABI encoding, encode manually
  let cleartexts = abiEncodedClearValues;
  if (!cleartexts) {
    // Dynamically import ethers
    const { ethers } = await import('ethers');
    const abiCoder = ethers.AbiCoder.defaultAbiCoder();
    // Encode: (uint8 result, bool isWin, uint32 winAmount)
    // Note: winAmount is in gwei (same unit as betAmount was encrypted)
    // The contract will convert it back to wei when storing
    cleartexts = abiCoder.encode(['uint8', 'bool', 'uint32'], [resultNumber, isWinBool, winAmountNumber]);
    console.log('🔐 Manual ABI encoding completed');
  }

  console.log('✅ Decryption completed:', { resultNumber, isWinBool, winAmountNumber });

  return {
    cleartexts,
    decryptionProof,
    values: [resultNumber, isWinBool, winAmountNumber]
  };
}

