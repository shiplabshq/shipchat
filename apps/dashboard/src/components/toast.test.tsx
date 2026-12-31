import { beforeEach, describe, expect, it, vi } from "vitest";

const sonner = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast: sonner, Toaster: () => null }));
vi.mock("@/lib/error-reporting", () => ({ reportClientError: vi.fn() }));
vi.mock("@/components/theme-provider", () => ({ useTheme: () => ({ resolvedTheme: "light" }) }));

import { showToast } from "./toast";

beforeEach(() => vi.clearAllMocks());

describe("showToast", () => {
  it("shows the title with the message below it", () => {
    showToast("error", "Deployment failed unexpectedly", "Deploy Error");
    const [title, options] = sonner.error.mock.calls[0]!;
    expect(title).toBe("Deploy Error");
    expect(options.description).toBe("Deployment failed unexpectedly");
  });

  it("shows only the message, with no action button, when there is no title", () => {
    for (const type of ["error", "success", "info"] as const) {
      showToast(type, "Saved");
      const [title, options] = sonner[type].mock.calls[0]!;
      expect(title).toBe("Saved");
      expect(options.description).toBeUndefined();
      expect(options.action).toBeUndefined();
    }
  });

  it("reuses the id of an identical toast", () => {
    showToast("error", "Offline");
    showToast("error", "Offline");
    const [first, second] = sonner.error.mock.calls;
    expect(first![1].id).toBe(second![1].id);
  });
});
