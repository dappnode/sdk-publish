import React, { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { PublishTx, PublishTxResult } from "types";
import ProposeToSafe from "./ProposeToSafe";
import ReleasePublished from "./ReleasePublished";
import { writeSafeApiKey } from "settings";
import {
  checkSafeProposal,
  proposeToSafe,
  SafeProposalCheck,
} from "utils/proposeToSafe";

const mockAccount = "0x1111111111111111111111111111111111111111";
const SAFE = "0x5AFE5AfE5afE5afE5afE5aFe5aFe5Afe5Afe5AfE";
const URL_SAFE = "0x3333333333333333333333333333333333333333";
const SAFE_TX_HASH = "0x" + "ab".repeat(32);
const mockProvider = {};
const PUBLISH_TX: PublishTx = {
  to: "0x6c4A0d357d8F590bAcCE42A4a497835bEEA2967B",
  data: "0x73e2d3a2deadbeef",
  value: "0",
};

let mockIsMainnet = true;
jest.mock("wallet/useWallet", () => ({
  useWallet: () => ({
    address: mockAccount,
    isConnected: true,
    isMainnet: mockIsMainnet,
    provider: mockProvider,
  }),
}));
jest.mock("utils/proposeToSafe", () => ({
  checkSafeProposal: jest.fn(),
  proposeToSafe: jest.fn(),
}));

let checkResult: SafeProposalCheck;

/** ProposeToSafe, then ReleasePublished once proposed, as PublishStep does */
function Flow({ safeCandidates = [SAFE] }: { safeCandidates?: string[] }) {
  const [result, setResult] = useState<PublishTxResult>();
  if (result)
    return (
      <ReleasePublished
        setStepper={() => {}}
        publishReqStatus={{ result }}
        repoAddresses={undefined}
      />
    );
  return (
    <ProposeToSafe
      tx={PUBLISH_TX}
      dnpName="geth.dnp.dappnode.eth"
      safeCandidates={safeCandidates}
      onProposed={setResult}
    />
  );
}

async function flush() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  });
}

function proposeButton(): HTMLButtonElement {
  return screen.getByRole("button", {
    name: "Propose to Safe",
  }) as HTMLButtonElement;
}

function safeInput(): HTMLInputElement {
  return screen.getByLabelText("Safe address") as HTMLInputElement;
}

beforeEach(() => {
  window.history.replaceState(
    null,
    "",
    "/sdk-publish/?r=geth.dnp.dappnode.eth",
  );
  localStorage.clear();
  mockIsMainnet = true;
  checkResult = {
    status: "ok",
    safeAddress: SAFE,
    role: "owner",
    owners: [mockAccount, URL_SAFE],
    threshold: 2,
  };
  jest.mocked(checkSafeProposal).mockImplementation(async () => checkResult);
});

describe("ProposeToSafe", () => {
  it("is hidden when no Safe is involved", async () => {
    render(<Flow safeCandidates={[]} />);
    await flush();
    expect(screen.queryByText("Propose to Safe")).toBeNull();
    expect(checkSafeProposal).not.toHaveBeenCalled();
  });

  it("prefills the first Safe with publish permission, or the Safe in the URL", async () => {
    const { unmount } = render(<Flow />);
    await flush();
    expect(safeInput().value).toBe(SAFE);
    expect(checkSafeProposal).toHaveBeenLastCalledWith({
      dnpName: "geth.dnp.dappnode.eth",
      safeAddress: SAFE,
      proposer: mockAccount,
      provider: mockProvider,
      apiKey: "",
    });
    unmount();

    window.history.replaceState(null, "", `/sdk-publish/?s=${URL_SAFE}`);
    render(<Flow safeCandidates={[]} />);
    await flush();
    expect(safeInput().value).toBe(URL_SAFE);
  });

  it("explains that the Safe has no publish permission", async () => {
    checkResult = { status: "no-permission", safeAddress: SAFE };
    writeSafeApiKey("key");
    render(<Flow />);
    await flush();
    expect(
      screen.getByText(/is not allowed to publish in this repo/),
    ).toBeTruthy();
    expect(proposeButton().disabled).toBe(true);
  });

  it("explains that the account is neither an owner nor a delegate", async () => {
    checkResult = {
      status: "not-owner-nor-delegate",
      safeAddress: SAFE,
      owners: [URL_SAFE],
    };
    writeSafeApiKey("key");
    render(<Flow />);
    await flush();
    expect(screen.getByText(/is neither an owner nor a delegate/)).toBeTruthy();
    expect(proposeButton().disabled).toBe(true);
  });

  it("asks for a Safe API key, and enables proposing once it is saved", async () => {
    render(<Flow />);
    await flush();
    expect(screen.getByText(/the connected account is an owner/)).toBeTruthy();
    expect(screen.getByText(/which needs an API key/)).toBeTruthy();
    expect(proposeButton().disabled).toBe(true);

    act(() => writeSafeApiKey("key"));
    await flush();
    expect(screen.queryByText(/which needs an API key/)).toBeNull();
    expect(proposeButton().disabled).toBe(false);
  });

  it("is disabled off mainnet", async () => {
    mockIsMainnet = false;
    writeSafeApiKey("key");
    render(<Flow />);
    await flush();
    expect(
      screen.getByText(/Switch the wallet to Ethereum mainnet/),
    ).toBeTruthy();
    expect(proposeButton().disabled).toBe(true);
  });

  it("proposes as an owner and shows the Safe queue", async () => {
    writeSafeApiKey("key");
    jest.mocked(proposeToSafe).mockResolvedValue({
      hash: SAFE_TX_HASH,
      from: SAFE,
      isSafeTxHash: true,
    });
    render(<Flow />);
    await flush();
    // The Safe goes in the link, to hand it to another owner or delegate
    expect(new URLSearchParams(window.location.search).get("s")).toBe(SAFE);
    expect(new URLSearchParams(window.location.search).get("r")).toBe(
      "geth.dnp.dappnode.eth",
    );

    fireEvent.click(proposeButton());
    await flush();

    expect(proposeToSafe).toHaveBeenCalledWith({
      safeAddress: SAFE,
      tx: PUBLISH_TX,
      proposer: mockAccount,
      provider: mockProvider,
      apiKey: "key",
    });
    expect(
      screen.getByText("Queued in Safe, waiting for confirmations"),
    ).toBeTruthy();
    expect(screen.getByText(SAFE_TX_HASH)).toBeTruthy();
    expect(
      screen.getByText("Open the Safe transaction queue").getAttribute("href"),
    ).toBe(`https://app.safe.global/transactions/queue?safe=eth:${SAFE}`);
  });

  it("proposes as a delegate", async () => {
    checkResult = { ...checkResult, role: "delegate" } as SafeProposalCheck;
    writeSafeApiKey("key");
    jest.mocked(proposeToSafe).mockResolvedValue({
      hash: SAFE_TX_HASH,
      from: SAFE,
      isSafeTxHash: true,
    });
    render(<Flow />);
    await flush();
    expect(
      screen.getByText(/a delegate \(proposer\) of an owner/),
    ).toBeTruthy();
    fireEvent.click(proposeButton());
    await flush();
    expect(proposeToSafe).toHaveBeenCalled();
    expect(
      screen.getByText("Queued in Safe, waiting for confirmations"),
    ).toBeTruthy();
  });

  it("shows the error when the proposal fails and stays on the step", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    writeSafeApiKey("key");
    jest
      .mocked(proposeToSafe)
      .mockRejectedValue(Error("User rejected the request."));
    render(<Flow />);
    await flush();
    fireEvent.click(proposeButton());
    await flush();
    expect(screen.getByText(/Error while proposing to the Safe/)).toBeTruthy();
    expect(screen.getByText("User rejected the request.")).toBeTruthy();
    expect(proposeButton().disabled).toBe(false);
  });

  it("checks the Safe typed by the user", async () => {
    render(<Flow />);
    await flush();
    fireEvent.change(safeInput(), { target: { value: URL_SAFE } });
    await flush();
    expect(checkSafeProposal).toHaveBeenLastCalledWith(
      expect.objectContaining({ safeAddress: URL_SAFE }),
    );
  });
});
