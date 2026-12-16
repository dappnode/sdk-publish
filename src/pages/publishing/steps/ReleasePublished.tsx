import React from "react";
import { PublishTxResult, RepoAddresses, RequestStatus } from "types";
import BaseCard from "components/BaseCard";
import Button from "components/Button";
import Title from "components/Title";
import Link from "components/Link";
import { getSafeQueueUrl } from "utils/safeTxBuilder";

interface ReleasePublishedProps {
  setStepper: React.Dispatch<React.SetStateAction<number>>;
  publishReqStatus: RequestStatus<PublishTxResult>;
  repoAddresses: RepoAddresses | undefined;
}

export default function ReleasePublished({
  setStepper,
  publishReqStatus,
  repoAddresses,
}: ReleasePublishedProps) {
  const result = publishReqStatus.result;

  return (
    <BaseCard>
      <Title title={"Release queued"} />
      {result?.isSafeTxHash ? (
        <>
          <p className="font-medium">
            Queued in Safe, waiting for confirmations
          </p>
          <p>
            The release is published once the Safe owners confirm and execute
            the transaction.
          </p>
          <p>
            Safe transaction hash:{" "}
            <span className="break-all font-medium">{result.hash}</span>
          </p>
          <p>
            <Link href={getSafeQueueUrl(result.from)} className="font-medium">
              Open the Safe transaction queue
            </Link>
          </p>
        </>
      ) : (
        <>
          <p>
            Your transaction has been queued successfully. It will be included
            in a block as soon as the gas fee you set becomes competitive, so it
            may take a while.
          </p>
          {result && (
            <p>
              Transaction hash:{" "}
              <Link
                href={`https://etherscan.io/tx/${result.hash}`}
                className="break-all font-medium"
              >
                {result.hash}
              </Link>
            </p>
          )}
        </>
      )}

      {repoAddresses?.registryAddress && (
        <p>
          You can also browse the published hash in the{" "}
          <Link
            href={`https://dappnode.github.io/explorer/#/repo/${repoAddresses.repoAddress?.toLowerCase()}`}
          >
            DAppNode Explorer
          </Link>
          .
        </p>
      )}

      <Button onClick={() => setStepper(0)}>Back to start</Button>
    </BaseCard>
  );
}
