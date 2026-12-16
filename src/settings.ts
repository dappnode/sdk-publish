import {
  DEFAULT_IPFS_GATEWAY,
  DEFAULT_PROPAGATION_URL,
  LEGACY_IPFS_GATEWAY,
} from "params";

const ipfsApiUrlsKey = "ipfs-api-urls";

export function readIpfsApiUrls(): string {
  return localStorage.getItem(ipfsApiUrlsKey) ?? "";
}

export function writeIpfsApiUrls(ipfsApiUrls: string): void {
  localStorage.setItem(ipfsApiUrlsKey, ipfsApiUrls);
}

const ipfsGatewayUrlKey = "ipfs-gateway-urls";

export function readIpfsGatewayUrl(): string {
  const storedGateway = localStorage.getItem(ipfsGatewayUrlKey) ?? "";
  // Overwrite legacy gateway with the new default
  if (storedGateway === LEGACY_IPFS_GATEWAY) {
    writeIpfsGatewayUrl(DEFAULT_IPFS_GATEWAY);
    return DEFAULT_IPFS_GATEWAY;
  }
  return storedGateway;
}

export function writeIpfsGatewayUrl(ipfsGatewayUrl: string): void {
  localStorage.setItem(ipfsGatewayUrlKey, ipfsGatewayUrl);
}
/**
 * `ipfsApiUrls` is a multiline newline separated list of IPFS URLs
 */
export function parseIpfsUrls(ipfsApiUrls: string): string[] {
  return ipfsApiUrls
    .trim()
    .split("\n")
    .map((row) => row.trim())
    .filter((row) => row);
}

const propagationUrlKey = "propagation-url";

export function readPropagationUrl(): string {
  return localStorage.getItem(propagationUrlKey) ?? DEFAULT_PROPAGATION_URL;
}

export function writePropagationUrl(propagationUrl: string): void {
  localStorage.setItem(propagationUrlKey, propagationUrl);
}

const propagationApiKeyKey = "propagation-api-key";

export function readPropagationApiKey(): string {
  return localStorage.getItem(propagationApiKeyKey) ?? "";
}

export function writePropagationApiKey(apiKey: string): void {
  localStorage.setItem(propagationApiKeyKey, apiKey);
}

const safeApiKeyKey = "safe-api-key";
/** Fired on window when the Safe API key is saved, to update open views */
export const SAFE_API_KEY_CHANGE_EVENT = "safe-api-key-change";

/**
 * Safe Transaction Service API key built into the page at build time. It is
 * public: anyone can read it from the bundle. It only spends the quota of the
 * Safe developer account it belongs to and gives no control over any Safe
 * (proposals still need an owner or delegate signature). Use a key from an
 * account dedicated to this app, with an expiry, and rotate it.
 */
export const BUILT_IN_SAFE_API_KEY = process.env.REACT_APP_SAFE_API_KEY ?? "";

/**
 * API key of the Safe Transaction Service, to propose to a Safe: the key saved
 * by the user, or else the built-in key
 */
export function readSafeApiKey(): string {
  return readStoredSafeApiKey() || BUILT_IN_SAFE_API_KEY;
}

/** The Safe API key saved by the user only, without the built-in fallback */
export function readStoredSafeApiKey(): string {
  return localStorage.getItem(safeApiKeyKey) ?? "";
}

export function writeSafeApiKey(apiKey: string): void {
  localStorage.setItem(safeApiKeyKey, apiKey);
  window.dispatchEvent(new Event(SAFE_API_KEY_CHANGE_EVENT));
}
