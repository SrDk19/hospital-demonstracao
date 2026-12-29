import { riskLabels } from "@/lib/labels";
import type { Risk } from "@/lib/types";

export function RiskBadge({ risk }: { risk: Risk }) {
  return <span className="risk" data-risk={risk}>{riskLabels[risk].color}</span>;
}
