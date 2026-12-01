export async function renderPrivatePdfPage(data: ArrayBuffer, page: number) {
  const { requireOptionalNativeModule } = await import("expo");
  const renderer = requireOptionalNativeModule<{
    renderPage(document: ArrayBuffer, index: number): Promise<string>;
  }>("UvsePrivateKycPdf");
  if (!renderer) throw new Error("Private PDF preview is unavailable in this build.");
  return `data:image/png;base64,${await renderer.renderPage(data, page)}`;
}
