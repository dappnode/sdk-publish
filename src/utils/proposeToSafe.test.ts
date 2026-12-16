import { ethers } from "ethers";
import SafeApiKit from "@safe-global/api-kit";
import Safe from "@safe-global/protocol-kit";
import { PublishTx } from "types";
import { apmRepoIsAllowed } from "./apmRepoIsAllowed";
import { isContractAccount } from "./isContractAccount";
import { resolveDnpName } from "./resolveDnpName";
import {
  checkSafeProposal,
  isDelegateForSafe,
  proposeToSafe,
  toEip1193Provider,
} from "./proposeToSafe";

// No request ever reaches the Safe Transaction Service: the kits are mocked
jest.mock("@safe-global/api-kit", () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock("@safe-global/protocol-kit", () => ({
  __esModule: true,
  default: { init: jest.fn() },
}));
jest.mock("@safe-global/types-kit", () => ({
  __esModule: true,
  OperationType: { Call: 0, DelegateCall: 1 },
}));
jest.mock("./apmRepoIsAllowed", () => ({ apmRepoIsAllowed: jest.fn() }));
jest.mock("./isContractAccount", () => ({ isContractAccount: jest.fn() }));
jest.mock("./resolveDnpName", () => ({ resolveDnpName: jest.fn() }));

const DNP_NAME = "geth.dnp.dappnode.eth";
const REPO_ADDRESS = "0x6c4A0d357d8F590bAcCE42A4a497835bEEA2967B";
const SAFE = ethers.getAddress("0x5afe5afe5afe5afe5afe5afe5afe5afe5afe5afe");
const OTHER_SAFE = ethers.getAddress(
  "0x3333333333333333333333333333333333333333",
);
const OWNER_1 = ethers.getAddress("0x1111111111111111111111111111111111111111");
const OWNER_2 = ethers.getAddress("0x2222222222222222222222222222222222222222");
const DELEGATE = ethers.getAddress(
  "0x4444444444444444444444444444444444444444",
);
const STRANGER = ethers.getAddress(
  "0x5555555555555555555555555555555555555555",
);
const API_KEY = "test-api-key";
const SAFE_TX_HASH = "0x" + "ab".repeat(32);

const PUBLISH_TX: PublishTx = {
  to: REPO_ADDRESS,
  data: "0x73e2d3a2deadbeef",
  value: "0",
};

const safeInterface = new ethers.Interface([
  "function getOwners() view returns (address[])",
  "function getThreshold() view returns (uint256)",
]);

// Mock chain state
let safeOwners: Record<string, string[]>;
let canPublish: Set<string>;

/** Answers eth_call for getOwners and getThreshold of the mock Safes */
const provider = {
  call: async (tx: { to: string; data: string }) => {
    const owners = safeOwners[ethers.getAddress(tx.to)];
    if (!owners) return "0x";
    const fn = safeInterface.parseTransaction({ data: tx.data });
    if (fn?.name === "getOwners")
      return safeInterface.encodeFunctionResult("getOwners", [owners]);
    if (fn?.name === "getThreshold")
      return safeInterface.encodeFunctionResult("getThreshold", [2]);
    throw Error(`Unexpected call ${tx.data}`);
  },
} as unknown as ethers.Provider;

const apiKit = {
  getSafeDelegates: jest.fn(),
  getNextNonce: jest.fn(),
  proposeTransaction: jest.fn(),
};

function delegation(
  overrides: Partial<{
    safe: string | null;
    delegate: string;
    delegator: string;
    expiryDate: string | null;
  }> = {},
) {
  return {
    safe: SAFE,
    delegate: DELEGATE,
    delegator: OWNER_1,
    label: "publisher",
    expiryDate: null,
    ...overrides,
  };
}

// react-scripts runs jest with resetMocks: mock implementations are set here
beforeEach(() => {
  safeOwners = { [SAFE]: [OWNER_1, OWNER_2], [OTHER_SAFE]: [OWNER_1] };
  canPublish = new Set([SAFE]);

  jest
    .mocked(isContractAccount)
    .mockImplementation(async (address) => Boolean(safeOwners[address]));
  jest
    .mocked(apmRepoIsAllowed)
    .mockImplementation(async (_repo, address) => canPublish.has(address));
  jest
    .mocked(resolveDnpName)
    .mockResolvedValue({ registryAddress: null, repoAddress: REPO_ADDRESS });
  jest
    .mocked(SafeApiKit)
    .mockImplementation(() => apiKit as unknown as SafeApiKit);
  apiKit.getSafeDelegates.mockResolvedValue({ count: 0, results: [] });
});

function check(proposer: string, safeAddress = SAFE, apiKey = API_KEY) {
  return checkSafeProposal({
    dnpName: DNP_NAME,
    safeAddress,
    proposer,
    provider,
    apiKey,
  });
}

describe("checkSafeProposal", () => {
  it("refuses a Safe without publish permission on the repo", async () => {
    expect(await check(OWNER_1, OTHER_SAFE)).toEqual({
      status: "no-permission",
      safeAddress: OTHER_SAFE,
    });
    expect(apmRepoIsAllowed).toHaveBeenCalledWith(
      REPO_ADDRESS,
      OTHER_SAFE,
      provider,
    );
  });

  it("refuses an account that is neither an owner nor a delegate", async () => {
    apiKit.getSafeDelegates.mockResolvedValue({
      count: 1,
      results: [delegation()],
    });
    expect(await check(STRANGER)).toEqual({
      status: "not-owner-nor-delegate",
      safeAddress: SAFE,
      owners: [OWNER_1, OWNER_2],
    });
    expect(apiKit.getSafeDelegates).toHaveBeenCalledWith({
      delegateAddress: STRANGER,
      limit: 100,
    });
    expect(SafeApiKit).toHaveBeenCalledWith({
      chainId: BigInt(1),
      apiKey: API_KEY,
    });
  });

  it("accepts an owner, matching the address case-insensitively, without the Safe Transaction Service", async () => {
    expect(await check(OWNER_2.toLowerCase(), SAFE.toLowerCase())).toEqual({
      status: "ok",
      safeAddress: SAFE,
      role: "owner",
      owners: [OWNER_1, OWNER_2],
      threshold: 2,
    });
    expect(SafeApiKit).not.toHaveBeenCalled();
  });

  it("accepts a delegate of an owner", async () => {
    apiKit.getSafeDelegates.mockResolvedValue({
      count: 1,
      results: [delegation()],
    });
    expect(await check(DELEGATE)).toEqual({
      status: "ok",
      safeAddress: SAFE,
      role: "delegate",
      owners: [OWNER_1, OWNER_2],
      threshold: 2,
    });
  });

  it("asks for an API key to check delegates of a non-owner", async () => {
    expect(await check(DELEGATE, SAFE, "")).toEqual({
      status: "missing-api-key",
      safeAddress: SAFE,
      owners: [OWNER_1, OWNER_2],
    });
    expect(SafeApiKit).not.toHaveBeenCalled();
  });

  it("refuses an address that is not a Safe", async () => {
    expect(await check(OWNER_1, STRANGER)).toEqual({
      status: "not-a-safe",
      safeAddress: STRANGER,
    });
    expect(await check(OWNER_1, "0x1234")).toEqual({
      status: "invalid-address",
    });
  });

  it("skips the repo permission check for a new repo", async () => {
    jest
      .mocked(resolveDnpName)
      .mockResolvedValue({ registryAddress: REPO_ADDRESS, repoAddress: null });
    expect((await check(OWNER_1, OTHER_SAFE)).status).toBe("ok");
    expect(apmRepoIsAllowed).not.toHaveBeenCalled();
  });
});

describe("isDelegateForSafe", () => {
  const owners = [OWNER_1, OWNER_2];
  const now = Date.parse("2026-12-16T00:00:00Z");

  async function isDelegate(entry: ReturnType<typeof delegation>) {
    apiKit.getSafeDelegates.mockResolvedValue({ count: 1, results: [entry] });
    return isDelegateForSafe(
      apiKit as unknown as SafeApiKit,
      SAFE,
      owners,
      DELEGATE,
      now,
    );
  }

  it("follows the Safe Transaction Service rules", async () => {
    // For this Safe, or for all Safes of the delegator
    expect(await isDelegate(delegation())).toBe(true);
    expect(await isDelegate(delegation({ safe: null }))).toBe(true);
    // For another Safe
    expect(await isDelegate(delegation({ safe: OTHER_SAFE }))).toBe(false);
    // Delegated by an account that is not an owner (anymore)
    expect(await isDelegate(delegation({ delegator: STRANGER }))).toBe(false);
    // Expired, or not yet
    expect(
      await isDelegate(delegation({ expiryDate: "2026-12-01T00:00:00Z" })),
    ).toBe(false);
    expect(
      await isDelegate(delegation({ expiryDate: "2027-01-01T00:00:00Z" })),
    ).toBe(true);
  });
});

describe("proposeToSafe", () => {
  // Wallets of the proposers, to produce real signatures of the safeTxHash
  const ownerWallet = new ethers.Wallet("0x" + "11".repeat(32));
  const delegateWallet = new ethers.Wallet("0x" + "22".repeat(32));
  const safeTransaction = { data: { to: PUBLISH_TX.to, nonce: 7 } };
  let protocolKit: Record<string, jest.Mock>;

  /** The connected wallet signs the safeTxHash (EIP-712 digest) as wallet */
  function mockProtocolKit(wallet: ethers.Wallet) {
    protocolKit = {
      getChainId: jest.fn().mockResolvedValue(BigInt(1)),
      createTransaction: jest.fn().mockResolvedValue(safeTransaction),
      getTransactionHash: jest.fn().mockResolvedValue(SAFE_TX_HASH),
      signTypedData: jest.fn().mockResolvedValue({
        signer: wallet.address,
        data: wallet.signingKey.sign(SAFE_TX_HASH).serialized,
      }),
    };
    jest.mocked(Safe.init).mockResolvedValue(protocolKit as unknown as Safe);
    apiKit.getNextNonce.mockResolvedValue("7");
    apiKit.proposeTransaction.mockResolvedValue(undefined);
  }

  function propose(proposer: string) {
    return proposeToSafe({
      safeAddress: SAFE.toLowerCase(),
      tx: PUBLISH_TX,
      proposer: proposer.toLowerCase(),
      provider: { send: jest.fn() } as unknown as ethers.BrowserProvider,
      apiKey: API_KEY,
    });
  }

  it("signs the publish transaction as a Safe transaction and proposes it with the API Kit", async () => {
    mockProtocolKit(ownerWallet);

    const result = await propose(ownerWallet.address);

    expect(result).toEqual({
      hash: SAFE_TX_HASH,
      from: SAFE,
      isSafeTxHash: true,
    });
    expect(SafeApiKit).toHaveBeenCalledWith({
      chainId: BigInt(1),
      apiKey: API_KEY,
    });
    expect(Safe.init).toHaveBeenCalledWith({
      provider: expect.objectContaining({ request: expect.any(Function) }),
      signer: ownerWallet.address,
      safeAddress: SAFE,
    });
    expect(apiKit.getNextNonce).toHaveBeenCalledWith(SAFE);
    // A plain CALL of the publish transaction, after the queued transactions
    expect(protocolKit.createTransaction).toHaveBeenCalledWith({
      transactions: [
        {
          to: PUBLISH_TX.to,
          value: "0",
          data: PUBLISH_TX.data,
          operation: 0,
        },
      ],
      options: { nonce: 7 },
    });
    expect(protocolKit.signTypedData).toHaveBeenCalledWith(
      safeTransaction,
      "v4",
    );
    expect(apiKit.proposeTransaction).toHaveBeenCalledWith({
      safeAddress: SAFE,
      safeTransactionData: safeTransaction.data,
      safeTxHash: SAFE_TX_HASH,
      senderAddress: ownerWallet.address,
      senderSignature: ownerWallet.signingKey.sign(SAFE_TX_HASH).serialized,
      origin: expect.stringContaining("DAppNode SDK Publish"),
    });
  });

  it("proposes as a delegate with the delegate's signature alone", async () => {
    mockProtocolKit(delegateWallet);
    await propose(delegateWallet.address);
    expect(apiKit.proposeTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        senderAddress: delegateWallet.address,
        senderSignature:
          delegateWallet.signingKey.sign(SAFE_TX_HASH).serialized,
      }),
    );
  });

  it("does not propose a signature from another account", async () => {
    mockProtocolKit(delegateWallet);
    await expect(propose(ownerWallet.address)).rejects.toThrow(
      /The wallet signed with/,
    );
    expect(apiKit.proposeTransaction).not.toHaveBeenCalled();
  });

  it("refuses to propose off mainnet", async () => {
    jest.mocked(Safe.init).mockResolvedValue({
      getChainId: jest.fn().mockResolvedValue(BigInt(100)),
    } as unknown as Safe);

    await expect(
      proposeToSafe({
        safeAddress: SAFE,
        tx: PUBLISH_TX,
        proposer: OWNER_1,
        provider: {} as ethers.BrowserProvider,
        apiKey: API_KEY,
      }),
    ).rejects.toThrow(/only supported on Ethereum mainnet/);
    expect(apiKit.proposeTransaction).not.toHaveBeenCalled();
  });
});

describe("toEip1193Provider", () => {
  it("passes requests through ethers and turns its errors back into EIP-1193 errors", async () => {
    const send = jest.fn();
    const eip1193 = toEip1193Provider({
      send,
    } as unknown as ethers.BrowserProvider);

    send.mockResolvedValueOnce("0x1");
    await expect(eip1193.request({ method: "eth_chainId" })).resolves.toBe(
      "0x1",
    );
    expect(send).toHaveBeenLastCalledWith("eth_chainId", []);

    // As ethers' BrowserProvider rejects a user rejection
    send.mockRejectedValueOnce(
      Object.assign(new Error("user rejected action"), {
        code: "ACTION_REJECTED",
        info: {
          error: { code: 4001, message: "ethers-user-denied: User rejected" },
        },
      }),
    );
    await expect(
      eip1193.request({ method: "eth_signTypedData_v4", params: ["0x", "{}"] }),
    ).rejects.toMatchObject({ code: 4001, message: "User rejected" });
  });
});
