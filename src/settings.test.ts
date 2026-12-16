type Settings = typeof import("./settings");

function loadSettings(builtInKey: string | undefined): Settings {
  const previous = process.env.REACT_APP_SAFE_API_KEY;
  if (builtInKey === undefined) delete process.env.REACT_APP_SAFE_API_KEY;
  else process.env.REACT_APP_SAFE_API_KEY = builtInKey;
  let settings: Settings | undefined;
  jest.isolateModules(() => {
    settings = require("./settings");
  });
  if (previous === undefined) delete process.env.REACT_APP_SAFE_API_KEY;
  else process.env.REACT_APP_SAFE_API_KEY = previous;
  if (!settings) throw Error("settings not loaded");
  return settings;
}

describe("readSafeApiKey", () => {
  beforeEach(() => localStorage.clear());

  it("is empty without a saved key nor a built-in key", () => {
    const settings = loadSettings(undefined);
    expect(settings.readSafeApiKey()).toBe("");
  });

  it("falls back to the built-in key when no key is saved", () => {
    const settings = loadSettings("built-in");
    expect(settings.readSafeApiKey()).toBe("built-in");
    expect(settings.readStoredSafeApiKey()).toBe("");
  });

  it("prefers the key saved by the user over the built-in key", () => {
    const settings = loadSettings("built-in");
    settings.writeSafeApiKey("user");
    expect(settings.readSafeApiKey()).toBe("user");
  });

  it("goes back to the built-in key when the saved key is cleared", () => {
    const settings = loadSettings("built-in");
    settings.writeSafeApiKey("user");
    settings.writeSafeApiKey("");
    expect(settings.readSafeApiKey()).toBe("built-in");
  });
});
