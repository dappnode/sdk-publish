import { ethers } from "ethers";
import registryContract from "contracts/registry.json";
import repoContract from "contracts/repository.json";
import { PublishTx, PublishTxResult } from "types";
import { resolveDnpName } from "./resolveDnpName";

/**
 * Builds the transaction that publishes a release. It does not depend on the
 * account that sends it, so the same transaction can be sent from the
 * connected wallet, copied, or imported in a Safe.
 */
export async function buildPublishTx(
  {
    dnpName,
    version,
    manifestHash,
    developerAddress,
  }: {
    dnpName: string;
    version: string;
    manifestHash: string;
    developerAddress?: string;
  },
  provider: ethers.Provider,
): Promise<PublishTx> {
  if (!dnpName) throw Error("dnpName must be defined");
  if (!version) throw Error("version must be defined");
  if (!manifestHash) throw Error("manifestHash must be defined");

  const { registryAddress, repoAddress } = await resolveDnpName(
    dnpName,
    provider,
  );

  // Compute tx data
  const encoder = new TextEncoder();
  const encoded = encoder.encode(manifestHash); // Convert the string to a Uint8Array of UTF-8 encoded bytes
  const hexString = Array.from(encoded)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join(""); // Convert each byte to a hex string and concatenate them
  const contentURI = "0x" + hexString;

  const contractAddress = "0x0000000000000000000000000000000000000000";
  const shortName = dnpName.split(".")[0];

  // If repository exists, push new version to it
  if (repoAddress) {
    // newVersion(
    //     uint16[3] _newSemanticVersion,
    //     address _contractAddress,
    //     bytes _contentURI
    // )
    const repo = new ethers.Interface(repoContract.abi);
    return {
      to: repoAddress,
      data: repo.encodeFunctionData("newVersion", [
        version.split("."),
        contractAddress,
        contentURI,
      ]),
      value: "0",
      // Don't specify gas parameters
    };
  }
  // If repo does not exist, create a new repo and push version
  else {
    // A developer address can be provided by the option developerAddress.
    // If it is not provided a prompt will ask for it

    if (!developerAddress)
      throw Error("developerAddress must be defined for new repos");

    if (!registryAddress) throw Error(`No registry found for ${dnpName}`);

    // newRepoWithVersion(
    //     string _name,
    //     address _dev,
    //     uint16[3] _initialSemanticVersion,
    //     address _contractAddress,
    //     bytes _contentURI
    // )
    const registry = new ethers.Interface(registryContract.abi);
    return {
      to: registryAddress,
      data: registry.encodeFunctionData("newRepoWithVersion", [
        shortName, // string _name
        developerAddress, // address _dev
        version.split("."), // uint16[3] _initialSemanticVersion
        contractAddress, // address _contractAddress
        contentURI, // bytes _contentURI
      ]),
      value: "0",
    };
  }
}

/**
 * Sends a publish transaction from the connected wallet.
 *
 * An EOA returns an on-chain transaction hash. A contract wallet (a Safe
 * connected over WalletConnect) usually returns a Safe transaction hash that
 * never appears on chain, so for contract wallets the hash is not polled:
 * ethers' sendTransaction would wait forever for it.
 */
export async function executePublishTx(
  tx: PublishTx,
  provider: ethers.BrowserProvider,
  { isContractWallet }: { isContractWallet: boolean },
): Promise<PublishTxResult> {
  const signer = await provider.getSigner();
  const from = await signer.getAddress();
  const unsignedTx: ethers.TransactionRequest = { to: tx.to, data: tx.data };

  if (!isContractWallet) {
    const txResponse = await signer.sendTransaction(unsignedTx);
    return { hash: txResponse.hash, from, isSafeTxHash: false };
  }

  const hash = await signer.sendUncheckedTransaction(unsignedTx);
  // Some contract wallets execute right away and return an on-chain hash
  const onChainTx = await provider.getTransaction(hash).catch(() => null);
  return { hash, from, isSafeTxHash: !onChainTx };
}
