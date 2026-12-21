# Store listing: Tutaira

Copy for App Store Connect and Google Play Console. Character limits are noted; every field below fits.
Don't add grade promises or say it replaces a teacher (ASA ruling on tutoring claims, see the brief).

## Names

| Field | Text | Limit |
| --- | --- | --- |
| App Store name | Tutaira: Your AI Tutor | 30 |
| App Store subtitle | Spoken GCSE Maths lessons | 30 |
| Google Play title | Tutaira: Your AI Tutor | 30 |
| Google Play short description | Booked, spoken GCSE Maths lessons with an AI tutor, and a weekly parent report. | 80 |

**Category:** Education (primary), Reference (secondary, App Store). **Not** the Kids category: parents hold the account.

**App Store keywords (100):** `gcse,maths,tutor,revision,aqa,homework help,ai tutor,exam,year 10,year 11,lessons,learning`
(Remove "homework help" if Apple flags it: the tutor teaches methods but won't do work that will be handed in.)

**Promotional text (App Store, 170):** Booked lessons with an AI tutor that follows your child's exam board. Hints, not answers. A report for you every Sunday. 14-day free trial.

## Description (both stores, under 4,000)

Tutaira: Your AI Tutor gives your child booked, spoken lessons with an AI tutor that follows their year, subject and exam board. We're starting with GCSE Maths for AQA, Years 10 and 11.

HOW IT WORKS
• You set the lesson days and times. At lesson time, the tutor starts the lesson.
• Each lesson has a recap, one new idea with a worked example, practice questions and a short quiz.
• When your child is stuck, the tutor gives a hint, then another, then one worked step. It doesn't just hand over the answer.
• Questions and solutions are written by teachers and checked by a second teacher.
• A score for every topic decides what the next lesson covers.

YOUR CHILD'S TUTOR
• Six animated characters and four British voices to choose from.
• Talk, or type if they prefer. Captions are always on, and there's a scratchpad for working.

FOR PARENTS
• A weekly report every Sunday: lessons attended, topics covered, strengths, what needs work and what's next.
• Read the full transcript of every lesson.
• Up to four children on one account, with each extra child at half price.

SAFETY AND PRIVACY
• The tutor always says it's an AI. It never claims to be a friend.
• Every message is checked. If a child mentions harm, the lesson stops, they're shown UK helplines, and a trained person reviews it.
• No lessons between 10pm and 6am, and break reminders.
• No adverts. Data is never sold or used to train AI. Voice recordings are deleted as soon as they are turned into text.
• Export or delete your data any time.

PLANS
Standard: 8 hours of voice lessons a month, plus unlimited typed lessons. Premium: 20 hours of voice lessons a month. Every plan starts with a 14-day free trial. Subscriptions renew automatically unless cancelled at least 24 hours before the end of the period, in your App Store or Google Play settings.

Tutaira is an AI tutor. It doesn't replace a teacher and can't guarantee a grade. Its answers are checked against verified solutions, but it can still make mistakes, so every lesson has a report-a-mistake button.

Terms: https://tutaira.com/terms
Privacy: https://tutaira.com/privacy

## In-app purchases (create in both stores and in RevenueCat)

| Product id | Type | Reference name | Price |
| --- | --- | --- | --- |
| tutaira.standard.monthly | Auto-renewing, group "Plans" | Standard monthly | £24.99, 14-day free trial intro offer |
| tutaira.standard.annual | Auto-renewing, group "Plans" | Standard yearly | 20% off 12 months (closest price point to £239.90) |
| tutaira.premium.monthly | Auto-renewing, group "Plans" | Premium monthly | £44.99, 14-day free trial |
| tutaira.premium.annual | Auto-renewing, group "Plans" | Premium yearly | closest price point to £431.90 |
| tutaira.extrachild.{1,2,3}.monthly / .annual | Auto-renewing, group "Extra children" | 1, 2 or 3 extra children | 50% of the plan, per child |
| tutaira.exampass | Non-renewing | Exam pass | To be set |
| tutaira.voice.5h | Consumable | 5 voice hours | To be set |

On Google Play, give each subscription one base plan (for example `monthly`).

## Age rating answers

The app has no user-to-user contact, no web browsing, no ads, no gambling, and no mature content. The AI chat is moderated and limited to the syllabus. Expect App Store 4+ (declare "AI-generated content"), and Google Play "Everyone" with the Families policy questions answered as "designed for families with parental account".

## Privacy answers (App Store privacy labels and Google Play data safety)

| Data | Collected | Linked to the user | Purpose | Notes |
| --- | --- | --- | --- | --- |
| Email address (account holder) | Yes | Yes | App functionality | Never for marketing without consent |
| Name (first name only) | Yes | Yes | App functionality | Children: first name only |
| Audio | Yes, processed | No | App functionality | Turned into text, then deleted at once. Not stored |
| Other user content (lesson transcripts) | Yes | Yes | App functionality | Parents can read and export them |
| Purchase history | Yes | Yes | App functionality | Through Apple, Google and RevenueCat |
| User ID | Yes | Yes | App functionality | |
| Diagnostics or crash data | Only if Sentry is added | No | App functionality | |

Tracking: **none**. Data is not shared with third parties for advertising. Data is encrypted in transit. Users can ask for deletion in the app.

## App Review notes

Create a demo parent account with one child and some content before submitting, and put both logins in the review notes. Explain that children sign in with a username and PIN set by the parent, and that purchases are only offered to the parent or adult account.
