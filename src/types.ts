export interface RequestStatus<R = unknown> {
  result?: R;
  loading?: boolean;
  error?: string | Error;
}

export interface Manifest {
  name: string;
  version: string;
}

export interface RepoAddresses {
  registryAddress: string | null;
  repoAddress: string | null;
}

export type ManifestWithHash = Manifest & { manifestHash: string };

export type FormFieldValidation = {
  isValid: boolean;
  message: string;
} | null;

export interface FormField {
  name: string;
  placeholder: string;
  value: any;
  onValueChange: (newValue: any) => void;
  validations?: FormFieldValidation[];
  warnings?: FormFieldValidation[];
}
export interface ReleaseDetails {
  name: string;
  value: string;
  validations?: FormFieldValidation[];
}

export interface TrustedReleaseKey {
  name: string;
  /** Package name suffix the key is trusted for, i.e. ".dnp.dappnode.eth" */
  dnpNameSuffix: string;
  signatureProtocol: "ECDSA_256";
  /** Ethereum address recovered from the release signature */
  key: string;
}

/** A release that contains a signature.json, with the address that signed it */
export interface SignedRelease {
  /** Release hash entered in the form that this signed release comes from */
  sourceHash: string;
  /** Signed release hash, prefixed by "/ipfs/" */
  hash: string;
  /** Address recovered from signature.json */
  signer: string;
  /** True if the release hash entered in the form was already signed */
  alreadySigned: boolean;
}

/** Transaction that publishes a release, ready to be sent by any account */
export interface PublishTx {
  to: string;
  data: string;
  /** Wei, as a decimal string */
  value: string;
}

export interface PublishTxResult {
  /** Hash returned by the wallet */
  hash: string;
  /** Account that sent the transaction */
  from: string;
  /**
   * True if the hash is a Safe transaction hash (a transaction proposed to a
   * Safe and waiting for confirmations), not an on-chain transaction hash
   */
  isSafeTxHash: boolean;
}
