import { View } from "react-native";
import { colours } from "./ui";

// A plain bar for a 0-100 mastery score. No colours that read as pass or fail.
export function ScoreBar({ score }: { score: number | null }) {
  return (
    <View
      accessibilityLabel={score === null ? "Not started" : `${score} out of 100`}
      style={{ height: 10, borderRadius: 5, backgroundColor: "#E2E8F0", overflow: "hidden" }}
    >
      <View style={{ width: `${score ?? 0}%`, height: "100%", backgroundColor: colours.brand }} />
    </View>
  );
}
