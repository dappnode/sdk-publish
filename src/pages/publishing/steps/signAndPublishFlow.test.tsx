import React, { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import {
  PublishTx,
  PublishTxResult,
  RequestStatus,
  SignedRelease,
} from "types";
import SignStep from "./SignStep";
import PublishStep from "./PublishStep";
import ReleasePublished from "./ReleasePublished";
import { usePublishingChecks } from "pages/publishing/publishingChecks";
import { signRelease } from "utils/signRelease";
import { getReleaseSignatureInfo } from "utils/releaseSignature";
import { isContractAccount } from "utils/isContractAccount";
import { apmRepoIsAllowed } from "utils/apmRepoIsAllowed";
import { resolveDnpName } from "utils/resolveDnpName";
import { getPublishPermissionHolders } from "utils/getPublishPermissionHolders";
import { buildPublishTx, executePublishTx } from "utils/executePublishTx";
import { checkPropagationWhitelist } from "utils/propagateRelease";

// Wallet currently connected. Tests switch wallets by replacing it and
// re-rendering, as AppKit does when the user connects another account.
type MockWallet = { address?: string; isConnected: boolean; provider?: {} };
let mockWallet: MockWallet = { isConnected: false };
jest.mock("wallet/useWallet", () => ({
  useWallet: () => ({
    ...mockWallet,
    isMainnet: true,
    getProvider: () => mockWallet.provider,
  }),
}));

jest.mock("ipfs-http-client", () => ({
  create: jest.fn(),
  CID: jest.requireActual("multiformats/cid").CID,
}));
jest.mock("utils/signRelease", () => ({
  ...jest.requireActual("utils/signRelease"),
  signRelease: jest.fn(),
}));
jest.mock("utils/releaseSignature", () => ({
  ...jest.requireActual("utils/releaseSignature"),
  getReleaseSignatureInfo: jest.fn(),
}));
jest.mock("utils/isContractAccount", () => ({ isContractAccount: jest.fn() }));
jest.mock("utils/apmRepoIsAllowed", () => ({ apmRepoIsAllowed: jest.fn() }));
jest.mock("utils/resolveDnpName", () => ({ resolveDnpName: jest.fn() }));
jest.mock("utils/getPublishPermissionHolders", () => ({
  getPublishPermissionHolders: jest.fn(),
}));
jest.mock("utils/executePublishTx", () => ({
  buildPublishTx: jest.fn(),
  executePublishTx: jest.fn(),
}));
jest.mock("utils/propagateRelease", () => ({
  checkPropagationWhitelist: jest.fn(),
  propagateRelease: jest.fn(),
  propagateReleaseWithApiKey: jest.fn(),
}));

const DNP_NAME = "geth.dnp.dappnode.eth";
const VERSION = "0.1.1";
const DEV_ADDRESS = "0x000000000000000000000000000000000000dEaD";
const RELEASE_HASH = "/ipfs/QmRhdmquYoiMR5GB2dKqhLipMzdFUeyZ2eSVvTLDvndTvh";
const SIGNED_CID = "QmaonPyyb1N74GiPJLUjQ7E6sepmSSRi5VgSaZnn3YP16x";
const REPO_ADDRESS = "0x6c4A0d357d8F590bAcCE42A4a497835bEEA2967B";

// DAppNode Association key, trusted by default for .dnp.dappnode.eth
const TRUSTED_EOA = "0xf35960302a07022aba880dffaec2fdd64d5bf1c1";
const EOA_WITH_PERMISSION = "0x1111111111111111111111111111111111111111";
const EOA_WITHOUT_PERMISSION = "0x2222222222222222222222222222222222222222";
const SAFE = "0x5afe5afe5afe5afe5afe5afe5afe5afe5afe5afe";

const PUBLISH_TX: PublishTx = {
  to: REPO_ADDRESS,
  data: "0x73e2d3a2deadbeef",
  value: "0",
};

// Mock chain state
let contracts: Set<string>;
let allowed: Set<string>;
let permissionHolders: string[] | Error;

function connect(address: string) {
  // A new provider object per connection, as AppKit gives
  mockWallet = { address, isConnected: true, provider: {} };
}

/** Steps 3 to 5 of Publishing, with the state Publishing keeps across them */
function Flow({
  releaseHash = RELEASE_HASH,
  initialStep = 3,
}: {
  releaseHash?: string;
  initialStep?: number;
}) {
  const [stepper, setStepper] = useState(initialStep);
  const [signedRelease, setSignedRelease] = useState<SignedRelease>();
  const [publishReqStatus, setPublishReqStatus] = useState<
    RequestStatus<PublishTxResult>
  >({});
  // Run in the background by Publishing
  const checks = usePublishingChecks({
    dnpName: DNP_NAME,
    version: VERSION,
    developerAddress: DEV_ADDRESS,
    releaseHash,
    signedHash: signedRelease?.hash ?? "",
    ipfsApiUrls: "http://ipfs-api",
    ipfsGatewayUrl: "http://ipfs-gateway",
    account: mockWallet.address,
    provider: mockWallet.provider as Parameters<
      typeof usePublishingChecks
    >[0]["provider"],
  });

  switch (stepper) {
    case 3:
      return (
        <SignStep
          setStepper={setStepper}
          dnpName={DNP_NAME}
          version={VERSION}
          releaseHash={releaseHash}
          developerAddress={DEV_ADDRESS}
          signedRelease={signedRelease}
          setSignedRelease={setSignedRelease}
          checks={checks}
          ipfsApiUrls="http://ipfs-api"
          ipfsGatewayUrl="http://ipfs-gateway"
        />
      );
    case 4:
      return (
        <PublishStep
          setStepper={setStepper}
          dnpName={DNP_NAME}
          version={VERSION}
          developerAddress={DEV_ADDRESS}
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
          repoAddresses={{ registryAddress: null, repoAddress: REPO_ADDRESS }}
        />
      );
    default:
      return (
        <button onClick={() => setStepper(3)}>
          Step {stepper}: go to sign
        </button>
      );
  }
}

/** Lets pending promises and the effects they trigger settle */
async function flush() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  });
}

function button(name: string): HTMLButtonElement {
  return screen.getByRole("button", { name }) as HTMLButtonElement;
}

async function click(name: string) {
  fireEvent.click(button(name));
  await flush();
}

const TRUSTED_KEY_WARNING =
  /is not one of the DAppNode dappmanager's default trusted keys/;
const SAFE_JSON_BUTTON = "Download Safe Transaction Builder JSON";
const NOT_ALLOWED = /is not allowed to publish in this repo/;
const PUBLISH_FROM_ANOTHER_ACCOUNT = "Publish from another account";

// react-scripts runs jest with resetMocks: mock implementations are set here
beforeEach(() => {
  window.history.replaceState(null, "", "/sdk-publish/");
  contracts = new Set([SAFE]);
  allowed = new Set([EOA_WITH_PERMISSION, TRUSTED_EOA, SAFE]);
  permissionHolders = [EOA_WITH_PERMISSION, TRUSTED_EOA];

  jest
    .mocked(isContractAccount)
    .mockImplementation(async (address) => contracts.has(address));
  jest
    .mocked(apmRepoIsAllowed)
    .mockImplementation(async (_repo, address) => allowed.has(address));
  jest
    .mocked(resolveDnpName)
    .mockResolvedValue({ registryAddress: null, repoAddress: REPO_ADDRESS });
  jest.mocked(getPublishPermissionHolders).mockImplementation(async () => {
    if (permissionHolders instanceof Error) throw permissionHolders;
    return permissionHolders.map((address) => ({
      address,
      isContract: contracts.has(address),
    }));
  });
  jest.mocked(buildPublishTx).mockResolvedValue(PUBLISH_TX);
  jest.mocked(checkPropagationWhitelist).mockResolvedValue(false);
  jest.mocked(signRelease).mockResolvedValue(SIGNED_CID);
  // The release in the form is not signed; once signed, the signature
  // recovers to the connected account
  jest
    .mocked(getReleaseSignatureInfo)
    .mockImplementation(async (hash) =>
      hash === SIGNED_CID
        ? { signed: true, signer: mockWallet.address as string }
        : { signed: false },
    );
});

describe("sign and publish flow", () => {
  it("(1) an EOA with publish permission signs and publishes as before", async () => {
    connect(TRUSTED_EOA);
    render(<Flow />);
    await flush();

    expect(screen.getByText("4. Sign")).toBeTruthy();
    expect(screen.getByText("The release is ready to be signed")).toBeTruthy();
    expect(button("Sign release").disabled).toBe(false);
    await click("Sign release");

    expect(signRelease).toHaveBeenCalledWith(
      RELEASE_HASH,
      ["http://ipfs-api"],
      mockWallet.provider,
    );
    // The signer is recovered from the signed release and shown
    expect(getReleaseSignatureInfo).toHaveBeenLastCalledWith(
      SIGNED_CID,
      ["http://ipfs-api"],
      "http://ipfs-gateway",
    );
    expect(
      screen.getByText("The release is signed and ready to be published"),
    ).toBeTruthy();
    expect(screen.getByText(TRUSTED_EOA)).toBeTruthy();
    expect(
      screen.getByText(
        'Trusted by default by DAppNodes as "DAppNode Association (dnp)"',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(TRUSTED_KEY_WARNING)).toBeNull();
    // The signed hash is in the link, to hand it to whoever publishes
    const query = new URLSearchParams(window.location.search);
    expect(query.get("h")).toBe(`/ipfs/${SIGNED_CID}`);
    expect(query.get("r")).toBe(DNP_NAME);
    expect(query.get("v")).toBe(VERSION);
    expect(query.get("d")).toBe(DEV_ADDRESS);
    // Only EOAs can publish, so the signer publishes, as before
    expect(screen.queryByText(PUBLISH_FROM_ANOTHER_ACCOUNT)).toBeNull();

    await click("Next");
    expect(screen.getByText("5. Publish")).toBeTruthy();
    expect(
      screen.getByText("The release is ready to be published"),
    ).toBeTruthy();
    expect(buildPublishTx).toHaveBeenCalledWith(
      {
        dnpName: DNP_NAME,
        version: VERSION,
        manifestHash: `/ipfs/${SIGNED_CID}`,
        developerAddress: DEV_ADDRESS,
      },
      mockWallet.provider,
    );
    // No Safe holds permission and an EOA is connected: no Safe options
    expect(screen.queryByText(SAFE_JSON_BUTTON)).toBeNull();
    expect(screen.getAllByText("Copy transaction").length).toBeGreaterThan(0);

    jest.mocked(executePublishTx).mockResolvedValue({
      hash: "0xabc",
      from: TRUSTED_EOA,
      isSafeTxHash: false,
    });
    await click("Publish");
    expect(executePublishTx).toHaveBeenCalledWith(
      PUBLISH_TX,
      mockWallet.provider,
      { isContractWallet: false },
    );
    expect(screen.getByText("0xabc").getAttribute("href")).toBe(
      "https://etherscan.io/tx/0xabc",
    );
    expect(screen.queryByText(/Queued in Safe/)).toBeNull();
  });

  it("(2) an EOA without permission signs for a Safe; publish is only copy-transaction or after switching wallet", async () => {
    permissionHolders = [EOA_WITH_PERMISSION, SAFE];
    connect(EOA_WITHOUT_PERMISSION);
    const { rerender } = render(<Flow />);
    await flush();

    // A Safe can publish: signing is not gated by publish permission
    expect(screen.queryByText(NOT_ALLOWED)).toBeNull();
    expect(button("Sign release").disabled).toBe(false);
    await click("Sign release");
    expect(signRelease).toHaveBeenCalled();
    expect(screen.getByText(PUBLISH_FROM_ANOTHER_ACCOUNT)).toBeTruthy();
    await click("Next");

    expect(
      screen.getByText(/is not allowed to publish in this repo/),
    ).toBeTruthy();
    expect(button("Publish").disabled).toBe(true);
    // Copy transaction fallback with the to address and calldata
    expect(screen.getByText(PUBLISH_TX.to)).toBeTruthy();
    expect(screen.getByText(PUBLISH_TX.data)).toBeTruthy();
    expect(button("Copy transaction")).toBeTruthy();

    // Disconnect and connect a Safe with permission: the signed hash is kept
    // and the permission is checked again for the new account
    mockWallet = { isConnected: false };
    rerender(<Flow />);
    connect(SAFE);
    rerender(<Flow />);
    await flush();

    expect(apmRepoIsAllowed).toHaveBeenLastCalledWith(
      REPO_ADDRESS,
      SAFE,
      mockWallet.provider,
    );
    expect(screen.getByText(`/ipfs/${SIGNED_CID}`)).toBeTruthy();
    expect(screen.queryByText(/is not allowed to publish/)).toBeNull();
    expect(screen.getByText("Contract wallet (i.e. a Safe)")).toBeTruthy();
    expect(button(SAFE_JSON_BUTTON)).toBeTruthy();
    expect(button("Publish").disabled).toBe(false);

    jest.mocked(executePublishTx).mockResolvedValue({
      hash: "0xsafetxhash",
      from: SAFE,
      isSafeTxHash: true,
    });
    await click("Publish");
    expect(executePublishTx).toHaveBeenCalledWith(
      PUBLISH_TX,
      mockWallet.provider,
      { isContractWallet: true },
    );
    expect(
      screen.getByText("Queued in Safe, waiting for confirmations"),
    ).toBeTruthy();
    expect(
      screen.getByText("Open the Safe transaction queue").getAttribute("href"),
    ).toBe(`https://app.safe.global/transactions/queue?safe=eth:${SAFE}`);
    expect(screen.queryByText(/etherscan/)).toBeNull();
  });

  it("(2) shows the Safe options to an EOA without permission when a Safe holds publish permission", async () => {
    permissionHolders = [SAFE];
    connect(EOA_WITHOUT_PERMISSION);
    render(<Flow />);
    await flush();
    await click("Sign release");
    await click("Next");

    expect(button("Publish").disabled).toBe(true);
    expect(
      screen.getByText(`${SAFE} (contract wallet, i.e. a Safe)`),
    ).toBeTruthy();
    expect(button(SAFE_JSON_BUTTON)).toBeTruthy();
  });

  it("hides the Safe options when the permission holders cannot be listed and an EOA is connected", async () => {
    permissionHolders = Error("eth_getLogs block range too large");
    connect(EOA_WITHOUT_PERMISSION);
    render(<Flow />);
    await flush();
    await click("Sign release");
    await click("Next");

    expect(button("Copy transaction")).toBeTruthy();
    expect(screen.queryByText(SAFE_JSON_BUTTON)).toBeNull();
  });

  it("refuses to sign with an account that cannot publish when only EOAs can publish", async () => {
    connect(EOA_WITHOUT_PERMISSION);
    render(<Flow />);
    await flush();

    expect(screen.getByText(NOT_ALLOWED)).toBeTruthy();
    expect(screen.queryByText("The release is ready to be signed")).toBeNull();
    expect(button("Sign release").disabled).toBe(true);
    fireEvent.click(button("Sign release"));
    await flush();
    expect(signRelease).not.toHaveBeenCalled();
  });

  it("does not continue with an already signed release from an account that cannot publish when only EOAs can publish", async () => {
    jest
      .mocked(getReleaseSignatureInfo)
      .mockResolvedValue({ signed: true, signer: TRUSTED_EOA });
    connect(EOA_WITHOUT_PERMISSION);
    render(<Flow releaseHash={`/ipfs/${SIGNED_CID}`} />);
    await flush();

    expect(screen.getByText(NOT_ALLOWED)).toBeTruthy();
    expect(button("Continue to publish").disabled).toBe(true);
  });

  it("lets anyone sign for a new repo", async () => {
    jest
      .mocked(resolveDnpName)
      .mockResolvedValue({ registryAddress: null, repoAddress: null });
    connect(EOA_WITHOUT_PERMISSION);
    render(<Flow />);
    await flush();

    expect(screen.queryByText(NOT_ALLOWED)).toBeNull();
    expect(button("Sign release").disabled).toBe(false);
  });

  it("runs the checks in the background before the sign step opens", async () => {
    connect(EOA_WITHOUT_PERMISSION);
    render(<Flow initialStep={2} />);
    await flush();

    expect(getPublishPermissionHolders).toHaveBeenCalled();
    expect(apmRepoIsAllowed).toHaveBeenCalled();
    expect(getReleaseSignatureInfo).toHaveBeenCalledWith(
      RELEASE_HASH,
      ["http://ipfs-api"],
      "http://ipfs-gateway",
    );

    // The sign step opens with the results, without waiting for them
    fireEvent.click(button("Step 2: go to sign"));
    expect(screen.getByText(NOT_ALLOWED)).toBeTruthy();
    expect(screen.queryByText(/Checking/)).toBeNull();
  });

  it("(3) an already signed release hash skips signing and shows the signer", async () => {
    jest
      .mocked(getReleaseSignatureInfo)
      .mockResolvedValue({ signed: true, signer: EOA_WITH_PERMISSION });
    // Opened by a Safe from a shared link: signing is skipped, so the Safe is
    // not refused
    connect(SAFE);
    render(<Flow releaseHash={`/ipfs/${SIGNED_CID}`} />);
    await flush();

    expect(
      screen.getByText("This release is already signed. Signing is skipped."),
    ).toBeTruthy();
    expect(screen.getAllByText(EOA_WITH_PERMISSION).length).toBeGreaterThan(0);
    expect(screen.getByText(TRUSTED_KEY_WARNING)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Sign release" })).toBeNull();
    expect(screen.queryByText(/cannot sign releases/)).toBeNull();
    expect(signRelease).not.toHaveBeenCalled();
    expect(new URLSearchParams(window.location.search).get("h")).toBe(
      `/ipfs/${SIGNED_CID}`,
    );

    await click("Continue to publish");
    expect(screen.getByText("5. Publish")).toBeTruthy();
    expect(screen.getByText(`/ipfs/${SIGNED_CID}`)).toBeTruthy();
    expect(button("Publish").disabled).toBe(false);
  });

  it("(4) a contract wallet is refused at signing", async () => {
    connect(SAFE);
    render(<Flow />);
    await flush();

    expect(
      screen.getByText(
        /is a contract wallet. A Safe or other contract wallet cannot sign releases/,
      ),
    ).toBeTruthy();
    expect(button("Sign release").disabled).toBe(true);
    fireEvent.click(button("Sign release"));
    await flush();
    expect(signRelease).not.toHaveBeenCalled();
  });

  it("(5) a signer that is not a default trusted key shows a warning but can continue", async () => {
    connect(EOA_WITH_PERMISSION);
    render(<Flow />);
    await flush();
    await click("Sign release");

    expect(screen.getByText(TRUSTED_KEY_WARNING)).toBeTruthy();
    expect(screen.getByText(/\.dnp\.dappnode\.eth packages/)).toBeTruthy();
    expect(button("Next").disabled).toBe(false);
  });

  it("fails visibly if the signature does not recover to the connected account", async () => {
    jest
      .mocked(getReleaseSignatureInfo)
      .mockImplementation(async (hash) =>
        hash === SIGNED_CID
          ? { signed: true, signer: EOA_WITHOUT_PERMISSION }
          : { signed: false },
      );
    connect(EOA_WITH_PERMISSION);
    render(<Flow />);
    await flush();
    await click("Sign release");

    expect(
      screen.getByText(/Error while trying to sign the release/),
    ).toBeTruthy();
    expect(
      screen.getAllByText(new RegExp(`recovers to ${EOA_WITHOUT_PERMISSION}`))
        .length,
    ).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
    expect(new URLSearchParams(window.location.search).get("h")).toBeNull();
  });
});
