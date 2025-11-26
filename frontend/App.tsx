import React, { useState, useCallback, useEffect } from 'react';
import { Wheel } from './components/Wheel';
import { Controls } from './components/Controls';
import { BetOption, GameMode, GameState, GameResult } from './types';
import { initializeFhevm } from './utils/fhevm';
import { placeBet, revealAndResolve, claimWinnings, BetType } from './services/contractService';
import { 
  connectWallet, 
  disconnectWallet, 
  getWalletState, 
  subscribeWalletState, 
  isWalletAvailable,
  checkConnection,
  switchToSepolia,
  WalletState
} from './services/walletService';
import { ethers } from 'ethers';

// Fixed ticket price: 0.01 ETH per game
const TICKET_PRICE = 0.01;

const App: React.FC = () => {
  const [gameState, setGameState] = useState<GameState>(GameState.IDLE);
  const [selectedMode, setSelectedMode] = useState<GameMode | null>(null);
  const [selectedBet, setSelectedBet] = useState<BetOption | null>(null);
  const [targetNumber, setTargetNumber] = useState<number | null>(null);
  const [result, setResult] = useState<GameResult | null>(null);
  const [betIndex, setBetIndex] = useState<number | null>(null);
  const [walletState, setWalletState] = useState<WalletState>(getWalletState());
  const [fhevmInitialized, setFhevmInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isPlacingBet, setIsPlacingBet] = useState(false);
  const [betPlaced, setBetPlaced] = useState(false);

  // Subscribe to wallet state changes
  useEffect(() => {
    const unsubscribe = subscribeWalletState((state) => {
      setWalletState(state);
    });
    return unsubscribe;
  }, []);

  // Check wallet connection and initialize FHEVM
  useEffect(() => {
    const init = async () => {
      try {
        if (!isWalletAvailable()) {
          setError('Please install MetaMask or another Web3 wallet');
          return;
        }

        // Check if wallet is already connected
        await checkConnection();
        const state = getWalletState();

        if (state.isConnected && state.provider) {
          // Initialize FHEVM
          await initializeFhevm();
          setFhevmInitialized(true);
          console.log('✅ Initialization complete, user address:', state.address);
        }
      } catch (err: any) {
        console.error('Initialization failed:', err);
        setError(err.message || 'Initialization failed');
      }
    };

    init();
  }, []);

  // Initialize FHEVM when wallet connects
  useEffect(() => {
    const initFhevm = async () => {
      if (walletState.isConnected && walletState.provider && !fhevmInitialized) {
        try {
          await initializeFhevm();
          setFhevmInitialized(true);
        } catch (err: any) {
          console.error('FHEVM initialization failed:', err);
          setError(err.message || 'FHEVM initialization failed');
        }
      }
    };

    initFhevm();
  }, [walletState.isConnected, fhevmInitialized]);

  // Handle wallet connection
  const handleConnectWallet = async () => {
    setIsConnecting(true);
    setError(null);
    
    try {
      // Check if we need to switch to Sepolia
      const state = getWalletState();
      if (state.chainId !== 11155111) { // Sepolia chain ID
        await switchToSepolia();
      }
      
      await connectWallet();
    } catch (err: any) {
      console.error('Failed to connect wallet:', err);
      setError(err.message || 'Failed to connect wallet');
    } finally {
      setIsConnecting(false);
    }
  };

  // Handle wallet disconnection
  const handleDisconnectWallet = () => {
    disconnectWallet();
    setFhevmInitialized(false);
    setGameState(GameState.IDLE);
    setSelectedMode(null);
    setSelectedBet(null);
    setTargetNumber(null);
    setResult(null);
    setBetIndex(null);
  };

  // Reset everything for a new game
  const handleReset = () => {
    setGameState(GameState.IDLE);
    setSelectedMode(null);
    setSelectedBet(null);
    setTargetNumber(null);
    setResult(null);
    setBetIndex(null);
    setError(null);
    setBetPlaced(false);
    setIsPlacingBet(false);
  };

  // Map BetOption to contract BetType
  const mapBetOptionToBetType = (bet: BetOption): BetType => {
    switch (bet) {
      case BetOption.ODD:
        return BetType.ODD;
      case BetOption.EVEN:
        return BetType.EVEN;
      case BetOption.BIG:
        return BetType.HIGH;
      case BetOption.SMALL:
        return BetType.LOW;
      default:
        return BetType.ODD;
    }
  };

  const handleSelectMode = (mode: GameMode) => {
    setSelectedMode(mode);
    setSelectedBet(null); // Clear bet when switching mode
  };

  const handleSelectBet = (bet: BetOption) => {
    if (!fhevmInitialized || !walletState.isConnected || !walletState.provider) {
      setError('FHEVM not initialized or wallet not connected');
      return;
    }

    setSelectedBet(bet);
    setError(null);
    setBetPlaced(false);
  };

  const handleStartGame = async () => {
    if (!selectedBet || !fhevmInitialized || !walletState.isConnected || !walletState.provider) {
      setError('Please select a bet option first');
      return;
    }

    setIsPlacingBet(true);
    setError(null);
    // Start spinning immediately when user clicks "Start Game"
    setGameState(GameState.SPINNING);

    try {
      // Map bet type
      const betType = mapBetOptionToBetType(selectedBet);
      const betValue = 0; // For ODD/EVEN/HIGH/LOW, betValue is 0

      console.log('📤 Placing bet...', { betType, betValue, betAmount: TICKET_PRICE });

      // Call contract to place bet (wheel is already spinning)
      const { betIndex: newBetIndex } = await placeBet(
        betType, 
        betValue, 
        TICKET_PRICE,
        walletState.provider
      );
      setBetIndex(newBetIndex);
      setBetPlaced(true);

      console.log('✅ Bet placed successfully, Bet Index:', newBetIndex);
      // Wheel continues spinning (state is already SPINNING)
    } catch (err: any) {
      console.error('Bet placement failed:', err);
      setError(err.message || 'Bet placement failed');
      setGameState(GameState.IDLE);
      setBetPlaced(false);
    } finally {
      setIsPlacingBet(false);
    }
  };

  // Determines if the user won based on the result number
  const calculateWin = (number: number, bet: BetOption): boolean => {
    switch (bet) {
      case BetOption.ODD: return number % 2 !== 0;
      case BetOption.EVEN: return number % 2 === 0;
      case BetOption.BIG: return number >= 4;
      case BetOption.SMALL: return number <= 3;
      default: return false;
    }
  };

  // Calculate winning amount based on bet type and bet amount
  const calculateWinningAmount = (isWin: boolean): number => {
    if (!isWin) return 0;
    // For ODD/EVEN/BIG/SMALL: 1:1 odds (return bet amount + original bet = 2x bet)
    // For simplicity, we return the net win (bet amount * 1)
    return TICKET_PRICE; // Net win (total payout would be TICKET_PRICE * 2)
  };

  const handleDecrypt = useCallback(async () => {
    if (!selectedMode || !selectedBet || betIndex === null || !walletState.address || !walletState.provider) {
      setError('Missing required information');
      return;
    }

    if (!fhevmInitialized) {
      setError('FHEVM not initialized');
      return;
    }

    setGameState(GameState.DECRYPTING);
    setError(null);

    try {
      console.log('🔐 Starting public decryption process...');

      // Call contract for public decryption
      const { result: winningNumber, isWin, winAmount } = await revealAndResolve(
        walletState.address,
        betIndex,
        walletState.provider
      );

      console.log('✅ Decryption completed:', { winningNumber, isWin, winAmount });

      // Calculate actual winning amount (contract returns total amount, subtract principal)
      const netWinAmount = isWin ? winAmount - TICKET_PRICE : 0;

      setTargetNumber(winningNumber);
      setResult({
        number: winningNumber,
        message: `Decrypted result: ${winningNumber} (${isWin ? 'WIN' : 'LOSS'})`,
        isWin,
        betAmount: TICKET_PRICE,
        winAmount: netWinAmount,
        claimed: false
      });

      setGameState(GameState.STOPPING);
    } catch (err: any) {
      console.error('Decryption failed:', err);
      setError(err.message || 'Decryption failed');
      setGameState(GameState.IDLE);
    }
  }, [selectedMode, selectedBet, betIndex, walletState.address, walletState.provider, fhevmInitialized]);

  const handleWheelStopped = () => {
    setGameState(GameState.RESULT);
  };

  const handleClaimWinnings = async () => {
    if (!result || !result.isWin || result.claimed || betIndex === null || !walletState.provider) {
      setError('Cannot claim winnings: Invalid state');
      return;
    }

    if (!fhevmInitialized) {
      setError('FHEVM not initialized');
      return;
    }

    setError(null);

    try {
      console.log('💰 Claiming winnings...', betIndex);

      // Call contract to claim winnings
      await claimWinnings(betIndex, walletState.provider);

      // Update state
      setResult({
        ...result,
        claimed: true
      });

      console.log('✅ Winnings claimed');
    } catch (err: any) {
      console.error('Failed to claim winnings:', err);
      setError(err.message || 'Failed to claim winnings');
    }
  };

  return (
    <div className="min-h-screen bg-cyber-900 text-white flex flex-col items-center justify-start pt-8 overflow-hidden relative">
      {/* Background Grid */}
      <div className="absolute inset-0 grid grid-cols-[repeat(40,1fr)] opacity-10 pointer-events-none z-0">
        {Array.from({ length: 40 }).map((_, i) => (
          <div key={i} className="border-r border-cyber-700 h-full"></div>
        ))}
      </div>
      
      {/* Header */}
      <header className="z-10 text-center mb-4">
        <h1 className="text-4xl md:text-6xl font-black text-transparent bg-clip-text bg-gradient-to-r from-cyber-neon to-purple-500 drop-shadow-[0_0_10px_rgba(34,211,238,0.5)] tracking-tighter">
          CONFIDENTIAL ROULETTE
        </h1>
        <p className="text-cyber-accent/60 font-mono text-sm mt-2">
          DECRYPT YOUR DESTINY // FHEVM-POWERED RNG
        </p>
        <div className="mt-3 px-4 py-2 bg-cyber-800/50 border border-cyber-700 rounded-lg inline-block">
          <span className="text-cyber-neon font-mono font-bold text-lg">
            TICKET PRICE: {TICKET_PRICE} ETH
          </span>
        </div>
        
        {/* Wallet Connection Button */}
        {!walletState.isConnected ? (
          <div className="mt-4">
            <button
              onClick={handleConnectWallet}
              disabled={isConnecting || !isWalletAvailable()}
              className="px-6 py-3 bg-gradient-to-r from-cyber-accent to-cyber-neon text-white font-display font-bold rounded-lg shadow-neon hover:brightness-110 active:scale-95 transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isConnecting ? 'CONNECTING...' : isWalletAvailable() ? 'CONNECT WALLET' : 'INSTALL METAMASK'}
            </button>
          </div>
        ) : (
          <div className="mt-4 flex items-center justify-center gap-4">
            <div className="px-4 py-2 bg-green-900/50 border border-green-700 rounded-lg">
              <span className="text-green-400 font-mono text-sm">
                ✓ {walletState.address?.slice(0, 6)}...{walletState.address?.slice(-4)}
              </span>
            </div>
            <button
              onClick={handleDisconnectWallet}
              className="px-4 py-2 bg-red-900/50 border border-red-700 rounded-lg text-red-400 font-mono text-sm hover:brightness-110 active:scale-95 transition-transform"
            >
              DISCONNECT
            </button>
          </div>
        )}

        {walletState.isConnected && !fhevmInitialized && (
          <div className="mt-2 px-4 py-2 bg-yellow-900/50 border border-yellow-700 rounded-lg inline-block">
            <span className="text-yellow-400 font-mono text-sm">
              ⚠️ Initializing FHEVM...
            </span>
          </div>
        )}
        {error && (
          <div className="mt-2 px-4 py-2 bg-red-900/50 border border-red-700 rounded-lg inline-block max-w-md">
            <span className="text-red-400 font-mono text-sm">
              ❌ {error}
            </span>
          </div>
        )}
      </header>

      {/* Main Game Area */}
      <main className="z-10 w-full max-w-2xl flex flex-col items-center">
        
        {/* Wheel Section */}
        <div className="relative mb-8 transform transition-all duration-500 hover:scale-105">
           <Wheel 
             isSpinning={gameState === GameState.SPINNING || gameState === GameState.DECRYPTING || gameState === GameState.STOPPING}
             targetNumber={targetNumber}
             onStop={handleWheelStopped}
           />
        </div>

        {/* Result Display */}
        {gameState === GameState.RESULT && result && (
          <div className="w-[90%] bg-black/80 backdrop-blur-md border-2 border-cyber-neon rounded-lg p-6 mb-6 animate-bounce-in text-center shadow-[0_0_50px_rgba(34,211,238,0.2)]">
            <div className="text-6xl font-black text-white mb-2 drop-shadow-lg">
              {result.number}
            </div>
            <div className={`text-2xl font-display font-bold mb-4 ${result.isWin ? 'text-green-400' : 'text-red-500'}`}>
              {result.isWin ? 'ACCESS GRANTED (WIN)' : 'ACCESS DENIED (LOSS)'}
            </div>
            
            {/* Bet Amount and Win Amount Display */}
            <div className="grid grid-cols-2 gap-4 mb-4 text-sm font-mono">
              <div className="bg-gray-900/50 rounded p-3 border border-gray-700">
                <div className="text-gray-400 text-xs mb-1">TICKET PRICE</div>
                <div className="text-cyber-neon font-bold">
                  {result.betAmount !== undefined ? `${result.betAmount.toFixed(4)} ETH` : 'N/A'}
                </div>
              </div>
              {result.isWin && (
                <div className="bg-gray-900/50 rounded p-3 border border-green-500/50">
                  <div className="text-gray-400 text-xs mb-1">WINNING AMOUNT</div>
                  <div className="text-green-400 font-bold">
                    {result.winAmount !== undefined ? `${result.winAmount.toFixed(4)} ETH` : 'N/A'}
                  </div>
                </div>
              )}
            </div>

            {/* Claim Button - Show if won and not claimed */}
            {result.isWin && !result.claimed && (
              <button
                onClick={handleClaimWinnings}
                className="w-full py-4 bg-gradient-to-r from-green-500 to-emerald-600 text-white font-display text-xl font-bold rounded shadow-[0_0_30px_rgba(34,197,94,0.6)] hover:brightness-110 active:scale-95 transition-transform mb-4"
              >
                CLAIM WINNINGS
              </button>
            )}

            {/* Already Claimed Message */}
            {result.isWin && result.claimed && (
              <div className="w-full py-3 bg-gray-800/50 border border-gray-600 rounded text-gray-400 font-mono text-sm mb-4">
                WINNINGS ALREADY CLAIMED
              </div>
            )}

            <div className="text-sm font-mono text-cyber-accent border-t border-gray-700 pt-4">
              <span className="text-gray-500 block text-xs mb-1">DECRYPTED MESSAGE:</span>
              "{result.message}"
            </div>
          </div>
        )}

        {/* Controls */}
        <Controls 
          gameState={gameState}
          selectedMode={selectedMode}
          selectedBet={selectedBet}
          betPlaced={betPlaced}
          isPlacingBet={isPlacingBet}
          onSelectMode={handleSelectMode}
          onSelectBet={handleSelectBet}
          onStartGame={handleStartGame}
          onDecrypt={handleDecrypt}
          onReset={handleReset}
        />
      </main>

      {/* Footer */}
      <footer className="mt-auto pb-4 text-xs text-gray-600 font-mono z-10">
        SYSTEM STATUS: ONLINE | LATENCY: 12ms | V 2.0.4
      </footer>
    </div>
  );
};

export default App;
