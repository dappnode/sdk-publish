import { ethers } from "ethers";
import { CID } from "multiformats/cid";
import { create } from "ipfs-http-client";
import { fetchReleaseSignature } from "./fetchRelease";
import {
  findTrustedReleaseKey,
  getDnpNameSuffix,
  getReleaseSignatureInfo,
  recoverReleaseSigner,
} from "./releaseSignature";
import { ReleaseSignature, serializeIpfsDirectory } from "./signRelease";

jest.mock("ipfs-http-client", () => ({
  create: jest.fn(),
  CID: jest.requireActual("multiformats/cid").CID,
}));
jest.mock("./fetchRelease", () => ({ fetchReleaseSignature: jest.fn() }));

// Fixture from packages/toolkit/test/repository/signedRelease.test.ts of
// dappnode/DNP_DAPPMANAGER
const files = [
  ["avatar.png", "QmfTpBLzoSdrG88ETRnDus27DTDRUrTXyyVmhXDuMNYVaN"],
  [
    "dappmanager.dnp.dappnode.eth_0.2.43.tar.xz",
    "QmbaLry6tVScoBXgcSHmdH7fGrFKdhfxWSDGiWMDUUaP8U",
  ],
  [
    "dappmanager.dnp.dappnode.eth_0.2.43_linux-amd64.txz",
    "QmbaLry6tVScoBXgcSHmdH7fGrFKdhfxWSDGiWMDUUaP8U",
  ],
  [
    "dappmanager.dnp.dappnode.eth_0.2.43_linux-arm64.txz",
    "QmaGWq3zhwpoGQhg78c1H8nLUeEv892i5pFndpPvwz8GuM",
  ],
  ["dappnode_package.json", "QmUPXWJ29dm5Rifwn6SD7w8J6LUKUQmf9bHeFFNB1fB9KN"],
  ["signature.json", "QmaonPyyb1N74GiPJLUjQ7E6sepmSSRi5VgSaZnn3YP16x"],
].map(([name, hash]) => ({ name, cid: CID.parse(hash) }));

const wallet = new ethers.Wallet(
  "0x0123456789012345678901234567890123456789012345678901234567890123",
);
const cidOpts: ReleaseSignature["cid"] = { version: 0, base: "base58btc" };

async function signFixture(): Promise<string> {
  const signature: ReleaseSignature = {
    version: 1,
    cid: cidOpts,
    signature_protocol: "ECDSA_256",
    signature: await wallet.signMessage(serializeIpfsDirectory(files, cidOpts)),
  };
  return JSON.stringify(signature, null, 2);
}

describe("serializeIpfsDirectory", () => {
  it("serializes like the dappmanager (v0 base58btc)", () => {
    expect(serializeIpfsDirectory(files, cidOpts)).toBe(
      [
        "avatar.png QmfTpBLzoSdrG88ETRnDus27DTDRUrTXyyVmhXDuMNYVaN",
        "dappmanager.dnp.dappnode.eth_0.2.43_linux-amd64.txz QmbaLry6tVScoBXgcSHmdH7fGrFKdhfxWSDGiWMDUUaP8U",
        "dappmanager.dnp.dappnode.eth_0.2.43_linux-arm64.txz QmaGWq3zhwpoGQhg78c1H8nLUeEv892i5pFndpPvwz8GuM",
        "dappmanager.dnp.dappnode.eth_0.2.43.tar.xz QmbaLry6tVScoBXgcSHmdH7fGrFKdhfxWSDGiWMDUUaP8U",
        "dappnode_package.json QmUPXWJ29dm5Rifwn6SD7w8J6LUKUQmf9bHeFFNB1fB9KN",
      ].join("\n"),
    );
  });
});

describe("recoverReleaseSigner", () => {
  it("recovers the address that signed the release", async () => {
    expect(recoverReleaseSigner(files, await signFixture())).toBe(
      wallet.address,
    );
  });

  it("recovers a different address if the files changed", async () => {
    const signatureJson = await signFixture();
    const tampered = files.map((file) =>
      file.name === "avatar.png"
        ? {
            ...file,
            cid: CID.parse("QmUPXWJ29dm5Rifwn6SD7w8J6LUKUQmf9bHeFFNB1fB9KN"),
          }
        : file,
    );
    expect(recoverReleaseSigner(tampered, signatureJson)).not.toBe(
      wallet.address,
    );
  });

  it("rejects unknown signature protocols", () => {
    expect(() =>
      recoverReleaseSigner(
        files,
        JSON.stringify({ signature_protocol: "EdDSA", cid: cidOpts }),
      ),
    ).toThrow("Unknown signature protocol");
  });
});

describe("getReleaseSignatureInfo", () => {
  function mockDag(fileList: typeof files) {
    jest.mocked(create).mockReturnValue({
      dag: {
        get: jest.fn().mockResolvedValue({
          value: {
            Data: new Uint8Array(),
            Links: fileList.map((file) => ({
              Name: file.name,
              Hash: file.cid,
              Tsize: 1,
            })),
          },
        }),
      },
    } as unknown as ReturnType<typeof create>);
  }

  it("reports an unsigned release without fetching signature.json", async () => {
    mockDag(files.filter((file) => file.name !== "signature.json"));
    await expect(
      getReleaseSignatureInfo(
        "/ipfs/QmRhdmquYoiMR5GB2dKqhLipMzdFUeyZ2eSVvTLDvndTvh",
        ["http://api"],
        "http://gateway",
      ),
    ).resolves.toEqual({ signed: false });
    expect(fetchReleaseSignature).not.toHaveBeenCalled();
  });

  it("recovers the signer of a signed release", async () => {
    mockDag(files);
    jest.mocked(fetchReleaseSignature).mockResolvedValue(await signFixture());
    await expect(
      getReleaseSignatureInfo(
        "/ipfs/QmRhdmquYoiMR5GB2dKqhLipMzdFUeyZ2eSVvTLDvndTvh",
        ["http://api"],
        "http://gateway",
      ),
    ).resolves.toEqual({ signed: true, signer: wallet.address });
  });
});

describe("findTrustedReleaseKey", () => {
  it("finds a default trusted key for the matching suffix", () => {
    expect(
      findTrustedReleaseKey(
        "geth.dnp.dappnode.eth",
        "0xF35960302A07022ABA880DFFAEC2FDD64D5BF1C1",
      )?.name,
    ).toBe("DAppNode Association (dnp)");
  });

  it("ignores a trusted key registered for another suffix", () => {
    // Lodestar's key is only trusted for .dnp.dappnode.eth
    const lodestarKey = "0x9D055dd23de15114EC95921208c741873eDE8558";
    expect(
      findTrustedReleaseKey("lodestar.dnp.dappnode.eth", lodestarKey),
    ).toBeDefined();
    expect(
      findTrustedReleaseKey("lodestar.public.dappnode.eth", lodestarKey),
    ).toBeUndefined();
  });

  it("returns undefined for an unknown signer", () => {
    expect(
      findTrustedReleaseKey("geth.dnp.dappnode.eth", wallet.address),
    ).toBeUndefined();
  });
});

describe("getDnpNameSuffix", () => {
  it("returns the registry suffix", () => {
    expect(getDnpNameSuffix("geth.dnp.dappnode.eth")).toBe(".dnp.dappnode.eth");
  });
});
