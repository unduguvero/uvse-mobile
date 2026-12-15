import { render, screen } from "@testing-library/react-native";
import { AdminBrandMark, adminBrand } from "../src/admin-brand";

it("uses the light logo for a light theme with undistorted dimensions", async () => {
  await render(<AdminBrandMark mode="light" size={40} />);

  const mark = screen.getByTestId("admin-brand-mark");
  expect(mark.type).toBe("Image");
  expect(mark.props.source).toBe(adminBrand.logo);
  expect(mark.props.resizeMode).toBe("contain");
  expect(mark.props.style).toEqual({ width: 40, height: 40 });
});

it("switches to the dark logo when the resolved theme is dark", async () => {
  await render(<AdminBrandMark mode="dark" size={38} />);

  const mark = screen.getByTestId("admin-brand-mark");
  expect(mark.type).toBe("Image");
  expect(mark.props.source).toBe(adminBrand.logoDark);
  expect(mark.props.resizeMode).toBe("contain");
  expect(mark.props.style).toEqual({ width: 38, height: 38 });
});
