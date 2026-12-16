import { ethers } from "ethers";
import {
  SAFE_APP_URL,
  SAFE_MAINNET_PREFIX,
  SAFE_TX_BUILDER_APP_URL,
} from "params";
import { PublishTx } from "types";

/**
 * Batch file format of the Safe{Wallet} Transaction Builder app
 * (apps/tx-builder/src/typings/models.ts in github.com/safe-global/safe-react-apps)
 */
export interface SafeTxBuilderBatchFile {
  version: string;
  chainId: string;
  createdAt: number;
  meta: {
    name: string;
    description?: string;
    txBuilderVersion?: string;
    createdFromSafeAddress?: string;
    createdFromOwnerAddress?: string;
    checksum?: string;
  };
  transactions: {
    to: string;
    value: string;
    data?: string;
    contractMethod: null;
    contractInputsValues: null;
  }[];
}

/**
 * Builds a Transaction Builder batch file with a single raw transaction. It can
 * be imported in Safe{Wallet} > Apps > Transaction Builder to propose it.
 */
export function buildSafeTxBuilderBatch(
  tx: PublishTx,
  {
    name,
    description,
    createdAt = Date.now(),
  }: { name: string; description: string; createdAt?: number },
): SafeTxBuilderBatchFile {
  const batch: SafeTxBuilderBatchFile = {
    version: "1.0",
    chainId: "1", // Mainnet only
    createdAt,
    meta: {
      name,
      description,
      txBuilderVersion: "1.18.3",
      createdFromSafeAddress: "",
      createdFromOwnerAddress: "",
    },
    transactions: [
      {
        to: tx.to,
        value: tx.value,
        data: tx.data,
        contractMethod: null,
        contractInputsValues: null,
      },
    ],
  };
  return {
    ...batch,
    meta: { ...batch.meta, checksum: calculateSafeTxBuilderChecksum(batch) },
  };
}

/**
 * Checksum the Transaction Builder expects in meta.checksum. On import it
 * deletes meta.checksum from the parsed file and recomputes it
 * (validateChecksum), and shows a "file was modified" warning on mismatch.
 */
export function calculateSafeTxBuilderChecksum(
  batch: SafeTxBuilderBatchFile,
): string {
  // Compute over the JSON form that the Transaction Builder will parse
  const parsed: SafeTxBuilderBatchFile = JSON.parse(JSON.stringify(batch));
  delete parsed.meta.checksum;
  return calculateChecksum(parsed);
}

/**
 * Port of calculateChecksum in apps/tx-builder/src/lib/checksum.ts of
 * github.com/safe-global/safe-react-apps (at be715a5)
 */
export function calculateChecksum(batch: SafeTxBuilderBatchFile): string {
  const serialized = serializeJSONObject({
    ...batch,
    meta: { ...batch.meta, name: null },
  });
  // web3.utils.sha3 of a string is keccak256 of its UTF-8 bytes
  return ethers.id(serialized);
}

// JSON spec does not allow undefined so stringify removes the prop
const stringifyReplacer = (_: string, value: unknown) =>
  value === undefined ? null : value;

function serializeJSONObject(json: unknown): string {
  if (Array.isArray(json)) {
    return `[${json.map((el) => serializeJSONObject(el)).join(",")}]`;
  }

  if (typeof json === "object" && json !== null) {
    let acc = "";
    const keys = Object.keys(json).sort();
    acc += `{${JSON.stringify(keys, stringifyReplacer)}`;

    for (let i = 0; i < keys.length; i++) {
      acc += `${serializeJSONObject((json as Record<string, unknown>)[keys[i]])},`;
    }

    return `${acc}}`;
  }

  return `${JSON.stringify(json, stringifyReplacer)}`;
}

/** Link to the transaction queue of a mainnet Safe in Safe{Wallet} */
export function getSafeQueueUrl(safeAddress: string): string {
  return `${SAFE_APP_URL}/transactions/queue?safe=${SAFE_MAINNET_PREFIX}:${safeAddress}`;
}

/**
 * Link that opens the Transaction Builder app of a mainnet Safe in
 * Safe{Wallet}, where the downloaded batch file can be dropped
 */
export function getSafeTxBuilderUrl(safeAddress: string): string {
  const appUrl = encodeURIComponent(SAFE_TX_BUILDER_APP_URL);
  return `${SAFE_APP_URL}/apps/open?safe=${SAFE_MAINNET_PREFIX}:${safeAddress}&appUrl=${appUrl}`;
}

/** Triggers a browser download of a JSON file */
export function downloadJsonFile(fileName: string, content: unknown): void {
  const blob = new Blob([JSON.stringify(content, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
