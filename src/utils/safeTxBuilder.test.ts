import {
  buildSafeTxBuilderBatch,
  calculateChecksum,
  calculateSafeTxBuilderChecksum,
  getSafeQueueUrl,
  SafeTxBuilderBatchFile,
} from "./safeTxBuilder";

describe("calculateChecksum", () => {
  it("matches the Transaction Builder's own test vector", () => {
    // From apps/tx-builder/src/lib/checksum.test.js of
    // safe-global/safe-react-apps
    const batch = {
      version: "1.0",
      chainId: "4",
      createdAt: 1646321521061,
      meta: {
        name: "test batch file",
        txBuilderVersion: "1.4.0",
        checksum: "",
        createdFromSafeAddress: "0xDF8a1Ce35c9a6ACE153B4e0767942f1E2291a1Aa",
        createdFromOwnerAddress: "0x49d4450977E2c95362C13D3a31a09311E0Ea26A6",
      },
      transactions: [
        {
          to: "0x49d4450977E2c95362C13D3a31a09311E0Ea26A6",
          value: "0",
          contractMethod: {
            inputs: [
              {
                internalType: "address",
                name: "paramAddress",
                type: "address",
              },
            ],
            name: "testAddress",
            payable: false,
          },
          contractInputsValues: {
            paramAddress: "0x49d4450977E2c95362C13D3a31a09311E0Ea26A6",
          },
        },
        {
          to: "0x49d4450977E2c95362C13D3a31a09311E0Ea26A6",
          value: "0",
          contractMethod: {
            inputs: [{ internalType: "bool", name: "paramBool", type: "bool" }],
            name: "testBool",
            payable: false,
          },
          contractInputsValues: { paramAddress: "", paramBool: "false" },
        },
        {
          to: "0x49d4450977E2c95362C13D3a31a09311E0Ea26A6",
          value: "2000000000000000000",
          data: "0x42f4579000000000000000000000000049d4450977e2c95362c13d3a31a09311e0ea26a6",
        },
      ],
    };
    expect(calculateChecksum(batch as unknown as SafeTxBuilderBatchFile)).toBe(
      "0x4ecbfd364aa6759983915644e73f8bd411e85a2dc306f252a387c2728c4db64c",
    );
  });
});

describe("buildSafeTxBuilderBatch", () => {
  const tx = {
    to: "0x6c4A0d357d8F590bAcCE42A4a497835bEEA2967B",
    data: "0x73e2d3a2",
    value: "0",
  };

  it("builds a mainnet batch with one raw transaction", () => {
    const batch = buildSafeTxBuilderBatch(tx, {
      name: "Publish geth.dnp.dappnode.eth 1.0.0",
      description: "desc",
      createdAt: 1700000000000,
    });
    expect(batch.chainId).toBe("1");
    expect(batch.transactions).toEqual([
      {
        to: tx.to,
        value: "0",
        data: tx.data,
        contractMethod: null,
        contractInputsValues: null,
      },
    ]);
    expect(batch.meta.checksum).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it("has a checksum the Transaction Builder accepts after a JSON round trip", () => {
    const batch: SafeTxBuilderBatchFile = JSON.parse(
      JSON.stringify(
        buildSafeTxBuilderBatch(tx, { name: "n", description: "d" }),
      ),
    );
    // validateChecksum: delete meta.checksum, recompute, compare
    const checksum = batch.meta.checksum;
    delete batch.meta.checksum;
    expect(calculateSafeTxBuilderChecksum(batch)).toBe(checksum);
  });
});

describe("getSafeQueueUrl", () => {
  it("links to the mainnet Safe queue", () => {
    expect(getSafeQueueUrl("0xabc")).toBe(
      "https://app.safe.global/transactions/queue?safe=eth:0xabc",
    );
  });
});
