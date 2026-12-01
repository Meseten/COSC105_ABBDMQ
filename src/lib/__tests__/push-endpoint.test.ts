import { describe, expect, it } from "vitest";
import { isSafePushEndpoint } from "../push-endpoint";

describe("isSafePushEndpoint", () => {
  it("accepts the browser push services", () => {
    expect(isSafePushEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(
      isSafePushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/abc"),
    ).toBe(true);
    expect(isSafePushEndpoint("https://wns2-par02p.notify.windows.com/w/?token=abc")).toBe(
      true,
    );
    expect(isSafePushEndpoint("https://web.push.apple.com/abc")).toBe(true);
  });

  it("rejects internal, plaintext, and lookalike endpoints", () => {
    expect(isSafePushEndpoint("http://fcm.googleapis.com/fcm/send/abc")).toBe(false);
    expect(isSafePushEndpoint("https://localhost/push")).toBe(false);
    expect(isSafePushEndpoint("https://127.0.0.1/push")).toBe(false);
    expect(isSafePushEndpoint("https://169.254.169.254/latest/meta-data")).toBe(false);
    expect(isSafePushEndpoint("https://fcm.googleapis.com:8443/push")).toBe(false);
    expect(isSafePushEndpoint("https://user:pass@fcm.googleapis.com/push")).toBe(false);
    expect(isSafePushEndpoint("https://notify.windows.com.evil.test/push")).toBe(false);
    expect(isSafePushEndpoint("not a url")).toBe(false);
  });
});