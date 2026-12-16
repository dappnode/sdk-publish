import { TrustedReleaseKey } from "types";

// IPFS
//export const DEFAULT_IPFS_GATEWAY = "https://ipfs.io";
//export const DEFAULT_IPFS_GATEWAY = "https://cloudflare-ipfs.com";
export const DEFAULT_IPFS_GATEWAY = "https://ipfs-gateway-dev.dappnode.net";
export const DEFAULT_IPFS_API = "https://api.ipfs.dappnode.io/";
export const LEGACY_IPFS_GATEWAY = "https://gateway-dev.ipfs.dappnode.io";

export const SDK_GUIDE_LINK =
  "https://github.com/dappnode/DAppNodeSDK/wiki/DAppNode-SDK-tutorial";
export const SDK_INSTALL_URL = "https://github.com/dappnode/DAppNodeSDK";

export const signatureFileName = "signature.json";
export const manifestFileName = "dappnode_package.json";

// Propagation
export const DEFAULT_PROPAGATION_URL =
  process.env.REACT_APP_PROPAGATION_URL || "https://bot.dappnode.net";

// Role checked by Repo.newVersion. DAppNode APM repos use bytes32(1) instead of
// keccak256("CREATE_VERSION_ROLE"); Repo.CREATE_VERSION_ROLE() returns this value.
export const CREATE_VERSION_ROLE =
  "0x0000000000000000000000000000000000000000000000000000000000000001";

// Safe{Wallet} web app, used to link to a Safe's transaction queue (mainnet)
export const SAFE_APP_URL = "https://app.safe.global";
export const SAFE_MAINNET_PREFIX = "eth";
// Safe{Wallet} Transaction Builder app, opened inside a Safe to import a batch
export const SAFE_TX_BUILDER_APP_URL =
  "https://apps-portal.safe.global/tx-builder";

// Release signing keys trusted by default by the DAppNode dappmanager. A
// release whose signature.json recovers to one of these keys (for a package
// name ending in the matching suffix) is shown as signed by a known key.
//
// Copied verbatim (keys and names) from DEFAULT_RELEASE_TRUSTED_KEYS in
// packages/params/src/params.ts of github.com/dappnode/DNP_DAPPMANAGER,
// branch develop at commit fbdb78024bdd4782d27f1c70fcb8126adde34d6f.
// Keep in sync when the dappmanager list changes.
export const DEFAULT_RELEASE_TRUSTED_KEYS: TrustedReleaseKey[] = [
  {
    name: "DAppNode Association (dnp)",
    dnpNameSuffix: ".dnp.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0xf35960302a07022aba880dffaec2fdd64d5bf1c1",
  },
  {
    name: "DAppNode Association (public)",
    dnpNameSuffix: ".public.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0xf35960302a07022aba880dffaec2fdd64d5bf1c1",
  },
  {
    name: "Nethermind Ethereum client team (public)",
    dnpNameSuffix: ".public.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0xA6264173430bd3FdFF7414c617CBa299d85661E6",
  },
  {
    name: "Nethermind Ethereum client team (dnp)",
    dnpNameSuffix: ".dnp.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0xA6264173430bd3FdFF7414c617CBa299d85661E6",
  },
  {
    name: "Lodestar Ethereum consensus client team",
    dnpNameSuffix: ".dnp.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0x9D055dd23de15114EC95921208c741873eDE8558",
  },
  {
    name: "ETC Cooperative",
    dnpNameSuffix: ".public.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0xfB737B2bb2067C3f9E1448AA2D70D32Db4fb51C4",
  },
  {
    name: "Besu Ethereum client team (public)",
    dnpNameSuffix: ".public.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0xD88457e1B6e304900190b4a74f3c7D9a89896dBA",
  },
  {
    name: "Besu Ethereum client team (dnp)",
    dnpNameSuffix: ".dnp.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0xD88457e1B6e304900190b4a74f3c7D9a89896dBA",
  },
  {
    name: "Mgarciate",
    dnpNameSuffix: ".public.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0x86C4C5D83Ae936d32Ce46E8F256eC382A4F111d6",
  },
  {
    name: "Mgarciate",
    dnpNameSuffix: ".dnp.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0x86C4C5D83Ae936d32Ce46E8F256eC382A4F111d6",
  },
  {
    name: "HOPR Team",
    dnpNameSuffix: ".public.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0x7305356ad936A06c4ea5DF45AD5E5C3ff9Db818E",
  },
  {
    name: "Gnosis Team",
    dnpNameSuffix: ".dnp.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0x2BdB9b9b477268C1e7C04459F79DCc22401BBcd1",
  },
  {
    name: "Blockswap Labs",
    dnpNameSuffix: ".public.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0xF84eeDc34257018Ba77353b9F5b3e11AeAeecC2a",
  },
  {
    name: "LUKSO Team",
    dnpNameSuffix: ".dnp.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0x6109dcd72b8a2485A5b3Ac4E76965159e9893aB7",
  },
  {
    name: "Lighthouse Team",
    dnpNameSuffix: ".dnp.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0xad734Bef91920621B3D2cb30E0f65461e324647E",
  },
  {
    name: "Swarm Team",
    dnpNameSuffix: ".dnp.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0xFE94943bC26289a6682141353dA9bb72f716F5F6",
  },
  {
    name: "Aztec",
    dnpNameSuffix: ".dnp.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0x8ed550F2C7532541dd8CB5efA250e067EABB1B18",
  },
  {
    name: "Bertho - Nektar Network",
    dnpNameSuffix: ".public.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0x837a04322815b008c3e60c864bd5712e1da468b0",
  },
  {
    name: "Shutter Network",
    dnpNameSuffix: ".dnp.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0x30eFb96763f07892d0E2f7E900c672d43A202E61",
  },
  {
    name: "ethPandaOps",
    dnpNameSuffix: ".public.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0x67e5fEB0F1d184cC189614d8903ABcadD677c1E0",
  },
  {
    name: "Dappnode Association - Pol (dnp)",
    dnpNameSuffix: ".dnp.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0x18eE60706Ed150f6E21D020C1Cede55E4267f409",
  },
  {
    name: "Dappnode Association - Pol (public)",
    dnpNameSuffix: ".public.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0x18eE60706Ed150f6E21D020C1Cede55E4267f409",
  },
  {
    name: "Dappnode Association - Luka (dnp)",
    dnpNameSuffix: ".dnp.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0xF9E77a0537338f8394Aec2Ea9d0273E5Cd4F66dc",
  },
  {
    name: "Dappnode Association - Luka (public)",
    dnpNameSuffix: ".public.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0xF9E77a0537338f8394Aec2Ea9d0273E5Cd4F66dc",
  },
  {
    name: "Chainnodes",
    dnpNameSuffix: ".dnp.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0x174ebad9bcd1B431e32c488064d30737427b982A",
  },
  {
    name: "Chainnodes",
    dnpNameSuffix: ".public.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0x174ebad9bcd1B431e32c488064d30737427b982A",
  },
  {
    name: "Chuy Garcia",
    dnpNameSuffix: ".dnp.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0xB22981bA3FE1De2325935c91a3B717168fB86714",
  },
  {
    name: "Chuy Garcia",
    dnpNameSuffix: ".public.dappnode.eth",
    signatureProtocol: "ECDSA_256",
    key: "0xB22981bA3FE1De2325935c91a3B717168fB86714",
  },
];
