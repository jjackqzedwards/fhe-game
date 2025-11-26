/**
 * Wallet Connection Service
 * Handles wallet connection, disconnection, and account management
 */

import { ethers } from 'ethers';

export interface WalletState {
  isConnected: boolean;
  address: string | null;
  provider: ethers.BrowserProvider | null;
  signer: ethers.JsonRpcSigner | null;
  chainId: number | null;
}

let walletState: WalletState = {
  isConnected: false,
  address: null,
  provider: null,
  signer: null,
  chainId: null
};

let listeners: ((state: WalletState) => void)[] = [];

/**
 * Check if MetaMask or other Web3 wallet is available
 */
export function isWalletAvailable(): boolean {
  return typeof window !== 'undefined' && !!window.ethereum;
}

/**
 * Get current wallet state
 */
export function getWalletState(): WalletState {
  return { ...walletState };
}

/**
 * Subscribe to wallet state changes
 */
export function subscribeWalletState(callback: (state: WalletState) => void): () => void {
  listeners.push(callback);
  // Immediately call with current state
  callback(walletState);
  
  // Return unsubscribe function
  return () => {
    listeners = listeners.filter(listener => listener !== callback);
  };
}

/**
 * Notify all listeners of wallet state changes
 */
function notifyListeners() {
  listeners.forEach(listener => listener(walletState));
}

/**
 * Update wallet state
 */
function updateState(updates: Partial<WalletState>) {
  walletState = { ...walletState, ...updates };
  notifyListeners();
}

/**
 * Connect to wallet
 */
export async function connectWallet(): Promise<WalletState> {
  if (!isWalletAvailable()) {
    throw new Error('MetaMask or other Web3 wallet is required. Please install MetaMask.');
  }

  try {
    // Request account access
    const accounts = await window.ethereum!.request({
      method: 'eth_requestAccounts'
    });

    if (!accounts || accounts.length === 0) {
      throw new Error('No accounts found. Please unlock your wallet.');
    }

    const address = accounts[0];
    const provider = new ethers.BrowserProvider(window.ethereum!);
    const signer = await provider.getSigner();
    
    // Get network chain ID
    const network = await provider.getNetwork();
    const chainId = Number(network.chainId);

    updateState({
      isConnected: true,
      address,
      provider,
      signer,
      chainId
    });

    // Set up event listeners
    setupEventListeners();

    return walletState;
  } catch (error: any) {
    console.error('Failed to connect wallet:', error);
    throw new Error(error.message || 'Failed to connect wallet');
  }
}

/**
 * Disconnect wallet
 */
export function disconnectWallet() {
  updateState({
    isConnected: false,
    address: null,
    provider: null,
    signer: null,
    chainId: null
  });
  
  // Remove event listeners
  if (window.ethereum) {
    window.ethereum.removeListener?.('accountsChanged', handleAccountsChanged);
    window.ethereum.removeListener?.('chainChanged', handleChainChanged);
  }
}

/**
 * Get current account address
 */
export async function getCurrentAddress(): Promise<string | null> {
  if (!isWalletAvailable()) {
    return null;
  }

  try {
    const accounts = await window.ethereum!.request({
      method: 'eth_accounts'
    });
    
    if (accounts && accounts.length > 0) {
      return accounts[0];
    }
    
    return null;
  } catch (error) {
    console.error('Failed to get current address:', error);
    return null;
  }
}

/**
 * Check if wallet is already connected
 */
export async function checkConnection(): Promise<WalletState> {
  if (!isWalletAvailable()) {
    return walletState;
  }

  try {
    const address = await getCurrentAddress();
    
    if (address) {
      const provider = new ethers.BrowserProvider(window.ethereum!);
      const signer = await provider.getSigner();
      const network = await provider.getNetwork();
      const chainId = Number(network.chainId);

      updateState({
        isConnected: true,
        address,
        provider,
        signer,
        chainId
      });

      setupEventListeners();
    }
  } catch (error) {
    console.error('Failed to check connection:', error);
  }

  return walletState;
}

/**
 * Switch to Sepolia testnet
 */
export async function switchToSepolia(): Promise<void> {
  if (!isWalletAvailable()) {
    throw new Error('Wallet not available');
  }

  try {
    await window.ethereum!.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: '0xaa36a7' }] // Sepolia chain ID
    });
  } catch (switchError: any) {
    // This error code indicates that the chain has not been added to MetaMask
    if (switchError.code === 4902) {
      try {
        await window.ethereum!.request({
          method: 'wallet_addEthereumChain',
          params: [
            {
              chainId: '0xaa36a7',
              chainName: 'Sepolia',
              nativeCurrency: {
                name: 'ETH',
                symbol: 'ETH',
                decimals: 18
              },
              rpcUrls: ['https://sepolia.infura.io/v3/'],
              blockExplorerUrls: ['https://sepolia.etherscan.io']
            }
          ]
        });
      } catch (addError) {
        throw new Error('Failed to add Sepolia network');
      }
    } else {
      throw switchError;
    }
  }
}

/**
 * Handle account changes
 */
function handleAccountsChanged(accounts: string[]) {
  if (accounts.length === 0) {
    disconnectWallet();
  } else {
    const address = accounts[0];
    if (address !== walletState.address) {
      connectWallet().catch(console.error);
    }
  }
}

/**
 * Handle chain changes
 */
function handleChainChanged(chainId: string) {
  // Reload page on chain change
  window.location.reload();
}

/**
 * Set up event listeners for wallet events
 */
function setupEventListeners() {
  if (!window.ethereum) {
    return;
  }

  window.ethereum.on?.('accountsChanged', handleAccountsChanged);
  window.ethereum.on?.('chainChanged', handleChainChanged);
}





