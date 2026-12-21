import { useState } from "react";
import { PanResponder, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Button, colours } from "./ui";

// A place to work things out with a finger. Nothing is saved or sent.
export function Scratchpad({ height = 220 }: { height?: number }) {
  const [paths, setPaths] = useState<string[]>([]);
  const [current, setCurrent] = useState("");

  // The stroke being drawn lives in this closure; state is only for drawing it.
  const [responder] = useState(() => {
    let live = "";
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        const { locationX: x, locationY: y } = e.nativeEvent;
        live = `M${x.toFixed(1)} ${y.toFixed(1)}`;
        setCurrent(live);
      },
      onPanResponderMove: (e) => {
        const { locationX: x, locationY: y } = e.nativeEvent;
        live += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
        setCurrent(live);
      },
      onPanResponderRelease: () => {
        const done = live;
        live = "";
        setCurrent("");
        if (done) setPaths((p) => [...p, done]);
      },
    });
  });

  return (
    <View style={{ gap: 8 }}>
      <View
        {...responder.panHandlers}
        accessibilityLabel="Working area. Draw with your finger. Nothing is saved."
        style={{ height, backgroundColor: "#fff", borderRadius: 12, borderWidth: 1.5, borderColor: colours.line, overflow: "hidden" }}
      >
        <Svg width="100%" height="100%">
          {[...paths, current].filter(Boolean).map((d, i) => (
            <Path key={i} d={d} stroke={colours.ink} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          ))}
        </Svg>
      </View>
      <Button label="Clear" variant="secondary" onPress={() => setPaths([])} />
    </View>
  );
}
