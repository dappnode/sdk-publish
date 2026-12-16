import { ethers } from "ethers";
import publicACL from "contracts/publicACL.json";
import dnpACL from "contracts/dnpACL.json";
import { CREATE_VERSION_ROLE } from "params";
import { apmRepoIsAllowed } from "./apmRepoIsAllowed";
import { isContractAccount } from "./isContractAccount";

export interface PermissionHolder {
  address: string;
  isContract: boolean;
}

/** Etherscan compatible API of Blockscout for mainnet, usable without a key */
const BLOCKSCOUT_API_URL = "https://eth.blockscout.com/api";
const LOG_SOURCE_TIMEOUT_MS = 10000;

/**
 * Lists the accounts that currently hold the publish (CREATE_VERSION_ROLE)
 * permission on a repo, and tells which of them are contracts (i.e. a Safe).
 *
 * The ACL cannot be enumerated, so the candidates are the entities of its
 * SetPermission events for that repo and role. That needs an eth_getLogs over
 * the whole chain, which most RPC providers (and so most wallets) reject, so
 * the events are also read from Blockscout. Every candidate is then checked on
 * chain: an indexer can only make a holder go missing, never add one.
 *
 * Throws if no source of events answered: callers must treat that as
 * "unknown", not as "no holders".
 */
export async function getPublishPermissionHolders(
  dnpName: string,
  repoAddress: string,
  provider: ethers.Provider,
): Promise<PermissionHolder[]> {
  // Same ACL selection as getPackageManagerAddress
  const aclAddress = dnpName.includes(".dnp.dappnode.eth")
    ? dnpACL.address
    : publicACL.address;

  const sources = await Promise.allSettled([
    withTimeout(
      getEntitiesFromRpc(aclAddress, repoAddress, provider),
      LOG_SOURCE_TIMEOUT_MS,
    ),
    withTimeout(
      getEntitiesFromBlockscout(aclAddress, repoAddress),
      LOG_SOURCE_TIMEOUT_MS,
    ),
  ]);
  const answered = sources.flatMap((source) =>
    source.status === "fulfilled" ? [source.value] : [],
  );
  if (answered.length === 0) {
    const reasons = sources.map((source) =>
      source.status === "rejected" ? String(source.reason) : "",
    );
    throw Error(`Could not read the permission events: ${reasons.join("; ")}`);
  }

  const candidates = Array.from(new Set(answered.flat()));
  const holders = await Promise.all(
    candidates.map(async (address) =>
      (await apmRepoIsAllowed(repoAddress, address, provider))
        ? {
            address,
            isContract: await isContractAccount(address, provider),
          }
        : null,
    ),
  );
  return holders.filter((holder): holder is PermissionHolder => !!holder);
}

/** Entities of the SetPermission events, read through the wallet RPC */
async function getEntitiesFromRpc(
  aclAddress: string,
  repoAddress: string,
  provider: ethers.Provider,
): Promise<string[]> {
  const acl = new ethers.Contract(aclAddress, dnpACL.abi, provider);
  const logs = await acl.queryFilter(
    acl.filters.SetPermission(null, repoAddress, CREATE_VERSION_ROLE),
    0,
    "latest",
  );
  return logs.flatMap((log) =>
    "args" in log ? [ethers.getAddress(log.args.entity)] : [],
  );
}

/** Entities of the SetPermission events, read from Blockscout */
export async function getEntitiesFromBlockscout(
  aclAddress: string,
  repoAddress: string,
): Promise<string[]> {
  const acl = new ethers.Interface(dnpACL.abi);
  const topic0 = acl.getEvent("SetPermission")?.topicHash;
  if (!topic0) throw Error("SetPermission event not in the ACL ABI");
  const url = new URL(BLOCKSCOUT_API_URL);
  url.search = new URLSearchParams({
    module: "logs",
    action: "getLogs",
    fromBlock: "0",
    toBlock: "latest",
    address: aclAddress,
    topic0,
    topic2: ethers.zeroPadValue(repoAddress, 32),
    topic3: CREATE_VERSION_ROLE,
    topic0_2_opr: "and",
    topic0_3_opr: "and",
    topic2_3_opr: "and",
  }).toString();

  const res = await fetch(url.toString());
  if (!res.ok) throw Error(`Blockscout returned HTTP ${res.status}`);
  const body: {
    status: string;
    message: string;
    result: { topics: (string | null)[] }[] | null;
  } = await res.json();
  // status "0" with "No logs found" is an empty answer, not an error
  if (body.status !== "1" && !/no logs/i.test(body.message))
    throw Error(`Blockscout error: ${body.message}`);

  return (body.result ?? []).flatMap(({ topics }) =>
    topics[1] ? [ethers.getAddress(ethers.dataSlice(topics[1], 12))] : [],
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(Error(`Timed out after ${ms / 1000}s`)),
      ms,
    );
    promise.then(
      (value) => {
        clearTimeout(timeout);
        resolve(value);
      },
      (e) => {
        clearTimeout(timeout);
        reject(e);
      },
    );
  });
}
