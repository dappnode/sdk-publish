import { useEffect, useState } from "react";
import { ethers } from "ethers";
import { parseIpfsUrls } from "settings";
import { PublishTx, RequestStatus } from "types";
import { apmRepoIsAllowed } from "utils/apmRepoIsAllowed";
import { buildPublishTx } from "utils/executePublishTx";
import {
  getPublishPermissionHolders,
  PermissionHolder,
} from "utils/getPublishPermissionHolders";
import { isContractAccount } from "utils/isContractAccount";
import {
  getReleaseSignatureInfo,
  ReleaseSignatureInfo,
} from "utils/releaseSignature";
import { resolveDnpName } from "utils/resolveDnpName";
import { withTimeout } from "utils/withTimeout";

const SAFE_DETECTION_TIMEOUT_MS = 20000;

/**
 * Who can publish on the repo, used to show the Safe specific options only
 * when they are relevant, and to keep the single wallet flow otherwise.
 * - unknown: still checking
 * - done: holders is null for a new repo, which has no holders yet;
 *   devIsContract tells whether its developer address (its future publisher)
 *   is a contract
 * - error: could not list the holders (no source of permission events
 *   answered, or it timed out). Only the connected account is checked then.
 */
export type SafeDetection =
  | { status: "unknown" }
  | {
      status: "done";
      holders: PermissionHolder[] | null;
      devIsContract: boolean;
    }
  | { status: "error"; error: Error };

/** The connected account. Values are null while unknown */
export interface AccountCheck {
  /** Whether it can publish on the repo. Anyone can on a new repo */
  isAllowed: boolean | null;
  permissionError: Error | null;
  /** Whether it is a contract wallet, i.e. a Safe */
  isContract: boolean | null;
  contractError: Error | null;
}

/** Whether a release hash is already signed, for that hash */
export type SignatureCheck = RequestStatus<ReleaseSignatureInfo> & {
  releaseHash: string;
};

export interface PublishingChecks {
  safeDetection: SafeDetection;
  account: AccountCheck;
  signatureCheck: SignatureCheck;
  /** Publish transaction of the signed release */
  tx: RequestStatus<PublishTx>;
}

/** True if a Safe (or another contract) publishes, or will for a new repo */
export function isSafePublisher(detection: SafeDetection): boolean {
  return (
    detection.status === "done" &&
    (detection.devIsContract ||
      Boolean(detection.holders?.some((holder) => holder.isContract)))
  );
}

/**
 * True if the repo exists and every account that can publish on it is an EOA.
 * Only those accounts can then publish, so the release must be signed by one
 * of them, as in the single wallet flow.
 */
export function isEoaOnlyRepo(detection: SafeDetection): boolean {
  return (
    detection.status === "done" &&
    detection.holders !== null &&
    detection.holders.length > 0 &&
    detection.holders.every((holder) => !holder.isContract)
  );
}

/**
 * Runs the network checks of the sign and publish steps in the background, as
 * soon as their inputs are known, so the steps show the results right away.
 * Kept by the page across steps; each check runs again when its inputs change.
 * Pass an empty value to skip the checks that need it.
 */
export function usePublishingChecks({
  dnpName,
  version,
  developerAddress,
  releaseHash,
  signedHash,
  ipfsApiUrls,
  ipfsGatewayUrl,
  account,
  provider,
}: {
  dnpName: string;
  version: string;
  developerAddress: string;
  /** Release hash entered in the form */
  releaseHash: string;
  /** Signed release hash, prefixed by "/ipfs/" */
  signedHash: string;
  ipfsApiUrls: string;
  ipfsGatewayUrl: string;
  account: string | undefined;
  provider: ethers.Provider | undefined;
}): PublishingChecks {
  return {
    safeDetection: useSafeDetection(dnpName, developerAddress, provider),
    account: useAccountCheck(dnpName, account, provider),
    signatureCheck: useSignatureCheck(releaseHash, ipfsApiUrls, ipfsGatewayUrl),
    tx: usePublishTx(dnpName, version, signedHash, developerAddress, provider),
  };
}

function useSafeDetection(
  dnpName: string,
  developerAddress: string,
  provider: ethers.Provider | undefined,
): SafeDetection {
  const [safeDetection, setSafeDetection] = useState<SafeDetection>({
    status: "unknown",
  });

  useEffect(() => {
    setSafeDetection({ status: "unknown" });
    if (!provider || !dnpName) return;
    let cancelled = false;
    (async () => {
      const { repoAddress } = await resolveDnpName(dnpName, provider);
      const holders = repoAddress
        ? await withTimeout(
            getPublishPermissionHolders(dnpName, repoAddress, provider),
            SAFE_DETECTION_TIMEOUT_MS,
          )
        : null;
      const devIsContract =
        !repoAddress && developerAddress
          ? await isContractAccount(developerAddress, provider)
          : false;
      if (!cancelled)
        setSafeDetection({ status: "done", holders, devIsContract });
    })().catch((e) => {
      console.warn("Could not list the publish permission holders", e);
      if (!cancelled) setSafeDetection({ status: "error", error: e });
    });
    return () => {
      cancelled = true;
    };
  }, [dnpName, developerAddress, provider]);

  return safeDetection;
}

function useAccountCheck(
  dnpName: string,
  account: string | undefined,
  provider: ethers.Provider | undefined,
): AccountCheck {
  const [isAllowed, setIsAllowed] = useState<boolean | null>(null);
  const [permissionError, setPermissionError] = useState<Error | null>(null);
  const [isContract, setIsContract] = useState<boolean | null>(null);
  const [contractError, setContractError] = useState<Error | null>(null);

  useEffect(() => {
    setIsAllowed(null);
    setPermissionError(null);
    if (!account || !provider || !dnpName) return;
    let cancelled = false;
    (async () => {
      const { repoAddress } = await resolveDnpName(dnpName, provider);
      const allowed = repoAddress
        ? await apmRepoIsAllowed(repoAddress, account, provider)
        : // Set it to true for new repos
          true;
      if (!cancelled) setIsAllowed(allowed);
    })().catch((e) => {
      console.error("Error checking publish permission", e);
      if (!cancelled) setPermissionError(e);
    });
    return () => {
      cancelled = true;
    };
  }, [account, dnpName, provider]);

  useEffect(() => {
    setIsContract(null);
    setContractError(null);
    if (!account || !provider) return;
    let cancelled = false;
    isContractAccount(account, provider)
      .then((result) => !cancelled && setIsContract(result))
      .catch((e) => {
        console.error("Error checking account code", e);
        if (!cancelled) setContractError(e);
      });
    return () => {
      cancelled = true;
    };
  }, [account, provider]);

  return { isAllowed, permissionError, isContract, contractError };
}

function useSignatureCheck(
  releaseHash: string,
  ipfsApiUrls: string,
  ipfsGatewayUrl: string,
): SignatureCheck {
  const [check, setCheck] = useState<SignatureCheck>({ releaseHash: "" });

  useEffect(() => {
    if (!releaseHash) {
      setCheck({ releaseHash: "" });
      return;
    }
    let cancelled = false;
    setCheck({ releaseHash, loading: true });
    getReleaseSignatureInfo(
      releaseHash,
      parseIpfsUrls(ipfsApiUrls),
      ipfsGatewayUrl,
    )
      .then((result) => !cancelled && setCheck({ releaseHash, result }))
      .catch((e) => {
        console.error("Error checking if the release is signed", e);
        if (!cancelled) setCheck({ releaseHash, error: e });
      });
    return () => {
      cancelled = true;
    };
  }, [releaseHash, ipfsApiUrls, ipfsGatewayUrl]);

  return check;
}

function usePublishTx(
  dnpName: string,
  version: string,
  signedHash: string,
  developerAddress: string,
  provider: ethers.Provider | undefined,
): RequestStatus<PublishTx> {
  const [tx, setTx] = useState<RequestStatus<PublishTx>>({});

  // It does not depend on the connected account
  useEffect(() => {
    setTx({});
    if (!provider || !dnpName || !signedHash) return;
    let cancelled = false;
    setTx({ loading: true });
    buildPublishTx(
      { dnpName, version, manifestHash: signedHash, developerAddress },
      provider,
    )
      .then((result) => !cancelled && setTx({ result }))
      .catch((e) => {
        console.error("Error building the publish transaction", e);
        if (!cancelled) setTx({ error: e });
      });
    return () => {
      cancelled = true;
    };
  }, [dnpName, version, signedHash, developerAddress, provider]);

  return tx;
}

/** The value, once it has not changed for ms milliseconds */
export function useDebouncedValue<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timeout = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timeout);
  }, [value, ms]);
  return debounced;
}
