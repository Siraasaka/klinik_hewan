import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { verifyTurnstile } from "./turnstile";

const HOST = "klinik-hewan-blue.vercel.app";

function mockSiteverify(payload: unknown, ok = true) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok,
    status: ok ? 200 : 500,
    json: async () => payload,
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.stubEnv("TURNSTILE_SECRET_KEY", "secret");
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "sitekey");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("verifyTurnstile", () => {
  it("menerima token dengan action dan hostname yang cocok", async () => {
    const fetchMock = mockSiteverify({
      success: true,
      action: "booking",
      hostname: HOST,
    });

    await expect(
      verifyTurnstile({ token: "tok", hostname: HOST, remoteIp: "203.0.113.7" }),
    ).resolves.toBe(true);

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = init.body as URLSearchParams;
    expect(body.get("secret")).toBe("secret");
    expect(body.get("response")).toBe("tok");
    expect(body.get("remoteip")).toBe("203.0.113.7");
  });

  it("menolak action yang berbeda", async () => {
    mockSiteverify({ success: true, action: "login", hostname: HOST });
    await expect(verifyTurnstile({ token: "tok", hostname: HOST })).resolves.toBe(false);
  });

  it("menolak hostname yang berbeda", async () => {
    mockSiteverify({ success: true, action: "booking", hostname: "evil.example" });
    await expect(verifyTurnstile({ token: "tok", hostname: HOST })).resolves.toBe(false);
  });

  it("menolak token kosong tanpa memanggil siteverify", async () => {
    const fetchMock = mockSiteverify({
      success: true,
      action: "booking",
      hostname: HOST,
    });
    await expect(verifyTurnstile({ token: null, hostname: HOST })).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("menolak respons HTTP gagal", async () => {
    mockSiteverify({}, false);
    await expect(verifyTurnstile({ token: "tok", hostname: HOST })).resolves.toBe(false);
  });

  it("melewati verifikasi di dev bila secret belum diisi", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    await expect(verifyTurnstile({ token: null, hostname: HOST })).resolves.toBe(true);
  });

  it("gagal-tertutup di produksi bila widget aktif tanpa secret", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    vi.stubEnv("NODE_ENV", "production");
    await expect(verifyTurnstile({ token: "tok", hostname: HOST })).resolves.toBe(false);
  });
});
