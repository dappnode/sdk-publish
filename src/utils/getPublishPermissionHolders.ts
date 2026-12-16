import { ethers } from "ethers";
import publicACL from "contracts/publicACL.json";
import dnpACL from "contracts/dnpACL.json";
import { CREATE_VERSION_ROLE } from "params";
import { isContractAccount } from "./isContractAccount";

export interface PermissionHolder {
  address: string;
  isContract: boolean;
}

/**
 * Lists the accounts that currently hold the publish (CREATE_VERSION_ROLE)
 * permission on a repo, by replaying the ACL SetPermission events for that
 * repo and role, and tells which of them are contracts (i.e. a Safe).
 *
 * This needs a single eth_getLogs over the whole chain filtered by indexed
 * topics. Some RPC providers reject that range: callers must treat a thrown
 * error as "unknown", not as "no holders".
 */
export async function getPublishPermissionHolders(
  dnpName: string,
  repoAddress: string,
  provider: ethers.Provider,
): Promise<PermissionHolder[]> {
  // Same ACL selection as getPackageManagerAddress
  const isDnp = dnpName.includes(".dnp.dappnode.eth");
  const acl = new ethers.Contract(
    isDnp ? dnpACL.address : publicACL.address,
    isDnp ? dnpACL.abi : publicACL.abi,
    provider,
  );

  const logs = await acl.queryFilter(
    acl.filters.SetPermission(null, repoAddress, CREATE_VERSION_ROLE),
    0,
    "latest",
  );

  // Last event per entity wins
  const sortedLogs = [...logs].sort(
    (a, b) => a.blockNumber - b.blockNumber || a.index - b.index,
  );
  const allowedByEntity = new Map<string, boolean>();
  for (const log of sortedLogs) {
    if (!("args" in log)) continue;
    const entity = ethers.getAddress(log.args.entity);
    allowedByEntity.set(entity, Boolean(log.args.allowed));
  }

  const holders = Array.from(allowedByEntity.entries())
    .filter(([, allowed]) => allowed)
    .map(([address]) => address);

  return Promise.all(
    holders.map(async (address) => ({
      address,
      isContract: await isContractAccount(address, provider),
    })),
  );
}
