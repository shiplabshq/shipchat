import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ButtonWithLoader } from "./button-with-loader";

const render = (loading: boolean) =>
  renderToStaticMarkup(<ButtonWithLoader loading={loading} initialText="Sign in" loadingText="Signing in" />);

it("shows only the loader while loading", () => {
  const html = render(true);
  expect(html).toContain("animate-spin");
  expect(html).toContain('aria-label="Signing in"');
  expect(html).toMatch(/disabled=""/);
  expect(html.replace(/<[^>]*>/g, "")).toBe("");
});

it("shows only the text otherwise", () => {
  const html = render(false);
  expect(html).not.toContain("<svg");
  expect(html.replace(/<[^>]*>/g, "")).toBe("Sign in");
});
