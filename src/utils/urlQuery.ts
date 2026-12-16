/**
 * Parses url params into an object
 * Sample params:
 * - timeapp.public.dappnode.eth
 * - 0.1.16
 * - /ipfs/QmSDgpiHco5yXdyVTfhKxr3aiJ82ynz8V14QcGKicM3rVh
 * @param params
 * @returns
 */
export const parseUrlQuery = (params = "") => {
  if (params.startsWith("?")) params = params.slice(1);
  return params.split("&").reduce((obj: { [key: string]: string }, pair) => {
    const [key, value] = pair.split("=");
    obj[key] = decodeURIComponent(value);
    return obj;
  }, {});
};

/**
 * Reverse of parseUrlQuery, such that:
 *   params = stringifyUrlQuery(parseUrlQuery(params))
 * @param obj
 * @returns params
 */
export const stringifyUrlQuery = (obj: { [key: string]: string }) =>
  Object.keys(obj)
    .map((key) => `${key}=${encodeURIComponent(obj[key])}`)
    .join("&");

/**
 * Replaces the URL query of the current page without reloading it, so the link
 * can be shared. Empty values are left out.
 * @param obj
 */
export const replaceUrlQuery = (obj: { [key: string]: string }) => {
  const query = stringifyUrlQuery(
    Object.fromEntries(Object.entries(obj).filter(([, value]) => value)),
  );
  const { pathname, hash } = window.location;
  window.history.replaceState(
    window.history.state,
    "",
    `${pathname}${query ? `?${query}` : ""}${hash}`,
  );
};

/** URL param with the address of the Safe to propose the publish tx to */
export const SAFE_URL_PARAM = "s";

// Query of the page as first loaded. Signing rewrites the query with
// replaceUrlQuery, which drops the params it does not know, such as s.
const initialUrlQuery =
  typeof window === "undefined" ? "" : window.location.search;

/** Safe address in the URL (param s), or in the URL first loaded */
export const getSafeAddressUrlParam = (): string =>
  new URLSearchParams(window.location.search).get(SAFE_URL_PARAM) ||
  new URLSearchParams(initialUrlQuery).get(SAFE_URL_PARAM) ||
  "";

/**
 * Sets one URL param of the current page, keeping the others, without
 * reloading it. An empty value removes the param.
 */
export const setUrlQueryParam = (key: string, value: string) => {
  const query = new URLSearchParams(window.location.search);
  if (value) query.set(key, value);
  else query.delete(key);
  replaceUrlQuery(Object.fromEntries(query.entries()));
};
