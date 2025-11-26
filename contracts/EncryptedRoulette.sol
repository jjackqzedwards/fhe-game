// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { FHE, euint8, euint32, ebool, externalEuint8, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * @title EncryptedRoulette
 * @dev Encrypted roulette game contract - Uses public decryption mechanism to ensure fairness
 * @notice Wheel number range: 0-7 (8 numbers, power of 2 requirement)
 */
contract EncryptedRoulette is ZamaEthereumConfig {
    
    // Wheel configuration - Using power of 2
    uint8 public constant WHEEL_SIZE = 8; // 0-7 (8 = 2³, meets power of 2 requirement)
    uint256 public constant MIN_BET = 0.0001 ether;
    uint256 public constant MAX_BET = 0.1 ether;
    
    // Odds configuration (multiplied by 100 to avoid decimals)
    uint256 public constant STRAIGHT_UP_ODDS = 700; // 7:1 = 700/100 (8 numbers, 1/8 probability)
    uint256 public constant EVEN_ODDS = 100;        // 1:1 = 100/100
    
    // Bet type enumeration
    enum BetType {
        STRAIGHT_UP,  // Single number (0-7)
        ODD,          // Odd numbers (1,3,5,7)
        EVEN,         // Even numbers (0,2,4,6)
        HIGH,         // High numbers (4-7)
        LOW           // Low numbers (0-3)
    }
    
    struct Bet {
        euint8 betType;        // Bet type
        euint8 betValue;       // Bet value (0-7 for single number, 0 for others)
        euint32 betAmount;     // Bet amount (ticket price) - encrypted
        euint8 result;         // Wheel result (0-7)
        ebool isWin;          // Whether won
        euint32 winAmount;     // Winning amount
        bool revealed;        // Whether decrypted
        bool claimed;         // Whether winnings claimed
        uint256 actualBetAmount; // Actual bet amount (ticket price) - from msg.value
        uint8 actualResult;    // Actual result
        bool actualIsWin;     // Actual win status
        uint256 actualWinAmount; // Actual winning amount
        address player;        // Player address
        uint256 timestamp;     // Bet timestamp
    }
    
    mapping(address => Bet[]) public playerBets;
    mapping(address => uint256) public playerBalance;
    
    uint256 public contractBalance;
    address public owner;
    
    event BetPlaced(
        address indexed player,
        uint256 betIndex,
        uint256 timestamp
    );
    
    event RevealRequested(
        address indexed player,
        uint256 betIndex,
        bytes32 resultHandle,
        bytes32 isWinHandle,
        bytes32 winAmountHandle
    );
    
    event BetRevealed(
        address indexed player,
        uint256 betIndex,
        uint8 result,
        bool isWin,
        uint256 winAmount
    );
    
    event WinningsClaimed(
        address indexed player,
        uint256 betIndex,
        uint256 amount
    );
    
    constructor() {
        owner = msg.sender;
    }
    
    /**
     * @dev Check if encrypted number is odd (helper function)
     * @param value Encrypted value (0-7)
     * @return Returns true if odd (1,3,5,7), false otherwise
     */
    function isOdd(euint8 value) internal returns (ebool) {
        euint8 one = FHE.asEuint8(1);
        euint8 three = FHE.asEuint8(3);
        euint8 five = FHE.asEuint8(5);
        euint8 seven = FHE.asEuint8(7);
        
        // Check if equals any of 1, 3, 5, 7
        ebool isOne = FHE.eq(value, one);
        ebool isThree = FHE.eq(value, three);
        ebool isFive = FHE.eq(value, five);
        ebool isSeven = FHE.eq(value, seven);
        
        // Combine results: is 1 or 3 or 5 or 7
        return FHE.or(
            FHE.or(isOne, isThree),
            FHE.or(isFive, isSeven)
        );
    }
    
    /**
     * @dev Player places a bet
     * @param encryptedBetType Encrypted bet type
     * @param encryptedBetValue Encrypted bet value (0-7 for single number)
     * @param encryptedBetAmount Encrypted bet amount (ticket price)
     * @param inputProof Encryption proof
     */
    function placeBet(
        externalEuint8 encryptedBetType,
        externalEuint8 encryptedBetValue,
        externalEuint32 encryptedBetAmount,
        bytes calldata inputProof
    ) external payable {
        require(msg.value >= MIN_BET, "Bet too small");
        require(msg.value <= MAX_BET, "Bet too large");
        
        // Convert external encrypted inputs to internal types
        euint8 betType = FHE.fromExternal(encryptedBetType, inputProof);
        euint8 betValue = FHE.fromExternal(encryptedBetValue, inputProof);
        euint32 betAmount = FHE.fromExternal(encryptedBetAmount, inputProof);
        
        // Generate encrypted wheel result (0-7)
        // Note: WHEEL_SIZE = 8 is a power of 2, meets FHE.randEuint8 requirement
        // Result range: [0, 8-1] = [0, 7]
        euint8 result = FHE.randEuint8(WHEEL_SIZE);
        
        // Calculate win/loss in encrypted state
        (ebool isWin, euint32 winAmount) = calculateWin(
            betType,
            betValue,
            betAmount,
            result
        );
        
        // Must call allowThis, otherwise subsequent operations will fail
        FHE.allowThis(result);
        FHE.allowThis(isWin);
        FHE.allowThis(winAmount);
        
        // Note: We don't call FHE.allow() here because we use public decryption mechanism
        // Public decryption doesn't require pre-authorization of specific addresses
        
        // Store bet information
        uint256 betIndex = playerBets[msg.sender].length;
        playerBets[msg.sender].push(Bet({
            betType: betType,
            betValue: betValue,
            betAmount: betAmount,
            result: result,
            isWin: isWin,
            winAmount: winAmount,
            revealed: false,
            claimed: false,
            actualBetAmount: msg.value, // Store actual bet amount (ticket price)
            actualResult: 0,
            actualIsWin: false,
            actualWinAmount: 0,
            player: msg.sender,
            timestamp: block.timestamp
        }));
        
        // Update contract balance
        contractBalance += msg.value;
        
        emit BetPlaced(msg.sender, betIndex, block.timestamp);
    }
    
    /**
     * @dev Calculate win/loss in encrypted state (for 0-7 range)
     * @param betType Bet type
     * @param betValue Bet value (0-7)
     * @param betAmount Bet amount
     * @param result Wheel result (0-7)
     * @return isWin Whether won
     * @return winAmount Winning amount
     */
    function calculateWin(
        euint8 betType,
        euint8 betValue,
        euint32 betAmount,
        euint8 result
    ) internal returns (ebool isWin, euint32 winAmount) {
        // Create encrypted constants
        euint8 zero = FHE.asEuint8(0);
        euint32 zero32 = FHE.asEuint32(0);
        
        // Initialize win/loss state
        isWin = FHE.asEbool(false);
        winAmount = zero32;
        
        // 1. Single number bet (Straight Up) - 7:1 odds
        ebool isStraightUp = FHE.eq(betType, FHE.asEuint8(uint8(BetType.STRAIGHT_UP)));
        ebool matchesNumber = FHE.eq(betValue, result);
        ebool straightWin = FHE.and(isStraightUp, matchesNumber);
        
        // 2. Odd bet (Odd: 1,3,5,7) - 1:1 odds
        ebool isOddBet = FHE.eq(betType, FHE.asEuint8(uint8(BetType.ODD)));
        ebool isOddResult = FHE.and(
            FHE.not(FHE.eq(result, zero)),  // Not 0
            isOdd(result)            // Is odd
        );
        ebool oddWin = FHE.and(isOddBet, isOddResult);
        
        // 3. Even bet (Even: 0,2,4,6) - 1:1 odds
        ebool isEvenBet = FHE.eq(betType, FHE.asEuint8(uint8(BetType.EVEN)));
        ebool isEvenResult = FHE.or(
            FHE.eq(result, zero),    // Is 0
            FHE.and(
                FHE.not(FHE.eq(result, zero)),
                FHE.not(isOdd(result))  // Not odd
            )
        );
        ebool evenWin = FHE.and(isEvenBet, isEvenResult);
        
        // 4. High bet (High: 4-7) - 1:1 odds
        ebool isHighBet = FHE.eq(betType, FHE.asEuint8(uint8(BetType.HIGH)));
        ebool isHighResult = FHE.and(
            FHE.not(FHE.lt(result, FHE.asEuint8(4))),  // result >= 4
            FHE.not(FHE.gt(result, FHE.asEuint8(7)))   // result <= 7
        );
        ebool highWin = FHE.and(isHighBet, isHighResult);
        
        // 5. Low bet (Low: 0-3) - 1:1 odds
        ebool isLowBet = FHE.eq(betType, FHE.asEuint8(uint8(BetType.LOW)));
        ebool isLowResult = FHE.and(
            FHE.not(FHE.lt(result, zero)),  // result >= 0 (always true for unsigned, but needed for FHE)
            FHE.not(FHE.gt(result, FHE.asEuint8(3)))   // result <= 3
        );
        ebool lowWin = FHE.and(isLowBet, isLowResult);
        
        // Combine all win/loss results
        isWin = FHE.or(
            FHE.or(straightWin, oddWin),
            FHE.or(evenWin, FHE.or(highWin, lowWin))
        );
        
        // Calculate winning amount (simplified: using fixed multiplier)
        // Note: FHE multiplication operations are limited, actual implementation may need lookup table or loop addition
        euint32 straightWinAmount = FHE.select(
            straightWin,
            FHE.mul(betAmount, FHE.asEuint32(7)), // 7:1 odds
            zero32
        );
        
        euint32 evenWinAmount = FHE.select(
            FHE.or(oddWin, FHE.or(evenWin, FHE.or(highWin, lowWin))),
            betAmount, // 1:1 odds
            zero32
        );
        
        winAmount = FHE.select(
            straightWin,
            straightWinAmount,
            evenWinAmount
        );
        
        // Must call allowThis, otherwise subsequent operations will fail
        FHE.allowThis(isWin);
        FHE.allowThis(winAmount);
    }
    
    /**
     * @dev Request public decryption of results
     * @param betIndex Bet index
     */
    function requestReveal(uint256 betIndex) external {
        require(betIndex < playerBets[msg.sender].length, "Invalid bet index");
        Bet storage bet = playerBets[msg.sender][betIndex];
        require(!bet.revealed, "Bet already revealed");
        
        // Mark as publicly decryptable (anyone can decrypt)
        bet.result = FHE.makePubliclyDecryptable(bet.result);
        bet.isWin = FHE.makePubliclyDecryptable(bet.isWin);
        bet.winAmount = FHE.makePubliclyDecryptable(bet.winAmount);
        
        // Get handles (identifiers for encrypted data)
        bytes32 resultHandle = FHE.toBytes32(bet.result);
        bytes32 isWinHandle = FHE.toBytes32(bet.isWin);
        bytes32 winAmountHandle = FHE.toBytes32(bet.winAmount);
        
        // Emit event, frontend listens to this event to get handles
        emit RevealRequested(
            msg.sender,
            betIndex,
            resultHandle,
            isWinHandle,
            winAmountHandle
        );
    }
    
    /**
     * @dev Decryption callback function - Receives frontend decryption results and verifies
     * @param player Player address
     * @param betIndex Bet index
     * @param cleartexts ABI-encoded plaintext results (result, isWin, winAmount)
     * @param decryptionProof Decryption proof
     */
    function resolveCallback(
        address player,
        uint256 betIndex,
        bytes memory cleartexts,
        bytes memory decryptionProof
    ) external {
        require(betIndex < playerBets[player].length, "Invalid bet index");
        Bet storage bet = playerBets[player][betIndex];
        require(!bet.revealed, "Bet already revealed");
        
        // Prepare handles list for verification
        bytes32[] memory handles = new bytes32[](3);
        handles[0] = FHE.toBytes32(bet.result);
        handles[1] = FHE.toBytes32(bet.isWin);
        handles[2] = FHE.toBytes32(bet.winAmount);
        
        // Verify decryption proof (critical step!)
        // This function verifies that cleartexts are indeed the correct decryption results of handles
        FHE.checkSignatures(handles, cleartexts, decryptionProof);
        
        // Decode results (uint8 result, bool isWin, uint32 winAmount)
        // Note: winAmount is in gwei (to fit in uint32), convert to wei for storage
        (uint8 result, bool isWin, uint32 winAmountGwei) = 
            abi.decode(cleartexts, (uint8, bool, uint32));
        
        // Verify result range
        require(result < WHEEL_SIZE, "Invalid result");
        
        // Convert winAmount from gwei to wei (1 gwei = 1e9 wei)
        uint256 winAmount = uint256(winAmountGwei) * 1e9;
        
        // Store decrypted results
        bet.actualResult = result;
        bet.actualIsWin = isWin;
        bet.actualWinAmount = winAmount;
        bet.revealed = true;
        
        emit BetRevealed(
            player,
            betIndex,
            result,
            isWin,
            winAmount
        );
        
        // Note: Winnings are NOT automatically claimed - player must call claimWinnings() manually
    }
    
    /**
     * @dev Claim and distribute winnings (public function - must be called manually)
     * @param betIndex Bet index
     */
    function claimWinnings(uint256 betIndex) external {
        require(betIndex < playerBets[msg.sender].length, "Invalid bet index");
        Bet storage bet = playerBets[msg.sender][betIndex];
        require(bet.revealed, "Bet not revealed yet");
        require(!bet.claimed, "Winnings already claimed");
        require(bet.actualIsWin, "Bet did not win - only winners can claim");
        require(bet.actualWinAmount > 0, "No winnings to claim");
        
        // Check contract balance
        require(contractBalance >= bet.actualWinAmount, "Insufficient contract balance");
        
        // Mark as claimed
        bet.claimed = true;
        
        // Update balances
        contractBalance -= bet.actualWinAmount;
        playerBalance[msg.sender] += bet.actualWinAmount;
        
        // Distribute winnings
        payable(msg.sender).transfer(bet.actualWinAmount);
        
        emit WinningsClaimed(msg.sender, betIndex, bet.actualWinAmount);
    }
    
    /**
     * @dev Get player's bet history count
     */
    function getPlayerBets(address player) external view returns (uint256) {
        return playerBets[player].length;
    }
    
    /**
     * @dev Get player balance
     */
    function getPlayerBalance(address player) external view returns (uint256) {
        return playerBalance[player];
    }
    
    /**
     * @dev Get bet details (only returns publicly available information)
     * @param player Player address
     * @param betIndex Bet index
     * @return revealed Whether decrypted
     * @return claimed Whether winnings claimed
     * @return actualResult Actual result (if decrypted)
     * @return actualIsWin Actual win status (if decrypted)
     * @return actualWinAmount Actual winning amount (if decrypted)
     * @return betAmount Bet amount (ticket price)
     * @return timestamp Bet timestamp
     */
    function getBetDetails(
        address player,
        uint256 betIndex
    ) external view returns (
        bool revealed,
        bool claimed,
        uint8 actualResult,
        bool actualIsWin,
        uint256 actualWinAmount,
        uint256 betAmount,
        uint256 timestamp
    ) {
        require(betIndex < playerBets[player].length, "Invalid bet index");
        Bet storage bet = playerBets[player][betIndex];
        
        return (
            bet.revealed,
            bet.claimed,
            bet.actualResult,
            bet.actualIsWin,
            bet.actualWinAmount,
            bet.actualBetAmount, // Return actual bet amount (ticket price)
            bet.timestamp
        );
    }
    
    /**
     * @dev Owner function to fund the contract
     */
    function fundContract() external payable {
        contractBalance += msg.value;
    }
    
    /**
     * @dev Owner function to withdraw excess funds
     * @param amount Amount to withdraw
     */
    function withdrawFunds(uint256 amount) external {
        require(msg.sender == owner, "Only owner can withdraw");
        require(amount <= contractBalance, "Insufficient contract balance");
        contractBalance -= amount;
        payable(owner).transfer(amount);
    }
}

