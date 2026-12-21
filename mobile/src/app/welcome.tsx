import { router } from "expo-router";
import { View } from "react-native";
import { TutorAvatar } from "@/components/avatar";
import { Button, P, Screen } from "@/components/ui";

export default function Welcome() {
  return (
    <Screen title="Markwise">
      <View style={{ alignItems: "center" }}>
        <TutorAvatar
          look={{ shape: "round", ears: "tufts", skin: "#6366F1", accent: "#E0E7FF", eye: "#1E1B4B" }}
          size={160}
          label="A Markwise AI tutor character"
        />
      </View>
      <P>Spoken lessons with an AI tutor that follows your exam board, leads every lesson and reports progress each week.</P>
      <Button label="I'm a parent or an adult learner" onPress={() => router.push("/sign-in")} />
      <Button label="I'm a student with a username and PIN" variant="secondary" onPress={() => router.push("/child-login")} />
      <P muted>Students under 18 get their login from a parent. Markwise is an AI tutor, not a person.</P>
    </Screen>
  );
}
