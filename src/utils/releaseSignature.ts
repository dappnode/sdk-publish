import { create, CID } from "ipfs-http-client";
import { ethers } from "ethers";
import { DEFAULT_RELEASE_TRUSTED_KEYS, signatureFileName } from "params";
import { TrustedReleaseKey } from "types";
import { fetchReleaseSignature } from "./fetchRelease";
import { parseIpfsPath } from "./isIpfsHash";
import {
  dagGetToFiles,
  IpfsDagGetResult,
  IpfsDagPbValue,
  ReleaseSignature,
  serializeIpfsDirectory,
} from "./signRelease";

export type ReleaseSignatureInfo =
  | { signed: false }
  | {
      signed: true;
      /** Address recovered from signature.json */
      signer: string;
    };

/**
 * Checks if a release directory contains a signature.json and, if it does,
 * recovers the address that signed it the same way the dappmanager does.
 *
 * The directory listing is read from the IPFS API (as signRelease does) and
 * signature.json is read from the IPFS gateway.
 */
export async function getReleaseSignatureInfo(
  releaseHash: string,
  ipfsApiUrls: string[],
  ipfsGatewayUrl: string,
): Promise<ReleaseSignatureInfo> {
  if (ipfsApiUrls.length < 1) throw Error("ipfsApiUrls is empty");

  const ipfs = create({ url: ipfsApiUrls[0] });
  const releaseCID = CID.parse(parseIpfsPath(releaseHash));
  const releaseRootDag: IpfsDagGetResult<IpfsDagPbValue> =
    await ipfs.dag.get(releaseCID);

  const files = dagGetToFiles(releaseRootDag);
  if (!files.some((file) => file.name === signatureFileName)) {
    return { signed: false };
  }

  const signatureJson = await fetchReleaseSignature(
    releaseHash,
    ipfsGatewayUrl,
  );
  return { signed: true, signer: recoverReleaseSigner(files, signatureJson) };
}

/**
 * Recovers the signer of a release from its files and signature.json content.
 * Mirrors getReleaseSigningKey in the dappmanager
 * (packages/toolkit/src/repository/releaseSignature.ts of DNP_DAPPMANAGER):
 * ethers.verifyMessage over the serialized directory.
 */
export function recoverReleaseSigner(
  files: { name: string; cid: CID }[],
  signatureJson: string,
): string {
  let signature: ReleaseSignature;
  try {
    signature = JSON.parse(signatureJson);
  } catch (e) {
    throw Error(`Invalid ${signatureFileName}: ${e.message}`);
  }

  if (signature.signature_protocol !== "ECDSA_256") {
    throw Error(
      `Unknown signature protocol ${signature.signature_protocol} in ${signatureFileName}`,
    );
  }

  const signedData = serializeIpfsDirectory(files, signature.cid);
  return ethers.verifyMessage(signedData, signature.signature);
}

/**
 * Returns the dappmanager default trusted key matching a package name and a
 * signer, or undefined if the dappmanager would show the release as signed by
 * an unknown key. Same comparison as getReleaseSignatureStatus in the
 * dappmanager.
 */
export function findTrustedReleaseKey(
  dnpName: string,
  signer: string,
  trustedKeys: TrustedReleaseKey[] = DEFAULT_RELEASE_TRUSTED_KEYS,
): TrustedReleaseKey | undefined {
  return trustedKeys.find(
    (trustedKey) =>
      dnpName.endsWith(trustedKey.dnpNameSuffix) &&
      trustedKey.signatureProtocol === "ECDSA_256" &&
      trustedKey.key.toLowerCase() === signer.toLowerCase(),
  );
}

/** Registry suffix of a package name, i.e. ".dnp.dappnode.eth" */
export function getDnpNameSuffix(dnpName: string): string {
  const [, ...rest] = dnpName.split(".");
  return rest.length > 0 ? `.${rest.join(".")}` : dnpName;
}
