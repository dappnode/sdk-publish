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
