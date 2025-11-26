const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

async function main() {
  // Check if PRIVATE_KEY is set
  if (!process.env.PRIVATE_KEY) {
    throw new Error("PRIVATE_KEY not found in environment variables");
  }

  // Read contract address from deployments
  const addressesPath = path.join(__dirname, "..", "deployments", "addresses.json");
  if (!fs.existsSync(addressesPath)) {
    throw new Error("Deployment addresses file not found. Please deploy the contract first.");
  }

  const addresses = JSON.parse(fs.readFileSync(addressesPath, "utf8"));
  const contractAddress = addresses.contracts?.EncryptedRoulette?.address;

  if (!contractAddress) {
    throw new Error("Contract address not found in deployments file");
  }

  console.log("📋 Contract Address:", contractAddress);
  console.log("🌐 Network:", addresses.network || "unknown");

  // Create wallet from private key
  const privateKey = process.env.PRIVATE_KEY.startsWith('0x') 
    ? process.env.PRIVATE_KEY 
    : '0x' + process.env.PRIVATE_KEY;
  
  const provider = ethers.provider;
  const wallet = new ethers.Wallet(privateKey, provider);

  console.log("👤 Funding account:", wallet.address);
  
  // Check account balance
  const balance = await provider.getBalance(wallet.address);
  console.log("💰 Account balance:", ethers.formatEther(balance), "ETH");

  // Amount to fund: 0.1 ETH
  const fundAmount = ethers.parseEther("0.1");
  console.log("💸 Funding amount:", ethers.formatEther(fundAmount), "ETH");

  // Check if account has enough balance
  if (balance < fundAmount) {
    throw new Error(`Insufficient balance. Need ${ethers.formatEther(fundAmount)} ETH, but have ${ethers.formatEther(balance)} ETH`);
  }

  // Get contract instance
  const EncryptedRoulette = await ethers.getContractFactory("EncryptedRoulette");
  const contract = EncryptedRoulette.attach(contractAddress);

  // Check current contract balance
  const contractBalance = await contract.contractBalance();
  console.log("🏦 Current contract balance:", ethers.formatEther(contractBalance), "ETH");

  // Call fundContract() with 0.1 ETH
  console.log("\n📤 Calling fundContract()...");
  const tx = await contract.connect(wallet).fundContract({ value: fundAmount });
  
  console.log("⏳ Transaction hash:", tx.hash);
  console.log("⏳ Waiting for confirmation...");
  
  const receipt = await tx.wait();
  console.log("✅ Transaction confirmed in block:", receipt.blockNumber);

  // Check updated contract balance
  const newContractBalance = await contract.contractBalance();
  console.log("🏦 New contract balance:", ethers.formatEther(newContractBalance), "ETH");
  console.log("✅ Successfully funded contract with 0.1 ETH!");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ Error:", error.message);
    process.exit(1);
  });





