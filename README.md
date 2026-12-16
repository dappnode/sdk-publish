# SDK Publish

This tool is part of the [DAppNode Software Development Kit
(dappnodesdk)](https://github.com/dappnode/DAppNodeSDK) and allows to sign DAppNode package release transactions
with Metamask.

[Open SDK Pubish web app tool](https://dappnode.github.io/sdk-publish/)

### Pre-filled URL

To generate a pre-filled URL with the parameters to publish a release transaction install [`@dappnode/dappnodesdk`](https://github.com/dappnode/DAppNodeSDK)

Sample URL:

`https://dappnode.github.io/sdk-publish/?r=dappnodesdk.public.dappnode.eth&v=0.1.0&h=%2Fipfs%2FQmeam6LUYonZxNuEa5uCKJmMasVSnnCf3wc7KzUuQBf2Fd&d=0xAb5801a7D398351b8bE11C439e05C5B3259aeC9B`

which has URL search params (URI encoded):

```
r: dappnodesdk.public.dappnode.eth
v: 0.1.0
h: /ipfs/Qmeam6LUYonZxNuEa5uCKJmMasVSnnCf3wc7KzUuQBf2Fd
d: 0xAb5801a7D398351b8bE11C439e05C5B3259aeC9B
```

### Signing and publishing from different accounts

The release must be signed by an externally owned account (EOA): DAppNodes recover the signer of `signature.json` with `ecrecover`, so a Safe or other contract wallet cannot sign. Publishing only needs publish permission on the repo, so it can be done by another account, such as a Safe.

After signing, the page URL carries the signed release hash in `h`. Switch wallets before publishing, or hand that URL to whoever publishes: when `h` is already signed, signing is skipped. The publish step also shows the raw transaction to copy and, when a Safe is involved, a Safe Transaction Builder file to import.

### Proposing to a Safe without switching wallets

When a Safe holds publish permission on the repo, the publish step also offers "Propose to Safe": stay connected with an EOA that is an owner of the Safe, or a delegate (proposer) of one of its owners, sign the Safe transaction in the wallet, and it is added to the Safe's queue for the owners to confirm and execute. Ethereum mainnet only.

The Safe address is prefilled with the first Safe that holds publish permission, or with the URL param `s`:

```
s: <Safe address, i.e. 0x...>
```

Proposals go to the Safe Transaction Service, which needs an API key from the [Safe developer dashboard](https://developer.safe.global). A key can be built into the page by setting `REACT_APP_SAFE_API_KEY` at build time (the deploy workflow reads it from the `REACT_APP_SAFE_API_KEY` repository secret). That key is public, since anyone can read it from the page, but it only spends the quota of its Safe developer account and gives no control over any Safe: use an account dedicated to this app, give the key an expiry and rotate it. Users can override it with their own key as "Safe API Key" in the API Key menu of the header, which is stored in the browser only.

The Safe SDK packages (`@safe-global/api-kit` 4, `@safe-global/protocol-kit` 7) are pinned through `resolutions` to `viem` 2.48.0: newer `viem` versions bundle an `ox` worker pool with a dynamic `import()` that the Create React App build reports as a critical dependency warning, which fails `CI=true` builds.
