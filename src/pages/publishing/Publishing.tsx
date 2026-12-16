import { DEFAULT_IPFS_API, DEFAULT_IPFS_GATEWAY } from "params";
import React, { useEffect, useState } from "react";
import { readIpfsApiUrls, readIpfsGatewayUrl } from "settings";
import {
  PublishTxResult,
  RepoAddresses,
  RequestStatus,
  SignedRelease,
} from "types";
import { parseUrlQuery } from "utils/urlQuery";
import ConnectWalletStep from "components/ConnectWalletStep";
import IntroductionStep from "pages/publishing/steps/IntroductionStep";
import IpfsSettingsStep from "pages/publishing/steps/IpfsSettingsStep";
import ReleaseFormStep from "pages/publishing/steps/ReleaseFormStep";
import ReleasePublished from "pages/publishing/steps/ReleasePublished";
import SignStep from "pages/publishing/steps/SignStep";
import PublishStep from "pages/publishing/steps/PublishStep";
import {
  useDebouncedValue,
  usePublishingChecks,
} from "pages/publishing/publishingChecks";
import { useWallet } from "wallet/useWallet";

const CHECKS_DEBOUNCE_MS = 600;

export function Publishing() {
  const { isConnected, address: account, provider } = useWallet();

  const [stepper, setStepper] = useState(0);

  //Release states
  const [dnpName, setDnpName] = useState("");
  const [version, setVersion] = useState("");
  const [developerAddress, setDeveloperAddress] = useState("");
  const [releaseHash, setReleaseHash] = useState("");

  const [repoAddresses, setRepoAddresses] = useState<RepoAddresses>();

  // Kept here, not in the steps, so that it survives switching wallets
  // between the sign and the publish steps
  const [signedRelease, setSignedRelease] = useState<SignedRelease>();

  const [publishReqStatus, setPublishReqStatus] = useState<
    RequestStatus<PublishTxResult>
  >({});

  const [ipfsApiUrls, setIpfsApiUrls] = useState(
    readIpfsApiUrls() === "" ? DEFAULT_IPFS_API : readIpfsApiUrls(),
  );
  const [ipfsGatewayUrl, setIpfsGatewayUrl] = useState(
    readIpfsGatewayUrl() === "" ? DEFAULT_IPFS_GATEWAY : readIpfsGatewayUrl(),
  );

  // The checks of the sign and publish steps run in the background from the
  // first steps on, so those steps open with the results. While the form is
  // being typed in, they wait until a value stops changing
  const isTyping = stepper < 3;
  const debouncedDnpName = useDebouncedValue(dnpName, CHECKS_DEBOUNCE_MS);
  const debouncedDeveloperAddress = useDebouncedValue(
    developerAddress,
    CHECKS_DEBOUNCE_MS,
  );
  const debouncedReleaseHash = useDebouncedValue(
    releaseHash,
    CHECKS_DEBOUNCE_MS,
  );
  const debouncedIpfsApiUrls = useDebouncedValue(
    ipfsApiUrls,
    CHECKS_DEBOUNCE_MS,
  );
  const debouncedIpfsGatewayUrl = useDebouncedValue(
    ipfsGatewayUrl,
    CHECKS_DEBOUNCE_MS,
  );
  const checks = usePublishingChecks({
    dnpName: isTyping ? debouncedDnpName : dnpName,
    version,
    developerAddress: isTyping ? debouncedDeveloperAddress : developerAddress,
    releaseHash: isTyping ? debouncedReleaseHash : releaseHash,
    signedHash: signedRelease?.hash ?? "",
    ipfsApiUrls: isTyping ? debouncedIpfsApiUrls : ipfsApiUrls,
    ipfsGatewayUrl: isTyping ? debouncedIpfsGatewayUrl : ipfsGatewayUrl,
    account,
    provider,
  });

  // Set state based on URL parameters
  useEffect(() => {
    const urlParams = parseUrlQuery(window.location.search);
    console.log("URL params", urlParams);

    if (urlParams.r) setDnpName(urlParams.r);
    if (urlParams.v) setVersion(urlParams.v);
    if (urlParams.d) setDeveloperAddress(urlParams.d);
    if (urlParams.h) setReleaseHash(urlParams.h);

    // Check if any URL parameter exists, then set the stepper
    if (urlParams.r || urlParams.v || urlParams.d || urlParams.h) {
      setStepper(1);
    }
  }, []);

  function Steps() {
    switch (stepper) {
      // STEPS:
      // 0. Introduction
      // 1. Edit IPFS settings
      // 2. ReleaseDetails check
      // 3. sign
      // 4. publish
      // 5. release published
      case 0:
        return <IntroductionStep setStepper={setStepper} />;
      case 1:
        return (
          <IpfsSettingsStep
            setStepper={setStepper}
            ipfsApiUrls={ipfsApiUrls}
            setIpfsApiUrls={setIpfsApiUrls}
            ipfsGatewayUrl={ipfsGatewayUrl}
            setIpfsGatewayUrl={setIpfsGatewayUrl}
          />
        );
      case 2:
        return (
          <ReleaseFormStep
            setStepper={setStepper}
            dnpName={dnpName}
            setDnpName={setDnpName}
            developerAddress={developerAddress}
            setDeveloperAddress={setDeveloperAddress}
            version={version}
            setVersion={setVersion}
            releaseHash={releaseHash}
            setReleaseHash={setReleaseHash}
            ipfsGatewayUrl={ipfsGatewayUrl}
            repoAddresses={repoAddresses}
            setRepoAddresses={setRepoAddresses}
          />
        );
      case 3:
        return (
          <SignStep
            setStepper={setStepper}
            dnpName={dnpName}
            version={version}
            releaseHash={releaseHash}
            developerAddress={developerAddress}
            signedRelease={signedRelease}
            setSignedRelease={setSignedRelease}
            checks={checks}
            ipfsApiUrls={ipfsApiUrls}
            ipfsGatewayUrl={ipfsGatewayUrl}
          />
        );
      case 4:
        return (
          <PublishStep
            setStepper={setStepper}
            dnpName={dnpName}
            version={version}
            developerAddress={developerAddress}
            signedRelease={signedRelease}
            checks={checks}
            publishReqStatus={publishReqStatus}
            setPublishReqStatus={setPublishReqStatus}
          />
        );
      case 5:
        return (
          <ReleasePublished
            setStepper={setStepper}
            publishReqStatus={publishReqStatus}
            repoAddresses={repoAddresses}
          />
        );
    }
  }

  return (
    <div className="flex h-full flex-col items-center pb-5">
      {isConnected ? (
        Steps()
      ) : (
        <ConnectWalletStep
          message={
            signedRelease
              ? "The release details and the signed release hash are kept. Connect the account that will publish the release."
              : undefined
          }
        />
      )}
    </div>
  );
}
