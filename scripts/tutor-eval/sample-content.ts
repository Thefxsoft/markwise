// Sample GCSE Maths content, written for Markwise (original, not exam board
// material). For development and for the tutor rules test only: real content
// must be written and checked by teachers in the admin screens.

export type SampleQuestion = {
  key: string;
  difficulty: "easy" | "medium" | "exam";
  body: string;
  answer: string;
  solution: string;
  hints: string[];
  marks: number;
  mark_scheme: { code: string; text: string }[];
};

export type SampleTopic = {
  spec_ref: string;
  title: string;
  explanation_first: string;
  explanation_revision: string;
  worked_examples: { title: string; body: string }[];
  common_mistakes: { title: string; body: string; correction: string }[];
  questions: SampleQuestion[];
};

export const SAMPLE_TOPIC: SampleTopic = {
  spec_ref: "SAMPLE-N8",
  title: "Adding and subtracting fractions",
  explanation_first:
    "To add or subtract fractions, the pieces must be the same size, so the bottom numbers (denominators) must match. " +
    "If they don't, find a common denominator: a number both denominators go into. The lowest common multiple keeps the numbers small. " +
    "Change each fraction to an equivalent fraction with that denominator by multiplying its top and bottom by the same number. " +
    "Then add or subtract the top numbers (numerators) only, keep the denominator, and simplify if you can.",
  explanation_revision:
    "Same denominators: add or subtract the numerators. Different denominators: rewrite both over the lowest common multiple first, then combine the numerators and simplify. " +
    "For mixed numbers, either turn them into improper fractions first, or deal with whole numbers and fractions separately.",
  worked_examples: [
    {
      title: "1/3 + 1/4",
      body: "Step 1: Denominators are 3 and 4. The lowest common multiple is 12.\nStep 2: 1/3 = 4/12 (multiply top and bottom by 4).\nStep 3: 1/4 = 3/12 (multiply top and bottom by 3).\nStep 4: 4/12 + 3/12 = 7/12.\nStep 5: 7 and 12 share no factor, so the answer is 7/12.",
    },
    {
      title: "5/6 − 1/4",
      body: "Step 1: Denominators are 6 and 4. The lowest common multiple is 12.\nStep 2: 5/6 = 10/12.\nStep 3: 1/4 = 3/12.\nStep 4: 10/12 − 3/12 = 7/12.\nStep 5: Already in simplest form: 7/12.",
    },
  ],
  common_mistakes: [
    {
      title: "Adding the denominators",
      body: "Adding tops and bottoms, e.g. 1/3 + 1/4 = 2/7.",
      correction: "The denominator says what size the pieces are. Make the pieces the same size first, then add only the numerators.",
    },
    {
      title: "Changing only the denominator",
      body: "Writing 1/3 as 1/12 when changing to twelfths.",
      correction: "Whatever you multiply the bottom by, multiply the top by the same number: 1/3 = 4/12.",
    },
  ],
  questions: [
    {
      key: "q1",
      difficulty: "easy",
      body: "Work out 2/9 + 5/9.",
      answer: "7/9",
      solution: "Step 1: The denominators are the same.\nStep 2: Add the numerators: 2 + 5 = 7.\nStep 3: 7/9.",
      hints: ["Are the denominators already the same?", "Add just the top numbers and keep the 9."],
      marks: 1,
      mark_scheme: [{ code: "B1", text: "7/9" }],
    },
    {
      key: "q2",
      difficulty: "easy",
      body: "Work out 1/2 + 1/6.",
      answer: "2/3",
      solution: "Step 1: Common denominator 6.\nStep 2: 1/2 = 3/6.\nStep 3: 3/6 + 1/6 = 4/6.\nStep 4: Simplify: 4/6 = 2/3.",
      hints: ["What number do 2 and 6 both go into?", "Write 1/2 as sixths, then add. Can your answer be simplified?"],
      marks: 2,
      mark_scheme: [
        { code: "M1", text: "Correct common denominator, e.g. 3/6 + 1/6" },
        { code: "A1", text: "2/3 (accept 4/6)" },
      ],
    },
    {
      key: "q3",
      difficulty: "medium",
      body: "Work out 3/4 − 2/5.",
      answer: "7/20",
      solution: "Step 1: Common denominator 20.\nStep 2: 3/4 = 15/20.\nStep 3: 2/5 = 8/20.\nStep 4: 15/20 − 8/20 = 7/20.",
      hints: ["Find the lowest common multiple of 4 and 5.", "Write both fractions as twentieths."],
      marks: 2,
      mark_scheme: [
        { code: "M1", text: "15/20 − 8/20 or equivalent" },
        { code: "A1", text: "7/20" },
      ],
    },
    {
      key: "q4",
      difficulty: "medium",
      body: "Work out 2/3 + 3/8. Give your answer as a mixed number.",
      answer: "1 1/24",
      solution: "Step 1: Common denominator 24.\nStep 2: 2/3 = 16/24 and 3/8 = 9/24.\nStep 3: 16/24 + 9/24 = 25/24.\nStep 4: 25/24 = 1 1/24.",
      hints: ["The lowest common multiple of 3 and 8 is 24.", "Your answer will be more than 1. How many 24ths make a whole?"],
      marks: 2,
      mark_scheme: [
        { code: "M1", text: "16/24 + 9/24" },
        { code: "A1", text: "1 1/24" },
      ],
    },
    {
      key: "q5",
      difficulty: "exam",
      body: "Sam spends 1/4 of their money on travel and 2/5 on food. What fraction of their money is left?",
      answer: "7/20",
      solution: "Step 1: Spent 1/4 + 2/5 = 5/20 + 8/20 = 13/20.\nStep 2: Left = 1 − 13/20 = 20/20 − 13/20 = 7/20.",
      hints: ["First work out the total fraction spent.", "All the money is 1 whole, or 20/20."],
      marks: 3,
      mark_scheme: [
        { code: "M1", text: "Common denominator for 1/4 and 2/5" },
        { code: "M1", text: "1 − 13/20 or equivalent" },
        { code: "A1", text: "7/20" },
      ],
    },
    {
      key: "q6",
      difficulty: "exam",
      body: "Work out 2 1/3 − 1 3/4.",
      answer: "7/12",
      solution: "Step 1: As improper fractions: 2 1/3 = 7/3 and 1 3/4 = 7/4.\nStep 2: Common denominator 12: 28/12 − 21/12.\nStep 3: 7/12.",
      hints: ["Turn both mixed numbers into improper fractions.", "Use 12 as the common denominator."],
      marks: 3,
      mark_scheme: [
        { code: "M1", text: "7/3 and 7/4 or equivalent" },
        { code: "M1", text: "28/12 − 21/12" },
        { code: "A1", text: "7/12" },
      ],
    },
  ],
};
