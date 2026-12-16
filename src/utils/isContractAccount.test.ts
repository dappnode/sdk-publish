import { isContractCode } from "./isContractAccount";

describe("isContractCode", () => {
  it("treats an account without code as an EOA", () => {
    expect(isContractCode("0x")).toBe(false);
  });

  it("treats an account with contract code (a Safe proxy) as a contract", () => {
    expect(
      isContractCode(
        "0x608060405273ffffffffffffffffffffffffffffffffffffffff600054167fa619486e",
      ),
    ).toBe(true);
  });

  it("treats an EOA with an EIP-7702 delegation as an EOA", () => {
    expect(
      isContractCode("0xef010063c0c19a282a1b52b07dd5a65b58948a07dae32b"),
    ).toBe(false);
    expect(
      isContractCode("0xEF010063C0C19A282A1B52B07DD5A65B58948A07DAE32B"),
    ).toBe(false);
  });

  it("does not mistake longer code that starts like a delegation", () => {
    expect(
      isContractCode("0xef010063c0c19a282a1b52b07dd5a65b58948a07dae32b00"),
    ).toBe(true);
  });
});
