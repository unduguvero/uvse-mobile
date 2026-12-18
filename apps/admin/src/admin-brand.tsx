import type { BrandIdentity } from "@uvse/nativekit/components/people";
import { Image } from "react-native";
import adminBrandLogoDark from "../assets/brand-dark.png";
import adminBrandLogoLight from "../assets/brand-light.png";

export function AdminBrandMark({
  mode,
  size,
}: {
  mode: "light" | "dark";
  size: number;
}) {
  const markSize = Math.floor(size * 0.84);
  return (
    <Image
      accessibilityIgnoresInvertColors
      source={mode === "dark" ? adminBrandLogoDark : adminBrandLogoLight}
      resizeMode="contain"
      style={{ width: markSize, height: markSize }}
      testID="admin-brand-mark"
    />
  );
}

export const adminBrand: BrandIdentity = {
  accessibilityLabel: "Undugu Admin logo",
  logo: adminBrandLogoLight,
  logoDark: adminBrandLogoDark,
  logoRenderer: ({ mode, size }) => <AdminBrandMark mode={mode} size={size} />,
  name: "Undugu Admin",
  shortName: "Undugu Admin",
};
