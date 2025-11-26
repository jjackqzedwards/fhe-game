# 🎰 Encrypted Roulette Game

A fully encrypted roulette game built with FHEVM (Fully Homomorphic Encryption Virtual Machine) using Zama's technology. This game uses **public decryption mechanism** to ensure fairness and transparency.

## 🎯 Features

- **Fully Encrypted Gameplay**: All bets and results are encrypted using FHE
- **Public Decryption**: Anyone can decrypt results, ensuring fairness
- **Wheel Size**: 0-7 (8 numbers, power of 2 for FHE compatibility)
- **Bet Types**:
  - **Straight Up**: Bet on a single number (0-7) - 7:1 odds
  - **Odd/Even**: Bet on odd (1,3,5,7) or even (0,2,4,6) - 1:1 odds
  - **High/Low**: Bet on high (4-7) or low (0-3) - 1:1 odds
- **Automatic Payouts**: Winnings are automatically transferred after decryption

## 📋 Prerequisites

- Node.js (v18 or higher)
- npm or yarn
- MetaMask or compatible Web3 wallet
- Sepolia testnet ETH (for deployment and testing)

## 🚀 Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

Edit `.env`:
- `SEPOLIA_RPC_URL`: Your Sepolia RPC endpoint (Infura, Alchemy, etc.)
- `PRIVATE_KEY`: Your deployer account private key (with 0x prefix)

### 3. Compile Contracts

```bash
npm run compile
```

### 4. Deploy to Sepolia

```bash
npm run deploy:sepolia
```

Or deploy to localhost (requires local node):

```bash
npm run deploy:localhost
```

Deployment addresses will be saved to `deployments/addresses.json`.

### 5. Fund the Contract

After deployment, send ETH to the contract address to fund payouts:

```bash
# Example: Send 1 ETH to contract
# Use MetaMask or your preferred method
```

### 6. Run Frontend

```bash
npm run dev
```

The frontend will start at `http://localhost:3000`.

## 📁 Project Structure

```
ROULETTE-game/
├── contracts/
│   └── EncryptedRoulette.sol    # Main game contract
├── scripts/
│   └── deploy.js                # Deployment script
├── deployments/
│   └── addresses.json           # Deployed contract addresses
├── frontend/                     # React frontend
│   ├── components/
│   ├── services/
│   └── ...
├── hardhat.config.js            # Hardhat configuration
├── package.json                 # Dependencies
└── README.md                    # This file
```

## 🔐 How It Works

### Game Flow

1. **Player Places Bet**: Encrypted bet type, value, and amount are submitted
2. **Encrypted Random Generation**: Contract generates encrypted random number (0-7)
3. **Encrypted Win Calculation**: Contract calculates win/loss in encrypted state
4. **Request Reveal**: Player calls `requestReveal()` to make results publicly decryptable
5. **Public Decryption**: Anyone can decrypt the results using FHEVM SDK
6. **Submit Results**: Decrypted results and proof are submitted to contract
7. **Automatic Payout**: If player won, winnings are automatically transferred

### Public Decryption Mechanism

The game uses **public decryption** to ensure fairness:

- Results are marked as `makePubliclyDecryptable()` after reveal request
- **Anyone** can decrypt the results (not just the player)
- Decryption results include cryptographic proof
- Contract verifies proof using `FHE.checkSignatures()`
- This ensures results cannot be tampered with

## 🎲 Bet Types & Odds

| Bet Type | Description | Numbers | Odds |
|----------|-------------|---------|------|
| Straight Up | Single number | 0-7 | 7:1 |
| Odd | Odd numbers | 1, 3, 5, 7 | 1:1 |
| Even | Even numbers | 0, 2, 4, 6 | 1:1 |
| High | High numbers | 4-7 | 1:1 |
| Low | Low numbers | 0-3 | 1:1 |

## 🔧 Contract Functions

### Player Functions

- `placeBet(encryptedBetType, encryptedBetValue, encryptedBetAmount, inputProof)`: Place a bet
- `requestReveal(betIndex)`: Request to reveal bet results
- `resolveCallback(player, betIndex, cleartexts, decryptionProof)`: Submit decrypted results
- `getPlayerBets(player)`: Get number of bets for a player
- `getBetDetails(player, betIndex)`: Get bet details

### Owner Functions

- `fundContract()`: Fund the contract with ETH
- `withdrawFunds(amount)`: Withdraw excess funds (owner only)

## 🛡️ Security Features

- **Encrypted Random Generation**: Uses `FHE.randEuint8(8)` for true randomness
- **Proof Verification**: All decryptions are cryptographically verified
- **No Single Point of Control**: Public decryption ensures no one can manipulate results
- **Automatic Payouts**: Reduces risk of manual errors
- **Bet Limits**: Min/Max bet limits prevent abuse

## 📚 Technical Details

### FHE Requirements

- **Wheel Size**: Must be a power of 2 (8 = 2³)
- **Random Range**: `FHE.randEuint8(8)` generates [0, 7]
- **Encrypted Operations**: All comparisons and calculations done in encrypted state

### Network Support

- **Sepolia Testnet**: Primary test network
- **Localhost**: For local development

## 🐛 Troubleshooting

### Compilation Errors

- Ensure `@fhevm/solidity` is installed: `npm install @fhevm/solidity`
- Check Solidity version matches (0.8.24)

### Deployment Errors

- Verify RPC URL is correct
- Ensure account has sufficient ETH for gas
- Check private key format (must start with 0x)

### Frontend Connection Issues

- Update contract address in frontend after deployment
- Ensure MetaMask is connected to correct network
- Check FHEVM SDK initialization

## 📖 Documentation

For detailed technical documentation, see:
- [ENCRYPTED_ROULETTE_DESIGN.md](../sdk/ENCRYPTED_ROULETTE_DESIGN.md) - Complete technical design
- [FHEVM Documentation](https://docs.zama.ai/fhevm) - Official FHEVM docs

## 📝 License

MIT

## 🙏 Acknowledgments

- Built with [Zama FHEVM](https://www.zama.ai/)
- Uses [Hardhat](https://hardhat.org/) for development
- Powered by [Ethereum](https://ethereum.org/)





