import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { useState } from "react";
import type { LegalDocumentView, OpenApiOperations } from "@undugu/contracts";
import { MobileLegalConsent } from "@undugu/ui-kit";

type Acceptance =
  OpenApiOperations["/api/v1/auth/register"]["post"]["requestBody"]["legal_acceptances"];
const document: LegalDocumentView = {
  id: "00000000-0000-4000-8000-000000000001",
  document_type: "privacy_policy",
  title: "Privacy policy",
  version: "2026-1",
  content_hash: "a".repeat(64),
  published_at: "2026-11-01T00:00:00Z",
  content:
    "Complete canonical privacy content. Nothing is omitted from the reader.",
};
export function consentPresentation() {
  it("keeps consent compact, exposes full text on demand and accepts only the exact document tuple", async () => {
    const changed = jest.fn();
    function Consent() {
      const [value, setValue] = useState<Acceptance>([]);
      return (
        <MobileLegalConsent
          documents={[document]}
          value={value}
          onChange={(next) => {
            changed(next);
            setValue(next);
          }}
        />
      );
    }
    const screen = await render(<Consent />);
    expect(screen.queryByText(document.content)).toBeNull();
    await fireEvent.press(
      screen.getByRole("button", { name: "Read Privacy policy" }),
    );
    expect(screen.getByText(document.content)).toBeTruthy();
    expect(changed).not.toHaveBeenCalled();
    await fireEvent.press(
      screen.getByRole("button", { name: "Close Privacy policy" }),
    );
    expect(screen.queryByText(document.content)).toBeNull();
    await fireEvent.press(
      screen.getByRole("checkbox", {
        name: "Accept Privacy policy, version 2026-1",
      }),
    );
    expect(changed).toHaveBeenLastCalledWith([
      {
        document_id: document.id,
        document_type: document.document_type,
        version: document.version,
        content_hash: document.content_hash,
        accepted: true,
      },
    ]);
  });
  it("requires explicit acceptance again for replacement legal content", async () => {
    const changed = jest.fn();
    const accepted: Acceptance = [
      {
        document_id: document.id,
        document_type: document.document_type,
        version: document.version,
        content_hash: document.content_hash,
        accepted: true,
      },
    ];
    const screen = await render(
      <MobileLegalConsent
        documents={[document]}
        value={accepted}
        onChange={changed}
      />,
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Read Privacy policy" }),
    );
    await screen.rerender(
      <MobileLegalConsent
        documents={[
          {
            ...document,
            version: "2026-2",
            content_hash: "b".repeat(64),
            content: "Updated canonical content.",
          },
        ]}
        value={accepted}
        onChange={changed}
      />,
    );
    await waitFor(() =>
      expect(
        screen.getByRole("checkbox", {
          name: "Accept Privacy policy, version 2026-2",
        }).props.accessibilityState.checked,
      ).toBe(false),
    );
    expect(screen.queryByText(document.content)).toBeNull();
    expect(screen.queryByText("Updated canonical content.")).toBeNull();
    expect(changed).not.toHaveBeenCalled();
  });
}
