import { useAppearance, type Theme } from "./theme";

export function ClassicAppearance() {
  const [theme,chooseTheme]=useAppearance();
  return <label className="classic-appearance">Appearance
    <select value={theme} onChange={event=>chooseTheme(event.target.value as Theme)}>
      <option value="light">Light</option>
      <option value="dark">Dark</option>
      <option value="system">System</option>
    </select>
  </label>;
}
