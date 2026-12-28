import { Segments } from "../components/Segments.tsx";
import { useKitchen } from "../kitchen/kitchen.ts";
import { Option } from "./Settings.tsx";

export function WaterSettings() {
  const { preferences } = useKitchen();
  return (
    <Option name="Sizes in" about="Mugs, water, and the lines on a pitcher">
      <Segments
        label="Sizes in"
        choices={[
          { value: "oz", name: "oz" },
          { value: "ml", name: "ml" },
        ]}
        chosen={preferences.now.volumeUnit}
        onChoose={(volumeUnit) => preferences.change((now) => ({ ...now, volumeUnit }))}
      />
    </Option>
  );
}
