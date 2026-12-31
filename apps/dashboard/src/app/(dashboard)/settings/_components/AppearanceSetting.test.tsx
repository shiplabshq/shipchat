// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { defaultAppearance } from "@repo/core";
import { I18nProvider } from "@/components/i18n-provider";
import { AppearanceSetting } from "./AppearanceSetting";

const m = vi.hoisted(() => ({ active: "light", setTheme: vi.fn() }));
vi.mock("@/components/theme-provider", () => ({
  useTheme: () => ({ preferences: defaultAppearance(m.active), setTheme: m.setTheme }),
}));
let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.clearAllMocks();
  m.active = "light";
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
async function render() {
  await act(async () =>
    root.render(
      <I18nProvider>
        <AppearanceSetting />
      </I18nProvider>,
    ),
  );
}
it("offers only light and dark", async () => {
  await render();
  const radios = [...host.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
  expect(radios.map((input) => input.value)).toEqual(["light", "dark"]);
  expect(radios.find((input) => input.checked)?.value).toBe("light");
  await act(async () => radios.find((input) => input.value === "dark")!.click());
  expect(m.setTheme).toHaveBeenCalledWith("dark");
  expect(host.querySelector("a")).toBeNull();
});
it("allows returning from a custom theme to a preset", async () => {
  m.active = "personal-dim";
  await render();
  expect(host.querySelector("input:checked")).toBeNull();
  await act(async () => host.querySelector<HTMLInputElement>('input[value="dark"]')!.click());
  expect(m.setTheme).toHaveBeenCalledWith("dark");
});
