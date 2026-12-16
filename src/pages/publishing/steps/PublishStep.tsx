import React from "react";
import {
  PublishTxResult,
  ReleaseDetails,
  RequestStatus,
  SignedRelease,
} from "types";
import BaseCard from "components/BaseCard";
import Title from "components/Title";
import { ErrorView } from "components/ErrorView";
import { LoadingView } from "components/LoadingView";
import Button from "components/Button";
import CopyButton from "components/CopyButton";
import ReleaseDetailsList from "components/ReleaseDetailsList";
import ProposeToSafe from "pages/publishing/steps/ProposeToSafe";
import { executePublishTx } from "utils/executePublishTx";
import {
  isSafePublisher,
  PublishingChecks,
} from "pages/publishing/publishingChecks";
import {
  buildSafeTxBuilderBatch,
  downloadJsonFile,
  getSafeTxBuilderUrl,
} from "utils/safeTxBuilder";
import { useWallet } from "wallet/useWallet";

interface PublishStepProps {
  setStepper: React.Dispatch<React.SetStateAction<number>>;
  dnpName: string;
  version: string;
  developerAddress: string;
  signedRelease: SignedRelease | undefined;
  /** Run in the background by the page */
  checks: PublishingChecks;
  publishReqStatus: RequestStatus<PublishTxResult>;
  setPublishReqStatus: React.Dispatch<
    React.SetStateAction<RequestStatus<PublishTxResult>>
  >;
}

export default function PublishStep({
  setStepper,
  dnpName,
  version,
  developerAddress,
  signedRelease,
  checks,
  publishReqStatus,
  setPublishReqStatus,
}: PublishStepProps) {
  const { address: account, provider } = useWallet();

  // Publish transaction and the publish permission of the connected account,
  // checked again when it changes
  const { tx, safeDetection } = checks;
  const {
    isAllowed: isAllowedAddress,
    isContract,
    permissionError: accountPermissionError,
    contractError,
  } = checks.account;
  const permissionError = accountPermissionError ?? contractError;

  const manifestHash = signedRelease?.hash ?? "";

  const holders =
    safeDetection.status === "done" ? safeDetection.holders : null;
  // A Safe is involved if the connected account is a contract, or if a
  // contract holds publish permission on the repo
  const isSafeInvolved = isContract === true || isSafePublisher(safeDetection);

  async function publish() {
    try {
      if (!tx.result) throw Error("The publish transaction is not ready");
      if (!provider) throw Error("Must connect a wallet first");
      if (isContract === null) throw Error("Connected account not checked yet");

      setPublishReqStatus({ loading: true });

      const result = await executePublishTx(tx.result, provider, {
        isContractWallet: isContract,
      });
      setPublishReqStatus({ result });
      setStepper((prevState) => prevState + 1);
    } catch (e) {
      console.error(e);
      setPublishReqStatus({ error: e as Error });
    }
  }

  function downloadSafeTxBuilderJson() {
    if (!tx.result) return;
    const batch = buildSafeTxBuilderBatch(tx.result, {
      name: `Publish ${dnpName} ${version}`,
      description: `Publish ${dnpName} version ${version} with release hash ${manifestHash}`,
    });
    downloadJsonFile(`${dnpName}_${version}_safe-tx-builder.json`, batch);
  }

  const details: ReleaseDetails[] = [
    { name: "Package Name", value: dnpName },
    { name: "Developer address", value: developerAddress },
    { name: "Release version", value: version },
    { name: "Signed Release hash", value: manifestHash },
    { name: "Signed by", value: signedRelease?.signer ?? "" },
    {
      name: "Publishing from",
      value: account ?? "",
      validations: [
        isContract
          ? { isValid: true, message: "Contract wallet (i.e. a Safe)" }
          : null,
      ],
    },
  ];

  if (!signedRelease) {
    return (
      <BaseCard hasBack={() => setStepper((prevState) => prevState - 1)}>
        <Title title={"5. Publish"} />
        <p className="text-error-red">
          There is no signed release to publish. Go back and sign it first.
        </p>
      </BaseCard>
    );
  }

  return (
    <BaseCard
      hasBack={() => {
        setStepper((prevState) => prevState - 1);
        setPublishReqStatus({});
      }}
    >
      <Title title={"5. Publish"} />
      <p>Double-check the release details to publish!</p>

      <ReleaseDetailsList details={details} />

      {permissionError ? (
        <div className="text-sm text-error-red">
          Error while checking the publish permission of the connected account
          <div className="mt-3 overflow-scroll text-xs">
            <ErrorView error={permissionError} />
          </div>
        </div>
      ) : isAllowedAddress === null ? (
        <LoadingView steps={["Checking publish permission"]} />
      ) : !isAllowedAddress ? (
        <div className="font-poppins text-error-red">
          The address <span className="font-medium">{account + " "}</span>
          is not allowed to publish in this repo. Switch to an allowed account
          to publish, or copy the transaction below and send it from an allowed
          account.
          {holders && holders.length > 0 && (
            <div className="mt-2 text-sm">
              Accounts allowed to publish:
              <ul className="mb-0 list-disc pl-5">
                {holders.map((holder) => (
                  <li key={holder.address} className="break-all">
                    {holder.address}
                    {holder.isContract && (
                      <>
                        {" (contract wallet, i.e. a Safe) "}
                        <a
                          href={getSafeTxBuilderUrl(holder.address)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="whitespace-nowrap text-text-purple underline"
                        >
                          Open in Safe
                        </a>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <p className="text-center text-success-green">
          The release is ready to be published
        </p>
      )}

      {isAllowedAddress && isContract && (
        <p className="text-sm text-gray-500">
          The connected account is a contract wallet. Publishing creates a Safe
          transaction that the Safe owners must confirm before it is executed.
        </p>
      )}

      {/* Collapsed by default: a manual fallback most users do not need */}
      <details className="group flex flex-col gap-2 rounded-xl border border-text-purple/20 p-3 [&>*:not(summary)]:mt-2">
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium text-text-purple [&::-webkit-details-marker]:hidden">
          Copy transaction
          <span className="text-xs transition-transform group-open:rotate-180">
            ▼
          </span>
        </summary>
        <p className="mb-0 text-xs text-gray-500">
          Send this transaction (value 0 ETH, Ethereum mainnet) from any account
          with publish permission on the repo.
        </p>
        {tx.loading && <LoadingView steps={["Building transaction"]} />}
        {tx.error && (
          <div className="text-sm text-error-red">
            Error while building the publish transaction
            <div className="mt-3 overflow-scroll text-xs">
              <ErrorView error={tx.error} />
            </div>
          </div>
        )}
        {tx.result && (
          <>
            <div className="flex flex-row items-start gap-2 text-xs">
              <div className="w-1/6 text-text-purple">To:</div>
              <p className="mb-0 w-4/6 break-all font-mono">{tx.result.to}</p>
              <CopyButton text={tx.result.to} />
            </div>
            <div className="flex flex-row items-start gap-2 text-xs">
              <div className="w-1/6 text-text-purple">Data:</div>
              <p className="mb-0 max-h-24 w-4/6 overflow-y-auto break-all font-mono">
                {tx.result.data}
              </p>
              <CopyButton text={tx.result.data} />
            </div>
            <div className="flex flex-row flex-wrap gap-2">
              <CopyButton text={JSON.stringify(tx.result, null, 2)}>
                Copy transaction
              </CopyButton>
              {isSafeInvolved && (
                <button
                  className="rounded-lg bg-default-purple px-3 py-1 text-xs text-text-purple hover:bg-focused-purple hover:text-white"
                  onClick={downloadSafeTxBuilderJson}
                >
                  Download Safe Transaction Builder JSON
                </button>
              )}
            </div>
            {isSafeInvolved && (
              <p className="mb-0 text-xs text-gray-500">
                To propose it from a Safe without switching wallets here,
                download this file, use &quot;Open in Safe&quot; next to the
                Safe above (it opens the Safe&apos;s Transaction Builder in Safe
                {"{Wallet}"}), connect there with an owner account and drop the
                file in it.
              </p>
            )}
          </>
        )}
      </details>

      {tx.result && isContract === false && (
        <ProposeToSafe
          tx={tx.result}
          dnpName={dnpName}
          safeCandidates={[
            ...(holders ?? [])
              .filter((holder) => holder.isContract)
              .map((holder) => holder.address),
            ...(safeDetection.status === "done" && safeDetection.devIsContract
              ? [developerAddress]
              : []),
          ]}
          onProposed={(result) => {
            setPublishReqStatus({ result });
            setStepper((prevState) => prevState + 1);
          }}
        />
      )}

      {publishReqStatus.error && (
        <div className="text-sm text-error-red">
          Error while trying to publish the release. For more information check
          the console
          {
            <div className="mt-3 overflow-scroll text-xs">
              <ErrorView error={publishReqStatus.error} />
            </div>
          }
        </div>
      )}
      {publishReqStatus.loading && (
        <LoadingView steps={["Publishing release transaction"]} />
      )}

      <Button
        onClick={publish}
        disabled={
          publishReqStatus.loading ||
          !isAllowedAddress ||
          isContract === null ||
          !tx.result
        }
      >
        Publish
      </Button>
    </BaseCard>
  );
}
