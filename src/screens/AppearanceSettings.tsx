import { Segments } from "../components/Segments.tsx";
import { useTheme } from "../theme/theme.ts";
import { Option } from "./Settings.tsx";

export function AppearanceSettings() {
  const theme = useTheme();
  return (
    <Option name="Look">
      <Segments
        label="Look"
        choices={[
          { value: "dark", name: "Dark" },
          { value: "light", name: "Light" },
        ]}
        chosen={theme.theme}
        onChoose={(look) => theme.choose(look)}
      />
    </Option>
  );
}
