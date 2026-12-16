import { ethers } from "ethers";
import { getPublishPermissionHolders } from "./getPublishPermissionHolders";
import { apmRepoIsAllowed } from "./apmRepoIsAllowed";
import { isContractAccount } from "./isContractAccount";

jest.mock("./apmRepoIsAllowed");
jest.mock("./isContractAccount");

const repo = "0x89c7Ff83490562735D5Aa2547390327487219c8F";
const safe = ethers.getAddress(
  "0x867D5135bDa78D52441064127df6b067A476940f".toLowerCase(),
);
const eoa = ethers.getAddress(
  "0xF35960302a07022aba880dffaec2fdd64d5BF1C1".toLowerCase(),
);
const revoked = ethers.getAddress(
  "0x266BFdb2124A68beB6769dC887BD655f78778923".toLowerCase(),
);

function blockscoutLog(entity: string) {
  return { topics: ["0x00", ethers.zeroPadValue(entity, 32), null, null] };
}

// A wallet RPC that rejects eth_getLogs over the whole chain
const provider = {
  provider: null,
  getLogs: () => Promise.reject(Error("block range too large")),
} as unknown as ethers.Provider;

beforeEach(() => {
  jest
    .mocked(apmRepoIsAllowed)
    .mockImplementation(async (_repo, address) => address !== revoked);
  jest
    .mocked(isContractAccount)
    .mockImplementation(async (address) => address === safe);
});

afterEach(() => {
  jest.restoreAllMocks();
});

it("finds holders from Blockscout when the wallet RPC rejects getLogs", async () => {
  jest.spyOn(global, "fetch").mockResolvedValue({
    ok: true,
    json: async () => ({
      status: "1",
      message: "OK",
      result: [blockscoutLog(revoked), blockscoutLog(eoa), blockscoutLog(safe)],
    }),
  } as Response);

  const holders = await getPublishPermissionHolders(
    "dms.dnp.dappnode.eth",
    repo,
    provider,
  );

  expect(holders).toEqual([
    { address: eoa, isContract: false },
    { address: safe, isContract: true },
  ]);
});

it("treats Blockscout's 'No logs found' as no holders", async () => {
  jest.spyOn(global, "fetch").mockResolvedValue({
    ok: true,
    json: async () => ({ status: "0", message: "No logs found", result: [] }),
  } as Response);

  await expect(
    getPublishPermissionHolders("dms.dnp.dappnode.eth", repo, provider),
  ).resolves.toEqual([]);
});

it("throws when no source of events answers", async () => {
  jest.spyOn(global, "fetch").mockResolvedValue({
    ok: false,
    status: 503,
  } as Response);

  await expect(
    getPublishPermissionHolders("dms.dnp.dappnode.eth", repo, provider),
  ).rejects.toThrow(/HTTP 503/);
});
