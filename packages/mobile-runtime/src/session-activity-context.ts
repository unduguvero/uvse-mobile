import { createContext, useContext } from "react";

export const MobileSessionActivityContext = createContext<() => void>(
  () => undefined,
);

export function useMobileSessionActivity() {
  return useContext(MobileSessionActivityContext);
}
