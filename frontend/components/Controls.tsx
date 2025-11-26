import React from 'react';
import { BetOption, GameMode, GameState } from '../types';

interface ControlsProps {
  gameState: GameState;
  selectedMode: GameMode | null;
  selectedBet: BetOption | null;
  betPlaced: boolean;
  isPlacingBet: boolean;
  onSelectMode: (mode: GameMode) => void;
  onSelectBet: (bet: BetOption) => void;
  onStartGame: () => void;
  onDecrypt: () => void;
  onReset: () => void;
}

export const Controls: React.FC<ControlsProps> = ({
  gameState,
  selectedMode,
  selectedBet,
  betPlaced,
  isPlacingBet,
  onSelectMode,
  onSelectBet,
  onStartGame,
  onDecrypt,
  onReset
}) => {
  const isLocked = gameState === GameState.BETTING || gameState === GameState.SPINNING || gameState === GameState.DECRYPTING || gameState === GameState.STOPPING;

  if (gameState === GameState.RESULT) {
    return (
      <div className="flex justify-center mt-8">
        <button
          onClick={onReset}
          className="px-12 py-4 bg-cyber-neon text-cyber-900 font-display font-bold text-xl rounded shadow-neon hover:bg-white transition-all transform hover:scale-105"
        >
          PLAY AGAIN
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 w-full max-w-lg mx-auto p-4">
      
      {/* Step 1: Mode Selection */}
      {!isLocked && (
        <div className="space-y-2">
          <p className="text-cyber-accent text-sm uppercase tracking-widest text-center mb-2">Select Protocol</p>
          <div className="flex gap-4">
            <button
              onClick={() => onSelectMode(GameMode.ODD_EVEN)}
              className={`flex-1 py-3 border-2 rounded transition-all font-display ${
                selectedMode === GameMode.ODD_EVEN 
                ? 'border-cyber-neon bg-cyber-neon/10 text-cyber-neon shadow-neon' 
                : 'border-cyber-700 text-gray-400 hover:border-cyber-accent'
              }`}
            >
              ODD / EVEN
            </button>
            <button
              onClick={() => onSelectMode(GameMode.BIG_SMALL)}
              className={`flex-1 py-3 border-2 rounded transition-all font-display ${
                selectedMode === GameMode.BIG_SMALL
                ? 'border-cyber-neon bg-cyber-neon/10 text-cyber-neon shadow-neon' 
                : 'border-cyber-700 text-gray-400 hover:border-cyber-accent'
              }`}
            >
              BIG / SMALL
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Bet Selection */}
      {!isLocked && selectedMode && (
        <div className="space-y-2 animate-fade-in-up">
          <p className="text-cyber-accent text-sm uppercase tracking-widest text-center mb-2">Target Parameter</p>
          <div className="flex gap-4">
            {selectedMode === GameMode.ODD_EVEN ? (
              <>
                <button
                  onClick={() => onSelectBet(BetOption.ODD)}
                  className={`flex-1 py-8 text-2xl font-bold border rounded bg-gray-900/50 backdrop-blur hover:bg-gray-800 transition-all ${
                    selectedBet === BetOption.ODD ? 'border-cyber-pink text-cyber-pink shadow-neon-pink' : 'border-gray-600 text-gray-400'
                  }`}
                >
                  ODD
                  <span className="block text-xs font-mono mt-1 opacity-60">1, 3, 5, 7</span>
                </button>
                <button
                  onClick={() => onSelectBet(BetOption.EVEN)}
                  className={`flex-1 py-8 text-2xl font-bold border rounded bg-gray-900/50 backdrop-blur hover:bg-gray-800 transition-all ${
                    selectedBet === BetOption.EVEN ? 'border-cyber-neon text-cyber-neon shadow-neon' : 'border-gray-600 text-gray-400'
                  }`}
                >
                  EVEN
                  <span className="block text-xs font-mono mt-1 opacity-60">0, 2, 4, 6</span>
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => onSelectBet(BetOption.SMALL)}
                  className={`flex-1 py-8 text-2xl font-bold border rounded bg-gray-900/50 backdrop-blur hover:bg-gray-800 transition-all ${
                    selectedBet === BetOption.SMALL ? 'border-cyber-accent text-cyber-accent shadow-neon' : 'border-gray-600 text-gray-400'
                  }`}
                >
                  SMALL
                  <span className="block text-xs font-mono mt-1 opacity-60">0 - 3</span>
                </button>
                <button
                  onClick={() => onSelectBet(BetOption.BIG)}
                  className={`flex-1 py-8 text-2xl font-bold border rounded bg-gray-900/50 backdrop-blur hover:bg-gray-800 transition-all ${
                    selectedBet === BetOption.BIG ? 'border-cyber-pink text-cyber-pink shadow-neon-pink' : 'border-gray-600 text-gray-400'
                  }`}
                >
                  BIG
                  <span className="block text-xs font-mono mt-1 opacity-60">4 - 7</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Step 3: Start Game Button */}
      {!isLocked && selectedBet && !betPlaced && (
        <button
          onClick={onStartGame}
          disabled={isPlacingBet}
          className="w-full py-6 bg-gradient-to-r from-cyber-neon to-cyber-accent text-cyber-900 font-display text-2xl font-bold rounded shadow-[0_0_30px_rgba(34,211,238,0.6)] hover:brightness-110 active:scale-95 transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isPlacingBet ? 'PLACING BET...' : 'START GAME'}
        </button>
      )}

      {/* Step 4: Decrypt Button - Only enabled after bet is placed */}
      {gameState === GameState.SPINNING && betPlaced && (
         <button
          onClick={onDecrypt}
          disabled={!betPlaced}
          className="w-full py-6 bg-gradient-to-r from-cyber-accent to-blue-600 text-white font-display text-2xl font-bold rounded shadow-[0_0_30px_rgba(6,182,212,0.6)] animate-pulse hover:brightness-110 active:scale-95 transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
        >
          DECRYPT SIGNAL
        </button>
      )}

      {/* Status Message */}
      {gameState === GameState.BETTING && (
        <div className="text-center p-4 border border-cyber-neon/30 bg-cyber-neon/5 rounded animate-pulse">
          <p className="text-cyber-neon font-mono">Encrypting Bet Parameters...</p>
        </div>
      )}

      {isPlacingBet && (
        <div className="text-center p-4 border border-cyber-neon/30 bg-cyber-neon/5 rounded animate-pulse">
          <p className="text-cyber-neon font-mono">Encrypting Bet Parameters...</p>
        </div>
      )}

      {gameState === GameState.DECRYPTING && (
        <div className="text-center p-4 border border-cyber-neon/30 bg-cyber-neon/5 rounded animate-pulse">
          <p className="text-cyber-neon font-mono">Decrypting FHE Data...</p>
          <p className="text-cyber-neon/70 font-mono text-sm mt-2">This may take 30-60 seconds. Please wait...</p>
        </div>
      )}
      
      {gameState === GameState.STOPPING && (
        <div className="text-center p-4 border border-cyber-pink/30 bg-cyber-pink/5 rounded">
          <p className="text-cyber-pink font-mono">Collapsing Wave Function...</p>
        </div>
      )}

    </div>
  );
};
