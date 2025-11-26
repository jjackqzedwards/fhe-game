const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const [deployer] = await ethers.getSigners();
  
  console.log("Deploying contracts with the account:", deployer.address);
  console.log("Account balance:", (await ethers.provider.getBalance(deployer.address)).toString());

  // Deploy EncryptedRoulette contract
  console.log("\n📦 Deploying EncryptedRoulette contract...");
  const EncryptedRoulette = await ethers.getContractFactory("EncryptedRoulette");
  const roulette = await EncryptedRoulette.deploy();
  
  await roulette.waitForDeployment();
  const rouletteAddress = await roulette.getAddress();
  
  console.log("✅ EncryptedRoulette deployed to:", rouletteAddress);
  console.log("   Wheel Size:", await roulette.WHEEL_SIZE());
  console.log("   Min Bet:", ethers.formatEther(await roulette.MIN_BET()), "ETH");
  console.log("   Max Bet:", ethers.formatEther(await roulette.MAX_BET()), "ETH");

  // Save deployment addresses
  const network = await ethers.provider.getNetwork();
  const networkName = network.name === "unknown" ? "localhost" : network.name;
  
  const deploymentsDir = path.join(__dirname, "..", "deployments");
  if (!fs.existsSync(deploymentsDir)) {
    fs.mkdirSync(deploymentsDir, { recursive: true });
  }

  const addresses = {
    network: networkName,
    chainId: network.chainId.toString(),
    deployedAt: new Date().toISOString(),
    contracts: {
      EncryptedRoulette: {
        address: rouletteAddress,
        deployer: deployer.address,
      }
    }
  };

  const addressesPath = path.join(deploymentsDir, "addresses.json");
  fs.writeFileSync(addressesPath, JSON.stringify(addresses, null, 2));
  
  console.log("\n📝 Deployment info saved to:", addressesPath);
  console.log("\n🎉 Deployment completed successfully!");
  console.log("\nNext steps:");
  console.log("1. Update frontend with contract address:", rouletteAddress);
  console.log("2. Fund the contract with ETH for payouts");
  console.log("3. Connect your frontend to interact with the contract");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });





