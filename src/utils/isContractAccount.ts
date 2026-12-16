import { ethers } from "ethers";

// EIP-7702: an EOA that delegates to a contract has code 0xef0100 || address
const EIP7702_DELEGATION_PREFIX = "0xef0100";
const EIP7702_DELEGATION_LENGTH = 2 + 2 * 23;

/**
 * True if the address is a contract account, i.e. a Safe or another contract
 * wallet. Contract wallets cannot produce a release signature the dappmanager
 * accepts (it recovers the signer with plain ecrecover).
 *
 * An EOA with an EIP-7702 delegation also has code, but it still has its
 * private key and signs like any EOA, so it is not a contract account here.
 */
export async function isContractAccount(
  address: string,
  provider: ethers.Provider,
): Promise<boolean> {
  return isContractCode(await provider.getCode(address));
}

export function isContractCode(code: string): boolean {
  if (code === "0x") return false;
  const isEip7702Delegation =
    code.length === EIP7702_DELEGATION_LENGTH &&
    code.toLowerCase().startsWith(EIP7702_DELEGATION_PREFIX);
  return !isEip7702Delegation;
}
