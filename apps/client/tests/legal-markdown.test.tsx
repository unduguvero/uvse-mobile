import { fireEvent, render } from "@testing-library/react-native";
import { Linking } from "react-native";
import { LegalMarkdown } from "../../../packages/mobile-runtime/src/legal-markdown";

afterEach(() => jest.restoreAllMocks());

test("renders the legal document with native headings, readable lists and table cells", async () => {
  const screen = await render(<LegalMarkdown content={[
    "# Terms of Service",
    "",
    "## Cooperation",
    "",
    "Legal **notice** and *reasonable use*.",
    "",
    "- Read your agreement",
    "- Keep a copy",
    "",
    "3. Ask a question",
    "4. Update your profile",
    "",
    "| Category | Description |",
    "| --- | --- |",
    "| Notices | Email |",
  ].join("\n")} />);

  expect(screen.getByRole("header", { name: "Terms of Service" })).toBeTruthy();
  expect(screen.getByRole("header", { name: "Cooperation" })).toBeTruthy();
  expect(screen.getByText("notice")).toHaveStyle({ fontWeight: "700" });
  expect(screen.getByText("reasonable use")).toHaveStyle({ fontStyle: "italic" });
  expect(screen.getByText("Read your agreement")).toBeTruthy();
  expect(screen.getByText("3.")).toBeTruthy();
  expect(screen.getByText("4.")).toBeTruthy();
  expect(screen.getByText("Update your profile")).toBeTruthy();
  expect(screen.getByText("Description")).toBeTruthy();
  expect(screen.getByText("Email")).toBeTruthy();
  expect(screen.queryByText(/\*\*notice\*\*/)).toBeNull();
});

test("opens approved contact links only on request and leaves unsafe markup inert", async () => {
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  const screen = await render(<LegalMarkdown content={[
    "Read [the public policy](https://example.test/privacy) or [write to privacy](mailto:privacy@example.test).",
    "",
    "[Unsafe scheme](javascript:untrusted) and [ambiguous destination](https://example.test@bad.example/) and [invalid recipient](mailto:untrusted).",
    "",
    '<img src="https://bad.example/track">',
  ].join("\n")} />);

  expect(open).not.toHaveBeenCalled();
  expect(screen.getAllByRole("link")).toHaveLength(2);
  expect(screen.getByText("Unsafe scheme and ambiguous destination and invalid recipient.")).toBeTruthy();
  await fireEvent.press(screen.getByRole("link", { name: "the public policy" }));
  await fireEvent.press(screen.getByRole("link", { name: "write to privacy" }));
  expect(open.mock.calls).toEqual([["https://example.test/privacy"], ["mailto:privacy@example.test"]]);
});
