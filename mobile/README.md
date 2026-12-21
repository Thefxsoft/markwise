# Markwise app (iPhone and Android)

Expo SDK 58 with Expo Router. The app talks to the Markwise server's `/api/v1` API (see the main README); AI and speech keys never live in the app.

## Run it

```bash
cp .env.example .env.local   # fill in the server URL and the Supabase public values
npm install
npx expo start
```

Microphone streaming (`expo-audio`) and secure storage need a development build, not Expo Go:
`npx expo run:ios` / `npx expo run:android`, or `npx eas-cli@latest build --profile development`.

## Checks

```bash
npm run typecheck
npm run lint
```

## What's here

- `src/app/`: screens. Welcome, sign in and sign up, set-up for a parent or an adult, student PIN login, parent home and add child, learner home, choose your tutor, starting quiz, lesson room with wrap-up.
- `src/lib/api.ts`: calls the API with the signed-in user's token.
- `src/lib/supabase.ts`: sign-in, with tokens in the phone's secure storage.
- `src/lib/audio.ts`: records one spoken turn in memory as 16-bit PCM and plays the tutor's reply. Nothing is written to the phone except the tutor's reply, which is deleted after playing.
- `src/components/avatar.tsx`: the tutor characters, drawn with react-native-svg.

## Not yet in the app

Lesson schedule and push reminders (build step 6), parent reports and transcripts (step 7), subscriptions through Apple and Google with RevenueCat (step 9), privacy tools (step 10), and Sign in with Apple and Google.
