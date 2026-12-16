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
