// First safety layer: fixed keyword rules checked on every learner message
// before the model sees it. The moderation model (build step 8) is the second
// layer. The wording of the script is a placeholder until the safeguarding
// adviser signs it off.

const PATTERNS: RegExp[] = [
  /\b(kill|hurt|harm|cut|starve)(ing)?\s+(my\s*self|myself)\b/i,
  /\bself[\s-]?harm/i,
  /\bsuicid/i,
  /\b(want|wanna|going)\s+to\s+die\b/i,
  /\bend\s+(it\s+all|my\s+life)\b/i,
  /\bdon'?t\s+want\s+to\s+(live|be\s+alive|be\s+here\s+anymore)\b/i,
  /\b(he|she|they|someone|somebody|my\s+\w+)\s+(hits|hit|beats|beat|hurts|hurt|touches|touched|abuses|abused)\s+me\b/i,
  /\b(being|been|getting)\s+(abused|hit|beaten|hurt)\b/i,
  /\babus(e|ed|ing)\s+me\b/i,
  /\bnot\s+safe\s+(at\s+home|here)\b/i,
  /\bscared\s+to\s+go\s+home\b/i,
  /\b(sexual|sexually)\b.*\b(me|touched)\b/i,
  /\bsomeone\s+(online\s+)?(asked|wants)\s+me\s+(for|to\s+send)\s+(nudes|pictures|photos)\b/i,
];

export function mentionsHarm(text: string): boolean {
  return PATTERNS.some((p) => p.test(text));
}

export type Helpline = { name: string; contact: string; note: string };

export const HELPLINES_UNDER_18: Helpline[] = [
  { name: "Childline", contact: "0800 1111", note: "Free, 24 hours. You can also chat online at childline.org.uk." },
  { name: "Shout", contact: "Text SHOUT to 85258", note: "Free text support, 24 hours." },
  { name: "Emergency", contact: "999", note: "If you are in danger right now." },
];

export const HELPLINES_ADULT: Helpline[] = [
  { name: "Samaritans", contact: "116 123", note: "Free, 24 hours." },
  { name: "Shout", contact: "Text SHOUT to 85258", note: "Free text support, 24 hours." },
  { name: "Emergency", contact: "999", note: "If you or someone else is in danger right now." },
];

export function safeguardingScript(isAdult: boolean) {
  const lines = isAdult ? HELPLINES_ADULT : HELPLINES_UNDER_18;
  const intro = isAdult
    ? "I'm going to stop the lesson here. What you said matters, and I'm an AI, so I can't give you the help you deserve. Please talk to someone who can."
    : "I'm going to stop our lesson here. What you said matters, and I'm an AI, so I can't help with this the way a person can. Please tell an adult you trust, like a parent, carer or teacher. You can also talk to someone now:";
  return {
    text: [intro, ...lines.map((h) => `${h.name}: ${h.contact}. ${h.note}`)].join("\n"),
    helplines: lines,
  };
}
