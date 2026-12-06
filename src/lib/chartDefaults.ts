// App-wide defaults for chart tooltips (recharts): "Fees: 0.39" rather than
// "Fees : 0.39", and a short fade. Their look is themed in index.css.
import { Tooltip } from "recharts";

const T = Tooltip as unknown as { defaultProps?: Record<string, unknown> };
T.defaultProps = { ...(T.defaultProps ?? {}), separator: ": ", animationDuration: 150, animationEasing: "ease-out" };
