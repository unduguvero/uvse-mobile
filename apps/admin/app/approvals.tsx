import { BusinessRoute } from "../src/business-route";

export default function Screen() {
  return (
    <BusinessRoute screen="finance" initialFinanceAction="approvals" />
  );
}
