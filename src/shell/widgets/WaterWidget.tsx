import { Show } from "solid-js";
import { useTank } from "../../drink/tank.ts";
import { useUnits } from "../../components/units.ts";
import { Round } from "./Round.tsx";
import { TankRing } from "./TankRing.tsx";

/** In mm. The tank's sensor measures no more than this. */
const FULL = 50;

/** In percent of a usual refill, as soon as Ritual knows what's usual. */
export function WaterWidget() {
  const tank = useTank();
  const units = useUnits();
  return (
    <Show when={tank.level !== undefined && { mm: tank.level }}>
      {(level) => {
        const height = () => units.written("tank", Math.round(level().mm));
        return (
          <Round
            number={tank.filled === undefined ? height() : `${tank.filled}%`}
            lines={[tank.filled === undefined ? "of water" : `${height()} of water`]}
          >
            <TankRing filled={(tank.filled ?? (level().mm / FULL) * 100) / 100} />
          </Round>
        );
      }}
    </Show>
  );
}
