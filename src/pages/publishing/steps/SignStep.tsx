import React, { useEffect, useState } from "react";
import { ReleaseDetails, RequestStatus, SignedRelease } from "types";
import BaseCard from "components/BaseCard";
import Title from "components/Title";
import { ErrorView } from "components/ErrorView";
import { LoadingView } from "components/LoadingView";
import Button from "components/Button";
import CopyButton from "components/CopyButton";
import ReleaseDetailsList from "components/ReleaseDetailsList";
import {
  parseIpfsUrls,
  readPropagationApiKey,
  readPropagationUrl,
} from "settings";
import {
  isEoaOnlyRepo,
  PublishingChecks,
  SignatureCheck,
} from "pages/publishing/publishingChecks";
import { isContractAccount } from "utils/isContractAccount";
import { parseIpfsPath } from "utils/isIpfsHash";
import {
  checkPropagationWhitelist,
  propagateRelease,
  propagateReleaseWithApiKey,
} from "utils/propagateRelease";
import {
  findTrustedReleaseKey,
  getDnpNameSuffix,
  getReleaseSignatureInfo,
} from "utils/releaseSignature";
import { signRelease } from "utils/signRelease";
import { replaceUrlQuery } from "utils/urlQuery";
import { useWallet } from "wallet/useWallet";

interface SignStepProps {
  setStepper: React.Dispatch<React.SetStateAction<number>>;
  dnpName: string;
  version: string;
  releaseHash: string;
  developerAddress: string;
  signedRelease: SignedRelease | undefined;
  setSignedRelease: React.Dispatch<
    React.SetStateAction<SignedRelease | undefined>
  >;
  /** Run in the background by the page */
  checks: PublishingChecks;
  ipfsApiUrls: string;
  ipfsGatewayUrl: string;
}

export default function SignStep({
  setStepper,
  dnpName,
  version,
  releaseHash,
  developerAddress,
  signedRelease,
  setSignedRelease,
  checks,
  ipfsApiUrls,
  ipfsGatewayUrl,
}: SignStepProps) {
  const { address: account, provider } = useWallet();

  const propagationUrl = readPropagationUrl();
  const propagationApiKey = readPropagationApiKey();

  // Signed release for the release hash currently in the form, if any
  const currentSigned =
    signedRelease && signedRelease.sourceHash === releaseHash
      ? signedRelease
      : undefined;
  // CID of the signed release, not prefixed by '/ipfs/'
  const signedCid = currentSigned ? parseIpfsPath(currentSigned.hash) : "";

  // Contract wallets (a Safe) cannot sign releases
  const { isContract, contractError: contractCheckError } = checks.account;

  // Whether the release hash entered in the form is already signed. Loading
  // until the check of this hash, not of one typed before it, is in
  const signatureCheck: SignatureCheck =
    checks.signatureCheck.releaseHash === releaseHash
      ? checks.signatureCheck
      : { releaseHash, loading: Boolean(releaseHash) };

  const [signReq, setSignReq] = useState<RequestStatus<string>>({});

  // If only EOAs can publish on the repo, the release must be signed by one of
  // them, as in the single wallet flow: block an account that cannot publish.
  // If a Safe can publish, or the holders are unknown, anyone can sign and
  // the release is published from another account
  const { safeDetection } = checks;
  const { isAllowed, permissionError } = checks.account;
  const eoaOnlyRepo = isEoaOnlyRepo(safeDetection);
  const isNotAllowed = eoaOnlyRepo && isAllowed === false;
  const isCheckingPermission =
    !permissionError &&
    (isAllowed === null ||
      (isAllowed === false && safeDetection.status === "unknown"));

  const [isPropagationWhitelisted, setIsPropagationWhitelisted] = useState<
    boolean | null
  >(null);
  const [propagationStatus, setPropagationStatus] = useState<
    "idle" | "signing" | "dispatched" | "error"
  >("idle");
  const [propagationError, setPropagationError] = useState<string | null>(null);

  // If the release hash in the form is already signed, skip signing
  const alreadySignedBy =
    signatureCheck.result?.signed && !currentSigned
      ? signatureCheck.result.signer
      : undefined;
  useEffect(() => {
    if (!alreadySignedBy) return;
    const hash = `/ipfs/${parseIpfsPath(releaseHash)}`;
    setSignedRelease({
      sourceHash: releaseHash,
      hash,
      signer: alreadySignedBy,
      alreadySigned: true,
    });
    replaceUrlQuery({ r: dnpName, v: version, h: hash, d: developerAddress });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alreadySignedBy, releaseHash]);

  // Check propagation whitelist after release is signed
  useEffect(() => {
    if (signedCid && propagationUrl && account) {
      // If API key is set, skip whitelist check — just mark as whitelisted
      if (propagationApiKey) {
        setIsPropagationWhitelisted(true);
      } else {
        checkPropagationWhitelist(propagationUrl, account).then(
          setIsPropagationWhitelisted,
        );
      }
    }
  }, [signedCid, propagationUrl, account, propagationApiKey]);

  // Auto-propagate when API key is present (no signature needed)
  useEffect(() => {
    if (
      isPropagationWhitelisted &&
      propagationApiKey &&
      signedCid &&
      propagationUrl &&
      propagationStatus === "idle"
    ) {
      setPropagationStatus("signing");
      propagateReleaseWithApiKey(propagationUrl, signedCid, propagationApiKey)
        .then(() => setPropagationStatus("dispatched"))
        .catch((e) => {
          console.warn("Propagation with API key failed", e);
          setPropagationStatus("error");
          setPropagationError(
            e instanceof Error ? e.message : "Propagation failed",
          );
        });
    }
  }, [
    isPropagationWhitelisted,
    propagationApiKey,
    signedCid,
    propagationUrl,
    propagationStatus,
  ]);

  async function doPropagate() {
    try {
      if (!signedCid || !provider) return;
      setPropagationStatus("signing");
      setPropagationError(null);
      const signer = await provider.getSigner();
      await propagateRelease(propagationUrl, signedCid, signer, account!);
      setPropagationStatus("dispatched");
    } catch (e) {
      console.warn("Propagation failed", e);
      setPropagationStatus("error");
      setPropagationError(
        e instanceof Error ? e.message : "Propagation failed",
      );
    }
  }

  async function doSignRelease() {
    try {
      setSignReq({ loading: true });
      if (!provider || !account) throw Error("Must connect a wallet first");
      // Re-check right before signing, the account may have just changed
      if (await isContractAccount(account, provider)) {
        throw Error(
          `The connected account ${account} is a contract wallet and cannot sign releases. Connect an EOA.`,
        );
      }

      const ipfsApiUrlList = parseIpfsUrls(ipfsApiUrls);
      // newReleaseHash is not prefixed by '/ipfs/'
      const newReleaseHash = await signRelease(
        releaseHash,
        ipfsApiUrlList,
        provider,
      );
      // Fetch the signed release (signature.json through the gateway), recover
      // the signer as the dappmanager does and check it is the connected account
      const info = await getReleaseSignatureInfo(
        newReleaseHash,
        ipfsApiUrlList,
        ipfsGatewayUrl,
      );
      if (!info.signed) {
        throw Error(`Signed release ${newReleaseHash} has no signature.json`);
      }
      if (info.signer.toLowerCase() !== account.toLowerCase()) {
        throw Error(
          `The signature of ${newReleaseHash} recovers to ${info.signer}, not to the connected account ${account}. Do not publish this release.`,
        );
      }

      const hash = `/ipfs/${newReleaseHash}`;
      setSignedRelease({
        sourceHash: releaseHash,
        hash,
        signer: info.signer,
        alreadySigned: false,
      });
      // So the link can be handed to someone else who only publishes
      replaceUrlQuery({ r: dnpName, v: version, h: hash, d: developerAddress });
      setSignReq({ result: newReleaseHash });
    } catch (e) {
      console.error(e);
      setSignReq({ error: e as Error });
    }
  }

  const trustedKey = currentSigned
    ? findTrustedReleaseKey(dnpName, currentSigned.signer)
    : undefined;

  const details: ReleaseDetails[] = [
    {
      name: "Package Name",
      value: dnpName,
    },
    { name: "Developer address", value: developerAddress },
    {
      name: "Release version",
      value: version,
    },
    {
      name: "Release hash",
      value: releaseHash,
    },
    {
      name: "Signed Release hash",
      value: currentSigned?.hash ?? "",
    },
    {
      name: "Signed by",
      value: currentSigned?.signer ?? "",
      validations: currentSigned
        ? [
            trustedKey
              ? {
                  isValid: true,
                  message: `Trusted by default by DAppNodes as "${trustedKey.name}"`,
                }
              : null,
          ]
        : [],
    },
  ];

  const notAllowedMessage = (
    <div className="font-poppins text-error-red">
      The address <span className="font-medium">{account + " "}</span>
      is not allowed to publish in this repo. Change to an allowed account to
      continue
    </div>
  );

  return (
    <BaseCard hasBack={() => setStepper((prevState) => prevState - 1)}>
      <Title title={"4. Sign"} />
      <p>Double-check the release details to sign!</p>

      <ReleaseDetailsList details={details} />

      {currentSigned ? (
        <>
          {isNotAllowed && notAllowedMessage}
          <p className="text-center text-success-green">
            {currentSigned.alreadySigned
              ? "This release is already signed. Signing is skipped."
              : "The release is signed and ready to be published"}
          </p>

          {!trustedKey && (
            <p className="text-sm text-yellow-600">
              The signer{" "}
              <span className="font-medium">{currentSigned.signer}</span> is not
              one of the DAppNode dappmanager's default trusted keys for{" "}
              {getDnpNameSuffix(dnpName)} packages. DAppNodes will show this
              release as signed by an unknown key unless the user trusts this
              key.
            </p>
          )}

          {!eoaOnlyRepo && (
            <div className="flex flex-col gap-2 rounded-xl border border-text-purple/20 p-3">
              <p className="text-sm font-medium text-text-purple">
                Publish from another account
              </p>
              <p className="text-xs text-gray-500">
                The signed release hash is in this page's link. You can switch
                wallets before publishing, or hand this link to whoever
                publishes.
              </p>
              <div className="flex flex-row items-center gap-2">
                <p className="mb-0 truncate text-xs">{window.location.href}</p>
                <CopyButton text={window.location.href}>Copy link</CopyButton>
              </div>
            </div>
          )}

          {isPropagationWhitelisted &&
            !propagationApiKey &&
            isContract === false &&
            propagationStatus === "idle" && (
              <div className="rounded-xl border border-text-purple/20 p-3">
                <p className="text-sm font-medium text-text-purple">
                  Propagate to DAppNode network
                </p>
                <p className="mb-2 text-xs text-gray-500">
                  Pin and advertise this release across DAppNode infrastructure.
                  This requires one additional signature.
                </p>
                <Button onClick={doPropagate}>Propagate</Button>
              </div>
            )}
          {propagationStatus === "signing" && (
            <LoadingView steps={["Propagating release"]} />
          )}
          {propagationStatus === "dispatched" && (
            <p className="text-center text-sm text-success-green">
              Propagation dispatched successfully
            </p>
          )}
          {propagationStatus === "error" && (
            <p className="text-center text-sm text-orange-500">
              Propagation failed: {propagationError}. You can still publish.
            </p>
          )}
        </>
      ) : (
        <>
          {isContract ? (
            <div className="font-poppins text-error-red">
              The connected address{" "}
              <span className="font-medium">{account + " "}</span>
              is a contract wallet. A Safe or other contract wallet cannot sign
              releases: DAppNodes verify release signatures with ecrecover,
              which only accepts signatures from an externally owned account
              (EOA). Connect an EOA to sign. Once the release is signed, you can
              switch back to the Safe to publish it.
            </div>
          ) : contractCheckError ? (
            <div className="text-sm text-error-red">
              Could not check if the connected account is a contract wallet
              <div className="mt-3 overflow-scroll text-xs">
                <ErrorView error={contractCheckError} />
              </div>
            </div>
          ) : isNotAllowed ? (
            notAllowedMessage
          ) : signatureCheck.loading ? (
            <LoadingView
              steps={["Checking if the release is already signed"]}
            />
          ) : isCheckingPermission ? (
            <LoadingView steps={["Checking publish permission"]} />
          ) : (
            <p className="text-center text-success-green">
              The release is ready to be signed
            </p>
          )}
          {signatureCheck.error && (
            <div className="text-sm text-yellow-600">
              Could not check if the release is already signed
              <div className="mt-3 overflow-scroll text-xs">
                <ErrorView error={signatureCheck.error} />
              </div>
            </div>
          )}
          {signReq.loading && <LoadingView steps={["Signing release"]} />}
          {signReq.error && (
            <div className="text-sm text-error-red">
              Error while trying to sign the release. For more information check
              the console
              {
                <div className="mt-3 overflow-scroll text-xs">
                  <ErrorView error={signReq.error} />
                </div>
              }
            </div>
          )}
        </>
      )}

      {currentSigned ? (
        <Button
          onClick={() => setStepper((prevState) => prevState + 1)}
          disabled={isNotAllowed}
        >
          {currentSigned.alreadySigned ? "Continue to publish" : "Next"}
        </Button>
      ) : (
        <Button
          onClick={doSignRelease}
          disabled={
            signReq.loading ||
            signatureCheck.loading ||
            isContract !== false ||
            isCheckingPermission ||
            isNotAllowed
          }
        >
          Sign release
        </Button>
      )}
    </BaseCard>
  );
}
