import React, { useEffect, useState } from "react";
import { PublishTx, PublishTxResult, RequestStatus } from "types";
import { ErrorView } from "components/ErrorView";
import { LoadingView } from "components/LoadingView";
import { readSafeApiKey, SAFE_API_KEY_CHANGE_EVENT } from "settings";
import {
  checkSafeProposal,
  proposeToSafe,
  SafeProposalCheck,
} from "utils/proposeToSafe";
import {
  getSafeAddressUrlParam,
  SAFE_URL_PARAM,
  setUrlQueryParam,
} from "utils/urlQuery";
import { useWallet } from "wallet/useWallet";

interface ProposeToSafeProps {
  tx: PublishTx;
  dnpName: string;
  /**
   * Contract accounts (i.e. Safes) that hold publish permission on the repo,
   * or the developer Safe of a new repo. The first one prefills the Safe
   * address, unless the URL has one (param s).
   */
  safeCandidates: string[];
  onProposed: (result: PublishTxResult) => void;
}

/**
 * Proposes the publish transaction to a Safe from the connected EOA, without
 * switching wallets: the EOA signs the Safe transaction and it is sent to the
 * Safe Transaction Service, where the Safe owners confirm and execute it.
 *
 * Shown only when a Safe is involved: a Safe holds publish permission, or the
 * URL names one.
 */
export default function ProposeToSafe({
  tx,
  dnpName,
  safeCandidates,
  onProposed,
}: ProposeToSafeProps) {
  const { address: account, provider, isMainnet } = useWallet();
  const apiKey = useSafeApiKey();

  const [urlSafeAddress] = useState(getSafeAddressUrlParam);
  const defaultSafeAddress = urlSafeAddress || safeCandidates[0] || "";
  const [safeAddress, setSafeAddress] = useState(defaultSafeAddress);
  const [edited, setEdited] = useState(false);
  const [check, setCheck] = useState<RequestStatus<SafeProposalCheck>>({});
  const [proposeReq, setProposeReq] = useState<RequestStatus<PublishTxResult>>(
    {},
  );

  // The candidates arrive after the permission holders are listed
  useEffect(() => {
    if (!edited) setSafeAddress(defaultSafeAddress);
  }, [defaultSafeAddress, edited]);

  // Check the Safe and the connected account, again when either changes
  useEffect(() => {
    if (!account || !provider || !safeAddress) {
      setCheck({});
      return;
    }
    let cancelled = false;
    setCheck({ loading: true });
    checkSafeProposal({
      dnpName,
      safeAddress: safeAddress.trim(),
      proposer: account,
      provider,
      apiKey,
    })
      .then((result) => {
        if (cancelled) return;
        setCheck({ result });
        // So the link can be handed to another owner or delegate
        if (result.status === "ok")
          setUrlQueryParam(SAFE_URL_PARAM, result.safeAddress);
      })
      .catch((e) => {
        console.error("Error checking the Safe", e);
        if (!cancelled) setCheck({ error: e });
      });
    return () => {
      cancelled = true;
    };
  }, [account, provider, dnpName, safeAddress, apiKey]);

  if (!defaultSafeAddress && !edited) return null;

  const checkResult = check.result;
  const canPropose =
    checkResult?.status === "ok" &&
    Boolean(apiKey) &&
    isMainnet &&
    !proposeReq.loading;

  async function propose() {
    try {
      if (checkResult?.status !== "ok") throw Error("The Safe is not checked");
      if (!account || !provider) throw Error("Must connect a wallet first");
      setProposeReq({ loading: true });
      const result = await proposeToSafe({
        safeAddress: checkResult.safeAddress,
        tx,
        proposer: account,
        provider,
        apiKey,
      });
      setProposeReq({ result });
      onProposed(result);
    } catch (e) {
      console.error(e);
      setProposeReq({ error: e as Error });
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-text-purple/20 p-3">
      <p className="mb-0 text-sm font-medium text-text-purple">
        Propose to Safe
      </p>
      <p className="mb-0 text-xs text-gray-500">
        Stay connected with this account and add the publish transaction to the
        queue of a Safe with publish permission. You sign the Safe transaction,
        then the Safe owners confirm and execute it in Safe{"{Wallet}"}. Owners
        and delegates (proposers) of the Safe can propose. Ethereum mainnet
        only.
      </p>
      <label className="flex flex-col gap-1 text-xs text-text-purple">
        Safe address
        <input
          type="text"
          className="w-full rounded-xl bg-background-color p-2 font-mono text-sm text-black focus:outline-focused-purple"
          placeholder="0x..."
          value={safeAddress}
          onChange={(e) => {
            setEdited(true);
            setSafeAddress(e.target.value);
            setProposeReq({});
          }}
        />
      </label>

      {check.loading && <LoadingView steps={["Checking the Safe"]} />}
      {check.error && (
        <div className="text-sm text-error-red">
          Error while checking the Safe
          <div className="mt-3 overflow-scroll text-xs">
            <ErrorView error={check.error} />
          </div>
        </div>
      )}
      {checkResult && (
        <SafeCheckMessage check={checkResult} account={account ?? ""} />
      )}

      {checkResult?.status === "ok" && !apiKey && (
        <p className="mb-0 text-sm text-error-red">
          Proposing uses the Safe Transaction Service, which needs an API key.
          Get one in the{" "}
          <a
            href="https://developer.safe.global"
            target="_blank"
            rel="noopener noreferrer"
            className="text-text-purple underline"
          >
            Safe developer dashboard
          </a>{" "}
          and set it as Safe API Key in the API Key menu at the top.
        </p>
      )}
      {!isMainnet && (
        <p className="mb-0 text-sm text-error-red">
          Switch the wallet to Ethereum mainnet to propose to a Safe.
        </p>
      )}

      {proposeReq.loading && (
        <LoadingView
          steps={[
            "Sign the Safe transaction in your wallet",
            "Proposing to the Safe Transaction Service",
          ]}
        />
      )}
      {proposeReq.error && (
        <div className="text-sm text-error-red">
          Error while proposing to the Safe. For more information check the
          console
          <div className="mt-3 overflow-scroll text-xs">
            <ErrorView error={proposeReq.error} />
          </div>
        </div>
      )}

      <div>
        <button
          className="rounded-lg bg-default-purple px-3 py-1 text-xs text-text-purple hover:bg-focused-purple hover:text-white disabled:bg-background-color disabled:text-gray-400"
          onClick={propose}
          disabled={!canPropose}
        >
          Propose to Safe
        </button>
      </div>
    </div>
  );
}

function SafeCheckMessage({
  check,
  account,
}: {
  check: SafeProposalCheck;
  account: string;
}) {
  switch (check.status) {
    case "ok":
      return (
        <p className="mb-0 text-sm text-success-green">
          The Safe can publish in this repo and the connected account is{" "}
          {check.role === "owner"
            ? "an owner"
            : "a delegate (proposer) of an owner"}{" "}
          of the Safe. Once proposed, {check.threshold} of {check.owners.length}{" "}
          owners must confirm.
        </p>
      );
    case "invalid-address":
      return (
        <p className="mb-0 text-sm text-error-red">
          Enter a valid Safe address.
        </p>
      );
    case "not-a-safe":
      return (
        <p className="mb-0 break-all text-sm text-error-red">
          {check.safeAddress} is not a Safe on Ethereum mainnet.
        </p>
      );
    case "no-permission":
      return (
        <p className="mb-0 break-all text-sm text-error-red">
          The Safe {check.safeAddress} is not allowed to publish in this repo.
          Propose to a Safe that has publish permission.
        </p>
      );
    case "missing-api-key":
      return (
        <p className="mb-0 break-all text-sm text-error-red">
          The connected account {account} is not an owner of the Safe. To check
          whether it is a delegate (proposer), set a Safe API Key in the API Key
          menu at the top.
        </p>
      );
    case "not-owner-nor-delegate":
      return (
        <p className="mb-0 break-all text-sm text-error-red">
          The connected account {account} is neither an owner nor a delegate
          (proposer) of the Safe {check.safeAddress}, so it cannot propose to
          it. Connect an owner account, or ask an owner to add this account as a
          proposer of the Safe in Safe{"{Wallet}"}.
        </p>
      );
  }
}

/** Safe API key from the settings, updated when it is saved in the header */
function useSafeApiKey(): string {
  const [apiKey, setApiKey] = useState(readSafeApiKey);
  useEffect(() => {
    const update = () => setApiKey(readSafeApiKey());
    window.addEventListener(SAFE_API_KEY_CHANGE_EVENT, update);
    return () => window.removeEventListener(SAFE_API_KEY_CHANGE_EVENT, update);
  }, []);
  return apiKey;
}
