import { ethers } from "ethers";
import type SafeApiKit from "@safe-global/api-kit";
import type { Eip1193Provider } from "@safe-global/protocol-kit";
import { PublishTx, PublishTxResult } from "types";
import { apmRepoIsAllowed } from "./apmRepoIsAllowed";
import { isContractAccount } from "./isContractAccount";
import { resolveDnpName } from "./resolveDnpName";

// Proposals go to the Safe Transaction Service of Ethereum mainnet only
const MAINNET_CHAIN_ID = BigInt(1);

/** Shown as the app that proposed the transaction in Safe{Wallet} */
const PROPOSAL_ORIGIN = JSON.stringify({
  name: "DAppNode SDK Publish",
  url: "https://dappnode.github.io/sdk-publish/",
});

const SAFE_ABI = [
  "function getOwners() view returns (address[])",
  "function getThreshold() view returns (uint256)",
];

/**
 * Result of checking whether the connected account can propose the publish
 * transaction to a Safe:
 * - ok: the Safe can publish and the account is an owner or a delegate
 * - invalid-address: the Safe address is not an address
 * - not-a-safe: there is no Safe at that address on mainnet
 * - no-permission: the Safe has no publish permission on the repo
 * - missing-api-key: the account is not an owner, and checking whether it is
 *   a delegate needs the Safe Transaction Service, which needs an API key
 * - not-owner-nor-delegate: the account cannot propose to the Safe
 */
export type SafeProposalCheck =
  | {
      status: "ok";
      safeAddress: string;
      role: "owner" | "delegate";
      owners: string[];
      threshold: number;
    }
  | { status: "invalid-address" }
  | { status: "not-a-safe"; safeAddress: string }
  | { status: "no-permission"; safeAddress: string }
  | { status: "missing-api-key"; safeAddress: string; owners: string[] }
  | { status: "not-owner-nor-delegate"; safeAddress: string; owners: string[] };

/** API Kit client for the mainnet Safe Transaction Service */
export async function getSafeApiKit(apiKey: string): Promise<SafeApiKit> {
  const { default: SafeApiKitClass } = await import("@safe-global/api-kit");
  return new SafeApiKitClass({ chainId: MAINNET_CHAIN_ID, apiKey });
}

/**
 * Checks that the publish transaction can be proposed to the Safe by the
 * proposer: the Safe has publish permission on the repo, and the proposer is
 * an owner of the Safe or a delegate that the Safe Transaction Service
 * accepts for it.
 *
 * Owners and permission are read on chain. Delegates are only known by the
 * Safe Transaction Service, so they are checked only if the proposer is not
 * an owner, and only with an API key.
 */
export async function checkSafeProposal({
  dnpName,
  safeAddress: safeAddressInput,
  proposer,
  provider,
  apiKey,
}: {
  dnpName: string;
  safeAddress: string;
  proposer: string;
  provider: ethers.Provider;
  apiKey: string;
}): Promise<SafeProposalCheck> {
  if (!ethers.isAddress(safeAddressInput)) return { status: "invalid-address" };
  const safeAddress = ethers.getAddress(safeAddressInput);

  const [safe, { repoAddress }] = await Promise.all([
    readSafe(safeAddress, provider),
    resolveDnpName(dnpName, provider),
  ]);
  if (!safe) return { status: "not-a-safe", safeAddress };

  // Same as for the connected account: a new repo is created by the publish
  // transaction itself, so there is no repo permission to check yet
  const safeCanPublish = repoAddress
    ? await apmRepoIsAllowed(repoAddress, safeAddress, provider)
    : true;
  if (!safeCanPublish) return { status: "no-permission", safeAddress };

  const { owners, threshold } = safe;
  if (owners.some((owner) => sameAddress(owner, proposer)))
    return { status: "ok", safeAddress, role: "owner", owners, threshold };

  if (!apiKey) return { status: "missing-api-key", safeAddress, owners };

  const apiKit = await getSafeApiKit(apiKey);
  const isDelegate = await isDelegateForSafe(
    apiKit,
    safeAddress,
    owners,
    ethers.getAddress(proposer),
  );
  return isDelegate
    ? { status: "ok", safeAddress, role: "delegate", owners, threshold }
    : { status: "not-owner-nor-delegate", safeAddress, owners };
}

/**
 * Same rule as the Safe Transaction Service applies to a proposal
 * (SafeContractDelegateManager.get_for_safe): a delegate of a current owner,
 * for this Safe or for all Safes (safe null), not expired.
 *
 * Filtering the list by safe would leave out delegates for all Safes, so it is
 * filtered by delegate and checked here.
 */
export async function isDelegateForSafe(
  apiKit: Pick<SafeApiKit, "getSafeDelegates">,
  safeAddress: string,
  owners: string[],
  delegate: string,
  now = Date.now(),
): Promise<boolean> {
  const { results } = await apiKit.getSafeDelegates({
    delegateAddress: delegate,
    limit: 100,
  });
  return results.some(
    (entry) =>
      sameAddress(entry.delegate, delegate) &&
      (!entry.safe || sameAddress(entry.safe, safeAddress)) &&
      owners.some((owner) => sameAddress(owner, entry.delegator)) &&
      (!entry.expiryDate || new Date(entry.expiryDate).getTime() > now),
  );
}

/**
 * Builds a Safe transaction for the publish transaction (CALL, value 0), has
 * the proposer sign its hash in the connected wallet (as EIP-712 typed data,
 * which the wallet shows as a Safe transaction), and proposes it to the Safe
 * Transaction Service with the API Kit. The proposer must be an owner or a
 * delegate (see checkSafeProposal).
 *
 * The Safe Transaction Service and the Safe Queue Service copy proposals to
 * each other, so it shows up in the Safe{Wallet} queue for the owners to
 * confirm and execute.
 */
export async function proposeToSafe({
  safeAddress: safeAddressInput,
  tx,
  proposer: proposerInput,
  provider,
  apiKey,
}: {
  safeAddress: string;
  tx: PublishTx;
  proposer: string;
  provider: ethers.BrowserProvider;
  apiKey: string;
}): Promise<PublishTxResult> {
  if (!apiKey) throw Error("A Safe API key is required to propose");
  const safeAddress = ethers.getAddress(safeAddressInput);
  const proposer = ethers.getAddress(proposerInput);

  const [{ default: Safe }, { OperationType }, apiKit] = await Promise.all([
    import("@safe-global/protocol-kit"),
    import("@safe-global/types-kit"),
    getSafeApiKit(apiKey),
  ]);

  const protocolKit = await Safe.init({
    provider: toEip1193Provider(provider),
    signer: proposer,
    safeAddress,
  });
  const chainId = await protocolKit.getChainId();
  if (chainId !== MAINNET_CHAIN_ID)
    throw Error(
      `Proposing to a Safe is only supported on Ethereum mainnet, the wallet is on chain ${chainId}`,
    );

  // After the transactions already in the queue, as Safe{Wallet} does
  const nonce = Number(await apiKit.getNextNonce(safeAddress));
  const safeTransaction = await protocolKit.createTransaction({
    transactions: [
      {
        to: tx.to,
        value: tx.value,
        data: tx.data,
        operation: OperationType.Call,
      },
    ],
    options: { nonce },
  });
  const safeTxHash = await protocolKit.getTransactionHash(safeTransaction);

  // signTypedData, not signTransaction: signTransaction refuses non-owners,
  // and a delegate signs the same way ("send the delegate's signature alone")
  const signature = await protocolKit.signTypedData(safeTransaction, "v4");
  // The EIP-712 digest of a Safe transaction is its safeTxHash
  const signer = ethers.recoverAddress(safeTxHash, signature.data);
  if (!sameAddress(signer, proposer))
    throw Error(`The wallet signed with ${signer}, not with ${proposer}`);

  await apiKit.proposeTransaction({
    safeAddress,
    safeTransactionData: safeTransaction.data,
    safeTxHash,
    senderAddress: proposer,
    senderSignature: signature.data,
    origin: PROPOSAL_ORIGIN,
  });

  return { hash: safeTxHash, from: safeAddress, isSafeTxHash: true };
}

/** Owners and threshold of a Safe, or null if the address is not a Safe */
async function readSafe(
  safeAddress: string,
  provider: ethers.Provider,
): Promise<{ owners: string[]; threshold: number } | null> {
  if (!(await isContractAccount(safeAddress, provider))) return null;
  const safe = new ethers.Contract(safeAddress, SAFE_ABI, provider);
  try {
    const [owners, threshold]: [string[], bigint] = await Promise.all([
      safe.getOwners(),
      safe.getThreshold(),
    ]);
    return {
      owners: owners.map((owner) => ethers.getAddress(owner)),
      threshold: Number(threshold),
    };
  } catch (e) {
    console.warn(`${safeAddress} does not look like a Safe`, e);
    return null;
  }
}

/**
 * The Protocol Kit takes an EIP-1193 provider. The wallet's own provider is
 * wrapped by ethers in the app, so requests are passed through ethers and its
 * errors turned back into EIP-1193 errors (code 4001 on user rejection).
 */
export function toEip1193Provider(
  provider: ethers.BrowserProvider,
): Eip1193Provider {
  return {
    request: async ({ method, params }) => {
      try {
        return await provider.send(
          method,
          (params as unknown[] | undefined) ?? [],
        );
      } catch (e) {
        const rpcError = (e as { info?: { error?: unknown } })?.info?.error as
          | { code?: unknown; message?: unknown; data?: unknown }
          | undefined;
        if (rpcError && typeof rpcError.code === "number") {
          const message = String(rpcError.message ?? "").replace(
            /^ethers-[a-z-]+: /,
            "",
          );
          throw Object.assign(new Error(message), {
            code: rpcError.code,
            data: rpcError.data,
          });
        }
        throw e;
      }
    },
  };
}

function sameAddress(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}
