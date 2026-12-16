/**
 * @jest-environment node
 */
import { ethers } from "ethers";
import repoContract from "contracts/repository.json";
import registryContract from "contracts/registry.json";
import { buildPublishTx, executePublishTx } from "./executePublishTx";
import { resolveDnpName } from "./resolveDnpName";

jest.mock("./resolveDnpName", () => ({ resolveDnpName: jest.fn() }));

const REPO = "0x6c4A0d357d8F590bAcCE42A4a497835bEEA2967B";
const REGISTRY = "0x266BFdb2124A68beB6769dC887BD655f78778923";
const DEV = "0x000000000000000000000000000000000000dEaD";
const MANIFEST_HASH = "/ipfs/QmaonPyyb1N74GiPJLUjQ7E6sepmSSRi5VgSaZnn3YP16x";
const contentURI = ethers.hexlify(ethers.toUtf8Bytes(MANIFEST_HASH));
const provider = {} as ethers.Provider;

describe("buildPublishTx", () => {
  it("calls newVersion on an existing repo", async () => {
    jest
      .mocked(resolveDnpName)
      .mockResolvedValue({ registryAddress: REGISTRY, repoAddress: REPO });
    const tx = await buildPublishTx(
      {
        dnpName: "geth.dnp.dappnode.eth",
        version: "0.1.2",
        manifestHash: MANIFEST_HASH,
        developerAddress: DEV,
      },
      provider,
    );
    expect(tx).toEqual({
      to: REPO,
      data: new ethers.Interface(repoContract.abi).encodeFunctionData(
        "newVersion",
        [["0", "1", "2"], ethers.ZeroAddress, contentURI],
      ),
      value: "0",
    });
  });

  it("calls newRepoWithVersion on the registry for a new repo", async () => {
    jest
      .mocked(resolveDnpName)
      .mockResolvedValue({ registryAddress: REGISTRY, repoAddress: null });
    const tx = await buildPublishTx(
      {
        dnpName: "new.public.dappnode.eth",
        version: "0.1.0",
        manifestHash: MANIFEST_HASH,
        developerAddress: DEV,
      },
      provider,
    );
    expect(tx).toEqual({
      to: REGISTRY,
      data: new ethers.Interface(registryContract.abi).encodeFunctionData(
        "newRepoWithVersion",
        ["new", DEV, ["0", "1", "0"], ethers.ZeroAddress, contentURI],
      ),
      value: "0",
    });
  });
});

describe("executePublishTx", () => {
  const tx = { to: REPO, data: "0x1234", value: "0" };

  function mockBrowserProvider(onChainTx: unknown) {
    const signer = {
      getAddress: jest.fn().mockResolvedValue(DEV),
      sendTransaction: jest.fn().mockResolvedValue({ hash: "0xonchain" }),
      sendUncheckedTransaction: jest.fn().mockResolvedValue("0xsafetx"),
    };
    const browserProvider = {
      getSigner: jest.fn().mockResolvedValue(signer),
      getTransaction: jest.fn().mockResolvedValue(onChainTx),
    };
    return {
      signer,
      provider: browserProvider as unknown as ethers.BrowserProvider,
    };
  }

  it("sends the transaction from an EOA and returns the on-chain hash", async () => {
    const { signer, provider } = mockBrowserProvider(null);
    await expect(
      executePublishTx(tx, provider, { isContractWallet: false }),
    ).resolves.toEqual({ hash: "0xonchain", from: DEV, isSafeTxHash: false });
    expect(signer.sendTransaction).toHaveBeenCalledWith({
      to: tx.to,
      data: tx.data,
    });
    expect(signer.sendUncheckedTransaction).not.toHaveBeenCalled();
  });

  it("does not wait for a contract wallet's hash and flags it as a Safe transaction hash", async () => {
    const { signer, provider } = mockBrowserProvider(null);
    await expect(
      executePublishTx(tx, provider, { isContractWallet: true }),
    ).resolves.toEqual({ hash: "0xsafetx", from: DEV, isSafeTxHash: true });
    expect(signer.sendTransaction).not.toHaveBeenCalled();
  });

  it("flags a contract wallet's hash as on-chain if the transaction exists", async () => {
    const { provider } = mockBrowserProvider({ hash: "0xsafetx" });
    await expect(
      executePublishTx(tx, provider, { isContractWallet: true }),
    ).resolves.toEqual({ hash: "0xsafetx", from: DEV, isSafeTxHash: false });
  });
});
